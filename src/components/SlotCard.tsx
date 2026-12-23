import { useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ImagePlus,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from "lucide-react";
import type { VideoSlot } from "../types";
import {
  MAX_DURATION_SEC,
  MIN_DURATION_SEC,
  clampDuration,
  formatElapsed,
  getStatusLabel,
} from "../utils/validation";

interface SlotCardProps {
  slot: VideoSlot;
  hasPromptHelper: boolean;
  onUploadFile: (slotId: string, file: File) => void;
  onOpenSamplePicker: (slotId: string) => void;
  onRemoveImage: (slotId: string) => void;
  onPromptChange: (slotId: string, prompt: string) => void;
  onDurationChange: (slotId: string, duration: number) => void;
  onEnhancePrompt: (slotId: string) => void;
  onGenerateSlot: (slotId: string) => void;
  onCancelSlot: (slotId: string) => void;
}

export function SlotCard({
  slot,
  hasPromptHelper,
  onUploadFile,
  onOpenSamplePicker,
  onRemoveImage,
  onPromptChange,
  onDurationChange,
  onEnhancePrompt,
  onGenerateSlot,
  onCancelSlot,
}: SlotCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const isGenerating = slot.status === "queued" || slot.status === "processing";
  const isCompleted = slot.status === "completed" && Boolean(slot.videoUrl);
  const isFailed = slot.status === "failed";
  const hasImage = Boolean(slot.imageDataUrl);
  const canGenerate = hasImage && slot.prompt.trim().length >= 3 && !isGenerating;

  const slotLabel = `Slot ${String(slot.slotNumber).padStart(2, "0")}`;

  const statusColorClass = (() => {
    switch (slot.status) {
      case "completed":
        return "text-[#22C55E]";
      case "processing":
      case "queued":
        return "text-[#E5A93C]";
      case "failed":
        return "text-[#EF4444]";
      case "ready":
        return "text-[#F3F4F6]";
      default:
        return "text-[#9CA3AF]";
    }
  })();

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadFile(slot.id, file);
    }
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isGenerating) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onUploadFile(slot.id, file);
    }
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isGenerating) setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const triggerFileInput = () => {
    if (!isGenerating) {
      inputRef.current?.click();
    }
  };

  return (
    <article
      data-testid={`video-slot-${slot.slotNumber}`}
      data-status={slot.status}
      className="flex flex-col rounded-xl border border-white/[0.08] bg-[#15171C] p-4 transition-colors hover:border-white/[0.14]"
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleFileChange}
        className="sr-only"
      />

      {/* Slot header: clean unboxed metadata */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <h2 className="font-mono font-semibold text-[#F3F4F6] tabular-nums">{slotLabel}</h2>
          <span aria-hidden="true" className="text-[#6B7280]">
            ·
          </span>
          <span className={`font-medium ${statusColorClass}`}>{getStatusLabel(slot.status)}</span>
        </div>
        <span className="font-mono text-xs text-[#9CA3AF] tabular-nums">
          {slot.duration}s · 9:16
        </span>
      </div>

      {/* True 9:16 vertical media frame */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`relative mx-auto mb-3 aspect-[9/16] max-h-[380px] w-full overflow-hidden rounded-lg bg-[#0D0E11] xl:max-h-[410px] ${
          isDragging
            ? "ring-2 ring-[#E5A93C]"
            : hasImage || isCompleted
              ? "border border-white/[0.08]"
              : "border border-dashed border-white/[0.16]"
        }`}
      >
        {isCompleted && slot.videoUrl ? (
          <video
            src={slot.videoUrl}
            poster={slot.imageDataUrl ?? undefined}
            controls
            playsInline
            loop
            className="h-full w-full object-cover"
            aria-label={`Hasil video ${slotLabel}`}
          />
        ) : hasImage && slot.imageDataUrl ? (
          <>
            <img
              src={slot.imageDataUrl}
              alt={slot.imageName || `Gambar permulaan ${slotLabel}`}
              referrerPolicy="no-referrer"
              className={`h-full w-full object-cover transition-opacity duration-200 ${
                isGenerating ? "opacity-45" : "opacity-100"
              }`}
            />

            {/* Generating scrim overlay */}
            {isGenerating && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 px-4 text-center">
                <Loader2 className="mb-3 h-7 w-7 animate-spin text-[#E5A93C]" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#F3F4F6]">
                  {slot.status === "queued" ? "Dalam giliran..." : "Menjana video 720p..."}
                </p>
                <p className="mt-1 font-mono text-xs text-[#E5A93C] tabular-nums">
                  {formatElapsed(slot.elapsedSec)}
                  {typeof slot.progress === "number" ? ` · ${Math.round(slot.progress)}%` : ""}
                </p>
                <p className="mt-2 text-xs text-[#D1D5DB]">Muse Video 2.0 sedang menganimasikan bingkai</p>
              </div>
            )}

            {/* Hover actions when idle */}
            {!isGenerating && (
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 pt-10">
                <span className="truncate text-xs text-[#E5E7EB]" title={slot.imageName ?? undefined}>
                  {slot.imageName || "Gambar dimuat naik"}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={triggerFileInput}
                    aria-label={`Tukar gambar ${slotLabel}`}
                    className="flex h-8 w-8 items-center justify-center rounded-md bg-black/70 text-[#F3F4F6] transition-colors hover:bg-[#E5A93C] hover:text-[#0D0E11] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveImage(slot.id)}
                    aria-label={`Padam gambar ${slotLabel}`}
                    className="flex h-8 w-8 items-center justify-center rounded-md bg-black/70 text-[#F3F4F6] transition-colors hover:bg-[#EF4444] hover:text-white focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Error state overlay */}
            {isFailed && slot.errorMessage && (
              <div
                role="alert"
                className="absolute inset-x-3 top-3 rounded-lg border border-[#EF4444]/40 bg-[#1A0E0E]/92 p-3 text-left"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#EF4444]" aria-hidden="true" />
                  <p className="text-xs leading-relaxed text-[#FCA5A5]">{slot.errorMessage}</p>
                </div>
              </div>
            )}

            {/* Completed checkmark indicator when video URL wasn't inline */}
            {slot.status === "completed" && !slot.videoUrl && (
              <div className="absolute inset-x-3 top-3 flex items-center gap-2 rounded-lg bg-black/75 p-2.5 text-xs text-[#22C55E]">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Selesai dijana</span>
              </div>
            )}
          </>
        ) : (
          /* Empty upload dropzone */
          <div className="flex h-full w-full flex-col items-center justify-center px-5 text-center">
            <Upload className="mb-3 h-7 w-7 text-[#9CA3AF]" aria-hidden="true" />
            <p className="text-sm font-medium text-[#F3F4F6]">Seret gambar ke sini</p>
            <p className="mt-1 text-xs text-[#9CA3AF]">JPG, PNG atau WEBP · Maks 8 MB</p>
            <div className="mt-5 flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={triggerFileInput}
                aria-label={`Muat naik gambar ke ${slotLabel}`}
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#F3F4F6] transition-colors hover:bg-white/[0.09] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>Muat naik gambar</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenSamplePicker(slot.id)}
                aria-label={`Pilih gambar contoh untuk ${slotLabel}`}
                className="min-h-10 w-full rounded-lg px-3 py-2 text-xs font-medium text-[#E5A93C] transition-colors hover:bg-[#E5A93C]/10 focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
              >
                Pilih contoh 9:16
              </button>
            </div>
            {isFailed && slot.errorMessage && (
              <p role="alert" className="mt-3 text-xs text-[#FCA5A5]">
                {slot.errorMessage}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Prompt input + enhancer */}
      <div className="mb-3">
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor={`prompt-${slot.id}`} className="text-xs font-medium text-[#D1D5DB]">
            Prompt pergerakan
          </label>
          {hasImage && (
            <button
              type="button"
              onClick={() => onEnhancePrompt(slot.id)}
              disabled={slot.enhancingPrompt || isGenerating || !hasPromptHelper}
              title={
                hasPromptHelper
                  ? "Cadangkan prompt berdasarkan gambar ini"
                  : "Memerlukan GEMINI_API_KEY di pelayan"
              }
              aria-label={`Cadang prompt untuk ${slotLabel}`}
              className="flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[#E5A93C] transition-colors hover:text-[#F0B954] disabled:cursor-not-allowed disabled:text-[#6B7280] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
            >
              {slot.enhancingPrompt ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{slot.enhancingPrompt ? "Menulis..." : "Cadang"}</span>
            </button>
          )}
        </div>
        <textarea
          id={`prompt-${slot.id}`}
          rows={3}
          maxLength={4000}
          disabled={isGenerating}
          value={slot.prompt}
          onChange={(e) => onPromptChange(slot.id, e.target.value)}
          placeholder="Terangkan pergerakan kamera, aksi subjek dan bunyi ambien..."
          className="w-full resize-none rounded-lg border border-white/[0.1] bg-[#0D0E11] px-3 py-2 text-xs leading-relaxed text-[#F3F4F6] placeholder:text-[#6B7280] focus:border-[#E5A93C] focus:outline-none disabled:opacity-60"
        />
      </div>

      {/* Duration control: 8–15 seconds */}
      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between text-xs">
          <label htmlFor={`duration-${slot.id}`} className="font-medium text-[#D1D5DB]">
            Durasi
          </label>
          <span className="font-mono font-medium text-[#F3F4F6] tabular-nums">{slot.duration} saat</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isGenerating || slot.duration <= MIN_DURATION_SEC}
            onClick={() => onDurationChange(slot.id, clampDuration(slot.duration - 1))}
            aria-label={`Kurangkan durasi ${slotLabel}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-[#0D0E11] text-[#D1D5DB] transition-colors hover:border-white/[0.2] hover:text-[#F3F4F6] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <input
            id={`duration-${slot.id}`}
            type="range"
            min={MIN_DURATION_SEC}
            max={MAX_DURATION_SEC}
            step={1}
            disabled={isGenerating}
            value={slot.duration}
            onChange={(e) => onDurationChange(slot.id, clampDuration(Number(e.target.value)))}
            className="duration-slider w-full"
          />
          <button
            type="button"
            disabled={isGenerating || slot.duration >= MAX_DURATION_SEC}
            onClick={() => onDurationChange(slot.id, clampDuration(slot.duration + 1))}
            aria-label={`Tambahkan durasi ${slotLabel}`}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-white/[0.1] bg-[#0D0E11] text-[#D1D5DB] transition-colors hover:border-white/[0.2] hover:text-[#F3F4F6] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="mt-1 flex justify-between font-mono text-[11px] text-[#6B7280] tabular-nums">
          <span>8s</span>
          <span>15s</span>
        </div>
      </div>

      {/* Primary slot action */}
      <div className="mt-auto">
        {isGenerating ? (
          <button
            type="button"
            onClick={() => onCancelSlot(slot.id)}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.04] px-4 py-2 text-xs font-semibold text-[#F3F4F6] transition-colors hover:border-[#EF4444]/60 hover:text-[#FCA5A5] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            <Square className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Henti {slotLabel}</span>
          </button>
        ) : isCompleted && slot.videoUrl ? (
          <div className="flex items-center gap-2">
            <a
              href={slot.videoUrl}
              download={`muse-${slot.id}-${slot.duration}s.mp4`}
              className="flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-3 py-2 text-xs font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Muat turun MP4</span>
            </a>
            <button
              type="button"
              onClick={() => onGenerateSlot(slot.id)}
              aria-label={`Jana semula ${slotLabel}`}
              className="flex min-h-10 items-center justify-center rounded-lg border border-white/[0.14] px-3 py-2 text-xs font-medium text-[#F3F4F6] transition-colors hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onGenerateSlot(slot.id)}
            disabled={!canGenerate}
            className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#6B7280] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            {isFailed ? (
              <>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cuba semula {slotLabel}</span>
              </>
            ) : (
              <span>Jana {slotLabel}</span>
            )}
          </button>
        )}
      </div>
    </article>
  );
}
