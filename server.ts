import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import {
  MAX_IMAGES_PER_SLOT,
  buildMetaVideoRequest,
  collectSlotImageDataUrls,
  resolveRequestedRatio,
  type MuseReferenceImage,
} from "./src/utils/museApi";
import {
  NOVAI_BASE_URL,
  NOVAI_DEFAULT_MODEL,
  NOVAI_SIGNUP_URL,
  buildNovaiVideoRequest,
  clampNovaiDuration,
  extractNovaiRawStatus,
  isSafePublicHttpsUrl,
  mapRemoteStatus,
  resolveNovaiPoll,
  validateUserEmailHeader,
} from "./src/utils/novaiApi";
import { getMytDateKey } from "./src/utils/credits";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

const MAX_DURATION_SEC = 15;
const MIN_DURATION_SEC = 8;
const MAX_CONCURRENT_JOBS = 4;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_TRACKED_JOBS = 200;

type VideoProvider = "meta" | "openrouter" | "novai";

interface TrackedJob {
  localId: string;
  provider: VideoProvider;
  remoteId: string;
  model: string;
  createdAt: number;
  signedDownloadUrl?: string;
}

const jobStore = new Map<string, TrackedJob>();

function pruneJobStore(): void {
  if (jobStore.size <= MAX_TRACKED_JOBS) return;
  const entries = Array.from(jobStore.entries()).sort((a, b) => a[1].createdAt - b[1].createdAt);
  const removeCount = jobStore.size - MAX_TRACKED_JOBS;
  for (let i = 0; i < removeCount; i++) {
    jobStore.delete(entries[i][0]);
  }
}

function getActiveMuseConfig(): { provider: "meta" | "openrouter"; apiKey: string; model: string } | null {
  const metaKey = (process.env.META_API_KEY || process.env.MUSE_API_KEY || "").trim();
  if (metaKey) {
    return { provider: "meta", apiKey: metaKey, model: "muse-video-2.0" };
  }
  const openRouterKey = (process.env.OPENROUTER_API_KEY || "").trim();
  if (openRouterKey) {
    return { provider: "openrouter", apiKey: openRouterKey, model: "meta/muse-video-2" };
  }
  return null;
}

function getServerNovaiKey(): string {
  return (process.env.NOVAI_API_KEY || "").trim();
}

function resolveNovaiKey(req: Request): string {
  const userKey = (req.header("x-novai-api-key") || "").trim();
  if (userKey) return userKey;
  return getServerNovaiKey();
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function parseDataUrl(
  raw: unknown
): { ok: true; mimeType: string; base64: string; dataUrl: string; byteLength: number } | { ok: false; error: string } {
  if (typeof raw !== "string" || !raw.startsWith("data:")) {
    return { ok: false, error: "Format gambar tidak sah. Sila muat naik fail JPG, PNG atau WEBP." };
  }
  const match = raw.match(/^data:([^;]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) {
    return { ok: false, error: "Data base64 gambar tidak sah." };
  }
  const mimeType = match[1].toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return { ok: false, error: "Hanya gambar JPG, PNG dan WEBP disokong." };
  }
  const cleanBase64 = match[2].replace(/\s+/g, "");
  const byteLength = Buffer.byteLength(cleanBase64, "base64");
  if (byteLength === 0 || byteLength > MAX_IMAGE_BYTES) {
    return { ok: false, error: "Saiz gambar mestilah di bawah 8 MB." };
  }
  return {
    ok: true,
    mimeType,
    base64: cleanBase64,
    dataUrl: `data:${mimeType};base64,${cleanBase64}`,
    byteLength,
  };
}

function clampDuration(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 10;
  return Math.min(MAX_DURATION_SEC, Math.max(MIN_DURATION_SEC, Math.round(num)));
}

function isAllowedVideoUrl(rawUrl: string, provider: VideoProvider): boolean {
  if (provider === "novai") {
    return isSafePublicHttpsUrl(rawUrl);
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (provider === "meta") {
      return host === "api.meta.ai" || host.endsWith(".fbcdn.net") || host.endsWith(".meta.ai");
    }
    return (
      host === "openrouter.ai" ||
      host.endsWith(".openrouter.ai") ||
      host.endsWith(".amazonaws.com") ||
      host.endsWith(".cloudflarestorage.com") ||
      host.endsWith(".googleapis.com")
    );
  } catch {
    return false;
  }
}

async function uploadImageToMetaFiles(
  apiKey: string,
  base64: string,
  mimeType: string
): Promise<string | null> {
  try {
    const buffer = Buffer.from(base64, "base64");
    const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
    const form = new FormData();
    form.append("purpose", "video_reference");
    form.append("file", new Blob([buffer], { type: mimeType }), `frame.${ext}`);

    const res = await fetch("https://api.meta.ai/v1/files", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string };
    return typeof data.id === "string" && data.id.length > 0 ? data.id : null;
  } catch {
    return null;
  }
}

function extractUpstreamError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    if (typeof record.error === "string" && record.error.trim()) return record.error.trim();
    if (record.error && typeof record.error === "object") {
      const errObj = record.error as Record<string, unknown>;
      if (typeof errObj.message === "string" && errObj.message.trim()) return errObj.message.trim();
    }
    if (typeof record.message === "string" && record.message.trim()) return record.message.trim();
  }
  return fallback;
}

