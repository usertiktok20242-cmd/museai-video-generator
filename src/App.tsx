import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Info, Layers, RotateCcw, Upload, X } from "lucide-react";
import { TopBar } from "./components/TopBar";
import { SlotCard } from "./components/SlotCard";
import { SamplePickerModal } from "./components/SamplePickerModal";
import { HistoryView } from "./components/HistoryView";
import { PromptGuideView } from "./components/PromptGuideView";
import { LoginModal } from "./components/LoginModal";
import { CreditsDrawer } from "./components/CreditsDrawer";
import { ApiSettingsModal } from "./components/ApiSettingsModal";
import {
  createFreshCreditState,
  ensureTodayLedger,
  getRemainingCredits,
  loadCreditsForEmail,
  loadNovaiApiKey,
  loadUserProfile,
  recordCreditUsage,
  saveCreditsForEmail,
  saveNovaiApiKey,
  saveUserProfile,
} from "./utils/credits";
import {
  DEFAULT_MODEL_ID,
  MODEL_GROUPS,
  buildHubPromptText,
  getVideoModel,
} from "./utils/models";
import { SAMPLE_PHOTOS } from "./data/samples";
import type { AppView, AspectRatio, CreditBucketId, DailyCreditState, HistoryEntry, SamplePhoto, ServerConfig, SlotImage, UserProfile, VideoModelId, VideoSlot } from "./types";
import {
  DEFAULT_DURATION_SEC,
  MAX_DURATION_SEC,
  MIN_DURATION_SEC,
  clampDuration,
  countActiveSlots,
  createInitialSlots,
  getReadySlotIds,
  MAX_IMAGES_PER_SLOT,
  getSlotImages,
  mergeUploadedSlots,
  parseApiStatus,
  withSlotImages,
  validateImageFile,
  validateSlotForGeneration,
} from "./utils/validation";

const HISTORY_STORAGE_KEY = "studio_video_muse_history_v1";
const MAX_HISTORY_ENTRIES = 30;
const POLL_INTERVAL_MS = 5000;
const NOVAI_POLL_TIMEOUT_MS = 6 * 60 * 1000;
const META_POLL_TIMEOUT_MS = 8 * 60 * 1000;
const POLL_TIMEOUT_MESSAGE = "Masa menunggu tamat — cuba jana semula.";
const JOB_LOST_MESSAGE = "Tugasan video tidak ditemui. Pelayan mungkin telah dimulakan semula. Sila jana semula.";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Gagal membaca fail gambar."));
      }
    };
    reader.onerror = () => reject(new Error("Gagal membaca fail gambar."));
    reader.readAsDataURL(file);
  });
}

/**
 * Read an image file as a data URL, downscaling large phone photos (e.g. 4000px)
 * so that up to 3 images per slot stay well under the upload limits.
 */
async function readImageFileOptimized(file: File): Promise<string> {
  const original = await readFileAsDataUrl(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("decode"));
      el.src = original;
    });
    const maxSide = 1536;
    const longest = Math.max(img.naturalWidth, img.naturalHeight);
    const needsResize = longest > maxSide;
    const needsReencode = file.size > 1.5 * 1024 * 1024;
    if (!needsResize && !needsReencode) return original;
    const scale = needsResize ? maxSide / longest : 1;
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return original;
    const keepPng = file.type === "image/png" && file.size <= 4 * 1024 * 1024;
    if (!keepPng) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = keepPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.9);
    return out.length < original.length ? out : original;
  } catch {
    return original;
  }
}

function makeSlotImage(dataUrl: string, name: string): SlotImage {
  return { id: Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8), dataUrl, name };
}

const RESET_RESULT_FIELDS = {
  jobId: null,
  videoUrl: null,
  errorMessage: null,
  errorCode: null,
  progress: null,
  startedAt: null,
  elapsedSec: 0,
} as const;

async function resolveImageAsDataUrl(src: string): Promise<string> {
  if (src.startsWith("data:")) return src;
  const response = await fetch(src);
  if (!response.ok) {
    throw new Error("Gagal memuatkan gambar untuk penjanaan.");
  }
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Gagal menukar gambar ke base64."));
      }
    };
    reader.onerror = () => reject(new Error("Gagal menukar gambar ke base64."));
    reader.readAsDataURL(blob);
  });
}

