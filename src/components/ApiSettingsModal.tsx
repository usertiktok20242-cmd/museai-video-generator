import { useEffect, useState } from "react";
import { CheckCircle2, ExternalLink, Eye, EyeOff, KeyRound, Trash2, X } from "lucide-react";
import { NOVAI_SIGNUP_URL } from "../utils/novaiApi";

interface ApiSettingsModalProps {
  open: boolean;
  serverNovaiConfigured: boolean;
  serverMuseConfigured: boolean;
  savedNovaiKey: string;
  onSaveNovaiKey: (key: string) => void;
  onClose: () => void;
}

export function ApiSettingsModal({
  open,
  serverNovaiConfigured,
  serverMuseConfigured,
  savedNovaiKey,
  onSaveNovaiKey,
  onClose,
}: ApiSettingsModalProps) {
  const [keyInput, setKeyInput] = useState(savedNovaiKey);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (open) {
      setKeyInput(savedNovaiKey);
      setShowKey(false);
    }
  }, [open, savedNovaiKey]);

  if (!open) return null;

  const hasPersonalKey = savedNovaiKey.trim().length > 0;
  const novaiReady = hasPersonalKey || serverNovaiConfigured;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="api-settings-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/[0.12] bg-[#15171C] p-5 shadow-2xl sm:rounded-2xl sm:p-6">
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E5A93C]/15 text-[#E5A93C]">
              <KeyRound className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="api-settings-title" className="text-base font-bold text-[#F3F4F6]">
                Tetapan API
              </h2>
              <p className="text-xs text-[#9CA3AF]">Sambungkan kunci API percuma NovAI atau semak status pelayan</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup tetapan API"
            className="rounded-lg p-1.5 text-[#9CA3AF] transition-colors hover:bg-white/[0.08] hover:text-[#F3F4F6]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* NovAI Free API Section */}
        <div className="mb-4 rounded-xl border border-white/[0.1] bg-[#0D0E11] p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F3F4F6]">NovAI · CogVideoX-Flash (Percuma)</h3>
              <p className="text-[11px] text-[#9CA3AF]">Sehingga 10 panggilan percuma/hari · Tanpa kad kredit</p>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                novaiReady
                  ? "bg-[#22C55E]/15 text-[#86EFAC]"
                  : "bg-[#E5A93C]/15 text-[#FDE68A]"
              }`}
            >
              {novaiReady && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
              <span>
                {hasPersonalKey
                  ? "Kunci Peribadi Aktif"
                  : serverNovaiConfigured
                    ? "Kunci Pelayan Aktif"
                    : "Perlu Kunci Percuma"}
              </span>
            </span>
          </div>

          <a
            href={NOVAI_SIGNUP_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="mb-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E5A93C]/40 bg-[#E5A93C]/10 px-3 py-1.5 text-xs font-medium text-[#FDE68A] transition-colors hover:bg-[#E5A93C]/20"
          >
            <span>Daftar Percuma di NovAI (Emel Sahaja)</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <label htmlFor="novai-api-key-input" className="mb-1.5 block text-xs font-medium text-[#D1D5DB]">
            Kunci API NovAI Peribadi (<span className="font-mono text-[#9CA3AF]">nvai-...</span>)
          </label>
          <div className="relative mb-2.5">
            <input
              id="novai-api-key-input"
              type={showKey ? "text" : "password"}
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="nvai-xxxxxxxxxxxxxxxx"
              autoComplete="off"
              className="w-full rounded-lg border border-white/[0.12] bg-[#15171C] py-2 pl-3 pr-10 font-mono text-xs text-[#F3F4F6] placeholder:text-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              aria-label={showKey ? "Sembunyikan kunci" : "Tunjukkan kunci"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#F3F4F6]"
            >
              {showKey ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>

          <p className="mb-3 text-[11px] leading-relaxed text-[#9CA3AF]">
            Kunci disimpan dalam pelayar peranti ini sahaja (<span className="font-mono">localStorage</span>) dan dihantar terus melalui header selamat tanpa disimpan di pelayan.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onSaveNovaiKey(keyInput.trim());
                onClose();
              }}
              className="rounded-lg bg-[#E5A93C] px-3.5 py-2 text-xs font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954]"
            >
              Simpan Kunci NovAI
            </button>
            {hasPersonalKey && (
              <button
                type="button"
                onClick={() => {
                  setKeyInput("");
                  onSaveNovaiKey("");
                }}
                className="flex items-center gap-1.5 rounded-lg border border-white/[0.12] px-3 py-2 text-xs font-medium text-[#FCA5A5] transition-colors hover:border-[#EF4444]/50 hover:bg-[#EF4444]/10"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Padam Kunci</span>
              </button>
            )}
          </div>
        </div>

        {/* Meta Paid API Status */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0D0E11]/70 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-[#F3F4F6]">Meta · Muse Video 2.0 (API Berbayar)</h3>
              <p className="text-[11px] text-[#9CA3AF]">Dikonfigurasi di pelayan Render (perlu billing akaun Meta)</p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                serverMuseConfigured ? "bg-[#22C55E]/15 text-[#86EFAC]" : "bg-white/[0.08] text-[#9CA3AF]"
              }`}
            >
              {serverMuseConfigured ? "Pelayan Sedia" : "Belum Ditetapkan"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