const app = express();
// Up to 3 images of 8 MB each per slot (base64 adds ~33%).
app.use(express.json({ limit: "40mb" }));

app.get("/api/config/status", (_req: Request, res: Response) => {
  const muse = getActiveMuseConfig();
  const hasPromptHelper = getGeminiClient() !== null;
  res.json({
    museConfigured: muse !== null,
    museProvider: muse?.provider ?? null,
    model: muse?.model ?? "muse-video-2.0",
    novaiConfigured: getServerNovaiKey().length > 0,
    novaiModel: NOVAI_DEFAULT_MODEL,
    novaiSignupUrl: NOVAI_SIGNUP_URL,
    resolution: "720p",
    size: "720x1280",
    aspectRatio: "9:16",
    minDuration: MIN_DURATION_SEC,
    maxDuration: MAX_DURATION_SEC,
    maxConcurrent: MAX_CONCURRENT_JOBS,
    hasPromptHelper,
  });
});

app.post("/api/auth/session", (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = validateUserEmailHeader(body.email);
  if (!email) {
    res.status(400).json({ error: "Sila masukkan alamat emel yang sah." });
    return;
  }
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 80) : "";
  res.json({
    ok: true,
    email,
    name,
    dateKey: getMytDateKey(),
  });
});

app.post("/api/videos", async (req: Request, res: Response) => {
  try {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const userEmail = validateUserEmailHeader(req.header("x-user-email") || body.userEmail);
    if (!userEmail) {
      res.status(401).json({
        code: "AUTH_REQUIRED",
        error: "Sila log masuk dengan emel untuk menjana video.",
      });
      return;
    }

    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt || prompt.length < 3) {
      res.status(400).json({ error: "Sila masukkan prompt pergerakan sekurang-kurangnya 3 aksara." });
      return;
    }
    if (prompt.length > 4000) {
      res.status(400).json({ error: "Prompt melebihi had maksimum 4,000 aksara." });
      return;
    }

    const requestedProvider = typeof body.provider === "string" ? body.provider.trim().toLowerCase() : "meta";
    const ratio = resolveRequestedRatio(body);

    // --- Provider 1: NovAI (CogVideoX-Flash, free API) ---
    if (requestedProvider === "novai") {
      const novaiKey = resolveNovaiKey(req);
      if (!novaiKey) {
        res.status(400).json({
          code: "MISSING_NOVAI_KEY",
          error:
            "Kunci API NovAI belum dimasukkan. Buka Tetapan API untuk masukkan kunci percuma NovAI anda (daftar percuma dengan emel di aiapi-pro.com/register).",
        });
        return;
      }

      const novaiPayload = buildNovaiVideoRequest({
        prompt,
        duration: body.duration,
        ratio,
        model: NOVAI_DEFAULT_MODEL,
      });

      const upstreamRes = await fetch(`${NOVAI_BASE_URL}/video/generations`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${novaiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(novaiPayload),
      });

      const upstreamJson = (await upstreamRes.json().catch(() => null)) as Record<string, unknown> | null;
      if (!upstreamRes.ok) {
        const message = extractUpstreamError(
          upstreamJson,
          `Ralat NovAI API (HTTP ${upstreamRes.status}).`
        );
        res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
          error: message,
          code: "UPSTREAM_ERROR",
        });
        return;
      }

      const remoteId = typeof upstreamJson?.id === "string" ? upstreamJson.id : "";
      const created = resolveNovaiPoll(upstreamJson);
      const rawStatus = created.rawStatus || "queued";
      if (!remoteId) {
        res.status(502).json({ error: "Pelayan NovAI tidak memulangkan ID tugasan video yang sah." });
        return;
      }

      const localId = `novai:${crypto.randomUUID()}`;
      const immediateUrl = created.videoUrl;
      console.log(
        `[video-create] job=${localId} provider=novai rawStatus=${JSON.stringify(rawStatus)} videoUrl=${immediateUrl ? "yes" : "no"}`
      );
      jobStore.set(localId, {
        localId,
        provider: "novai",
        remoteId,
        model: NOVAI_DEFAULT_MODEL,
        createdAt: Date.now(),
        signedDownloadUrl: immediateUrl ?? undefined,
      });
      pruneJobStore();

      res.status(202).json({
        id: localId,
        provider: "novai",
        model: NOVAI_DEFAULT_MODEL,
        status: created.mappedStatus,
        duration: clampNovaiDuration(body.duration),
        resolution: "720p",
        aspectRatio: ratio,
        imageCount: collectSlotImageDataUrls(body).length,
      });
      return;
    }

    // --- Provider 2: Meta Muse Video 2.0 / OpenRouter ---
    const muse = getActiveMuseConfig();
    if (!muse) {
      res.status(503).json({
        code: "MISSING_MUSE_KEY",
        error:
          "Kunci API Muse AI belum ditetapkan di pelayan. Sila tambah META_API_KEY (Meta Model API untuk Muse Video 2.0) atau OPENROUTER_API_KEY di panel Settings > Secrets.",
      });
      return;
    }

    const rawImages = collectSlotImageDataUrls(body);
    if (rawImages.length === 0) {
      res.status(400).json({ error: "Sila muat naik sekurang-kurangnya satu gambar untuk slot ini." });
      return;
    }
    if (rawImages.length > MAX_IMAGES_PER_SLOT) {
      res.status(400).json({ error: "Maksimum " + MAX_IMAGES_PER_SLOT + " gambar bagi setiap slot." });
      return;
    }
    const parsedImages: Array<{ mimeType: string; base64: string; dataUrl: string }> = [];
    for (let i = 0; i < rawImages.length; i++) {
      const parsed = parseDataUrl(rawImages[i]);
      if (!parsed.ok) {
        res.status(400).json({
          error: rawImages.length > 1 ? "Gambar " + (i + 1) + ": " + parsed.error : parsed.error,
        });
        return;
      }
      parsedImages.push(parsed);
    }

    const duration = clampDuration(body.duration);

    let remoteId = "";
    let rawStatus = "queued";

    if (muse.provider === "meta") {
      // muse-video-2.0 natively accepts up to 20 reference images, so send every slot image (1-3).
      const referenceImages: MuseReferenceImage[] = await Promise.all(
        parsedImages.map(async (img): Promise<MuseReferenceImage> => {
          const fileId = await uploadImageToMetaFiles(muse.apiKey, img.base64, img.mimeType);
          return fileId ? { file_id: fileId } : { image_url: img.dataUrl };
        })
      );

      const upstreamRes = await fetch("https://api.meta.ai/v1/videos", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${muse.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          buildMetaVideoRequest({ prompt, duration, ratio, referenceImages })
        ),
      });

      const upstreamJson = (await upstreamRes.json().catch(() => null)) as Record<string, unknown> | null;
      if (!upstreamRes.ok) {
        const message = extractUpstreamError(
          upstreamJson,
          `Ralat Meta Model API (HTTP ${upstreamRes.status}).`
        );
        res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
          error: message,
          code: "UPSTREAM_ERROR",
        });
        return;
      }

      remoteId = typeof upstreamJson?.id === "string" ? upstreamJson.id : "";
      rawStatus = typeof upstreamJson?.status === "string" ? upstreamJson.status : "queued";
    } else {
      const upstreamRes = await fetch("https://openrouter.ai/api/v1/videos", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${muse.apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "meta/muse-video-2",
          prompt,
          duration,
          resolution: "720p",
          aspect_ratio: ratio,
          frame_images: [
            {
              type: "image_url",
              image_url: { url: parsedImages[0].dataUrl },
              frame_type: "first_frame",
            },
          ],
          ...(parsedImages.length > 1
            ? {
                input_references: parsedImages.slice(1).map((img) => ({
                  type: "image_url",
                  image_url: { url: img.dataUrl },
                })),
              }
            : {}),
        }),
      });

      const upstreamJson = (await upstreamRes.json().catch(() => null)) as Record<string, unknown> | null;
      if (!upstreamRes.ok) {
        const message = extractUpstreamError(
          upstreamJson,
          `Ralat OpenRouter Video API (HTTP ${upstreamRes.status}).`
        );
        res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
          error: message,
          code: "UPSTREAM_ERROR",
        });
        return;
      }

      remoteId = typeof upstreamJson?.id === "string" ? upstreamJson.id : "";
      rawStatus = typeof upstreamJson?.status === "string" ? upstreamJson.status : "queued";
    }

    if (!remoteId) {
      res.status(502).json({ error: "Pelayan Muse AI tidak memulangkan ID tugasan video yang sah." });
      return;
    }

    const localId = crypto.randomUUID();
    jobStore.set(localId, {
      localId,
      provider: muse.provider,
      remoteId,
      model: muse.model,
      createdAt: Date.now(),
    });
    pruneJobStore();

    res.status(202).json({
      id: localId,
      provider: muse.provider,
      model: muse.model,
      status: mapRemoteStatus(rawStatus),
      duration,
      resolution: "720p",
      aspectRatio: ratio,
      imageCount: parsedImages.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ralat pelayan semasa memulakan penjanaan video.";
    res.status(500).json({ error: message });
  }
});

