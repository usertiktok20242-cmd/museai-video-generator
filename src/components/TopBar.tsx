import type { AppView } from "../types";

interface TopBarProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  readyCount: number;
  activeCount: number;
  historyCount: number;
  onGenerateAll: () => void;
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
}: TopBarProps) {
  const isBusy = activeCount > 0;
  const canGenerate = readyCount > 0 && !isBusy;

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#0D0E11]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-4 px-4 sm:gap-8 sm:px-6 lg:px-8">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onChangeView("studio")}
          className="whitespace-nowrap shrink-0 font-[var(--font-display)] text-lg font-bold tracking-tight text-[#F3F4F6] transition-colors hover:text-[#E5A93C] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5A93C]"
        >
          Studio Video Muse
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav aria-label="Navigasi utama" className="hidden items-center gap-7 md:flex">
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            const countSuffix = item.id === "history" && historyCount > 0 ? ` (${historyCount})` : "";
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                aria-current={isActive ? "page" : undefined}
                className={`relative whitespace-nowrap shrink-0 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E5A93C] ${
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

        {/* Zone 3: 1 primary action */}
        <button
          type="button"
          onClick={onGenerateAll}
          disabled={!canGenerate}
          className="whitespace-nowrap shrink-0 rounded-lg bg-[#E5A93C] px-4 py-2 text-sm font-semibold text-[#0D0E11] transition-colors hover:bg-[#F0B954] disabled:cursor-not-allowed disabled:bg-white/[0.08] disabled:text-[#9CA3AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A93C]"
        >
          {isBusy ? `Menjana (${activeCount}/4)` : `Jana Semua (${readyCount})`}
        </button>
      </div>

      {/* Mobile compact navigation strip */}
      <nav
        aria-label="Navigasi mudah alih"
        className="flex items-center gap-6 overflow-x-auto border-t border-white/[0.06] px-4 md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChangeView(item.id)}
              aria-current={isActive ? "page" : undefined}
              className={`relative whitespace-nowrap shrink-0 py-2.5 text-sm font-medium transition-colors ${
                isActive ? "text-[#F3F4F6]" : "text-[#9CA3AF]"
              }`}
            >
              {item.label}
              {isActive && (
                <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2px] bg-[#E5A93C]" />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
