import { Coins, KeyRound, LogIn, LogOut, User } from "lucide-react";
import type { AppView, UserProfile } from "../types";

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  readyCount: number;
  activeCount: number;
  historyCount: number;
  onGenerateAll: () => void;
  user: UserProfile | null;
  novaiRemaining: number;
  novaiLimit: number;
  onOpenLogin: () => void;
  onLogout: () => void;
  onOpenCredits: () => void;
  onOpenApiSettings: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: "studio", label: "Studio" },
  { id: "history", label: "Sejarah" },
  { id: "guide", label: "Panduan Prompt" },
];

export function TopBar({
  activeView,
  onChangeView,
  readyCount,
  activeCount,
  historyCount,
  onGenerateAll,
  user,
  novaiRemaining,
  novaiLimit,
  onOpenLogin,
  onLogout,
  onOpenCredits,
  onOpenApiSettings,
}: TopBarProps) {
  const isBusy = activeCount > 0;
  const canGenerate = readyCount > 0 && !isBusy;

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0D0E11]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-2 px-3 sm:h-16 sm:gap-4 sm:px-6 lg:px-8">
        {/* Wordmark */}
        <button
          type="button"
          onClick={() => onChangeView("studio")}
          className="shrink-0 whitespace-nowrap font-[var(--font-display)] text-base font-bold tracking-tight text-[#F3F4F6] transition-colors hover:text-[#E5A93C] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5A93C] sm:text-lg"
        >
          Studio Video Muse
        </button>

        {/* Desktop navigation */}
        <nav aria-label="Navigasi utama" className="hidden items-center gap-6 lg:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const countSuffix = item.id === "history" && historyCount > 0 ? ` (${historyCount})` : "";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative shrink-0 whitespace-nowrap py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5A93C] ${
                  isActive ? "text-[#F3F4F6]" : "text-[#9CA3AF] hover:text-[#F3F4F6]"
                }`}
              >
                {item.label}
                {countSuffix && (
                  <span className="ml-1 font-mono text-xs text-[#9CA3AF] tabular-nums">{countSuffix}</span>
                )}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[19px] h-[2px] bg-[#E5A93C]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right actions: Credits + API Settings + Account + Generate All (desktop) */}
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenCredits}
            aria-label="Buka panel kredit harian"
            className="flex shrink-0 items-center gap-1 rounded-lg border border-[#E5A93C]/35 bg-[#E5A93C]/10 px-2 py-1.5 text-xs font-semibold text-[#FDE68A] transition-colors hover:bg-[#E5A93C]/20 sm:px-2.5"
          >
            <Coins className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
            <span className="hidden sm:inline">Kredit</span>
            <span className="font-mono tabular-nums">
              {novaiRemaining}/{novaiLimit}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenApiSettings}
            aria-label="Tetapan API"
            title="Tetapan API"
            className="flex shrink-0 items-center gap-1 rounded-lg border border-white/[0.12] bg-[#15171C] px-2 py-1.5 text-xs font-medium text-[#D1D5DB] transition-colors hover:border-white/[0.24] hover:text-[#F3F4F6] sm:px-2.5"
          >
            <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Tetapan API</span>
          </button>

          {user ? (
            <div className="flex min-w-0 items-center gap-1 rounded-lg border border-white/[0.12] bg-[#15171C] pl-2 pr-1 py-1 text-xs">
              <User className="h-3.5 w-3.5 shrink-0 text-[#E5A93C]" aria-hidden="true" />
              <span className="max-w-[78px] truncate text-[#F3F4F6] sm:max-w-[130px]" title={user.email}>
                {user.name || user.email}
              </span>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Log keluar"
                title="Log Keluar"
                className="rounded p-1 text-[#9CA3AF] transition-colors hover:bg-white/[0.08] hover:text-[#FCA5A5]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenLogin}
              className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[#E5A93C] px-2.5 py-1.5 text-xs font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954] sm:px-3"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Log Masuk</span>
            </button>
          )}

          <button
            type="button"
            onClick={onGenerateAll}
            disabled={!canGenerate}
            className="hidden shrink-0 whitespace-nowrap rounded-lg bg-[#E5A93C] px-3.5 py-1.5 text-xs font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#9CA3AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C] md:inline-flex"
          >
            {isBusy ? `Menjana (${activeCount}/4)` : `Jana Semua (${readyCount})`}
          </button>
        </div>
      </div>

      {/* Mobile compact navigation strip */}
      <nav
        aria-label="Navigasi mudah alih"
        className="flex items-center justify-between gap-2 border-t border-white/[0.06] px-3 lg:hidden"
      >
        <div className="flex items-center gap-5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative shrink-0 whitespace-nowrap py-2.5 text-xs font-medium transition-colors sm:text-sm ${
                  isActive ? "text-[#F3F4F6]" : "text-[#9CA3AF]"
                }`}
              >
                {item.label}
                {item.id === "history" && historyCount > 0 && (
                  <span className="ml-1 font-mono text-[11px] text-[#9CA3AF] tabular-nums">({historyCount})</span>
                )}
                {isActive && (
                  <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E5A93C]" />
                )}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onGenerateAll}
          disabled={!canGenerate}
          className="shrink-0 whitespace-nowrap rounded-md bg-[#E5A93C] px-2.5 py-1 text-[11px] font-semibold text-[#0D0E11] disabled:bg-white/[0.08] disabled:text-[#9CA3AF] md:hidden"
        >
          {isBusy ? `Menjana (${activeCount}/4)` : `Jana (${readyCount})`}
        </button>
      </nav>
    </header>
  );
}
