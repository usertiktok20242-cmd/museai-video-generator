import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, DragEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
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
  X,
} from "lucide-react";
import type { AspectRatio, VideoModelId, VideoSlot } from "../types";
import { ASPECT_RATIOS, MODEL_GROUPS, getVideoModel } from "../utils/models";
import {
  MAX_DURATION_SEC,
  MAX_IMAGES_PER_SLOT,
  MIN_DURATION_SEC,
  clampDuration,
  formatElapsed,
  getSlotImages,
  getStatusLabel,
} from "../utils/validation";

interface SlotCardProps {
  slot: VideoSlot;
  hasPromptHelper: boolean;
  /** Add one or more images to the slot (total capped at 3). */
  onAddImages: (slotId: string, files: File[]) => void;
  /** Replace the image at the given index with a new file. */
  onReplaceImage: (slotId: string, imageIndex: number, file: File) => void;
  /** Remove the image at the given index. */
  onRemoveImageAt: (slotId: string, imageIndex: number) => void;
  onOpenSamplePicker: (slotId: string) => void;
  onPromptChange: (slotId: string, prompt: string) => void;
  onDurationChange: (slotId: string, duration: number) => void;
  onModelChange: (slotId: string, modelId: VideoModelId) => void;
  onAspectRatioChange: (slotId: string, ratio: AspectRatio) => void;
  onEnhancePrompt: (slotId: string) => void;
  onGenerateSlot: (slotId: string) => void;
  onLaunchHub: (slotId: string) => void;
  onCancelSlot: (slotId: string) => void;
}

