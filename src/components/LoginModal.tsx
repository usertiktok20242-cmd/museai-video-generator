import { useState } from "react";
import type { FormEvent } from "react";
import { Mail, Sparkles, User, X } from "lucide-react";
import { isValidEmail, normalizeEmail } from "../utils/credits";

interface LoginModalProps {
  open: boolean;
  reason?: string | null;
  onClose: () => void;
  onLogin: (email: string, name: string) => void;
}

export function LoginModal({ open, reason, onClose, onLogin }: LoginModalProps) {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeEmail(email);
    if (!isValidEmail(cleaned)) {
      setError("Sila masukkan alamat emel yang sah (contoh: nama@gmail.com).");
      return;
    }
    setError(null);
    onLogin(cleaned, name.trim());
    setEmail("");
    setName("");
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-md rounded-2xl border border-white/[0.12] bg-[#15171C] p-6 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#9CA3AF] transition-colors hover:bg-white/[0.08] hover:text-[#F3F4F6]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5A93C]/15 text-[#E5A93C]">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 id="login-modal-title" className="text-base font-bold text-[#F3F4F6]">
              Log Masuk Emel
            </h2>
            <p className="text-xs text-[#9CA3AF]">Aktifkan kredit harian percuma &amp; jana video</p>
          </div>
        </div>

        {reason && (
          <div className="mb-4 rounded-lg border border-[#E5A93C]/35 bg-[#E5A93C]/10 px-3 py-2 text-xs text-[#FDE68A]">
            {reason}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="login-email" className="mb-1.5 block text-xs font-medium text-[#D1D5DB]">
              Alamat Emel <span className="text-[#E5A93C]">*</span>
            </label>
            <div className="relative">
              <Mail
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
                aria-hidden="true"
              />
              <input
                id="login-email"
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="nama@gmail.com"
                className="w-full rounded-lg border border-white/[0.12] bg-[#0D0E11] py-2.5 pl-9 pr-3 text-sm text-[#F3F4F6] placeholder:text-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-name" className="mb-1.5 block text-xs font-medium text-[#D1D5DB]">
              Nama Paparan <span className="text-[#6B7280]">(Pilihan)</span>
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
                aria-hidden="true"
              />
              <input
                id="login-name"
                type="text"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Aiman"
                className="w-full rounded-lg border border-white/[0.12] bg-[#0D0E11] py-2.5 pl-9 pr-3 text-sm text-[#F3F4F6] placeholder:text-[#6B7280] focus:border-[#E5A93C] focus:outline-none"
              />
            </div>
          </div>

          {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}

          <div className="rounded-lg border border-white/[0.08] bg-[#0D0E11]/80 px-3 py-2.5 text-[11px] leading-relaxed text-[#9CA3AF]">
            Setiap emel menerima penjejak kuota harian percuma (reset automatik 00:00 MYT):{" "}
            <span className="text-[#F3F4F6]">10 kredit NovAI</span> + anggaran kuota harian{" "}
            <span className="text-[#F3F4F6]">Google Flow, Dreamina, PixVerse, Leonardo.Ai &amp; Adobe Firefly</span>.
          </div>

          <button
            type="submit"
            className="flex min-h-11 w-full items-center justify-center rounded-lg bg-[#E5A93C] px-4 py-2.5 text-sm font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C]"
          >
            Log Masuk &amp; Aktifkan Kredit
          </button>
        </form>
      </div>
    </div>
  );
}
