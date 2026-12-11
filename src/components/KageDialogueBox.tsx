import { Languages, Volume2 } from 'lucide-react';
import { useState } from 'react';
import { speakJapanese } from '../lib/speech';
import type { KageLine } from '../types/app';

interface KageDialogueBoxProps {
  speaker: string;
  line: KageLine;
  showRomaji: boolean;
  soundEnabled: boolean;
  accentTone?: 'neutral' | 'warning' | 'calm';
  defaultShowTranslation?: boolean;
}

/**
 * Kotak dialog tokoh Bayangan / Penjaga / Yura:
 * menampilkan teks Jepang (dan romaji bila aktif) serta tombol terjemahan Indonesia
 * yang tersembunyi di awal.
 */
export function KageDialogueBox({
  speaker,
  line,
  showRomaji,
  soundEnabled,
  accentTone = 'neutral',
  defaultShowTranslation = false,
}: KageDialogueBoxProps) {
  const [showTranslation, setShowTranslation] = useState(defaultShowTranslation);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const handleSpeak = () => {
    const res = speakJapanese(line.jp, soundEnabled);
    if (!res.ok && res.error) {
      setSpeechNotice(res.error);
    } else {
      setSpeechNotice(null);
    }
  };

  const surfaceClass =
    accentTone === 'warning'
      ? 'bg-[#B85D43]/10 border-[#B85D43]/30'
      : accentTone === 'calm'
        ? 'bg-[#8FB996]/18 border-[#43684B]/30'
        : 'bg-[#FBF7EE] border-[#2E3A40]/14';

  return (
    <div className={`rounded-2xl border p-4 space-y-2 ${surfaceClass}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[#43684B]">{speaker}</p>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowTranslation((prev) => !prev)}
            className="min-h-[36px] px-2.5 py-1 rounded-xl border border-[#2E3A40]/15 bg-[#F6EFE0] hover:bg-[#2E3A40]/5 text-xs font-medium text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Languages className="w-3.5 h-3.5 text-[#43684B]" />
            <span>
              {showTranslation ? 'Tutup terjemahan' : 'Lihat terjemahan'}
            </span>
          </button>

          <button
            type="button"
            aria-label={`Putar suara ${speaker}`}
            onClick={handleSpeak}
            className="min-h-[36px] min-w-[36px] rounded-xl border border-[#2E3A40]/15 bg-[#F6EFE0] hover:bg-[#2E3A40]/5 text-[#43684B] inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <Volume2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      <p lang="ja" className="font-jp text-base sm:text-lg text-[#2E3A40] leading-relaxed">
        {line.jp}
      </p>

      {showRomaji && line.romaji ? (
        <p className="text-xs text-[#5A6A72] italic">{line.romaji}</p>
      ) : null}

      {showTranslation ? (
        <p className="text-sm text-[#2E3A40]/88 pt-1 border-t border-[#2E3A40]/10">
          “{line.id}”
        </p>
      ) : null}

      {speechNotice ? (
        <p className="text-[11px] text-[#B45D5D]">{speechNotice}</p>
      ) : null}
    </div>
  );
}
