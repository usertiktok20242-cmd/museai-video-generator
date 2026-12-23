import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { PROMPT_TEMPLATES } from "../data/samples";

interface PromptGuideViewProps {
  onApplyTemplate: (slotNumber: number, prompt: string, duration: number) => void;
}

export function PromptGuideView({ onApplyTemplate }: PromptGuideViewProps) {
  const [targetSlot, setTargetSlot] = useState<number>(1);
  const [selectedCategory, setSelectedCategory] = useState<string>("Semua");

  const categories = ["Semua", ...Array.from(new Set(PROMPT_TEMPLATES.map((t) => t.category)))];
  const visibleTemplates = PROMPT_TEMPLATES.filter((t) =>
    selectedCategory === "Semua" ? true : t.category === selectedCategory
  );

  return (
    <section aria-labelledby="guide-heading" className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-8 max-w-2xl">
        <h1 id="guide-heading" className="text-2xl font-bold tracking-tight text-[#F3F4F6] sm:text-3xl">
          Panduan prompt Muse Video 2.0
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#9CA3AF]">
          Gambar yang dimuat naik menjadi bingkai pertama video 9:16 (720p). Fokuskan prompt pada apa
          yang berlaku <span className="text-[#F3F4F6]">selepas</span> bingkai pertama supaya hasil
          kelihatan semula jadi dan mantap.
        </p>
      </div>

      {/* 3 crisp writing principles */}
      <div className="mb-10 grid grid-cols-1 gap-6 border-y border-white/[0.08] py-7 md:grid-cols-3">
        <div>
          <h2 className="text-sm font-semibold text-[#F3F4F6]">01. Pergerakan kamera yang jelas</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#9CA3AF]">
            Gunakan arahan ringkas seperti slow push-in, gentle gimbal arc, atau aerial tilt-forward.
            Elakkan terlalu banyak potongan adegan dalam klip 8–15 saat.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-[#F3F4F6]">02. Aksi fizikal dan suasana</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#9CA3AF]">
            Terangkan elemen kecil seperti wap kopi naik perlahan, angin menggerakkan kain, atau
            pantulan cahaya di atas jalan basah.
          </p>
        </div>
        <div>
          <h2 className="text-sm font-semibold text-[#F3F4F6]">03. Audio dan dialog asli</h2>
          <p className="mt-1.5 text-sm leading-relaxed text-[#9CA3AF]">
            Muse Video 2.0 boleh menjana bunyi sekali gus. Nyatakan suasana bunyi ambien, atau letakkan
            dialog tepat dalam tanda petik.
          </p>
        </div>
      </div>

      {/* Filter & target slot selector */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Kategori templat"
          className="flex max-w-full flex-nowrap items-center gap-1 overflow-x-auto rounded-lg bg-[#15171C] p-1"
        >
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={selectedCategory === cat}
              onClick={() => setSelectedCategory(cat)}
              className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                selectedCategory === cat
                  ? "bg-white/[0.12] text-[#F3F4F6]"
                  : "text-[#9CA3AF] hover:text-[#F3F4F6]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
          <label htmlFor="target-slot-select" className="whitespace-nowrap">
            Hantar ke slot:
          </label>
          <select
            id="target-slot-select"
            value={targetSlot}
            onChange={(e) => setTargetSlot(Number(e.target.value))}
            className="min-h-9 rounded-lg border border-white/[0.12] bg-[#15171C] px-3 py-1.5 font-mono text-xs text-[#F3F4F6] focus:border-[#E5A93C] focus:outline-none"
          >
            <option value={1}>Slot 01</option>
            <option value={2}>Slot 02</option>
            <option value={3}>Slot 03</option>
            <option value={4}>Slot 04</option>
          </select>
        </div>
      </div>

      {/* Template grid */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
        {visibleTemplates.map((tpl) => (
          <article
            key={tpl.id}
            className="flex flex-col rounded-xl border border-white/[0.08] bg-[#15171C] p-5"
          >
            <div className="flex items-center gap-2 text-xs text-[#9CA3AF]">
              <span>{tpl.category}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{tpl.duration} saat</span>
            </div>
            <h3 className="mt-2 text-base font-semibold text-[#F3F4F6]">{tpl.title}</h3>
            <p className="mt-3 flex-1 rounded-lg bg-[#0D0E11] p-3 text-xs leading-relaxed text-[#D1D5DB]">
              {tpl.prompt}
            </p>
            <p className="mt-3 text-xs text-[#9CA3AF]">{tpl.tip}</p>
            <button
              type="button"
              onClick={() => onApplyTemplate(targetSlot, tpl.prompt, tpl.duration)}
              className="mt-4 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.04] px-4 py-2 text-xs font-semibold text-[#F3F4F6] transition-colors hover:border-[#E5A93C] hover:text-[#E5A93C] focus-visible:outline-2 focus-visible:outline-[#E5A93C]"
            >
              <span>Guna dalam Slot {String(targetSlot).padStart(2, "0")}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}
