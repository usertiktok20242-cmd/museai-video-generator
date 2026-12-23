import { useState } from "react";
import { AlertCircle, CheckCircle2, Download, Film, Trash2 } from "lucide-react";
import type { HistoryEntry } from "../types";

interface HistoryViewProps {
  entries: HistoryEntry[];
  onClearHistory: () => void;
  onGoToStudio: () => void;
}

type HistoryFilter = "all" | "completed" | "failed";

function formatTimestamp(ts: number): string {
  try {
    return new Intl.DateTimeFormat("ms-MY", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toLocaleString();
  }
}

export function HistoryView({ entries, onClearHistory, onGoToStudio }: HistoryViewProps) {
  const [filter, setFilter] = useState<HistoryFilter>("all");

  const filtered = entries.filter((entry) => {
    if (filter === "all") return true;
    return entry.status === filter;
  });

  const completedCount = entries.filter((e) => e.status === "completed").length;
  const failedCount = entries.filter((e) => e.status === "failed").length;

  return (
    <section aria-labelledby="history-heading" className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-white/[0.08] pb-5">
        <div>
          <h1 id="history-heading" className="text-2xl font-bold tracking-tight text-[#F3F4F6] sm:text-3xl">
            Sejarah penjanaan
          </h1>
          <p className="mt-1 text-sm text-[#9CA3AF]">
            Rekod cubaan dan hasil video menegak 9:16 yang disimpan secara tempatan pada pelayar ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Interactive segmented filter tabs */}
          <div role="tablist" aria-label="Tapis sejarah" className="flex items-center gap-1 rounded-lg bg-[#15171C] p-1">
            <button
              type="button"
              role="tab"
              aria-selected={filter === "all"}
              onClick={() => setFilter("all")}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === "all"
                  ? "bg-white/[0.12] text-[#F3F4F6]"
                  : "text-[#9CA3AF] hover:text-[#F3F4F6]"
              }`}
            >
              Semua ({entries.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === "completed"}
              onClick={() => setFilter("completed")}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === "completed"
                  ? "bg-white/[0.12] text-[#F3F4F6]"
                  : "text-[#9CA3AF] hover:text-[#F3F4F6]"
              }`}
            >
              Selesai ({completedCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === "failed"}
              onClick={() => setFilter("failed")}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                filter === "failed"
                  ? "bg-white/[0.12] text-[#F3F4F6]"
                  : "text-[#9CA3AF] hover:text-[#F3F4F6]"
              }`}
            >
              Ralat ({failedCount})
            </button>
          </div>

          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:border-[#EF4444]/60 hover:text-[#FCA5A5]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Padam semua</span>
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.14] bg-[#15171C]/60 px-6 py-20 text-center">
          <Film className="mb-3 h-8 w-8 text-[#6B7280]" aria-hidden="true" />
          <h2 className="text-base font-semibold text-[#F3F4F6]">
            {entries.length === 0 ? "Belum ada sejarah penjanaan" : "Tiada rekod bagi tapisan ini"}
          </h2>
          <p className="mt-1 max-w-md text-sm text-[#9CA3AF]">
            {entries.length === 0
              ? "Muat naik sehingga 4 gambar di Studio dan mula menjana video 720p (9:16) menggunakan Muse Video 2.0."
              : "Cuba tukar tapisan status untuk melihat rekod lain."}
          </p>
          {entries.length === 0 && (
            <button
              type="button"
              onClick={onGoToStudio}
              className="mt-5 min-h-10 rounded-lg bg-[#E5A93C] px-5 py-2 text-sm font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954]"
            >
              Buka Studio
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-white/[0.08] rounded-xl border border-white/[0.08] bg-[#15171C]">
          {filtered.map((entry) => (
            <div
              key={entry.id}
              className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
            >
              <div className="flex min-w-0 items-start gap-4">
                <div className="aspect-[9/16] w-16 shrink-0 overflow-hidden rounded-md border border-white/[0.08] bg-[#0D0E11]">
                  {entry.thumbnailUrl ? (
                    <img
                      src={entry.thumbnailUrl}
                      alt={entry.imageName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#6B7280]">
                      <Film className="h-5 w-5" aria-hidden="true" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    <span className="font-mono font-semibold text-[#F3F4F6] tabular-nums">
                      Slot {String(entry.slotNumber).padStart(2, "0")}
                    </span>
                    <span aria-hidden="true" className="text-[#6B7280]">
                      ·
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium ${
                        entry.status === "completed" ? "text-[#22C55E]" : "text-[#EF4444]"
                      }`}
                    >
                      {entry.status === "completed" ? (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {entry.status === "completed" ? "Selesai" : "Ralat"}
                    </span>
                    <span aria-hidden="true" className="text-[#6B7280]">
                      ·
                    </span>
                    <span className="font-mono text-[#9CA3AF] tabular-nums">
                      {entry.resolution} · {entry.aspectRatio} · {entry.duration}s
                    </span>
                    <span aria-hidden="true" className="text-[#6B7280]">
                      ·
                    </span>
                    <span className="text-[#9CA3AF]">{formatTimestamp(entry.createdAt)}</span>
                  </div>
                  <p className="mt-1.5 text-sm font-medium text-[#F3F4F6]">{entry.imageName}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[#9CA3AF]">{entry.prompt}</p>
                  {entry.status === "failed" && entry.errorMessage && (
                    <p className="mt-2 text-xs text-[#FCA5A5]">{entry.errorMessage}</p>
                  )}
                </div>
              </div>

              {entry.status === "completed" && entry.videoUrl && (
                <a
                  href={entry.videoUrl}
                  download={`muse-${entry.id.slice(0, 8)}-${entry.duration}s.mp4`}
                  className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-[#E5A93C] px-4 py-2 text-xs font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Muat turun MP4</span>
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
