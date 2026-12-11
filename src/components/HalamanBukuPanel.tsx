import { BookMarked, Check, Lock } from 'lucide-react';
import {
  CURRICULUM_STEPS,
  REGIONS,
  formatMaterialLabel,
} from '../data/curriculum';
import {
  getGuardianBadgeId,
  getRegionBadgeId,
  getStepBadgeId,
} from '../lib/badgeService';
import type { RegionId } from '../types/app';

interface HalamanBukuPanelProps {
  earnedBadges: Record<string, Date | null>;
}

const DATE_FORMATTER = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

function formatBadgeDate(date: Date | null | undefined): string {
  if (!date) return 'Tercatat';
  return DATE_FORMATTER.format(date);
}

function RegionStampSvg({
  regionId,
  accentColor,
  unlocked,
}: {
  regionId: RegionId;
  accentColor: string;
  unlocked: boolean;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      className="w-12 h-12 shrink-0"
      aria-hidden="true"
    >
      <circle
        cx="32"
        cy="32"
        r="27"
        fill={unlocked ? accentColor : 'none'}
        fillOpacity={unlocked ? 0.22 : 0}
        stroke={unlocked ? '#2E3A40' : '#9DB4C0'}
        strokeWidth={unlocked ? '1.8' : '1.4'}
        strokeDasharray={unlocked ? undefined : '4 3'}
      />
      <circle
        cx="32"
        cy="32"
        r="21"
        fill="none"
        stroke={unlocked ? accentColor : '#9DB4C0'}
        strokeWidth="1.3"
        opacity={unlocked ? 0.9 : 0.45}
      />

      {regionId === 'desa_awal' && (
        <path
          d="M21 38 Q32 21 43 38 M26 38 L26 44 L38 44 L38 38 M32 23 L32 17"
          fill="none"
          stroke={unlocked ? '#43684B' : '#8A9AA2'}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {regionId === 'hutan_embun' && (
        <path
          d="M23 41 L32 21 L41 41 Z M32 41 L32 46"
          fill={unlocked ? '#8FB996' : 'none'}
          fillOpacity={unlocked ? 0.45 : 0}
          stroke={unlocked ? '#43684B' : '#8A9AA2'}
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
      )}
      {regionId === 'kota_sungai' && (
        <path
          d="M19 36 Q25 32 32 36 Q39 40 45 36 M22 29 L32 21 L42 29"
          fill="none"
          stroke={unlocked ? '#4F778D' : '#8A9AA2'}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {regionId === 'pegunungan_salju' && (
        <path
          d="M18 42 L29 22 L37 35 L42 28 L47 42 Z"
          fill={unlocked ? '#9DB4C0' : 'none'}
          fillOpacity={unlocked ? 0.4 : 0}
          stroke={unlocked ? '#3E5F72' : '#8A9AA2'}
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
      )}
      {regionId === 'dataran_reruntuhan' && (
        <path
          d="M22 43 L24 23 L40 23 L42 43 M27 29 H37 M28 35 H36"
          fill="none"
          stroke={unlocked ? '#8A6512' : '#8A9AA2'}
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
      {regionId === 'menara_langit' && (
        <path
          d="M27 44 L29 23 L32 18 L35 23 L37 44 M24 44 H40 M32 18 V15"
          fill="none"
          stroke={unlocked ? '#9E4B4B' : '#8A9AA2'}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

function GuardianLeafSvg({ unlocked }: { unlocked: boolean }) {
  return (
    <svg viewBox="0 0 40 40" className="w-8 h-8 shrink-0" aria-hidden="true">
      <path
        d="M20 7 C11 11, 9 22, 16 29 C20 32, 24 31, 28 26 C32 20, 29 10, 20 7 Z"
        fill={unlocked ? '#E8C872' : 'none'}
        fillOpacity={unlocked ? 0.42 : 0}
        stroke={unlocked ? '#8A6512' : '#9DB4C0'}
        strokeWidth={unlocked ? '1.8' : '1.4'}
        strokeDasharray={unlocked ? undefined : '3 2'}
      />
      <path
        d="M20 12 L20 34 M20 20 L15 16 M20 24 L25 19"
        fill="none"
        stroke={unlocked ? '#6B4E0C' : '#9DB4C0'}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function HalamanBukuPanel({ earnedBadges }: HalamanBukuPanelProps) {
  const earnedSet = new Set(Object.keys(earnedBadges));

  const allMaterials = CURRICULUM_STEPS.flatMap((s) =>
    s.materials.filter((m) => m.id !== 'BASIC'),
  );
  const materialEarnedCount = allMaterials.filter((m) =>
    earnedSet.has(m.id),
  ).length;
  const stepEarnedCount = CURRICULUM_STEPS.filter((s) =>
    earnedSet.has(getStepBadgeId(s.step)),
  ).length;
  const guardianEarnedCount = CURRICULUM_STEPS.filter((s) =>
    earnedSet.has(getGuardianBadgeId(s.step)),
  ).length;
  const regionEarnedCount = REGIONS.filter((r) =>
    earnedSet.has(getRegionBadgeId(r.id)),
  ).length;

  const totalSlots =
    allMaterials.length +
    CURRICULUM_STEPS.length * 2 +
    REGIONS.length;
  const totalEarned =
    materialEarnedCount +
    stepEarnedCount +
    guardianEarnedCount +
    regionEarnedCount;

  return (
    <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <BookMarked className="w-5 h-5 text-[#B88C28] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#2E3A40]">
              Halaman Buku
            </h2>
            <p className="text-xs sm:text-sm text-[#5A6A72] leading-relaxed">
              Setiap materi, persinggahan, penjaga, dan wilayah membuka cap
              permanen di Buku Perjalananmu.
            </p>
          </div>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <p className="text-lg font-semibold text-[#2E3A40] tabular-nums">
            {totalEarned}/{totalSlots}
          </p>
          <p className="text-[11px] text-[#5A6A72]">Lencana Terkumpul</p>
        </div>
      </div>

      {/* Ringkasan per jenis badge */}
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
        <div className="rounded-2xl bg-[#F6EFE0]/80 border border-[#2E3A40]/10 p-3">
          <dt className="text-[#5A6A72]">Halaman Materi</dt>
          <dd className="text-sm font-semibold text-[#2E3A40] tabular-nums mt-0.5">
            {materialEarnedCount}/{allMaterials.length}
          </dd>
        </div>
        <div className="rounded-2xl bg-[#F6EFE0]/80 border border-[#2E3A40]/10 p-3">
          <dt className="text-[#5A6A72]">Halaman STEP</dt>
          <dd className="text-sm font-semibold text-[#2E3A40] tabular-nums mt-0.5">
            {stepEarnedCount}/{CURRICULUM_STEPS.length}
          </dd>
        </div>
        <div className="rounded-2xl bg-[#F6EFE0]/80 border border-[#2E3A40]/10 p-3">
          <dt className="text-[#5A6A72]">Daun Penjaga</dt>
          <dd className="text-sm font-semibold text-[#2E3A40] tabular-nums mt-0.5">
            {guardianEarnedCount}/{CURRICULUM_STEPS.length}
          </dd>
        </div>
        <div className="rounded-2xl bg-[#F6EFE0]/80 border border-[#2E3A40]/10 p-3">
          <dt className="text-[#5A6A72]">Stempel Wilayah</dt>
          <dd className="text-sm font-semibold text-[#2E3A40] tabular-nums mt-0.5">
            {regionEarnedCount}/{REGIONS.length}
          </dd>
        </div>
      </dl>

      {/* Daftar 6 Wilayah dengan slot terbuka dan siluet terkunci */}
      <div className="space-y-5">
        {REGIONS.map((region) => {
          const regionBadgeId = getRegionBadgeId(region.id);
          const regionUnlocked = earnedSet.has(regionBadgeId);
          const regionEarnedDate = earnedBadges[regionBadgeId];
          const regionSteps = CURRICULUM_STEPS.filter(
            (s) => s.regionId === region.id,
          );

          return (
            <article
              key={region.id}
              className="rounded-2xl border border-[#2E3A40]/12 bg-[#F6EFE0]/55 p-4 sm:p-5 space-y-4"
            >
              {/* Header Wilayah + Stempel Wilayah */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#2E3A40]/10">
                <div className="flex items-center gap-3 min-w-0">
                  <RegionStampSvg
                    regionId={region.id}
                    accentColor={region.accentColor}
                    unlocked={regionUnlocked}
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <h3 className="text-base font-semibold text-[#2E3A40] truncate">
                        {region.name}
                      </h3>
                      {regionUnlocked ? (
                        <Check
                          className="w-4 h-4 text-[#43684B] shrink-0"
                          aria-label="Stempel Wilayah Terbuka"
                        />
                      ) : (
                        <Lock
                          className="w-3.5 h-3.5 text-[#5A6A72] shrink-0"
                          aria-label="Stempel Wilayah Terkunci"
                        />
                      )}
                    </div>
                    <p className="text-xs text-[#5A6A72] leading-relaxed">
                      {region.atmosphere}
                    </p>
                    <p className="text-[11px] font-medium tabular-nums text-[#43684B]">
                      {regionUnlocked
                        ? `Stempel Wilayah Terbuka · ${formatBadgeDate(regionEarnedDate)}`
                        : `Stempel Wilayah terkunci · Lengkapi Halaman STEP ${region.steps.join(', ')}`}
                    </p>
                  </div>
                </div>
              </div>

              {/* STEP di dalam Wilayah */}
              <div className="space-y-3">
                {regionSteps.map((stepInfo) => {
                  const stepBadgeId = getStepBadgeId(stepInfo.step);
                  const guardianBadgeId = getGuardianBadgeId(stepInfo.step);
                  const stepUnlocked = earnedSet.has(stepBadgeId);
                  const guardianUnlocked = earnedSet.has(guardianBadgeId);
                  const materials = stepInfo.materials.filter(
                    (m) => m.id !== 'BASIC',
                  );

                  return (
                    <div
                      key={stepInfo.step}
                      className="rounded-2xl border border-[#2E3A40]/10 bg-[#FBF7EE] p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-[#2E3A40] tabular-nums">
                            STEP {stepInfo.step} · {stepInfo.title}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          {/* Slot Halaman STEP */}
                          <div
                            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border ${
                              stepUnlocked
                                ? 'bg-[#8FB996]/22 border-[#43684B]/35 text-[#2E3A40]'
                                : 'bg-[#F6EFE0]/60 border-dashed border-[#2E3A40]/20 text-[#5A6A72]'
                            }`}
                            title={
                              stepUnlocked
                                ? `Halaman STEP ${stepInfo.step} terbuka (${formatBadgeDate(earnedBadges[stepBadgeId])})`
                                : 'Raih >=1★ di Kanji, Kaiwa, dan Dokkai untuk semua materi STEP ini'
                            }
                          >
                            {stepUnlocked ? (
                              <Check className="w-3.5 h-3.5 text-[#43684B] shrink-0" />
                            ) : (
                              <Lock className="w-3.5 h-3.5 text-[#5A6A72] shrink-0" />
                            )}
                            <span className="font-medium tabular-nums">
                              Halaman STEP {stepInfo.step}
                            </span>
                          </div>

                          {/* Slot Daun Hadiah Penjaga */}
                          <div
                            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border ${
                              guardianUnlocked
                                ? 'bg-[#E8C872]/28 border-[#B88C28]/45 text-[#2E3A40]'
                                : 'bg-[#F6EFE0]/60 border-dashed border-[#2E3A40]/20 text-[#5A6A72]'
                            }`}
                            title={
                              guardianUnlocked
                                ? `Daun Hadiah Penjaga STEP ${stepInfo.step} terbuka (${formatBadgeDate(earnedBadges[guardianBadgeId])})`
                                : `Kalahkan Penjaga Persinggahan (Kuragari-ō) di STEP ${stepInfo.step}`
                            }
                          >
                            <GuardianLeafSvg unlocked={guardianUnlocked} />
                            <span className="font-medium">
                              {guardianUnlocked
                                ? 'Daun Penjaga'
                                : 'Penjaga (Terkunci)'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Grid Halaman Materi */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {materials.map((mat) => {
                          const unlocked = earnedSet.has(mat.id);
                          const earnedDate = earnedBadges[mat.id];
                          return (
                            <div
                              key={mat.id}
                              className={`rounded-xl px-3 py-2.5 border flex items-center justify-between gap-2 ${
                                unlocked
                                  ? 'bg-[#8FB996]/16 border-[#43684B]/35 text-[#2E3A40]'
                                  : 'bg-[#F6EFE0]/50 border-dashed border-[#2E3A40]/20 text-[#5A6A72]'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold truncate tabular-nums">
                                  {mat.id} ·{' '}
                                  {formatMaterialLabel(mat.book, mat.lesson)}
                                </p>
                                <p className="text-[11px] tabular-nums opacity-85">
                                  {unlocked
                                    ? `Terbuka · ${formatBadgeDate(earnedDate)}`
                                    : 'Terkunci · Butuh ≥2★ di Kanji/Kaiwa/Dokkai'}
                                </p>
                              </div>

                              {unlocked ? (
                                <Check
                                  className="w-4 h-4 text-[#43684B] shrink-0"
                                  aria-label={`${mat.id} terbuka`}
                                />
                              ) : (
                                <Lock
                                  className="w-3.5 h-3.5 text-[#5A6A72] shrink-0"
                                  aria-label={`${mat.id} terkunci`}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
