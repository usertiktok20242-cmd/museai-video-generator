export type SlotStatus = "empty" | "ready" | "queued" | "processing" | "completed" | "failed";

export type AppView = "studio" | "history" | "guide";

export type AspectRatio = "9:16" | "16:9" | "1:1";

export type VideoModelId =
  | "novai-cogvideox"
  | "google-flow-veo"
  | "google-flow-omni"
  | "dreamina"
  | "pixverse"
  | "leonardo"
  | "adobe-firefly"
  | "meta-muse";

export type CreditBucketId =
  | "novai"
  | "google_flow"
  | "dreamina"
  | "pixverse"
  | "leonardo"
  | "adobe_firefly";

export interface UserProfile {
  email: string;
  name: string;
  loggedInAt: number;
}

export interface DailyCreditState {
  dateKey: string;
  used: Record<CreditBucketId, number>;
}

export interface SlotImage {
  id: string;
  dataUrl: string;
  name: string;
}

export interface VideoSlot {
  id: string;
  slotNumber: number;
  /** First image of the slot (kept for compatibility); null when the slot is empty. */
  imageDataUrl: string | null;
  imageName: string | null;
  /** All images in this slot, 0 to 3. images[0] mirrors imageDataUrl. */
  images: SlotImage[];
  prompt: string;
  duration: number;
  modelId: VideoModelId;
  aspectRatio: AspectRatio;
  status: SlotStatus;
  jobId: string | null;
  videoUrl: string | null;
  errorMessage: string | null;
  errorCode: string | null;
  startedAt: number | null;
  elapsedSec: number;
  progress: number | null;
  enhancingPrompt: boolean;
}

export interface HistoryEntry {
  id: string;
  slotNumber: number;
  imageName: string;
  thumbnailUrl: string;
  prompt: string;
  duration: number;
  resolution: "720p";
  aspectRatio: AspectRatio;
  status: "completed" | "failed";
  videoUrl: string | null;
  errorMessage: string | null;
  provider: "meta" | "openrouter" | "novai" | "hub" | "unconfigured";
  modelLabel?: string;
  createdAt: number;
}

export interface ServerConfig {
  museConfigured: boolean;
  museProvider: "meta" | "openrouter" | null;
  model: string;
  novaiConfigured: boolean;
  novaiModel: string;
  novaiSignupUrl: string;
  resolution: "720p";
  size: "720x1280";
  aspectRatio: "9:16";
  minDuration: number;
  maxDuration: number;
  maxConcurrent: number;
  hasPromptHelper: boolean;
}

export interface SamplePhoto {
  id: string;
  title: string;
  category: string;
  src: string;
  defaultPrompt: string;
  suggestedDuration: number;
}

export interface PromptTemplate {
  id: string;
  title: string;
  category: string;
  duration: number;
  prompt: string;
  tip: string;
}
