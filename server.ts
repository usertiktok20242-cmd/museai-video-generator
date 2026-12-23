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

type MuseProvider = "meta" | "openrouter";

interface TrackedJob {
  localId: string;
  provider: MuseProvider;
  remoteId: string;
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

function getActiveMuseConfig(): { provider: MuseProvider; apiKey: string; model: string } | null {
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

function mapRemoteStatus(rawStatus: unknown): "queued" | "processing" | "completed" | "failed" {
  const status = typeof rawStatus === "string" ? rawStatus.toLowerCase() : "";
  if (status === "completed" || status === "succeeded" || status === "done" || status === "ready") {
    return "completed";
  }
  if (status === "failed" || status === "error" || status === "cancelled" || status === "canceled" || status === "expired") {
    return "failed";
  }
  if (status === "processing" || status === "in_progress" || status === "running" || status === "generating") {
    return "processing";
  }
  return "queued";
}

function isAllowedVideoUrl(rawUrl: string, provider: MuseProvider): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (provider === "meta") {
      return host === "api.meta.ai" || host.endsWith(".fbcdn.net") || host.endsWith(".meta.ai");
    }
    return host === "openrouter.ai" || host.endsWith(".openrouter.ai") || host.endsWith(".amazonaws.com") || host.endsWith(".cloudflarestorage.com") || host.endsWith(".googleapis.com");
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
    resolution: "720p",
    size: "720x1280",
    aspectRatio: "9:16",
    minDuration: MIN_DURATION_SEC,
    maxDuration: MAX_DURATION_SEC,
    maxConcurrent: MAX_CONCURRENT_JOBS,
    hasPromptHelper,
  });
});

app.post("/api/videos", async (req: Request, res: Response) => {
  try {
    const muse = getActiveMuseConfig();
    if (!muse) {
      res.status(503).json({
        code: "MISSING_MUSE_KEY",
        error:
          "Kunci API Muse AI belum ditetapkan di pelayan. Sila tambah META_API_KEY (Meta Model API untuk Muse Video 2.0) atau OPENROUTER_API_KEY di panel Settings > Secrets.",
      });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    if (!prompt || prompt.length < 3) {
      res.status(400).json({ error: "Sila masukkan prompt pergerakan sekurang-kurangnya 3 aksara." });
      return;
    }
    if (prompt.length > 4000) {
      res.status(400).json({ error: "Prompt melebihi had maksimum 4,000 aksara." });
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
    const ratio = resolveRequestedRatio(body);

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
    res.status(404).json({ error: "Tugasan video tidak ditemui atau telah tamat tempoh." });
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