app.get("/api/videos/:id", async (req: Request, res: Response) => {
  const localId = req.params.id;
  const job = jobStore.get(localId);
  if (!job) {
    console.log(`[video-poll] job=${localId.slice(0, 48)} not found (server restarted or job expired)`);
    res.status(404).json({
      code: "JOB_NOT_FOUND",
      error: "Tugasan video tidak ditemui. Pelayan mungkin telah dimulakan semula. Sila jana semula.",
    });
    return;
  }

  if (job.provider === "novai") {
    const novaiKey = resolveNovaiKey(req);
    if (!novaiKey) {
      res.status(400).json({
        code: "MISSING_NOVAI_KEY",
        error: "Kunci API NovAI diperlukan untuk menyemak status video.",
      });
      return;
    }

    try {
      const baseStatusUrl = `${NOVAI_BASE_URL}/video/generations/${encodeURIComponent(job.remoteId)}`;
      // NovAI's official examples poll without ?model=; only add it if the plain URL is rejected.
      let upstreamRes = await fetch(baseStatusUrl, {
        headers: { Authorization: `Bearer ${novaiKey}` },
      });
      let payload = (await upstreamRes.json().catch(() => null)) as Record<string, unknown> | null;
      if (upstreamRes.status === 400 || upstreamRes.status === 404) {
        const retryRes = await fetch(`${baseStatusUrl}?model=${encodeURIComponent(job.model)}`, {
          headers: { Authorization: `Bearer ${novaiKey}` },
        });
        const retryPayload = (await retryRes.json().catch(() => null)) as Record<string, unknown> | null;
        if (retryRes.ok || upstreamRes.status === 404) {
          upstreamRes = retryRes;
          payload = retryPayload;
        }
      }

      if (!upstreamRes.ok) {
        console.log(
          `[video-poll] job=${localId} provider=novai upstreamHttp=${upstreamRes.status} rawStatus=${JSON.stringify(extractNovaiRawStatus(payload))}`
        );
        res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
          error: extractUpstreamError(payload, `Gagal menyemak status video NovAI (HTTP ${upstreamRes.status}).`),
        });
        return;
      }

      const resolved = resolveNovaiPoll(payload);
      const mappedStatus = resolved.mappedStatus;
      const progress = typeof payload?.progress === "number" ? Math.min(100, Math.max(0, payload.progress)) : undefined;

      console.log(
        `[video-poll] job=${localId} provider=novai rawStatus=${JSON.stringify(resolved.rawStatus)} mapped=${mappedStatus} videoUrl=${resolved.hasVideoUrl ? "yes" : "no"} ageSec=${Math.round((Date.now() - job.createdAt) / 1000)}`
      );

      if (mappedStatus === "completed" && resolved.videoUrl) {
        job.signedDownloadUrl = resolved.videoUrl;
      }

      const errorMessage =
        mappedStatus === "failed"
          ? extractUpstreamError(payload, "Penjanaan video gagal di pelayan NovAI.")
          : undefined;

      // Completed upstream but the video link is not published yet: keep polling (client timeout applies).
      const clientStatus =
        mappedStatus === "completed" && !job.signedDownloadUrl ? "processing" : mappedStatus;

      res.json({
        id: localId,
        status: clientStatus,
        progress,
        error: errorMessage,
        videoUrl: clientStatus === "completed" ? `/api/videos/${encodeURIComponent(localId)}/content` : undefined,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Ralat rangkaian semasa menyemak status NovAI.";
      res.status(502).json({ error: message });
    }
    return;
  }

  const muse = getActiveMuseConfig();
  if (!muse || muse.provider !== job.provider) {
    res.status(503).json({
      code: "MISSING_MUSE_KEY",
      error: "Kunci API Muse AI tidak lagi tersedia di pelayan.",
    });
    return;
  }

  try {
    const statusUrl =
      job.provider === "meta"
        ? `https://api.meta.ai/v1/videos/${encodeURIComponent(job.remoteId)}`
        : `https://openrouter.ai/api/v1/videos/${encodeURIComponent(job.remoteId)}`;

    const upstreamRes = await fetch(statusUrl, {
      headers: { Authorization: `Bearer ${muse.apiKey}` },
    });
    const payload = (await upstreamRes.json().catch(() => null)) as Record<string, unknown> | null;

    if (!upstreamRes.ok) {
      res.status(upstreamRes.status >= 400 && upstreamRes.status < 600 ? upstreamRes.status : 502).json({
        error: extractUpstreamError(payload, `Gagal menyemak status video (HTTP ${upstreamRes.status}).`),
      });
      return;
    }

    const mappedStatus = mapRemoteStatus(payload?.status);
    const progress = typeof payload?.progress === "number" ? Math.min(100, Math.max(0, payload.progress)) : undefined;

    if (mappedStatus === "completed") {
      const signedUrls = Array.isArray(payload?.urls) ? payload.urls : [];
      const firstSigned = signedUrls.find((u) => typeof u === "string" && isAllowedVideoUrl(u, job.provider));
      if (typeof firstSigned === "string") {
        job.signedDownloadUrl = firstSigned;
      } else if (typeof payload?.video_url === "string" && isAllowedVideoUrl(payload.video_url, job.provider)) {
        job.signedDownloadUrl = payload.video_url;
      }
    }

    const errorMessage =
      mappedStatus === "failed"
        ? extractUpstreamError(payload, "Penjanaan video gagal di pelayan Muse AI.")
        : undefined;

    res.json({
      id: localId,
      status: mappedStatus,
      progress,
      error: errorMessage,
      videoUrl: mappedStatus === "completed" ? `/api/videos/${encodeURIComponent(localId)}/content` : undefined,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ralat rangkaian semasa menyemak status.";
    res.status(502).json({ error: message });
  }
});

app.get("/api/videos/:id/content", async (req: Request, res: Response) => {
  const localId = req.params.id;
  const job = jobStore.get(localId);
  if (!job) {
    res.status(404).json({ error: "Video tidak ditemui." });
    return;
  }

  if (job.provider === "novai") {
    if (!job.signedDownloadUrl || !isSafePublicHttpsUrl(job.signedDownloadUrl)) {
      res.status(404).json({ error: "Fail video NovAI belum tersedia." });
      return;
    }
    try {
      const upstreamRes = await fetch(job.signedDownloadUrl);
      if (!upstreamRes.ok) {
        res.status(upstreamRes.status).json({ error: "Gagal memuat turun fail video daripada NovAI." });
        return;
      }
      const contentType = upstreamRes.headers.get("content-type") || "video/mp4";
      const buffer = Buffer.from(await upstreamRes.arrayBuffer());
      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Length", String(buffer.length));
      res.setHeader("Cache-Control", "private, max-age=3600");
      res.setHeader("Content-Disposition", `inline; filename="novai-video-${localId.slice(-8)}.mp4"`);
      res.send(buffer);
    } catch {
      res.status(502).json({ error: "Gagal memindahkan fail video NovAI." });
    }
    return;
  }

  const muse = getActiveMuseConfig();
  if (!muse || muse.provider !== job.provider) {
    res.status(503).json({ error: "Kunci API Muse AI tidak tersedia." });
    return;
  }

  try {
    let targetUrl: string;
    let headers: Record<string, string> = {};

    if (job.signedDownloadUrl && isAllowedVideoUrl(job.signedDownloadUrl, job.provider)) {
      targetUrl = job.signedDownloadUrl;
    } else if (job.provider === "meta") {
      targetUrl = `https://api.meta.ai/v1/videos/${encodeURIComponent(job.remoteId)}/content`;
      headers = { Authorization: `Bearer ${muse.apiKey}` };
    } else {
      targetUrl = `https://openrouter.ai/api/v1/videos/${encodeURIComponent(job.remoteId)}/content`;
      headers = { Authorization: `Bearer ${muse.apiKey}` };
    }

    const upstreamRes = await fetch(targetUrl, { headers });
    if (!upstreamRes.ok) {
      res.status(upstreamRes.status).json({ error: "Gagal memuat turun fail video daripada Muse AI." });
      return;
    }

    const contentType = upstreamRes.headers.get("content-type") || "video/mp4";
    const buffer = Buffer.from(await upstreamRes.arrayBuffer());
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Length", String(buffer.length));
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.setHeader("Content-Disposition", `inline; filename="muse-video-${localId.slice(0, 8)}.mp4"`);
    res.send(buffer);
  } catch {
    res.status(502).json({ error: "Gagal memindahkan fail video." });
  }
});

app.post("/api/prompt/enhance", async (req: Request, res: Response) => {
  try {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: "GEMINI_API_KEY tidak tersedia untuk bantuan prompt automatik. Sila semak panel Settings > Secrets.",
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const parsedImage = parseDataUrl(body.imageDataUrl);
    if (!parsedImage.ok) {
      res.status(400).json({ error: parsedImage.error });
      return;
    }

    const duration = clampDuration(body.duration);
    const existingPrompt = typeof body.existingPrompt === "string" ? body.existingPrompt.trim().slice(0, 500) : "";

    const interaction = await ai.interactions.create({
      model: "gemini-helium",
      system_instruction:
        "Anda ialah pengarah sinematografi pakar video menegak 9:16 untuk Muse Video 2.0. Tulis SATU prompt image-to-video dalam Bahasa Inggeris atau ringkas padat (2-3 ayat sahaja, maksimum 420 aksara) yang menerangkan pergerakan kamera selepas bingkai pertama, aksi semula jadi subjek, pencahayaan/atmosfera, dan audio ambien/kesan bunyi yang sepadan. Jangan tambah label, tajuk, atau tanda petik pembuka/penutup. Balas terus dengan teks prompt sahaja.",
      input: [
        {
          type: "image",
          mime_type: parsedImage.mimeType,
          data: parsedImage.base64,
        },
        {
          type: "text",
          text: existingPrompt
            ? `Durasi video: ${duration} saat, format 9:16 (720p). Perkemas idea ini supaya sesuai sebagai prompt Muse Video 2.0 berdasarkan gambar: "${existingPrompt}"`
            : `Durasi video: ${duration} saat, format 9:16 (720p). Cadangkan prompt pergerakan kamera, aksi dan audio ambien yang hidup dan realistik bermula daripada bingkai pertama gambar ini.`,
        },
      ],
      generation_config: { thinking_level: "low" },
      store: false,
    });

    const promptText = interaction.output_text?.trim();
    if (!promptText) {
      res.status(502).json({ error: "Tiada cadangan prompt berjaya dihasilkan." });
      return;
    }

    res.json({ prompt: promptText });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gagal menghasilkan cadangan prompt.";
    res.status(500).json({ error: message });
  }
});

async function startServer(): Promise<void> {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (req: Request, res: Response) => {
        if (req.path.startsWith("/api/")) {
          res.status(404).json({ error: "Endpoint tidak ditemui." });
          return;
        }
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Studio Video Muse berjalan di http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Gagal memulakan pelayan:", err);
  process.exit(1);
});
