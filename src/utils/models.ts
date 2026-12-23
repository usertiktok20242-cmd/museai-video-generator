import type { AspectRatio, CreditBucketId, VideoModelId } from "../types";

export type ModelCategory = "api-free" | "hub-free" | "api-paid";

export interface VideoModelOption {
  id: VideoModelId;
  category: ModelCategory;
  groupLabel: string;
  label: string;
  shortLabel: string;
  platformName: string;
  mode: "api" | "hub";
  apiProvider?: "novai" | "meta";
  requiresImage: boolean;
  hubUrl?: string;
  creditBucket: CreditBucketId | null;
  creditCost: number;
  quotaBadge: string;
  description: string;
}

export const DEFAULT_MODEL_ID: VideoModelId = "novai-cogvideox";

export const ASPECT_RATIOS: AspectRatio[] = ["9:16", "16:9", "1:1"];

export const VIDEO_MODELS: readonly VideoModelOption[] = [
  {
    id: "novai-cogvideox",
    category: "api-free",
    groupLabel: "Jana Terus dalam App (API Percuma)",
    label: "NovAI · CogVideoX-Flash (Percuma · 10/hari)",
    shortLabel: "NovAI Percuma",
    platformName: "NovAI",
    mode: "api",
    apiProvider: "novai",
    requiresImage: false,
    creditBucket: "novai",
    creditCost: 1,
    quotaBadge: "Percuma · 10/hari",
    description: "API percuma terus dalam app · Teks-ke-Video 5–6s (480p/720p) tanpa kad kredit.",
  },
  {
    id: "google-flow-veo",
    category: "hub-free",
    groupLabel: "Hub 1-Klik Web Percuma (5 Platform)",
    label: "Google Flow · Veo 3.1 Lite (50 kredit/hari)",
    shortLabel: "Google Flow · Veo 3.1 Lite",
    platformName: "Google Flow",
    mode: "hub",
    requiresImage: false,
    hubUrl: "https://labs.google/fx/tools/flow",
    creditBucket: "google_flow",
    creditCost: 10,
    quotaBadge: "50 kredit/hari",
    description: "10 kredit/klip di web rasmi Google Flow (Veo 3.1 Lite). Salin prompt & buka 1-klik.",
  },
  {
    id: "google-flow-omni",
    category: "hub-free",
    groupLabel: "Hub 1-Klik Web Percuma (5 Platform)",
    label: "Google Flow · Gemini Omni Flash (50 kredit/hari)",
    shortLabel: "Google Flow · Omni Flash",
    platformName: "Google Flow",
    mode: "hub",
    requiresImage: false,
    hubUrl: "https://labs.google/fx/tools/flow",
    creditBucket: "google_flow",
    creditCost: 10,
    quotaBadge: "50 kredit/hari",
    description: "Mod pantas Gemini Omni Flash di Google Flow. Salin prompt & buka 1-klik.",
  },
  {
    id: "dreamina",
    category: "hub-free",
    groupLabel: "Hub 1-Klik Web Percuma (5 Platform)",
    label: "Dreamina (CapCut) · Seedance (120 kredit/hari)",
    shortLabel: "Dreamina (CapCut)",
    platformName: "Dreamina",
    mode: "hub",
    requiresImage: false,
    hubUrl: "https://dreamina.capcut.com",
    creditBucket: "dreamina",
    creditCost: 15,
    quotaBadge: "120 kredit/hari",
    description: "Kredit harian percuma CapCut Dreamina (Seedance) untuk gambar-ke-video.",
  },
  {
    id: "pixverse",
    category: "hub-free",
    groupLabel: "Hub 1-Klik Web Percuma (5 Platform)",
    label: "PixVerse · V6/V7 (30 kredit/hari)",
    shortLabel: "PixVerse",
    platformName: "PixVerse",
    mode: "hub",
    requiresImage: false,
    hubUrl: "https://app.pixverse.ai",
    creditBucket: "pixverse",
    creditCost: 10,
    quotaBadge: "30 kredit/hari",
    description: "30 kredit percuma harian di PixVerse web/app. Salin prompt & buka 1-klik.",
  },
  {
    id: "leonardo",
    category: "hub-free",
    groupLabel: "Hub 1-Klik Web Percuma (5 Platform)",
    label: "Leonardo.Ai · Motion 2.0 / Auto Video (150 token/hari)",
    shortLabel: "Leonardo.Ai",
    platformName: "Leonardo.Ai",
    mode: "hub",
    requiresImage: false,
    hubUrl: "https://app.leonardo.ai",
    creditBucket: "leonardo",
    creditCost: 25,
    quotaBadge: "150 token/hari",
    description: "150 token harian percuma untuk Motion 2.0 / Auto Video di Leonardo.Ai.",
  },
  {
    id: "adobe-firefly",
    category: "hub-free",
    groupLabel: "Hub 1-Klik Web Percuma (5 Platform)",
    label: "Adobe Firefly · Firefly Video (Had Harian Percuma)",
    shortLabel: "Adobe Firefly",
    platformName: "Adobe Firefly",
    mode: "hub",
    requiresImage: false,
    hubUrl: "https://firefly.adobe.com/generate/video",
    creditBucket: "adobe_firefly",
    creditCost: 1,
    quotaBadge: "Had harian percuma",
    description: "Janaan video percuma harian di Adobe Firefly. Jejaki bilangan janaan harian anda.",
  },
  {
    id: "meta-muse",
    category: "api-paid",
    groupLabel: "Jana Terus dalam App (API Berbayar)",
    label: "Meta · Muse Video 2.0 (API Berbayar)",
    shortLabel: "Muse Video 2.0",
    platformName: "Meta Muse",
    mode: "api",
    apiProvider: "meta",
    requiresImage: true,
    creditBucket: null,
    creditCost: 0,
    quotaBadge: "API Berbayar",
    description: "API rasmi Meta Muse Video 2.0 · 1–3 gambar rujukan, 8–15s, 720p (perlu billing Meta).",
  },
] as const;

export const MODEL_GROUPS: ReadonlyArray<{ category: ModelCategory; label: string; models: VideoModelOption[] }> = [
  {
    category: "api-free",
    label: "Jana Terus dalam App (API Percuma)",
    models: VIDEO_MODELS.filter((m) => m.category === "api-free"),
  },
  {
    category: "hub-free",
    label: "Hub 1-Klik Web Percuma (5 Platform)",
    models: VIDEO_MODELS.filter((m) => m.category === "hub-free"),
  },
  {
    category: "api-paid",
    label: "Jana Terus dalam App (API Berbayar)",
    models: VIDEO_MODELS.filter((m) => m.category === "api-paid"),
  },
];

export function getVideoModel(id: VideoModelId | string | undefined | null): VideoModelOption {
  const found = VIDEO_MODELS.find((m) => m.id === id);
  return found ?? VIDEO_MODELS[0];
}

export function buildHubPromptText(input: {
  prompt: string;
  model: VideoModelOption;
  duration: number;
  aspectRatio: AspectRatio;
  imageCount: number;
}): string {
  const base = input.prompt.trim();
  const hints: string[] = [];
  if (!base.includes(input.aspectRatio)) {
    hints.push(`Aspect ratio ${input.aspectRatio}`);
  }
  if (!/\b\d+\s*(s|sec|saat)\b/i.test(base)) {
    hints.push(`${input.duration}s`);
  }
  if (input.imageCount > 1) {
    hints.push(`Use all ${input.imageCount} reference images consistently`);
  }
  return hints.length > 0 ? `${base}\n[${hints.join(" · ")}]` : base;
}
