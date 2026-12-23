import { toMuseRatio } from "./museApi";
import { isValidEmail, normalizeEmail } from "./credits";

export const NOVAI_BASE_URL = "https://aiapi-pro.com/v1";
export const NOVAI_SIGNUP_URL = "https://aiapi-pro.com/register";
export const NOVAI_DEFAULT_MODEL = "cogvideox-flash";

export function clampNovaiDuration(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 5;
  // CogVideoX-Flash generates 5-6s clips on NovAI
  if (num >= 6) return 6;
  return 5;
}

export function buildNovaiVideoRequest(input: {
  prompt: string;
  duration?: unknown;
  ratio?: unknown;
  model?: string;
}): Record<string, unknown> {
  return {
    model: input.model || NOVAI_DEFAULT_MODEL,
    prompt: input.prompt.trim(),
    duration: clampNovaiDuration(input.duration),
    ratio: toMuseRatio(input.ratio),
  };
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function firstString(rec: Record<string, unknown> | null, keys: string[]): string | null {
  if (!rec) return null;
  for (const key of keys) {
    const v = rec[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}

const VIDEO_URL_KEYS = ["video_url", "url", "result_url", "videoUrl", "output_url"];

export function extractNovaiVideoUrl(payload: Record<string, unknown> | null | undefined): string | null {
  if (!payload || typeof payload !== "object") return null;

  const top = firstString(payload, ["video_url", "result_url", "videoUrl"]);
  if (top) return top;

  for (const listKey of ["video_result", "results", "videos"]) {
    const list = payload[listKey];
    if (Array.isArray(list)) {
      for (const item of list) {
        const u = typeof item === "string" && item.trim() ? item.trim() : firstString(asRecord(item), VIDEO_URL_KEYS);
        if (u) return u;
      }
    }
  }

  if (Array.isArray(payload.data)) {
    for (const item of payload.data) {
      const u = firstString(asRecord(item), VIDEO_URL_KEYS);
      if (u) return u;
    }
  }

  // `data` may be an object instead of an array
  const dataObj = asRecord(payload.data);
  if (dataObj) {
    const u = firstString(dataObj, VIDEO_URL_KEYS);
    if (u) return u;
    for (const nestedKey of ["video_result", "output", "result"]) {
      const nested = dataObj[nestedKey];
      if (Array.isArray(nested)) {
        for (const item of nested) {
          const nu = firstString(asRecord(item), VIDEO_URL_KEYS);
          if (nu) return nu;
        }
      } else {
        const nu = firstString(asRecord(nested), VIDEO_URL_KEYS);
        if (nu) return nu;
      }
    }
  }

  for (const objKey of ["output", "result", "video"]) {
    const u = firstString(asRecord(payload[objKey]), VIDEO_URL_KEYS);
    if (u) return u;
  }

  if (typeof payload.url === "string" && payload.url.trim()) {
    return payload.url.trim();
  }

  return null;
}

export type MappedVideoStatus = "queued" | "processing" | "completed" | "failed";

/**
 * Maps upstream status strings (Meta, OpenRouter, NovAI) to the app's 4 states.
 * Unknown values fall back to "queued" (client keeps polling, bounded by a timeout).
 */
export function mapRemoteStatus(rawStatus: unknown): MappedVideoStatus {
  const status = typeof rawStatus === "string" ? rawStatus.trim().toLowerCase().replace(/[\s-]+/g, "_") : "";
  if (["completed", "succeeded", "succeed", "done", "ready", "success", "finished", "finish"].includes(status)) {
    return "completed";
  }
  if (
    ["failed", "error", "cancelled", "canceled", "expired", "fail", "failure", "timeout", "timed_out", "rejected"].includes(
      status
    )
  ) {
    return "failed";
  }
  if (["processing", "in_progress", "running", "generating"].includes(status)) {
    return "processing";
  }
  // "submitted", "pending", "waiting", "queued", "" and anything unknown
  return "queued";
}

/** Reads the raw upstream status from any of the fields NovAI-style APIs use. */
export function extractNovaiRawStatus(payload: Record<string, unknown> | null | undefined): string {
  const p = asRecord(payload);
  if (!p) return "";
  const data = asRecord(p.data);
  const candidates = [p.status, p.task_status, p.state, data?.status, data?.task_status, data?.state];
  for (const c of candidates) {
    if (typeof c === "string" && c.trim()) return c.trim();
  }
  return "";
}

export interface NovaiPollResolution {
  rawStatus: string;
  mappedStatus: MappedVideoStatus;
  videoUrl: string | null;
  hasVideoUrl: boolean;
}

/**
 * Resolves a NovAI poll response. A safe public HTTPS video URL means the job is
 * done, even if the status field uses an unexpected word — unless the job failed.
 */
export function resolveNovaiPoll(payload: Record<string, unknown> | null | undefined): NovaiPollResolution {
  const rawStatus = extractNovaiRawStatus(payload);
  let mappedStatus = mapRemoteStatus(rawStatus);
  const extracted = extractNovaiVideoUrl(payload);
  const videoUrl = extracted && isSafePublicHttpsUrl(extracted) ? extracted : null;
  if (videoUrl && mappedStatus !== "failed") {
    mappedStatus = "completed";
  }
  return { rawStatus, mappedStatus, videoUrl, hasVideoUrl: Boolean(videoUrl) };
}

/**
 * Ensures an upstream download URL is a public HTTPS URL (blocks localhost/private/link-local SSRF).
 */
export function isSafePublicHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (!host || host === "localhost" || host === "::1" || host === "[::1]") return false;
    if (host.endsWith(".local") || host.endsWith(".internal")) return false;
    if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^169\.254\./.test(host)) {
      return false;
    }
    const m172 = host.match(/^172\.(\d+)\./);
    if (m172) {
      const second = Number(m172[1]);
      if (second >= 16 && second <= 31) return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function validateUserEmailHeader(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const normalized = normalizeEmail(raw);
  return isValidEmail(normalized) ? normalized : null;
}
