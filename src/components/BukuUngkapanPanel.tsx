import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Layers,
  List,
  Volume2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { isSpeechSupported, speakJapanese } from '../lib/speech';
import type { UserHyogenDoc } from '../types/app';

interface BukuUngkapanPanelProps {
  items: UserHyogenDoc[];
  loading?: boolean;
  showFurigana: boolean;
  showRomaji: boolean;
  soundEnabled: boolean;
  title?: string;
}

function normalizeText(value: string): string {
  return value.replace(/[\s\u3000]+/g, '');
}

/**
 * Panel Buku Ungkapan yang menampilkan frasa terbuka dari Pertemuan di Jalan
 * sekaligus mode Kartu Belajar (flashcard interaktif) yang dapat diulang kapan saja.
 */
export function BukuUngkapanPanel({
  items,
  loading = false,
  showFurigana,
  showRomaji,
  soundEnabled,
  title = 'Buku Ungkapan',
}: BukuUngkapanPanelProps) {
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards');
  const [selectedStep, setSelectedStep] = useState<number | 'all'>('all');
  const [cardIndex, setCardIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [speechNote, setSpeechNote] = useState<string | null>(null);

  const availableSteps = useMemo(() => {
    const set = new Set<number>();
    items.forEach((it) => set.add(it.stepId));
    return Array.from(set).sort((a, b) => a - b);
  }, [items]);

  const filteredItems = useMemo(() => {
    if (selectedStep === 'all') return items;
    return items.filter((it) => it.stepId === selectedStep);
  }, [items, selectedStep]);

  useEffect(() => {
    setCardIndex(0);
    setRevealed(false);
  }, [selectedStep, filteredItems.length]);

  const activeCard = filteredItems[cardIndex] ?? null;

  const handleSpeak = (text: string) => {
    const res = speakJapanese(text, soundEnabled);
    if (!res.ok) {
      setSpeechNote(
        res.error ?? 'Suara belum dapat diputar pada peramban ini.',
      );
    } else {
      setSpeechNote(null);
    }
  };

  const handlePrev = () => {
    if (filteredItems.length <= 1) return;
    setRevealed(false);
    setCardIndex((prev) =>
      prev <= 0 ? filteredItems.length - 1 : prev - 1,
    );
  };

  const handleNext = () => {
    if (filteredItems.length <= 1) return;
    setRevealed(false);
    setCardIndex((prev) =>
      prev >= filteredItems.length - 1 ? 0 : prev + 1,
    );
  };

  return (
    <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#2E3A40]/10">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#8FB996]/25 text-[#43684B] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-semibold text-[#2E3A40]">
              {title}
            </h2>
            <p className="text-xs text-[#5A6A72]">
              Ungkapan dari Pertemuan di Jalan tersimpan di sini untuk diulang
              sebagai kartu belajar.
            </p>
          </div>
        </div>

        <span className="text-xs font-semibold text-[#43684B] tabular-nums shrink-0">
          {items.length} Ungkapan Terbuka
        </span>
      </div>

      {loading ? (
        <p className="text-sm text-[#5A6A72]">Memuat catatan Buku Ungkapan...</p>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#2E3A40]/20 bg-[#F6EFE0]/60 p-5 text-sm text-[#5A6A72] leading-relaxed">
          Belum ada ungkapan yang tercatat. Selesaikan percakapan di{' '}
          <span className="font-medium text-[#2E3A40]">Pertemuan di Jalan</span>{' '}
          dengan sopan untuk membuka dan mengulang ungkapan sehari-hari di sini.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Kontrol mode belajar & filter STEP */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="inline-flex rounded-xl border border-[#2E3A40]/15 bg-[#F6EFE0] p-1 gap-1">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'cards'
                    ? 'bg-[#43684B] text-[#FBF7EE]'
                    : 'text-[#2E3A40] hover:bg-[#2E3A40]/5'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Kartu Belajar</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                  viewMode === 'list'
                    ? 'bg-[#43684B] text-[#FBF7EE]'
                    : 'text-[#2E3A40] hover:bg-[#2E3A40]/5'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Daftar</span>
              </button>
            </div>

            {availableSteps.length > 1 && (
              <select
                aria-label="Saring STEP Buku Ungkapan"
                value={selectedStep}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedStep(val === 'all' ? 'all' : Number(val));
                }}
                className="min-h-[40px] px-3 rounded-xl bg-[#F6EFE0] border border-[#2E3A40]/15 text-xs font-medium text-[#2E3A40] tabular-nums cursor-pointer"
              >
                <option value="all">Semua STEP ({items.length})</option>
                {availableSteps.map((step) => (
                  <option key={step} value={step}>
                    STEP {step}
                  </option>
                ))}
              </select>
            )}
          </div>

          {viewMode === 'cards' && activeCard ? (
            <div className="space-y-3">
              <div className="rounded-3xl border border-[#2E3A40]/15 bg-[#F6EFE0]/90 p-5 sm:p-7 space-y-4">
                <div className="flex items-center justify-between gap-2 text-xs text-[#5A6A72] tabular-nums">
                  <span>
                    STEP {activeCard.stepId} · Kartu {cardIndex + 1} dari{' '}
                    {filteredItems.length}
                  </span>

                  {isSpeechSupported() && (
                    <button
                      type="button"
                      onClick={() => handleSpeak(activeCard.jp)}
                      aria-label={`Dengarkan pelafalan ${activeCard.jp}`}
                      className="min-h-[40px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] hover:border-[#43684B]/50 text-xs font-medium text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Volume2 className="w-4 h-4 text-[#43684B]" />
                      <span>Dengar</span>
                    </button>
                  )}
                </div>

                <div className="py-3 text-center space-y-2">
                  {showFurigana &&
                    normalizeText(activeCard.furigana) !==
                      normalizeText(activeCard.jp) && (
                      <p className="font-jp text-xs text-[#5A6A72]">
                        {activeCard.furigana}
                      </p>
                    )}
                  <p className="font-jp text-2xl sm:text-3xl font-semibold text-[#2E3A40] leading-snug">
                    {activeCard.jp}
                  </p>
                  {showRomaji && activeCard.romaji && (
                    <p className="text-xs sm:text-sm text-[#5A6A72] italic">
                      {activeCard.romaji}
                    </p>
                  )}
                </div>

                {revealed ? (
                  <div className="rounded-2xl bg-[#FBF7EE] border border-[#43684B]/25 p-4 space-y-1.5 text-center">
                    <p className="text-base font-semibold text-[#43684B]">
                      {activeCard.meaning_id}
                    </p>
                    <p className="text-xs sm:text-sm text-[#5A6A72] leading-relaxed">
                      {activeCard.usage_id}
                    </p>
                  </div>
                ) : (
                  <p className="text-center text-xs text-[#5A6A72]">
                    Coba ingat arti ungkapan ini, lalu buka jawabannya.
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handlePrev}
                    disabled={filteredItems.length <= 1}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] hover:bg-[#2E3A40]/5 disabled:opacity-45 text-xs font-medium text-[#2E3A40] inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Sebelumnya</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRevealed((prev) => !prev)}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    {revealed ? (
                      <>
                        <EyeOff className="w-4 h-4" />
                        <span>Sembunyikan Arti</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-4 h-4" />
                        <span>Lihat Arti &amp; Catatan</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleNext}
                    disabled={filteredItems.length <= 1}
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] hover:bg-[#2E3A40]/5 disabled:opacity-45 text-xs font-medium text-[#2E3A40] inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <span>Berikutnya</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3">
              {filteredItems.map((entry) => (
                <article
                  key={entry.id}
                  className="rounded-2xl border border-[#2E3A40]/14 bg-[#F6EFE0]/80 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-[11px] text-[#5A6A72] tabular-nums">
                      <span>STEP {entry.stepId}</span>
                    </div>
                    <p className="font-jp text-lg font-semibold text-[#2E3A40]">
                      {entry.jp}
                    </p>
                    {showFurigana &&
                      normalizeText(entry.furigana) !==
                        normalizeText(entry.jp) && (
                        <p className="font-jp text-xs text-[#5A6A72]">
                          {entry.furigana}
                        </p>
                      )}
                    {showRomaji && entry.romaji && (
                      <p className="text-xs text-[#5A6A72] italic">
                        {entry.romaji}
                      </p>
                    )}
                    <p className="text-sm font-medium text-[#43684B]">
                      {entry.meaning_id}
                    </p>
                    <p className="text-xs text-[#5A6A72] leading-relaxed">
                      {entry.usage_id}
                    </p>
                  </div>

                  {isSpeechSupported() && (
                    <button
                      type="button"
                      onClick={() => handleSpeak(entry.jp)}
                      aria-label={`Dengarkan pelafalan ${entry.jp}`}
                      className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] hover:border-[#43684B]/50 text-xs font-medium text-[#2E3A40] inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 self-start"
                    >
                      <Volume2 className="w-4 h-4 text-[#43684B]" />
                      <span>Dengar</span>
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}

          {speechNote && (
            <p className="text-xs text-[#8D6526]" role="status">
              {speechNote}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
