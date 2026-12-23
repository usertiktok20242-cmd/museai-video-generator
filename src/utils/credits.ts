import type { CreditBucketId, DailyCreditState, UserProfile } from "../types";

export const USER_STORAGE_KEY = "studio_video_muse_user_v1";
export const NOVAI_KEY_STORAGE_KEY = "studio_video_muse_novai_key_v1";
export const CREDITS_STORAGE_PREFIX = "studio_video_muse_credits_v1:";

export interface QuotaDefinition {
  id: CreditBucketId;
  label: string;
  shortLabel: string;
  limit: number | null;
  unit: string;
  defaultCost: number;
  tag: "API Percuma" | "Web Percuma";
  note: string;
}

export const DAILY_QUOTAS: readonly QuotaDefinition[] = [
  {
    id: "novai",
    label: "NovAI · CogVideoX-Flash",
    shortLabel: "NovAI",
    limit: 10,
    unit: "kredit",
    defaultCost: 1,
    tag: "API Percuma",
    note: "10 janaan percuma sehari · reset 00:00 MYT",
  },
  {
    id: "google_flow",
    label: "Google Flow (Veo 3.1 Lite / Omni Flash)",
    shortLabel: "Google Flow",
    limit: 50,
    unit: "kredit",
    defaultCost: 10,
    tag: "Web Percuma",
    note: "Anggaran 50 kredit/hari (~10 kredit/klip Veo 3.1 Lite)",
  },
  {
    id: "dreamina",
    label: "Dreamina (CapCut · Seedance)",
    shortLabel: "Dreamina",
    limit: 120,
    unit: "kredit",
    defaultCost: 15,
    tag: "Web Percuma",
    note: "Anggaran 120 kredit percuma/hari",
  },
  {
    id: "pixverse",
    label: "PixVerse (V6/V7)",
    shortLabel: "PixVerse",
    limit: 30,
    unit: "kredit",
    defaultCost: 10,
    tag: "Web Percuma",
    note: "Anggaran 30 kredit percuma/hari",
  },
  {
    id: "leonardo",
    label: "Leonardo.Ai (Motion 2.0 / Auto Video)",
    shortLabel: "Leonardo.Ai",
    limit: 150,
    unit: "token",
    defaultCost: 25,
    tag: "Web Percuma",
    note: "Anggaran 150 token percuma/hari",
  },
  {
    id: "adobe_firefly",
    label: "Adobe Firefly (Firefly Video)",
    shortLabel: "Adobe Firefly",
    limit: null,
    unit: "janaan",
    defaultCost: 1,
    tag: "Web Percuma",
    note: "Had harian percuma · kiraan janaan hari ini",
  },
] as const;

const EMPTY_USED: Record<CreditBucketId, number> = {
  novai: 0,
  google_flow: 0,
  dreamina: 0,
  pixverse: 0,
  leonardo: 0,
  adobe_firefly: 0,
};

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

export function isValidEmail(raw: string): boolean {
  const email = normalizeEmail(raw);
  if (!email || email.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

/**
 * Returns YYYY-MM-DD in Asia/Kuala_Lumpur (UTC+8, no DST).
 * Uses fixed +8h offset so it behaves identically across browsers and Node.
 */
export function getMytDateKey(nowMs: number = Date.now()): string {
  const mytMs = nowMs + 8 * 60 * 60 * 1000;
  const d = new Date(mytMs);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function createFreshCreditState(nowMs: number = Date.now()): DailyCreditState {
  return {
    dateKey: getMytDateKey(nowMs),
    used: { ...EMPTY_USED },
  };
}

export function ensureTodayLedger(
  state: DailyCreditState | null | undefined,
  nowMs: number = Date.now()
): DailyCreditState {
  const today = getMytDateKey(nowMs);
  if (!state || state.dateKey !== today || !state.used) {
    return createFreshCreditState(nowMs);
  }
  return {
    dateKey: today,
    used: {
      novai: Math.max(0, Number(state.used.novai) || 0),
      google_flow: Math.max(0, Number(state.used.google_flow) || 0),
      dreamina: Math.max(0, Number(state.used.dreamina) || 0),
      pixverse: Math.max(0, Number(state.used.pixverse) || 0),
      leonardo: Math.max(0, Number(state.used.leonardo) || 0),
      adobe_firefly: Math.max(0, Number(state.used.adobe_firefly) || 0),
    },
  };
}

export function recordCreditUsage(
  state: DailyCreditState | null | undefined,
  bucket: CreditBucketId,
  amount?: number,
  nowMs: number = Date.now()
): DailyCreditState {
  const current = ensureTodayLedger(state, nowMs);
  const quota = DAILY_QUOTAS.find((q) => q.id === bucket);
  const step = Math.max(0, amount ?? quota?.defaultCost ?? 1);
  return {
    dateKey: current.dateKey,
    used: {
      ...current.used,
      [bucket]: current.used[bucket] + step,
    },
  };
}

export function getRemainingCredits(
  state: DailyCreditState | null | undefined,
  bucket: CreditBucketId,
  nowMs: number = Date.now()
): number | null {
  const current = ensureTodayLedger(state, nowMs);
  const quota = DAILY_QUOTAS.find((q) => q.id === bucket);
  if (!quota || quota.limit === null) return null;
  return Math.max(0, quota.limit - current.used[bucket]);
}

export function loadUserProfile(): UserProfile | null {
  try {
    const raw = window.localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    if (!parsed || typeof parsed.email !== "string" || !isValidEmail(parsed.email)) return null;
    return {
      email: normalizeEmail(parsed.email),
      name: typeof parsed.name === "string" ? parsed.name.trim() : "",
      loggedInAt: typeof parsed.loggedInAt === "number" ? parsed.loggedInAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveUserProfile(profile: UserProfile | null): void {
  try {
    if (!profile) {
      window.localStorage.removeItem(USER_STORAGE_KEY);
    } else {
      window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCreditsForEmail(email: string, nowMs: number = Date.now()): DailyCreditState {
  try {
    const key = CREDITS_STORAGE_PREFIX + normalizeEmail(email);
    const raw = window.localStorage.getItem(key);
    if (!raw) return createFreshCreditState(nowMs);
    const parsed = JSON.parse(raw) as DailyCreditState;
    return ensureTodayLedger(parsed, nowMs);
  } catch {
    return createFreshCreditState(nowMs);
  }
}

export function saveCreditsForEmail(email: string, state: DailyCreditState): void {
  try {
    const key = CREDITS_STORAGE_PREFIX + normalizeEmail(email);
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadNovaiApiKey(): string {
  try {
    return (window.localStorage.getItem(NOVAI_KEY_STORAGE_KEY) || "").trim();
  } catch {
    return "";
  }
}

export function saveNovaiApiKey(apiKey: string): void {
  try {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      window.localStorage.removeItem(NOVAI_KEY_STORAGE_KEY);
    } else {
      window.localStorage.setItem(NOVAI_KEY_STORAGE_KEY, trimmed);
    }
  } catch {
    // Ignore storage quota errors
  }
}
