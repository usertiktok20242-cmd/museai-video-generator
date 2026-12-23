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

export function extractNovaiVideoUrl(payload: Record<string, unknown> | null | undefined): string | null {
  if (!payload || typeof payload !== "object") return null;

  if (typeof payload.video_url === "string" && payload.video_url.trim()) {
    return payload.video_url.trim();
  }

  if (Array.isArray(payload.video_result)) {
    for (const item of payload.video_result) {
      if (item && typeof item === "object" && typeof (item as Record<string, unknown>).url === "string") {
        const u = ((item as Record<string, unknown>).url as string).trim();
        if (u) return u;
      }
    }
  }

  if (Array.isArray(payload.data)) {
    for (const item of payload.data) {
      if (item && typeof item === "object") {
        const rec = item as Record<string, unknown>;
        if (typeof rec.video_url === "string" && rec.video_url.trim()) return rec.video_url.trim();
        if (typeof rec.url === "string" && rec.url.trim()) return rec.url.trim();
      }
    }
  }

  if (payload.output && typeof payload.output === "object") {
    const out = payload.output as Record<string, unknown>;
    if (typeof out.video_url === "string" && out.video_url.trim()) return out.video_url.trim();
    if (typeof out.url === "string" && out.url.trim()) return out.url.trim();
  }

  if (typeof payload.url === "string" && payload.url.trim()) {
    return payload.url.trim();
  }

  return null;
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
