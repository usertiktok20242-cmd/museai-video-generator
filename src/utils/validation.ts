import type { SlotImage, SlotStatus, VideoSlot } from "../types";
import { DEFAULT_MODEL_ID, getVideoModel } from "./models";

export const MAX_CONCURRENT_SLOTS = 4;
export const MIN_DURATION_SEC = 8;
export const MAX_DURATION_SEC = 15;
export const DEFAULT_DURATION_SEC = 10;
export const VIDEO_RESOLUTION = "720p" as const;
export const VIDEO_SIZE_PORTRAIT = "720x1280" as const;
export const VIDEO_ASPECT_RATIO = "9:16" as const;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGES_PER_SLOT = 3;
export const ALLOWED_IMAGE_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export function clampDuration(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_DURATION_SEC;
  return Math.min(MAX_DURATION_SEC, Math.max(MIN_DURATION_SEC, Math.round(value)));
}

export function formatElapsed(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function validateImageFile(file: { type: string; size: number }): { valid: boolean; error?: string } {
  const normalizedType = file.type.toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(normalizedType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    return {
      valid: false,
      error: "Format gambar tidak disokong. Sila pilih fail JPG, PNG atau WEBP.",
    };
  }
  if (file.size <= 0) {
    return {
      valid: false,
      error: "Fail gambar kosong atau rosak.",
    };
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return {
      valid: false,
      error: "Saiz fail melebihi had 8 MB. Sila mampatkan gambar terlebih dahulu.",
    };
  }
  return { valid: true };
}

export function validateSlotForGeneration(slot: VideoSlot): { valid: boolean; error?: string } {
  const model = getVideoModel(slot.modelId);
  if (model.requiresImage && !slot.imageDataUrl) {
    return { valid: false, error: "Sila muat naik gambar terlebih dahulu untuk model ini." };
  }
  if (slot.prompt.trim().length < 3) {
    return { valid: false, error: "Sila tulis prompt pergerakan sekurang-kurangnya 3 aksara." };
  }
  if (slot.duration < MIN_DURATION_SEC || slot.duration > MAX_DURATION_SEC) {
    return { valid: false, error: `Durasi mestilah antara ${MIN_DURATION_SEC} hingga ${MAX_DURATION_SEC} saat.` };
  }
  return { valid: true };
}

export function parseApiStatus(raw: string | undefined | null): SlotStatus {
  const normalized = (raw || "").toLowerCase();
  if (normalized === "completed" || normalized === "succeeded" || normalized === "done") {
    return "completed";
  }
  if (
    normalized === "failed" ||
    normalized === "error" ||
    normalized === "cancelled" ||
    normalized === "canceled" ||
    normalized === "expired"
  ) {
    return "failed";
  }
  if (normalized === "processing" || normalized === "in_progress" || normalized === "running") {
    return "processing";
  }
  return "queued";
}

export function getStatusLabel(status: SlotStatus): string {
  switch (status) {
    case "empty":
      return "Kosong";
    case "ready":
      return "Sedia";
    case "queued":
      return "Dalam giliran";
    case "processing":
      return "Menjana";
    case "completed":
      return "Selesai";
    case "failed":
      return "Ralat";
  }
}

export function getReadySlotIds(slots: VideoSlot[]): string[] {
  return slots
    .filter((s) => {
      const model = getVideoModel(s.modelId);
      if (model.mode !== "api") return false;
      const hasRequiredInput = model.requiresImage
        ? s.imageDataUrl !== null
        : s.imageDataUrl !== null || s.prompt.trim().length >= 3;
      return (
        hasRequiredInput &&
        s.status !== "queued" &&
        s.status !== "processing" &&
        s.status !== "completed"
      );
    })
    .slice(0, MAX_CONCURRENT_SLOTS)
    .map((s) => s.id);
}

export function countActiveSlots(slots: VideoSlot[]): number {
  return slots.filter((s) => s.status === "queued" || s.status === "processing").length;
}

export function buildMusePayload(
  provider: "meta" | "openrouter",
  input: { prompt: string; duration: number; imageDataUrl: string }
): Record<string, unknown> {
  const duration = clampDuration(input.duration);
  const prompt = input.prompt.trim();
  if (provider === "meta") {
    return {
      model: "muse-video-2.0",
      prompt,
      reference_images: [{ image_url: input.imageDataUrl }],
      duration,
      ratio: VIDEO_ASPECT_RATIO,
    };
  }
  return {
    model: "meta/muse-video-2",
    prompt,
    duration,
    resolution: VIDEO_RESOLUTION,
    aspect_ratio: VIDEO_ASPECT_RATIO,
    frame_images: [
      {
        type: "image_url",
        image_url: { url: input.imageDataUrl },
        frame_type: "first_frame",
      },
    ],
  };
}

export function createInitialSlots(): VideoSlot[] {
  return Array.from({ length: MAX_CONCURRENT_SLOTS }, (_, index) => {
    const slotNumber = index + 1;
    return {
      id: `slot-${slotNumber}`,
      slotNumber,
      imageDataUrl: null,
      imageName: null,
      images: [],
      prompt: "",
      duration: DEFAULT_DURATION_SEC,
      modelId: DEFAULT_MODEL_ID,
      aspectRatio: VIDEO_ASPECT_RATIO,
      status: "empty",
      jobId: null,
      videoUrl: null,
      errorMessage: null,
      errorCode: null,
      startedAt: null,
      elapsedSec: 0,
      progress: null,
      enhancingPrompt: false,
    };
  });
}

export function mergeUploadedSlots(
  currentSlots: VideoSlot[],
  uploads: Array<{ imageDataUrl: string; imageName: string }>
): VideoSlot[] {
  const next = currentSlots.map((slot) => ({ ...slot }));
  let uploadIdx = 0;

  // Fill empty slots first, then overwrite non-active slots
  for (let i = 0; i < next.length && uploadIdx < uploads.length; i++) {
    if (next[i].status === "empty") {
      next[i] = {
        ...next[i],
        imageDataUrl: uploads[uploadIdx].imageDataUrl,
        imageName: uploads[uploadIdx].imageName,
        images: [
          {
            id: next[i].id + "-img-" + uploadIdx + "-" + Date.now(),
            dataUrl: uploads[uploadIdx].imageDataUrl,
            name: uploads[uploadIdx].imageName,
          },
        ],
        status: "ready",
        videoUrl: null,
        errorMessage: null,
        errorCode: null,
        jobId: null,
        progress: null,
        elapsedSec: 0,
      };
      uploadIdx++;
    }
  }

  for (let i = 0; i < next.length && uploadIdx < uploads.length; i++) {
    if (next[i].status !== "processing" && next[i].status !== "queued") {
      next[i] = {
        ...next[i],
        imageDataUrl: uploads[uploadIdx].imageDataUrl,
        imageName: uploads[uploadIdx].imageName,
        images: [
          {
            id: next[i].id + "-img-" + uploadIdx + "-" + Date.now(),
            dataUrl: uploads[uploadIdx].imageDataUrl,
            name: uploads[uploadIdx].imageName,
          },
        ],
        status: "ready",
        videoUrl: null,
        errorMessage: null,
        errorCode: null,
        jobId: null,
        progress: null,
        elapsedSec: 0,
      };
      uploadIdx++;
    }
  }

  return next;
}

/** Return the slot's images (0-3), falling back to the legacy single imageDataUrl. */
export function getSlotImages(
  slot: Pick<VideoSlot, "id" | "imageDataUrl" | "imageName"> & { images?: SlotImage[] }
): SlotImage[] {
  if (Array.isArray(slot.images) && slot.images.length > 0) {
    return slot.images.slice(0, MAX_IMAGES_PER_SLOT);
  }
  if (slot.imageDataUrl) {
    return [{ id: slot.id + "-img-primary", dataUrl: slot.imageDataUrl, name: slot.imageName || "Gambar" }];
  }
  return [];
}

/** Return a copy of the slot with its image list replaced (max 3) and legacy fields kept in sync. */
export function withSlotImages(slot: VideoSlot, images: SlotImage[]): VideoSlot {
  const trimmed = images.slice(0, MAX_IMAGES_PER_SLOT);
  return {
    ...slot,
    images: trimmed,
    imageDataUrl: trimmed[0]?.dataUrl ?? null,
    imageName:
      trimmed.length === 0
        ? null
        : trimmed.length === 1
          ? trimmed[0].name
          : trimmed[0].name + " (+" + (trimmed.length - 1) + ")",
  };
}
