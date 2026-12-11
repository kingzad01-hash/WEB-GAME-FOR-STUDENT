import { BookMarked, Lock } from 'lucide-react';
import type { KageCharacterId, KageContent } from '../types/app';
import { KageCharacterSvg } from './KageCharacterSvg';
import { KageDialogueBox } from './KageDialogueBox';

interface BukuBayanganPanelProps {
  kageContent: KageContent;
  unlockedIds: Set<KageCharacterId>;
  guardianCloakColor: string;
  showRomaji: boolean;
  soundEnabled: boolean;
}

/**
 * Galeri Buku Bayangan di bawah daftar stage tab Menenangkan Bayangan.
 * Terbuka secara global lintas STEP setelah tokoh pernah ditenangkan minimal sekali.
 */
export function BukuBayanganPanel({
  kageContent,
  unlockedIds,
  guardianCloakColor,
  showRomaji,
  soundEnabled,
}: BukuBayanganPanelProps) {
  const entries = [
    ...kageContent.shadows.map((shadow) => ({
      kind: 'shadow' as const,
      id: shadow.id,
      name: shadow.name,
      jp: shadow.jp,
      look: shadow.look,
      quote: shadow.lines.intro,
      cloakColor: undefined,
      lockHint: 'Tenangkan Bayangan ini di salah satu stage untuk membuka catatan.',
    })),
    {
      kind: 'guardian' as const,
      id: kageContent.guardian.id,
      name: kageContent.guardian.name,
      jp: kageContent.guardian.jp,
      look: kageContent.guardian.look,
      quote: kageContent.guardian.lines.confession,
      cloakColor: guardianCloakColor,
      lockHint:
        'Kalahkan Penjaga Persinggahan di Stage 4 STEP mana pun untuk membuka catatan.',
    },
  ];

  const unlockedCount = entries.filter((e) => unlockedIds.has(e.id)).length;

  return (
    <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#2E3A40]/10">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#8FB996]/25 text-[#43684B] flex items-center justify-center shrink-0">
            <BookMarked className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-xl font-semibold text-[#2E3A40]">
              Buku Bayangan
            </h3>
            <p className="text-xs sm:text-sm text-[#5A6A72]">
              Catatan tokoh-tokoh yang pernah kamu tenangkan sepanjang perjalanan.
            </p>
          </div>
        </div>

        <span className="text-xs font-semibold text-[#43684B] tabular-nums shrink-0">
          {unlockedCount} / {entries.length} Tokoh Terbuka
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {entries.map((entry) => {
          const isUnlocked = unlockedIds.has(entry.id);

          return (
            <article
              key={entry.id}
              className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                isUnlocked
                  ? 'bg-[#F6EFE0]/85 border-[#2E3A40]/14'
                  : 'bg-[#F6EFE0]/45 border-[#2E3A40]/10'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <KageCharacterSvg
                  characterId={entry.id}
                  expression="tenang"
                  cloakColor={entry.cloakColor}
                  locked={!isUnlocked}
                  className="w-18 h-18 shrink-0"
                />

                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-base font-semibold text-[#2E3A40] truncate">
                      {isUnlocked ? entry.name : 'Bayangan Tersembunyi'}{' '}
                      {isUnlocked ? (
                        <span className="font-jp text-xs font-normal text-[#5A6A72]">
                          ({entry.jp})
                        </span>
                      ) : null}
                    </h4>

                    {!isUnlocked ? (
                      <Lock className="w-4 h-4 text-[#5A6A72] shrink-0" />
                    ) : null}
                  </div>

                  <p className="text-xs text-[#5A6A72] leading-relaxed">
                    {isUnlocked ? entry.look : entry.lockHint}
                  </p>
                </div>
              </div>

              {isUnlocked ? (
                <KageDialogueBox
                  speaker={`Kalimat Khas · ${entry.name}`}
                  line={entry.quote}
                  showRomaji={showRomaji}
                  soundEnabled={soundEnabled}
                />
              ) : null}
            </article>
          );
        })}
      </div>
    </section>
  );
}
