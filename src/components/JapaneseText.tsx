import { useState } from 'react';
import { Volume2 } from 'lucide-react';
import { speakJapanese } from '../lib/speech';
import type { JapaneseToken } from '../types/app';

interface JapaneseTextProps {
  tokens: JapaneseToken[];
  romaji?: string;
  meaningId?: string;
  showFurigana: boolean;
  showRomaji: boolean;
  soundEnabled?: boolean;
  size?: 'md' | 'lg';
}

export function JapaneseText({
  tokens,
  romaji,
  meaningId,
  showFurigana,
  showRomaji,
  soundEnabled = true,
  size = 'md',
}: JapaneseTextProps) {
  const [speechError, setSpeechError] = useState<string | null>(null);
  const plainJapanese = tokens.map((t) => t.surface).join('');

  const handleSpeak = () => {
    setSpeechError(null);
    const result = speakJapanese(plainJapanese, soundEnabled);
    if (!result.ok && result.error) {
      setSpeechError(result.error);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-start justify-between gap-3">
        <p
          lang="ja"
          className={`font-jp text-[#2E3A40] leading-[2] ${
            size === 'lg' ? 'text-xl sm:text-2xl font-medium' : 'text-base sm:text-lg'
          }`}
        >
          {tokens.map((token, idx) =>
            token.reading && showFurigana ? (
              <ruby key={`${token.surface}-${idx}`}>
                {token.surface}
                <rp>(</rp>
                <rt>{token.reading}</rt>
                <rp>)</rp>
              </ruby>
            ) : (
              <span key={`${token.surface}-${idx}`}>{token.surface}</span>
            ),
          )}
        </p>
        <button
          type="button"
          onClick={handleSpeak}
          aria-label={`Putar pengucapan Jepang: ${plainJapanese}`}
          title="Dengarkan pengucapan Jepang"
          className="min-h-[44px] min-w-[44px] rounded-xl border border-[#2E3A40]/15 bg-[#F6EFE0]/80 hover:bg-[#8FB996]/25 text-[#2E3A40] flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          <Volume2 className="w-4 h-4" />
        </button>
      </div>

      {showRomaji && romaji && (
        <p className="text-xs sm:text-sm text-[#5A6A72] italic">{romaji}</p>
      )}

      {meaningId && (
        <p className="text-sm text-[#2E3A40]/85 leading-relaxed">{meaningId}</p>
      )}

      {speechError && (
        <p className="text-xs text-[#B45D5D]" role="status">
          {speechError}
        </p>
      )}
    </div>
  );
}
