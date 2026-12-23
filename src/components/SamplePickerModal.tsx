import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { SAMPLE_PHOTOS } from "../data/samples";
import type { SamplePhoto } from "../types";

interface SamplePickerModalProps {
  open: boolean;
  targetSlotNumber: number | null;
  onClose: () => void;
  onSelectSample: (sample: SamplePhoto) => void;
  onLoadAllSamples: () => void;
}

export function SamplePickerModal({
  open,
  targetSlotNumber,
  onClose,
  onSelectSample,
  onLoadAllSamples,
}: SamplePickerModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  if (!open) return null;

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby="sample-picker-title"
      className="m-auto w-[calc(100%-2rem)] max-w-4xl rounded-xl border border-white/[0.12] bg-[#15171C] p-0 text-[#F3F4F6] backdrop:bg-black/75"
    >
      <div className="flex items-center justify-between border-b border-white/[0.08] px-6 py-4">
        <div>
          <h2 id="sample-picker-title" className="text-lg font-semibold text-[#F3F4F6]">
            Pilih gambar contoh 9:16
          </h2>
          <p className="mt-0.5 text-xs text-[#9CA3AF]">
            {targetSlotNumber
              ? `Dimuatkan terus ke Slot ${String(targetSlotNumber).padStart(2, "0")} lengkap dengan cadangan prompt.`
              : "Pilih satu gambar atau isi kesemua 4 slot serentak."}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup tetingkap contoh"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#9CA3AF] transition-colors hover:bg-white/[0.08] hover:text-[#F3F4F6] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {SAMPLE_PHOTOS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onSelectSample(sample)}
              className="group flex flex-col overflow-hidden rounded-lg border border-white/[0.08] bg-[#0D0E11] text-left transition-colors hover:border-[#E5A93C] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
            >
              <div className="aspect-[9/16] w-full overflow-hidden bg-[#1C1F26]">
                <img
                  src={sample.src}
                  alt={sample.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-3">
                <p className="truncate text-sm font-medium text-[#F3F4F6]">{sample.title}</p>
                <p className="mt-0.5 text-xs text-[#9CA3AF]">
                  {sample.category} · <span className="font-mono tabular-nums">{sample.suggestedDuration}s</span>
                </p>
              </div>
            </button>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-white/[0.08] pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-10 rounded-lg border border-white/[0.12] px-4 py-2 text-sm font-medium text-[#D1D5DB] transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onLoadAllSamples}
            className="min-h-10 rounded-lg bg-[#E5A93C] px-4 py-2 text-sm font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
          >
            Isi semua 4 slot
          </button>
        </div>
      </div>
    </dialog>
  );
}