export function SlotCard({
  slot,
  hasPromptHelper,
  onAddImages,
  onReplaceImage,
  onRemoveImageAt,
  onOpenSamplePicker,
  onPromptChange,
  onDurationChange,
  onModelChange,
  onAspectRatioChange,
  onEnhancePrompt,
  onGenerateSlot,
  onLaunchHub,
  onCancelSlot,
}: SlotCardProps) {
  const addInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);
  const replaceIndexRef = useRef<number>(0);
  const [isDragging, setIsDragging] = useState(false);
  const [previewIndex, setPreviewIndex] = useState(0);

  const images = getSlotImages(slot);
  const imageCount = images.length;

  useEffect(() => {
    if (previewIndex > imageCount - 1) setPreviewIndex(Math.max(0, imageCount - 1));
  }, [imageCount, previewIndex]);

  const safePreviewIndex = Math.min(previewIndex, Math.max(0, imageCount - 1));
  const previewImage = images[safePreviewIndex] ?? null;

  const isGenerating = slot.status === "queued" || slot.status === "processing";
  const isCompleted = slot.status === "completed" && Boolean(slot.videoUrl);
  const isFailed = slot.status === "failed";
  const hasImage = imageCount > 0;
  const canAddMore = imageCount < MAX_IMAGES_PER_SLOT && !isGenerating;
  const activeModel = getVideoModel(slot.modelId);
  const generatingCopy =
    activeModel.apiProvider === "novai"
      ? "NovAI CogVideoX-Flash sedang menjana video daripada prompt teks..."
      : `Muse Video 2.0 sedang menganimasikan ${imageCount > 1 ? `${imageCount} gambar rujukan` : "gambar rujukan"}`;
  const isHubModel = activeModel.mode === "hub";
  const hasPrompt = slot.prompt.trim().length >= 3;
  const canGenerate = (!activeModel.requiresImage || hasImage) && hasPrompt && !isGenerating;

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

  const handleAddChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length > 0) onAddImages(slot.id, files);
  };

  const handleReplaceChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) onReplaceImage(slot.id, replaceIndexRef.current, file);
  };

  const handleDownloadSlotImages = () => {
    images.forEach((img, idx) => {
      const a = document.createElement("a");
      a.href = img.dataUrl;
      const safeName = img.name ? img.name.replace(/[^a-zA-Z0-9._-]/g, "_") : `slot-${slot.slotNumber}-img-${idx + 1}.jpg`;
      a.download = safeName;
      document.body.appendChild(a);
      a.click();
      a.remove();
    });
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    if (isGenerating) return;
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length > 0) onAddImages(slot.id, files);
  };

  const handleDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    if (!isGenerating) setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const triggerAddInput = () => {
    if (canAddMore) addInputRef.current?.click();
  };

  const triggerReplaceInput = (index: number) => {
    if (isGenerating) return;
    replaceIndexRef.current = index;
    replaceInputRef.current?.click();
  };

  return (
    <article
      data-testid={`video-slot-${slot.slotNumber}`}
      data-status={slot.status}
      className="flex flex-col rounded-xl border border-white/[0.08] bg-[#15171C] p-4 transition-colors hover:border-white/[0.14]"
    >
      <input
        ref={addInputRef}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleAddChange}
        className="sr-only"
        data-testid={`slot-add-input-${slot.slotNumber}`}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        tabIndex={-1}
        aria-hidden="true"
        onChange={handleReplaceChange}
        className="sr-only"
        data-testid={`slot-replace-input-${slot.slotNumber}`}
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
        <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
          {hasImage && (
            <span
              data-testid={`slot-image-count-${slot.slotNumber}`}
              className="rounded-full border border-[#E5A93C]/40 bg-[#E5A93C]/10 px-2 py-0.5 text-[11px] font-medium text-[#E5A93C]"
            >
              {imageCount}/{MAX_IMAGES_PER_SLOT} gambar
            </span>
          )}
          <span className="text-[#9CA3AF]">
            {slot.duration}s · 9:16
          </span>
        </div>
      </div>

      {/* True 9:16 vertical media frame */}
      <div
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        className={`relative mx-auto mb-2 aspect-[9/16] max-h-[380px] w-full overflow-hidden rounded-lg bg-[#0D0E11] xl:max-h-[410px] ${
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
        ) : hasImage && previewImage ? (
          <>
            <img
              src={previewImage.dataUrl}
              alt={previewImage.name || `Gambar ${safePreviewIndex + 1} ${slotLabel}`}
              referrerPolicy="no-referrer"
              className={`h-full w-full object-cover transition-opacity duration-200 ${
                isGenerating ? "opacity-45" : "opacity-100"
              }`}
            />

            {/* Reference index badge */}
            {imageCount > 1 && !isGenerating && (
              <span className="absolute left-3 top-3 rounded-md bg-black/70 px-2 py-1 font-mono text-[11px] font-medium text-[#F3F4F6]">
                @Image{safePreviewIndex + 1}
              </span>
            )}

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
                <p className="mt-2 text-xs text-[#D1D5DB]">{generatingCopy}</p>
                <button
                  type="button"
                  onClick={() => onCancelSlot(slot.id)}
                  aria-label={`Batal penjanaan ${slotLabel}`}
                  className="mt-4 flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-black/60 px-4 py-1.5 text-xs font-semibold text-[#F3F4F6] transition-colors hover:border-[#EF4444]/70 hover:text-[#FCA5A5] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                >
                  <Square className="h-3 w-3" aria-hidden="true" />
                  <span>Batal</span>
                </button>
              </div>
            )}

            {/* Actions when idle */}
            {!isGenerating && (
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-3 pt-10">
                <span className="truncate text-xs text-[#E5E7EB]" title={previewImage.name}>
                  {previewImage.name || "Gambar dimuat naik"}
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => triggerReplaceInput(safePreviewIndex)}
                    aria-label={`Tukar gambar ${safePreviewIndex + 1} ${slotLabel}`}
                    title="Tukar gambar ini"
                    className="flex h-9 w-9 items-center justify-center rounded-md bg-black/70 text-[#F3F4F6] transition-colors hover:bg-[#E5A93C] hover:text-[#0D0E11] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveImageAt(slot.id, safePreviewIndex)}
                    aria-label={`Padam gambar ${safePreviewIndex + 1} ${slotLabel}`}
                    title="Padam gambar ini"
                    className="flex h-9 w-9 items-center justify-center rounded-md bg-black/70 text-[#F3F4F6] transition-colors hover:bg-[#EF4444] hover:text-white focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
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
        ) : isGenerating ? (
          <div className="flex h-full w-full flex-col items-center justify-center bg-black/55 px-4 text-center">
            <Loader2 className="mb-3 h-7 w-7 animate-spin text-[#E5A93C]" aria-hidden="true" />
            <p className="text-sm font-semibold text-[#F3F4F6]">
              {slot.status === "queued" ? "Dalam giliran..." : "Menjana video 720p..."}
            </p>
            <p className="mt-1 font-mono text-xs text-[#E5A93C] tabular-nums">
              {formatElapsed(slot.elapsedSec)}
              {typeof slot.progress === "number" ? ` · ${Math.round(slot.progress)}%` : ""}
            </p>
            <p className="mt-2 text-xs text-[#D1D5DB]">{generatingCopy}</p>
            <button
              type="button"
              onClick={() => onCancelSlot(slot.id)}
              aria-label={`Batal penjanaan ${slotLabel}`}
              className="mt-4 flex min-h-9 items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-black/60 px-4 py-1.5 text-xs font-semibold text-[#F3F4F6] transition-colors hover:border-[#EF4444]/70 hover:text-[#FCA5A5] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
            >
              <Square className="h-3 w-3" aria-hidden="true" />
              <span>Batal</span>
            </button>
          </div>
        ) : (
          /* Empty upload dropzone */
          <div className="flex h-full w-full flex-col items-center justify-center px-5 text-center">
            <Upload className="mb-3 h-7 w-7 text-[#9CA3AF]" aria-hidden="true" />
            <p className="text-sm font-medium text-[#F3F4F6]">Seret gambar ke sini</p>
            <p className="mt-1 text-xs text-[#9CA3AF]">Sehingga 3 gambar · JPG, PNG atau WEBP · Maks 8 MB setiap satu</p>
            <div className="mt-5 flex w-full flex-col gap-2">
              <button
                type="button"
                onClick={triggerAddInput}
                aria-label={`Muat naik gambar ke ${slotLabel}`}
                className="flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/[0.14] bg-white/[0.04] px-3 py-2 text-xs font-medium text-[#F3F4F6] transition-colors hover:bg-white/[0.09] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
              >
                <ImagePlus className="h-4 w-4" aria-hidden="true" />
                <span>Muat naik gambar (maks 3)</span>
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

      {/* Thumbnail strip: up to 3 images per slot */}
      {hasImage && (
        <div className="mb-3" data-testid={`slot-thumbs-${slot.slotNumber}`}>
          <div className="grid grid-cols-3 gap-2">
            {images.map((img, index) => {
              const selected = index === safePreviewIndex && !isCompleted;
              return (
                <div key={img.id} className="relative">
                  <button
                    type="button"
                    onClick={() => setPreviewIndex(index)}
                    aria-label={`Lihat gambar ${index + 1} ${slotLabel}`}
                    aria-pressed={selected}
                    className={`relative block aspect-square w-full overflow-hidden rounded-md bg-[#0D0E11] transition ${
                      selected ? "ring-2 ring-[#E5A93C]" : "ring-1 ring-white/[0.1] hover:ring-white/[0.25]"
                    }`}
                  >
                    <img
                      src={img.dataUrl}
                      alt={img.name || `Gambar ${index + 1}`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <span className="absolute bottom-1 left-1 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-[#F3F4F6]">
                      {index + 1}
                    </span>
                  </button>
                  {!isGenerating && (
                    <button
                      type="button"
                      onClick={() => onRemoveImageAt(slot.id, index)}
                      aria-label={`Buang gambar ${index + 1} ${slotLabel}`}
                      className="absolute -right-1.5 -top-1.5 flex h-6 w-6 items-center justify-center rounded-full border border-white/[0.16] bg-[#1C1F26] text-[#F3F4F6] shadow hover:bg-[#EF4444] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  )}
                </div>
              );
            })}
            {imageCount < MAX_IMAGES_PER_SLOT &&
              Array.from({ length: MAX_IMAGES_PER_SLOT - imageCount }).map((_, i) => (
                <button
                  key={`add-${i}`}
                  type="button"
                  onClick={triggerAddInput}
                  disabled={isGenerating}
                  aria-label={`Tambah gambar ke ${slotLabel}`}
                  className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md border border-dashed border-white/[0.18] bg-[#0D0E11] text-[#9CA3AF] transition-colors hover:border-[#E5A93C]/70 hover:text-[#E5A93C] disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span className="text-[10px] font-medium">Tambah</span>
                </button>
              ))}
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-[#9CA3AF]">
            <span>
              {imageCount}/{MAX_IMAGES_PER_SLOT} gambar dalam slot ini
            </span>
            {canAddMore ? (
              <button
                type="button"
                onClick={() => onOpenSamplePicker(slot.id)}
                className="font-medium text-[#E5A93C] hover:text-[#F0B954] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
              >
                + Contoh
              </button>
            ) : (
              <span className="text-[#6B7280]">Slot penuh</span>
            )}
          </div>
        </div>
      )}

            {/* Model / Platform selector */}
      <div className="mb-3">
        <div className="mb-1 flex items-center justify-between gap-2">
          <label htmlFor={`model-${slot.id}`} className="text-xs font-medium text-[#D1D5DB]">
            Model / Platform
          </label>
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
              activeModel.category === "api-free"
                ? "bg-[#22C55E]/15 text-[#86EFAC]"
                : activeModel.category === "hub-free"
                  ? "bg-[#E5A93C]/15 text-[#FDE68A]"
                  : "bg-white/[0.08] text-[#D1D5DB]"
            }`}
          >
            {activeModel.quotaBadge}
          </span>
        </div>
        <select
          id={`model-${slot.id}`}
          disabled={isGenerating}
          value={slot.modelId}
          onChange={(e) => onModelChange(slot.id, e.target.value as VideoModelId)}
          className="w-full rounded-lg border border-white/[0.12] bg-[#0D0E11] px-2.5 py-2 text-xs text-[#F3F4F6] focus:border-[#E5A93C] focus:outline-none disabled:opacity-60"
        >
          {MODEL_GROUPS.map((group) => (
            <optgroup key={group.category} label={group.label} className="bg-[#15171C] text-[#F3F4F6]">
              {group.models.map((m) => (
                <option key={m.id} value={m.id} className="bg-[#15171C] text-[#F3F4F6]">
                  {m.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <p className="mt-1 text-[11px] leading-snug text-[#9CA3AF]">{activeModel.description}</p>
      </div>

      {/* Aspect ratio selector */}
      <div className="mb-3 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-[#D1D5DB]">Nisbah</span>
        <div className="flex items-center gap-1" role="group" aria-label={`Nisbah ${slotLabel}`}>
          {ASPECT_RATIOS.map((r) => {
            const selected = slot.aspectRatio === r;
            return (
              <button
                key={r}
                type="button"
                disabled={isGenerating}
                onClick={() => onAspectRatioChange(slot.id, r)}
                className={`rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors ${
                  selected
                    ? "bg-[#E5A93C] text-[#0D0E11]"
                    : "border border-white/[0.1] bg-[#0D0E11] text-[#9CA3AF] hover:text-[#F3F4F6]"
                }`}
              >
                {r}
              </button>
            );
          })}
        </div>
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
            <span>Batal {slotLabel}</span>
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
        ) : isHubModel ? (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => onLaunchHub(slot.id)}
              disabled={!hasPrompt}
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-[#E5A93C] px-3 py-2 text-xs font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954] disabled:cursor-not-allowed disabled:bg-white/[0.06] disabled:text-[#6B7280] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
            >
              <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">Salin Prompt &amp; Buka {activeModel.platformName}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </button>
            {hasImage && (
              <button
                type="button"
                onClick={handleDownloadSlotImages}
                className="flex min-h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#0D0E11] px-3 py-1.5 text-[11px] font-medium text-[#D1D5DB] transition-colors hover:border-white/[0.24] hover:text-[#F3F4F6]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Muat Turun Gambar ({imageCount})</span>
              </button>
            )}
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
              <span>
                {activeModel.apiProvider === "novai"
                  ? `Jana Percuma (${slotLabel})`
                  : `Jana ${slotLabel}`}
              </span>
            )}
          </button>
        )}
      </div>
    </article>
  );
}
