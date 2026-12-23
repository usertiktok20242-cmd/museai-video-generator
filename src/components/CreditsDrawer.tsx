import { Coins, RotateCcw, Sparkles, X } from "lucide-react";
import type { DailyCreditState, UserProfile } from "../types";
import { DAILY_QUOTAS, getRemainingCredits } from "../utils/credits";

interface CreditsDrawerProps {
  open: boolean;
  user: UserProfile | null;
  credits: DailyCreditState;
  onClose: () => void;
  onResetDaily: () => void;
  onOpenLogin: () => void;
  onOpenApiSettings: () => void;
}

export function CreditsDrawer({
  open,
  user,
  credits,
  onClose,
  onResetDaily,
  onOpenLogin,
  onOpenApiSettings,
}: CreditsDrawerProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="credits-panel-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/[0.12] bg-[#15171C] p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E5A93C]/15 text-[#E5A93C]">
              <Coins className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="credits-panel-title" className="text-base font-bold text-[#F3F4F6]">
                Kredit Harian Percuma
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                Tarikh MYT: <span className="font-mono text-[#D1D5DB]">{credits.dateKey}</span> · Reset 00:00 MYT
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel kredit"
            className="rounded-lg p-1.5 text-[#9CA3AF] transition-colors hover:bg-white/[0.08] hover:text-[#F3F4F6]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {user ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-[#0D0E11] px-3.5 py-2.5 text-xs">
            <div className="min-w-0">
              <p className="truncate font-medium text-[#F3F4F6]">{user.name || user.email}</p>
              {user.name && <p className="truncate text-[11px] text-[#9CA3AF]">{user.email}</p>}
            </div>
            <button
              type="button"
              onClick={onResetDaily}
              className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/[0.12] px-2.5 py-1.5 text-[11px] font-medium text-[#D1D5DB] transition-colors hover:border-[#E5A93C]/50 hover:text-[#F3F4F6]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Reset Harian</span>
            </button>
          </div>
        ) : (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#E5A93C]/35 bg-[#E5A93C]/10 px-3.5 py-3 text-xs">
            <p className="text-[#FDE68A]">Log masuk dengan emel untuk menyimpan baki kredit harian anda.</p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLogin();
              }}
              className="shrink-0 rounded-lg bg-[#E5A93C] px-3 py-1.5 text-xs font-semibold text-[#0D0E11]"
            >
              Log Masuk
            </button>
          </div>
        )}

        <div className="space-y-2.5">
          {DAILY_QUOTAS.map((quota) => {
            const used = credits.used[quota.id] ?? 0;
            const remaining = getRemainingCredits(credits, quota.id);
            const pct =
              quota.limit && quota.limit > 0
                ? Math.min(100, Math.round(((remaining ?? 0) / quota.limit) * 100))
                : 100;

            return (
              <div
                key={quota.id}
                className="rounded-xl border border-white/[0.08] bg-[#0D0E11]/90 p-3"
              >
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-semibold text-[#F3F4F6]">{quota.label}</span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          quota.tag === "API Percuma"
                            ? "bg-[#22C55E]/15 text-[#86EFAC]"
                            : "bg-white/[0.08] text-[#D1D5DB]"
                        }`}
                      >
                        {quota.tag}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[#9CA3AF]">{quota.note}</p>
                  </div>

                  <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                    {quota.limit !== null ? (
                      <>
                        <span className="font-semibold text-[#E5A93C]">{remaining}</span>
                        <span className="text-[#6B7280]">/{quota.limit}</span>
                        <div className="text-[10px] text-[#9CA3AF]">{quota.unit}</div>
                      </>
                    ) : (
                      <>
                        <span className="font-semibold text-[#E5A93C]">{used}</span>
                        <div className="text-[10px] text-[#9CA3AF]">{quota.unit} hari ini</div>
                      </>
                    )}
                  </div>
                </div>

                {quota.limit !== null && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                    <div
                      className={`h-full rounded-full transition-all ${
                        pct <= 20 ? "bg-[#EF4444]" : "bg-[#E5A93C]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.08] pt-3.5 text-xs">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenApiSettings();
            }}
            className="flex items-center gap-1.5 font-medium text-[#E5A93C] hover:text-[#F0B954]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tetapkan Kunci API Percuma NovAI</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/[0.12] px-3 py-1.5 text-xs font-medium text-[#F3F4F6] hover:bg-white/[0.06]"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