function loadInitialHistory(): HistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("studio");
  const [slots, setSlots] = useState<VideoSlot[]>(() => createInitialSlots());
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadInitialHistory());
  const [serverConfig, setServerConfig] = useState<ServerConfig | null>(null);
  const [configDismissed, setConfigDismissed] = useState(false);
  const [syncDuration, setSyncDuration] = useState<number>(DEFAULT_DURATION_SEC);
  const [toast, setToast] = useState<{ type: "info" | "error"; text: string } | null>(null);
  const [samplePickerSlotId, setSamplePickerSlotId] = useState<string | null>(null);
  const [samplePickerOpen, setSamplePickerOpen] = useState(false);
  const [user, setUser] = useState<UserProfile | null>(() => loadUserProfile());
  const [credits, setCredits] = useState<DailyCreditState>(() => {
    const existingUser = loadUserProfile();
    return existingUser ? loadCreditsForEmail(existingUser.email) : createFreshCreditState();
  });
  const [novaiApiKey, setNovaiApiKey] = useState<string>(() => loadNovaiApiKey());
  const [syncModelId, setSyncModelId] = useState<VideoModelId>(DEFAULT_MODEL_ID);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginReason, setLoginReason] = useState<string | null>(null);
  const [creditsDrawerOpen, setCreditsDrawerOpen] = useState(false);
  const [apiSettingsOpen, setApiSettingsOpen] = useState(false);

  const batchInputRef = useRef<HTMLInputElement>(null);
  const abortControllersRef = useRef<Map<string, AbortController>>(new Map());
  const pollTimersRef = useRef<Map<string, number>>(new Map());
  const slotsRef = useRef<VideoSlot[]>(slots);

  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history.slice(0, MAX_HISTORY_ENTRIES)));
    } catch {
      // Ignore storage quota issues quietly
    }
  }, [history]);

  useEffect(() => {
    if (user) {
      const synced = ensureTodayLedger(credits);
      if (synced.dateKey !== credits.dateKey) {
        setCredits(synced);
      }
      saveCreditsForEmail(user.email, synced);
    }
  }, [credits, user]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setCredits((prev) => {
        const next = ensureTodayLedger(prev);
        return next.dateKey !== prev.dateKey ? next : prev;
      });
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/config/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ServerConfig | null) => {
        if (!cancelled && data) {
          setServerConfig(data);
        }
      })
      .catch(() => {
        // Keep config null if unreachable
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Cleanup any active polling timers & requests on unmount
  useEffect(() => {
    const controllers = abortControllersRef.current;
    const timers = pollTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
      controllers.forEach((ctrl) => ctrl.abort());
      controllers.clear();
    };
  }, []);

  // Tick elapsed timer for active slots once per second
  const activeCount = countActiveSlots(slots);
  useEffect(() => {
    if (activeCount === 0) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      setSlots((prev) =>
        prev.map((slot) => {
          if ((slot.status === "queued" || slot.status === "processing") && slot.startedAt) {
            return { ...slot, elapsedSec: Math.floor((now - slot.startedAt) / 1000) };
          }
          return slot;
        })
      );
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCount]);

  // Auto-hide transient toast
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = useCallback((text: string, type: "info" | "error" = "info") => {
    setToast({ text, type });
  }, []);

  const appendHistory = useCallback((entry: Omit<HistoryEntry, "id" | "createdAt">) => {
    // Only keep lightweight URL paths or compact data URLs in localStorage
    const safeThumb =
      entry.thumbnailUrl.startsWith("/src/") || entry.thumbnailUrl.length < 40_000
        ? entry.thumbnailUrl
        : "";

    const newEntry: HistoryEntry = {
      ...entry,
      thumbnailUrl: safeThumb,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: Date.now(),
    };
    setHistory((prev) => [newEntry, ...prev].slice(0, MAX_HISTORY_ENTRIES));
  }, []);

  const clearSlotTimers = useCallback((slotId: string) => {
    const existingTimer = pollTimersRef.current.get(slotId);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      pollTimersRef.current.delete(slotId);
    }
    const existingCtrl = abortControllersRef.current.get(slotId);
    if (existingCtrl) {
      existingCtrl.abort();
      abortControllersRef.current.delete(slotId);
    }
  }, []);

  const handleAddImages = useCallback(
    async (slotId: string, files: File[]) => {
      const slot = slotsRef.current.find((s) => s.id === slotId);
      if (!slot || slot.status === "queued" || slot.status === "processing") return;
      const existing = getSlotImages(slot);
      const room = MAX_IMAGES_PER_SLOT - existing.length;
      if (room <= 0) {
        showToast("Slot ini sudah penuh (3/3 gambar). Padam atau tukar salah satu gambar dahulu.", "error");
        return;
      }

      const accepted: SlotImage[] = [];
      for (const file of files) {
        if (accepted.length >= room) break;
        const check = validateImageFile(file);
        if (!check.valid) {
          showToast(file.name + ": " + (check.error || "Fail gambar tidak sah."), "error");
          continue;
        }
        try {
          const dataUrl = await readImageFileOptimized(file);
          accepted.push(makeSlotImage(dataUrl, file.name));
        } catch {
          showToast("Gagal membaca " + file.name + ".", "error");
        }
      }
      if (files.length > room) {
        showToast("Maksimum 3 gambar bagi setiap slot. " + room + " gambar sahaja ditambah.", "info");
      }
      if (accepted.length === 0) return;

      clearSlotTimers(slotId);
      setSlots((prev) =>
        prev.map((s) => {
          if (s.id !== slotId) return s;
          const next = withSlotImages(s, [...getSlotImages(s), ...accepted]);
          return { ...next, ...RESET_RESULT_FIELDS, status: "ready" };
        })
      );
    },
    [clearSlotTimers, showToast]
  );

  const handleReplaceImageAt = useCallback(
    async (slotId: string, imageIndex: number, file: File) => {
      const slot = slotsRef.current.find((s) => s.id === slotId);
      if (!slot || slot.status === "queued" || slot.status === "processing") return;
      const check = validateImageFile(file);
      if (!check.valid) {
        showToast(check.error || "Fail gambar tidak sah.", "error");
        return;
      }
      try {
        const dataUrl = await readImageFileOptimized(file);
        clearSlotTimers(slotId);
        setSlots((prev) =>
          prev.map((s) => {
            if (s.id !== slotId) return s;
            const list = getSlotImages(s);
            if (imageIndex < 0 || imageIndex >= list.length) return s;
            const nextList = list.map((img, i) => (i === imageIndex ? makeSlotImage(dataUrl, file.name) : img));
            const next = withSlotImages(s, nextList);
            return { ...next, ...RESET_RESULT_FIELDS, status: "ready" };
          })
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Gagal memuat naik gambar.", "error");
      }
    },
    [clearSlotTimers, showToast]
  );

  const handleRemoveImageAt = useCallback(
    (slotId: string, imageIndex: number) => {
      clearSlotTimers(slotId);
      setSlots((prev) =>
        prev.map((slot) => {
          if (slot.id !== slotId) return slot;
          const remaining = getSlotImages(slot).filter((_, i) => i !== imageIndex);
          const next = withSlotImages(slot, remaining);
          return { ...next, ...RESET_RESULT_FIELDS, status: remaining.length > 0 ? "ready" : "empty" };
        })
      );
    },
    [clearSlotTimers]
  );

  const handleBatchUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).slice(0, 4);
    event.target.value = "";
    if (files.length === 0) return;

    const validUploads: Array<{ imageDataUrl: string; imageName: string }> = [];
    for (const file of files) {
      const check = validateImageFile(file);
      if (!check.valid) {
        showToast(`${file.name}: ${check.error}`, "error");
        continue;
      }
      try {
        const imageDataUrl = await readImageFileOptimized(file);
        validUploads.push({ imageDataUrl, imageName: file.name });
      } catch {
        showToast(`Gagal membaca ${file.name}.`, "error");
      }
    }

    if (validUploads.length > 0) {
      setSlots((prev) => mergeUploadedSlots(prev, validUploads));
      showToast(`${validUploads.length} gambar dimuatkan ke slot studio.`, "info");
    }
  };

  const handlePromptChange = useCallback((slotId: string, prompt: string) => {
    setSlots((prev) =>
      prev.map((slot) =>
        slot.id === slotId
          ? {
              ...slot,
              prompt,
              errorMessage: slot.errorCode === "VALIDATION" ? null : slot.errorMessage,
              errorCode: slot.errorCode === "VALIDATION" ? null : slot.errorCode,
              status: slot.status === "failed" && slot.errorCode === "VALIDATION" ? "ready" : slot.status,
            }
          : slot
      )
    );
  }, []);

  const handleDurationChange = useCallback((slotId: string, duration: number) => {
    const safe = clampDuration(duration);
    setSlots((prev) => prev.map((slot) => (slot.id === slotId ? { ...slot, duration: safe } : slot)));
  }, []);

  const handleApplySyncDuration = () => {
    const safe = clampDuration(syncDuration);
    setSlots((prev) =>
      prev.map((slot) =>
        slot.status === "queued" || slot.status === "processing" ? slot : { ...slot, duration: safe }
      )
    );
    showToast(`Durasi diselaraskan ke ${safe} saat untuk semua slot tersedia.`, "info");
  };

  const handleResetAll = () => {
    pollTimersRef.current.forEach((id) => window.clearTimeout(id));
    pollTimersRef.current.clear();
    abortControllersRef.current.forEach((ctrl) => ctrl.abort());
    abortControllersRef.current.clear();
    setSlots(createInitialSlots());
    showToast("Kesemua 4 slot telah ditetapkan semula.", "info");
  };

  const handleOpenSamplePicker = useCallback((slotId: string | null) => {
    setSamplePickerSlotId(slotId);
    setSamplePickerOpen(true);
  }, []);

  const handleSelectSample = useCallback(
    (sample: SamplePhoto) => {
      const targetId =
        samplePickerSlotId ?? slotsRef.current.find((s) => s.status === "empty")?.id ?? slotsRef.current[0].id;
      const target = slotsRef.current.find((s) => s.id === targetId);
      if (target && (target.status === "queued" || target.status === "processing")) {
        showToast("Slot ini sedang menjana video.", "info");
        return;
      }
      const existing = target ? getSlotImages(target) : [];
      if (existing.length >= MAX_IMAGES_PER_SLOT) {
        showToast("Slot ini sudah penuh (3/3 gambar). Padam salah satu gambar dahulu.", "error");
        setSamplePickerOpen(false);
        setSamplePickerSlotId(null);
        return;
      }
      clearSlotTimers(targetId);
      setSlots((prev) =>
        prev.map((slot) => {
          if (slot.id !== targetId) return slot;
          const current = getSlotImages(slot);
          const next = withSlotImages(slot, [...current, makeSlotImage(sample.src, `${sample.title}.jpg`)]);
          return {
            ...next,
            prompt: slot.prompt.trim() ? slot.prompt : sample.defaultPrompt,
            duration: current.length === 0 ? clampDuration(sample.suggestedDuration) : slot.duration,
            status: "ready",
            ...RESET_RESULT_FIELDS,
          };
        })
      );
      setSamplePickerOpen(false);
      setSamplePickerSlotId(null);
    },
    [clearSlotTimers, samplePickerSlotId, showToast]
  );

  const handleLoadAllSamples = useCallback(() => {
    pollTimersRef.current.forEach((id) => window.clearTimeout(id));
    pollTimersRef.current.clear();
    abortControllersRef.current.forEach((ctrl) => ctrl.abort());
    abortControllersRef.current.clear();

    setSlots((prev) =>
      prev.map((slot, idx) => {
        const sample = SAMPLE_PHOTOS[idx];
        if (!sample) return slot;
        return {
          ...slot,
          imageDataUrl: sample.src,
          imageName: `${sample.title}.jpg`,
          images: [makeSlotImage(sample.src, `${sample.title}.jpg`)],
          prompt: sample.defaultPrompt,
          duration: clampDuration(sample.suggestedDuration),
          status: "ready",
          jobId: null,
          videoUrl: null,
          errorMessage: null,
          errorCode: null,
          progress: null,
          startedAt: null,
          elapsedSec: 0,
        };
      })
    );
    setSamplePickerOpen(false);
    setSamplePickerSlotId(null);
    showToast("4 gambar contoh 9:16 berjaya dimuatkan.", "info");
  }, [showToast]);

  const handleEnhancePrompt = useCallback(
    async (slotId: string) => {
      const slot = slotsRef.current.find((s) => s.id === slotId);
      if (!slot || !slot.imageDataUrl) return;

      setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, enhancingPrompt: true } : s)));
      try {
        const imageDataUrl = await resolveImageAsDataUrl(slot.imageDataUrl);
        const res = await fetch("/api/prompt/enhance", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageDataUrl,
            duration: slot.duration,
            existingPrompt: slot.prompt,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { prompt?: string; error?: string };
        if (!res.ok || !data.prompt) {
          throw new Error(data.error || "Gagal mencadangkan prompt.");
        }
        setSlots((prev) =>
          prev.map((s) => (s.id === slotId ? { ...s, prompt: data.prompt!, enhancingPrompt: false } : s))
        );
        showToast(`Cadangan prompt dimasukkan ke Slot ${String(slot.slotNumber).padStart(2, "0")}.`, "info");
      } catch (err) {
        setSlots((prev) => prev.map((s) => (s.id === slotId ? { ...s, enhancingPrompt: false } : s)));
        showToast(err instanceof Error ? err.message : "Gagal mencadangkan prompt.", "error");
      }
    },
    [showToast]
  );

  const handleLogin = useCallback(
    (email: string, name: string) => {
      const profile: UserProfile = { email, name, loggedInAt: Date.now() };
      saveUserProfile(profile);
      setUser(profile);
      const userCredits = loadCreditsForEmail(email);
      setCredits(userCredits);
      setLoginModalOpen(false);
      setLoginReason(null);
      void fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name }),
      }).catch(() => {});
      showToast(`Log masuk berjaya sebagai ${name || email}. Kredit harian diaktifkan.`, "info");
    },
    [showToast]
  );

  const handleLogout = useCallback(() => {
    saveUserProfile(null);
    setUser(null);
    setCredits(createFreshCreditState());
    showToast("Anda telah log keluar.", "info");
  }, [showToast]);

  const handleResetDailyCredits = useCallback(() => {
    const fresh = createFreshCreditState();
    setCredits(fresh);
    if (user) {
      saveCreditsForEmail(user.email, fresh);
    }
    showToast("Penjejak kredit harian telah ditetapkan semula.", "info");
  }, [showToast, user]);

  const handleSaveNovaiKey = useCallback(
    (key: string) => {
      saveNovaiApiKey(key);
      setNovaiApiKey(key);
      showToast(
        key ? "Kunci API NovAI peribadi disimpan pada peranti ini." : "Kunci API NovAI peribadi dipadam.",
        "info"
      );
    },
    [showToast]
  );

  const deductCredit = useCallback(
    (bucket: CreditBucketId | null, cost: number) => {
      if (!bucket) return;
      setCredits((prev) => {
        const next = recordCreditUsage(prev, bucket, cost);
        if (user) saveCreditsForEmail(user.email, next);
        return next;
      });
    },
    [user]
  );

  const handleModelChange = useCallback((slotId: string, modelId: VideoModelId) => {
    setSlots((prev) =>
      prev.map((slot) => (slot.id === slotId ? { ...slot, modelId, errorMessage: null, errorCode: null } : slot))
    );
  }, []);

  const handleAspectRatioChange = useCallback((slotId: string, aspectRatio: AspectRatio) => {
    setSlots((prev) => prev.map((slot) => (slot.id === slotId ? { ...slot, aspectRatio } : slot)));
  }, []);

  const handleApplySyncModel = useCallback(() => {
    const model = getVideoModel(syncModelId);
    setSlots((prev) =>
      prev.map((slot) =>
        slot.status === "queued" || slot.status === "processing"
          ? slot
          : { ...slot, modelId: syncModelId, errorMessage: null, errorCode: null }
      )
    );
    showToast(`Semua slot diselaraskan kepada ${model.shortLabel}.`, "info");
  }, [showToast, syncModelId]);

  const handleLaunchHub = useCallback(
    async (slotId: string) => {
      if (!user) {
        setLoginReason("Sila log masuk dengan emel untuk menjana video dan menjejak kredit harian.");
        setLoginModalOpen(true);
        return;
      }
      const slot = slotsRef.current.find((s) => s.id === slotId);
      if (!slot) return;
      const model = getVideoModel(slot.modelId);
      if (!model.hubUrl) return;
      if (slot.prompt.trim().length < 3) {
        showToast("Sila tulis prompt pergerakan sekurang-kurangnya 3 aksara dahulu.", "error");
        return;
      }

      const images = getSlotImages(slot);
      const textToCopy = buildHubPromptText({
        prompt: slot.prompt,
        model,
        duration: slot.duration,
        aspectRatio: slot.aspectRatio,
        imageCount: images.length,
      });

      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(textToCopy);
        } else {
          const ta = document.createElement("textarea");
          ta.value = textToCopy;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
      } catch {
        // Ignore clipboard errors in restricted browsers
      }

      deductCredit(model.creditBucket, model.creditCost);
      appendHistory({
        slotNumber: slot.slotNumber,
        imageName: slot.imageName || `Slot ${slot.slotNumber}`,
        thumbnailUrl: slot.imageDataUrl || "",
        prompt: slot.prompt.trim(),
        duration: slot.duration,
        resolution: "720p",
        aspectRatio: slot.aspectRatio,
        status: "completed",
        videoUrl: null,
        errorMessage: null,
        provider: "hub",
        modelLabel: model.shortLabel,
      });

      showToast(
        `Prompt disalin! Muat naik gambar & tampal prompt di ${model.platformName}.`,
        "info"
      );
      window.open(model.hubUrl, "_blank", "noopener,noreferrer");
    },
    [appendHistory, deductCredit, showToast, user]
  );

  const pollSlotStatus = useCallback(
    async (slotId: string, jobId: string, snapshotMeta: { slotNumber: number; imageName: string; thumbnailUrl: string; prompt: string; duration: number; aspectRatio: AspectRatio; modelLabel: string; provider: "meta" | "openrouter" | "novai" | "unconfigured" }) => {
      const ctrl = abortControllersRef.current.get(slotId);
      if (!ctrl || ctrl.signal.aborted) return;

      try {
        const pollHeaders: Record<string, string> = {};
        if (user?.email) pollHeaders["x-user-email"] = user.email;
        if (snapshotMeta.provider === "novai" && novaiApiKey) {
          pollHeaders["x-novai-api-key"] = novaiApiKey;
        }
        const res = await fetch(`/api/videos/${encodeURIComponent(jobId)}`, {
          headers: pollHeaders,
          signal: ctrl.signal,
        });
        const data = (await res.json().catch(() => ({}))) as {
          status?: string;
          progress?: number;
          error?: string;
          videoUrl?: string;
          code?: string;
        };

        if (res.status === 404 || data.code === "JOB_NOT_FOUND") {
          // Job vanished (e.g. Render restarted / spun down): stop polling instead of looping.
          clearSlotTimers(slotId);
          const lostMessage = data.error || JOB_LOST_MESSAGE;
          setSlots((prev) =>
            prev.map((s) =>
              s.id === slotId
                ? { ...s, status: "failed", errorMessage: lostMessage, errorCode: "JOB_NOT_FOUND", progress: null }
                : s
            )
          );
          return;
        }

        if (!res.ok) {
          throw new Error(data.error || `Gagal menyemak status (HTTP ${res.status}).`);
        }

        const pollTimeoutMs = snapshotMeta.provider === "novai" ? NOVAI_POLL_TIMEOUT_MS : META_POLL_TIMEOUT_MS;
        const currentSlot = slotsRef.current.find((s) => s.id === slotId);
        const startedAt = currentSlot?.startedAt ?? null;

        const nextStatus = parseApiStatus(data.status);
        if (nextStatus === "completed") {
          clearSlotTimers(slotId);
          setSlots((prev) =>
            prev.map((s) =>
              s.id === slotId
                ? {
                    ...s,
                    status: "completed",
                    videoUrl: data.videoUrl || `/api/videos/${encodeURIComponent(jobId)}/content`,
                    progress: 100,
                    errorMessage: null,
                    errorCode: null,
                  }
                : s
            )
          );
          appendHistory({
            slotNumber: snapshotMeta.slotNumber,
            imageName: snapshotMeta.imageName,
            thumbnailUrl: snapshotMeta.thumbnailUrl,
            prompt: snapshotMeta.prompt,
            duration: snapshotMeta.duration,
            resolution: "720p",
            aspectRatio: "9:16",
            status: "completed",
            videoUrl: data.videoUrl || `/api/videos/${encodeURIComponent(jobId)}/content`,
            errorMessage: null,
            provider: snapshotMeta.provider,
          });
          showToast(`Slot ${String(snapshotMeta.slotNumber).padStart(2, "0")} selesai dijana.`, "info");
          return;
        }

        if (nextStatus === "failed") {
          const message = data.error || "Penjanaan video gagal di pelayan Muse AI.";
          clearSlotTimers(slotId);
          setSlots((prev) =>
            prev.map((s) =>
              s.id === slotId
                ? {
                    ...s,
                    status: "failed",
                    errorMessage: message,
                    errorCode: "UPSTREAM_ERROR",
                    progress: null,
                  }
                : s
            )
          );
          appendHistory({
            slotNumber: snapshotMeta.slotNumber,
            imageName: snapshotMeta.imageName,
            thumbnailUrl: snapshotMeta.thumbnailUrl,
            prompt: snapshotMeta.prompt,
            duration: snapshotMeta.duration,
            resolution: "720p",
            aspectRatio: "9:16",
            status: "failed",
            videoUrl: null,
            errorMessage: message,
            provider: snapshotMeta.provider,
          });
          return;
        }

        setSlots((prev) =>
          prev.map((s) =>
            s.id === slotId
              ? {
                  ...s,
                  status: nextStatus,
                  progress: typeof data.progress === "number" ? data.progress : s.progress,
                }
              : s
          )
        );

        if (startedAt && Date.now() - startedAt > pollTimeoutMs) {
          clearSlotTimers(slotId);
          setSlots((prev) =>
            prev.map((s) =>
              s.id === slotId
                ? { ...s, status: "failed", errorMessage: POLL_TIMEOUT_MESSAGE, errorCode: "POLL_TIMEOUT", progress: null }
                : s
            )
          );
          return;
        }

        const nextTimer = window.setTimeout(() => {
          void pollSlotStatus(slotId, jobId, snapshotMeta);
        }, POLL_INTERVAL_MS);
        pollTimersRef.current.set(slotId, nextTimer);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const message = err instanceof Error ? err.message : "Ralat rangkaian semasa menyemak status.";
        clearSlotTimers(slotId);
        setSlots((prev) =>
          prev.map((s) =>
            s.id === slotId
              ? {
                  ...s,
                  status: "failed",
                  errorMessage: message,
                  errorCode: "NETWORK_ERROR",
                }
              : s
          )
        );
      }
    },
    [appendHistory, clearSlotTimers, novaiApiKey, showToast, user?.email]
  );

  const generateSlot = useCallback(
    async (slotId: string) => {
      if (!user) {
        setLoginReason("Sila log masuk dengan emel untuk menjana video.");
        setLoginModalOpen(true);
        return;
      }

      const slot = slotsRef.current.find((s) => s.id === slotId);
      if (!slot) return;

      const activeModel = getVideoModel(slot.modelId);
      if (activeModel.mode === "hub") {
        await handleLaunchHub(slotId);
        return;
      }

      const check = validateSlotForGeneration(slot);
      if (!check.valid) {
        setSlots((prev) =>
          prev.map((s) =>
            s.id === slotId
              ? { ...s, status: s.imageDataUrl ? "failed" : "empty", errorMessage: check.error || null, errorCode: "VALIDATION" }
              : s
          )
        );
        showToast(check.error || "Lengkapkan maklumat slot terlebih dahulu.", "error");
        return;
      }

      const isNovai = activeModel.apiProvider === "novai";
      if (isNovai && !novaiApiKey && !serverConfig?.novaiConfigured) {
        setApiSettingsOpen(true);
        showToast(
          "Masukkan kunci API percuma NovAI anda dahulu di Tetapan API (daftar percuma dengan emel di aiapi-pro.com/register).",
          "info"
        );
        return;
      }

      clearSlotTimers(slotId);
      const ctrl = new AbortController();
      abortControllersRef.current.set(slotId, ctrl);
      const startedAt = Date.now();

      setSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? {
                ...s,
                status: "queued",
                jobId: null,
                videoUrl: null,
                errorMessage: null,
                errorCode: null,
                startedAt,
                elapsedSec: 0,
                progress: null,
              }
            : s
        )
      );

      const snapshotMeta = {
        slotNumber: slot.slotNumber,
        imageName: slot.imageName || `Slot ${slot.slotNumber}`,
        thumbnailUrl: slot.imageDataUrl || "",
        prompt: slot.prompt.trim(),
        duration: clampDuration(slot.duration),
        aspectRatio: slot.aspectRatio,
        modelLabel: activeModel.shortLabel,
        provider: (isNovai ? "novai" : (serverConfig?.museProvider ?? "unconfigured")) as
          | "meta"
          | "openrouter"
          | "novai"
          | "unconfigured",
      };

      try {
        const slotImages = getSlotImages(slot);
        const imageDataUrls =
          slotImages.length > 0
            ? await Promise.all(slotImages.map((img) => resolveImageAsDataUrl(img.dataUrl)))
            : [];

        const reqHeaders: Record<string, string> = {
          "Content-Type": "application/json",
          "x-user-email": user.email,
        };
        if (isNovai && novaiApiKey) {
          reqHeaders["x-novai-api-key"] = novaiApiKey;
        }

        const res = await fetch("/api/videos", {
          method: "POST",
          headers: reqHeaders,
          signal: ctrl.signal,
          body: JSON.stringify({
            provider: isNovai ? "novai" : "meta",
            imageDataUrl: imageDataUrls[0],
            imageDataUrls,
            prompt: snapshotMeta.prompt,
            duration: snapshotMeta.duration,
            resolution: "720p",
            aspectRatio: slot.aspectRatio,
            ratio: slot.aspectRatio,
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          id?: string;
          status?: string;
          provider?: "meta" | "openrouter" | "novai";
          error?: string;
          code?: string;
        };

        if (!res.ok || !data.id) {
          const message = data.error || `Gagal memulakan penjanaan video (HTTP ${res.status}).`;
          if (data.code === "AUTH_REQUIRED") {
            setLoginReason(message);
            setLoginModalOpen(true);
          } else if (data.code === "MISSING_NOVAI_KEY") {
            setApiSettingsOpen(true);
          }
          clearSlotTimers(slotId);
          setSlots((prev) =>
            prev.map((s) =>
              s.id === slotId
                ? {
                    ...s,
                    status: "failed",
                    errorMessage: message,
                    errorCode: data.code || "UPSTREAM_ERROR",
                  }
                : s
            )
          );
          appendHistory({
            slotNumber: snapshotMeta.slotNumber,
            imageName: snapshotMeta.imageName,
            thumbnailUrl: snapshotMeta.thumbnailUrl,
            prompt: snapshotMeta.prompt,
            duration: snapshotMeta.duration,
            resolution: "720p",
            aspectRatio: snapshotMeta.aspectRatio,
            status: "failed",
            videoUrl: null,
            errorMessage: message,
            provider: snapshotMeta.provider,
            modelLabel: snapshotMeta.modelLabel,
          });
          return;
        }

        if (isNovai) {
          deductCredit("novai", 1);
        }

        const nextStatus = parseApiStatus(data.status);
        const resolvedProvider = data.provider ?? snapshotMeta.provider;
        setSlots((prev) =>
          prev.map((s) =>
            s.id === slotId
              ? {
                  ...s,
                  jobId: data.id!,
                  status: nextStatus === "queued" ? "processing" : nextStatus,
                }
              : s
          )
        );

        const nextTimer = window.setTimeout(() => {
          void pollSlotStatus(slotId, data.id!, { ...snapshotMeta, provider: resolvedProvider });
        }, POLL_INTERVAL_MS);
        pollTimersRef.current.set(slotId, nextTimer);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        const message = err instanceof Error ? err.message : "Ralat rangkaian semasa menghantar permintaan.";
        clearSlotTimers(slotId);
        setSlots((prev) =>
          prev.map((s) =>
            s.id === slotId
              ? { ...s, status: "failed", errorMessage: message, errorCode: "NETWORK_ERROR" }
              : s
          )
        );
      }
    },
    [
      appendHistory,
      clearSlotTimers,
      deductCredit,
      handleLaunchHub,
      novaiApiKey,
      pollSlotStatus,
      serverConfig?.museProvider,
      serverConfig?.novaiConfigured,
      showToast,
      user,
    ]
  );

  const handleCancelSlot = useCallback(
    (slotId: string) => {
      clearSlotTimers(slotId);
      setSlots((prev) =>
        prev.map((s) =>
          s.id === slotId
            ? {
                ...s,
                status: getSlotImages(s).length > 0 ? "ready" : "empty",
                jobId: null,
                errorMessage: null,
                errorCode: null,
                progress: null,
                startedAt: null,
                elapsedSec: 0,
              }
            : s
        )
      );
      showToast("Penjanaan slot dihentikan.", "info");
    },
    [clearSlotTimers, showToast]
  );

  const handleGenerateAll = useCallback(() => {
    if (!user) {
      setLoginReason("Sila log masuk dengan emel untuk menjana video.");
      setLoginModalOpen(true);
      return;
    }
    const readyIds = getReadySlotIds(slotsRef.current);
    if (readyIds.length === 0) {
      showToast("Isi prompt atau muat naik gambar pada slot API terlebih dahulu.", "info");
      return;
    }
    setActiveView("studio");
    void Promise.allSettled(readyIds.map((id) => generateSlot(id)));
  }, [generateSlot, showToast, user]);

  const handleApplyTemplate = useCallback(
    (slotNumber: number, prompt: string, duration: number) => {
      const targetId = `slot-${slotNumber}`;
      setSlots((prev) =>
        prev.map((slot) =>
          slot.id === targetId
            ? { ...slot, prompt, duration: clampDuration(duration) }
            : slot
        )
      );
      setActiveView("studio");
      showToast(`Templat prompt dihantar ke Slot ${String(slotNumber).padStart(2, "0")}.`, "info");
    },
    [showToast]
  );

  const readyCount = getReadySlotIds(slots).length;
  const novaiRemaining = getRemainingCredits(credits, "novai") ?? 10;
  const targetSlotNumber = samplePickerSlotId
    ? slots.find((s) => s.id === samplePickerSlotId)?.slotNumber ?? null
    : null;

  return (
    <div className="flex min-h-screen flex-col bg-[#0D0E11] text-[#F3F4F6]">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        readyCount={readyCount}
        activeCount={activeCount}
        historyCount={history.length}
        onGenerateAll={handleGenerateAll}
        user={user}
        novaiRemaining={novaiRemaining}
        novaiLimit={10}
        onOpenLogin={() => {
          setLoginReason(null);
          setLoginModalOpen(true);
        }}
        onLogout={handleLogout}
        onOpenCredits={() => setCreditsDrawerOpen(true)}
        onOpenApiSettings={() => setApiSettingsOpen(true)}
      />

      <main className="flex-1">
        {activeView === "studio" && (
          <section className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
            {/* Compact studio header + batch controls */}
            <div className="mb-4 flex flex-col gap-3 border-b border-white/[0.08] pb-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#F3F4F6] sm:text-3xl">
                  Studio Video AI Percuma &amp; Multi-Model
                </h1>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#9CA3AF]">
                  <span>NovAI Percuma (10/hari)</span>
                  <span aria-hidden="true">·</span>
                  <span>5 Platform Web (Flow, Dreamina, PixVerse, Leonardo, Firefly)</span>
                  <span aria-hidden="true">·</span>
                  <span>Meta Muse 2.0</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={batchInputRef}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  tabIndex={-1}
                  aria-hidden="true"
                  onChange={handleBatchUpload}
                  className="sr-only"
                />
                <button
                  type="button"
                  onClick={() => batchInputRef.current?.click()}
                  className="flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-white/[0.12] bg-[#15171C] px-3.5 py-2 text-xs font-medium text-[#F3F4F6] transition-colors hover:border-white/[0.24] hover:bg-[#1C1F26] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Muat Naik Banyak (Maks 4)</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleOpenSamplePicker(null)}
                  className="flex min-h-10 items-center gap-2 whitespace-nowrap rounded-lg border border-white/[0.12] bg-[#15171C] px-3.5 py-2 text-xs font-medium text-[#E5A93C] transition-colors hover:border-[#E5A93C]/60 hover:bg-[#1C1F26] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                >
                  <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Muat Contoh 9:16</span>
                </button>

                <div className="flex max-w-full items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#15171C] p-1">
                  <label htmlFor="sync-model" className="sr-only">
                    Model seragam
                  </label>
                  <select
                    id="sync-model"
                    value={syncModelId}
                    onChange={(e) => setSyncModelId(e.target.value as VideoModelId)}
                    className="max-w-[190px] truncate bg-transparent pl-2 pr-1 text-xs text-[#F3F4F6] focus:outline-none sm:max-w-[230px]"
                  >
                    {MODEL_GROUPS.map((group) => (
                      <optgroup key={group.category} label={group.label} className="bg-[#15171C]">
                        {group.models.map((m) => (
                          <option key={m.id} value={m.id} className="bg-[#15171C]">
                            {m.shortLabel}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleApplySyncModel}
                    className="shrink-0 whitespace-nowrap rounded-md bg-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-[#F3F4F6] transition-colors hover:bg-white/[0.14]"
                  >
                    Selaraskan Model
                  </button>
                </div>

                <div className="flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#15171C] p-1">
                  <label htmlFor="sync-duration" className="sr-only">
                    Durasi seragam
                  </label>
                  <select
                    id="sync-duration"
                    value={syncDuration}
                    onChange={(e) => setSyncDuration(Number(e.target.value))}
                    className="bg-transparent pl-2.5 pr-3 font-mono text-xs text-[#F3F4F6] focus:outline-none"
                  >
                    {Array.from(
                      { length: MAX_DURATION_SEC - MIN_DURATION_SEC + 1 },
                      (_, i) => MIN_DURATION_SEC + i
                    ).map((sec) => (
                      <option key={sec} value={sec} className="bg-[#15171C]">
                        {sec} saat
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleApplySyncDuration}
                    className="whitespace-nowrap rounded-md bg-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-[#F3F4F6] transition-colors hover:bg-white/[0.14]"
                  >
                    Selaraskan
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleResetAll}
                  aria-label="Tetapkan semula semua slot"
                  className="flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium text-[#9CA3AF] transition-colors hover:bg-white/[0.06] hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Honest setup banner only when Muse AI key is not yet configured */}
            {serverConfig && !serverConfig.museConfigured && !configDismissed && (
              <div
                role="status"
                className="mb-4 flex items-center justify-between gap-4 rounded-xl border border-[#E5A93C]/30 bg-[#1B1710] px-4 py-2.5"
              >
                <div className="flex items-start gap-3">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#E5A93C]" aria-hidden="true" />
                  <p className="text-xs leading-relaxed text-[#E5E7EB]">
                    Sambungan Muse Video 2.0 belum aktif. Untuk menjana video sebenar, tambah{" "}
                    <code className="font-mono text-[#E5A93C]">META_API_KEY</code> (Meta Model API) atau{" "}
                    <code className="font-mono text-[#E5A93C]">OPENROUTER_API_KEY</code> di panel{" "}
                    <strong className="font-semibold text-[#F3F4F6]">Settings &gt; Secrets</strong>. Anda
                    tetap boleh memuat naik 4 gambar, melaraskan durasi 8–15 saat, dan menyediakan prompt
                    sekarang.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfigDismissed(true)}
                  aria-label="Tutup peringatan tetapan"
                  className="shrink-0 rounded-md p-1 text-[#9CA3AF] transition-colors hover:bg-white/[0.08] hover:text-[#F3F4F6]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* 4-slot concurrent vertical video grid */}
            <div
              data-testid="slot-grid"
              className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4"
            >
              {slots.map((slot) => (
                <SlotCard
                  key={slot.id}
                  slot={slot}
                  hasPromptHelper={serverConfig?.hasPromptHelper ?? false}
                  onAddImages={handleAddImages}
                  onReplaceImage={handleReplaceImageAt}
                  onRemoveImageAt={handleRemoveImageAt}
                  onOpenSamplePicker={(id) => handleOpenSamplePicker(id)}
                  onPromptChange={handlePromptChange}
                  onDurationChange={handleDurationChange}
                  onModelChange={handleModelChange}
                  onAspectRatioChange={handleAspectRatioChange}
                  onEnhancePrompt={handleEnhancePrompt}
                  onGenerateSlot={generateSlot}
                  onLaunchHub={handleLaunchHub}
                  onCancelSlot={handleCancelSlot}
                />
              ))}
            </div>
          </section>
        )}

        {activeView === "history" && (
          <HistoryView
            entries={history}
            onClearHistory={() => {
              setHistory([]);
              showToast("Semua sejarah penjanaan telah dipadam.", "info");
            }}
            onGoToStudio={() => setActiveView("studio")}
          />
        )}

        {activeView === "guide" && <PromptGuideView onApplyTemplate={handleApplyTemplate} />}
      </main>

      <footer className="mt-auto border-t border-white/[0.06] py-5">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 text-xs text-[#6B7280] sm:px-6 lg:px-8">
          <span>Studio Video Muse · NovAI Percuma · 5 Platform Hub · Meta Muse 2.0</span>
          <span className="font-mono tabular-nums">720p · 9:16 · 8–15s · 4 Slot</span>
        </div>
      </footer>

      <LoginModal
        open={loginModalOpen}
        reason={loginReason}
        onClose={() => {
          setLoginModalOpen(false);
          setLoginReason(null);
        }}
        onLogin={handleLogin}
      />

      <CreditsDrawer
        open={creditsDrawerOpen}
        user={user}
        credits={credits}
        onClose={() => setCreditsDrawerOpen(false)}
        onResetDaily={handleResetDailyCredits}
        onOpenLogin={() => {
          setLoginReason(null);
          setLoginModalOpen(true);
        }}
        onOpenApiSettings={() => setApiSettingsOpen(true)}
      />

      <ApiSettingsModal
        open={apiSettingsOpen}
        serverNovaiConfigured={serverConfig?.novaiConfigured ?? false}
        serverMuseConfigured={serverConfig?.museConfigured ?? false}
        savedNovaiKey={novaiApiKey}
        onSaveNovaiKey={handleSaveNovaiKey}
        onClose={() => setApiSettingsOpen(false)}
      />

      <SamplePickerModal
        open={samplePickerOpen}
        targetSlotNumber={targetSlotNumber}
        onClose={() => {
          setSamplePickerOpen(false);
          setSamplePickerSlotId(null);
        }}
        onSelectSample={handleSelectSample}
        onLoadAllSamples={handleLoadAllSamples}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-lg border px-4 py-3 text-xs font-medium shadow-lg ${
            toast.type === "error"
              ? "border-[#EF4444]/40 bg-[#1F1212] text-[#FCA5A5]"
              : "border-white/[0.14] bg-[#1C1F26] text-[#F3F4F6]"
          }`}
        >
          <span>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Tutup notifikasi"
            className="shrink-0 text-[#9CA3AF] hover:text-[#F3F4F6]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
