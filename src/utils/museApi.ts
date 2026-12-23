// Helpers that build requests for Meta's muse-video-2.0 API.
// Spec (https://dev.meta.ai/docs/muse-video): POST /v1/videos JSON body accepts
// model, prompt, reference_images (up to 20, each { file_id } or { image_url }),
// duration (whole seconds 4-30) and ratio (16:9, 9:16, 4:3, 3:4, 1:1, 21:9).
// The model does NOT accept "size", "seconds" or "aspect_ratio".

export const MUSE_RATIOS = ["16:9", "9:16", "4:3", "3:4", "1:1", "21:9"] as const;
export type MuseRatio = (typeof MUSE_RATIOS)[number];
export const DEFAULT_MUSE_RATIO: MuseRatio = "9:16";
export const MAX_IMAGES_PER_SLOT = 3;

const SIZE_TO_RATIO: Record<string, MuseRatio> = {
  "1280x720": "16:9",
  "720x1280": "9:16",
  "960x720": "4:3",
  "720x960": "3:4",
  "720x720": "1:1",
  "960x960": "1:1",
  "1680x720": "21:9",
};

/** Convert a ratio string ("9:16") or a pixel size ("720x1280") into a valid Muse ratio. */
export function toMuseRatio(value: unknown, fallback: MuseRatio = DEFAULT_MUSE_RATIO): MuseRatio {
  if (typeof value !== "string") return fallback;
  const normalized = value.trim().toLowerCase().replace(/\s+/g, "").replace(/[×*]/g, "x");
  if ((MUSE_RATIOS as readonly string[]).includes(normalized)) return normalized as MuseRatio;
  return SIZE_TO_RATIO[normalized] ?? fallback;
}

/** Pick the requested ratio from any of the field names a client might send. */
export function resolveRequestedRatio(body: Record<string, unknown>): MuseRatio {
  for (const key of ["ratio", "aspectRatio", "aspect_ratio", "size"]) {
    const value = body[key];
    if (typeof value === "string" && value.trim()) {
      const ratio = toMuseRatio(value, "" as MuseRatio);
      if (ratio) return ratio;
    }
  }
  return DEFAULT_MUSE_RATIO;
}

/**
 * Collect the slot images from a request body.
 * New clients send imageDataUrls: string[]; old clients send imageDataUrl: string.
 */
export function collectSlotImageDataUrls(body: Record<string, unknown>): string[] {
  const collected: string[] = [];
  const push = (value: unknown) => {
    if (typeof value === "string") {
      if (value.trim()) collected.push(value);
    } else if (value && typeof value === "object") {
      const rec = value as Record<string, unknown>;
      if (typeof rec.dataUrl === "string" && rec.dataUrl.trim()) collected.push(rec.dataUrl);
      else if (typeof rec.imageDataUrl === "string" && rec.imageDataUrl.trim()) collected.push(rec.imageDataUrl);
    }
  };

  if (Array.isArray(body.imageDataUrls)) {
    for (const item of body.imageDataUrls) push(item);
  } else if (Array.isArray(body.images)) {
    for (const item of body.images) push(item);
  }
  if (collected.length === 0 && typeof body.imageDataUrl === "string" && body.imageDataUrl.trim()) {
    collected.push(body.imageDataUrl);
  }
  return collected;
}

export type MuseReferenceImage = { file_id: string } | { image_url: string };

/**
 * When a slot has 2-3 reference images and the user's prompt does not already
 * mention @Image tags, append a short line naming each image so the model uses all of them.
 */
export function withReferenceImageTags(prompt: string, imageCount: number): string {
  const trimmed = prompt.trim();
  if (imageCount <= 1 || /@image\d+/i.test(trimmed)) return trimmed;
  const tags = Array.from({ length: imageCount }, (_, i) => `@Image${i + 1}`);
  const list =
    tags.length === 2
      ? `${tags[0]} and ${tags[1]}`
      : `${tags.slice(0, -1).join(", ")} and ${tags[tags.length - 1]}`;
  return `${trimmed}\nUse the reference images ${list} together; keep the subjects, products and details from each reference consistent.`;
}

export function buildMetaVideoRequest(input: {
  prompt: string;
  duration: number;
  ratio?: unknown;
  referenceImages: MuseReferenceImage[];
}): Record<string, unknown> {
  return {
    model: "muse-video-2.0",
    prompt: withReferenceImageTags(input.prompt, input.referenceImages.length),
    reference_images: input.referenceImages,
    duration: input.duration,
    ratio: toMuseRatio(input.ratio),
  };
}
