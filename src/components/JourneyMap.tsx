import { useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Lock, MapPin } from 'lucide-react';
import {
  CURRICULUM_STEPS,
  REGIONS,
  formatMaterialLabel,
} from '../data/curriculum';
import type { StopStory, TimeOfDay } from '../types/app';
import { LanternSvg } from './LanternSvg';
import { RegionPanoramaSvg } from './RegionPanoramaSvg';

interface JourneyMapProps {
  selectedStep: number;
  unlockedMax: number;
  classStep: number;
  timeOfDay: TimeOfDay;
  stopsStory?: StopStory[];
  onSelectStep: (step: number) => void;
}

const STOP_SLOT_WIDTH = 224;
const MAP_HEIGHT = 336;
const REGION_OFFSETS: { regionId: string; left: number; width: number }[] = [];

let runningLeft = 0;
for (const region of REGIONS) {
  const width = region.steps.length * STOP_SLOT_WIDTH;
  REGION_OFFSETS.push({
    regionId: region.id,
    left: runningLeft,
    width,
  });
  runningLeft += width;
}
const TOTAL_MAP_WIDTH = runningLeft;

function getStopCoordinates(index: number): { x: number; y: number } {
  const x = index * STOP_SLOT_WIDTH + STOP_SLOT_WIDTH / 2;
  // Pola lengkung setapak lembut naik-turun
  const waveOffsets = [174, 134, 186, 142, 178, 132, 182];
  const y = waveOffsets[index % waveOffsets.length];
  return { x, y };
}

function buildSmoothPath(points: { x: number; y: number }[]): string {
  if (points.length === 0) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = (prev.x + curr.x) / 2;
    d += ` C ${midX} ${prev.y}, ${midX} ${curr.y}, ${curr.x} ${curr.y}`;
  }
  return d;
}

export function JourneyMap({
  selectedStep,
  unlockedMax,
  classStep,
  timeOfDay,
  stopsStory,
  onSelectStep,
}: JourneyMapProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const stopPoints = CURRICULUM_STEPS.map((_, idx) => getStopCoordinates(idx));
  const unlockedCount = CURRICULUM_STEPS.filter(
    (s) => s.step <= unlockedMax,
  ).length;
  const unlockedPathD = buildSmoothPath(
    stopPoints.slice(0, Math.max(1, unlockedCount)),
  );
  const fullPathD = buildSmoothPath(stopPoints);

  const scrollToStep = (step: number, behavior: ScrollBehavior = 'smooth') => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const idx = CURRICULUM_STEPS.findIndex((s) => s.step === step);
    if (idx < 0) return;
    const { x } = getStopCoordinates(idx);
    const targetLeft = Math.max(0, x - container.clientWidth / 2);
    container.scrollTo({ left: targetLeft, behavior });
  };

  useEffect(() => {
    scrollToStep(selectedStep, 'auto');
    // Hanya pusatkan sekali saat peta pertama kali muncul
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleNudge = (direction: -1 | 1) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    container.scrollBy({
      left: direction * Math.max(260, container.clientWidth * 0.65),
      behavior: 'smooth',
    });
  };

  return (
    <div className="space-y-3">
      {/* Bilah lompat cepat wilayah & tombol geser */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1.5"
          role="navigation"
          aria-label="Lompat ke wilayah"
        >
          {REGIONS.map((region) => {
            const firstStep = region.steps[0];
            const regionHasSelected = region.steps.includes(selectedStep);
            const regionUnlocked = firstStep <= unlockedMax;
            return (
              <button
                key={region.id}
                type="button"
                onClick={() => {
                  scrollToStep(firstStep, 'smooth');
                  if (regionUnlocked) {
                    onSelectStep(firstStep);
                  }
                }}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  regionHasSelected
                    ? 'bg-[#43684B] text-[#FBF7EE]'
                    : regionUnlocked
                      ? 'bg-[#F6EFE0] border border-[#2E3A40]/15 text-[#2E3A40] hover:border-[#43684B]/50'
                      : 'bg-[#E6EDF0]/70 border border-[#2E3A40]/10 text-[#5A6A72] hover:bg-[#E6EDF0]'
                }`}
              >
                {region.name}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => handleNudge(-1)}
            aria-label="Geser peta ke kiri"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#FBF7EE] border border-[#2E3A40]/15 hover:border-[#43684B]/50 text-[#2E3A40] flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleNudge(1)}
            aria-label="Geser peta ke kanan"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-[#FBF7EE] border border-[#2E3A40]/15 hover:border-[#43684B]/50 text-[#2E3A40] flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Kanvas Peta Perjalanan bergulir horizontal */}
      <div
        ref={scrollContainerRef}
        className="journey-scroll overflow-x-auto rounded-3xl border border-[#2E3A40]/12 bg-[#F6EFE0]/70 shadow-sm"
      >
        <div
          className="relative select-none"
          style={{ width: `${TOTAL_MAP_WIDTH}px`, height: `${MAP_HEIGHT}px` }}
        >
          {/* Lapis 1: 6 latar wilayah cat air SVG bersebelahan */}
          <div className="absolute inset-0 flex">
            {REGIONS.map((region, rIdx) => {
              const offset = REGION_OFFSETS[rIdx];
              return (
                <div
                  key={region.id}
                  style={{ width: `${offset.width}px` }}
                  className="relative h-full overflow-hidden border-r border-[#2E3A40]/10 last:border-r-0 shrink-0"
                >
                  <RegionPanoramaSvg
                    regionId={region.id}
                    timeOfDay={timeOfDay}
                    className="w-full h-full opacity-90"
                  />
                  {/* Scrim halus agar kartu & tulisan di peta tetap mudah dibaca */}
                  <div
                    className="absolute inset-0 bg-gradient-to-b from-[#2E3A40]/22 via-transparent to-[#F6EFE0]/35"
                    aria-hidden="true"
                  />
                  <div className="absolute top-3 left-4 right-4 flex items-baseline justify-between gap-2 pointer-events-none">
                    <span className="text-xs font-semibold text-[#FBF7EE] drop-shadow-sm">
                      {region.name}
                    </span>
                    <span className="text-[11px] text-[#FBF7EE]/90 tabular-nums drop-shadow-sm">
                      STEP {region.steps[0]}
                      {region.steps.length > 1
                        ? `–${region.steps[region.steps.length - 1]}`
                        : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Lapis 2: Jalur setapak yang menghubungkan 14 persinggahan */}
          <svg
            width={TOTAL_MAP_WIDTH}
            height={MAP_HEIGHT}
            viewBox={`0 0 ${TOTAL_MAP_WIDTH} ${MAP_HEIGHT}`}
            className="absolute inset-0 pointer-events-none"
            aria-hidden="true"
          >
            {/* Jalur penuh (samar/berkabut) */}
            <path
              d={fullPathD}
              fill="none"
              stroke="rgba(46, 58, 64, 0.24)"
              strokeWidth="6"
              strokeDasharray="10 9"
              strokeLinecap="round"
            />
            {/* Jalur persinggahan terbuka (bercahaya hangat) */}
            <path
              d={unlockedPathD}
              fill="none"
              stroke="rgba(251, 247, 238, 0.78)"
              strokeWidth="10"
              strokeLinecap="round"
            />
            <path
              d={unlockedPathD}
              fill="none"
              stroke="#5E8C67"
              strokeWidth="4"
              strokeDasharray="8 6"
              strokeLinecap="round"
            />
          </svg>

          {/* Lapis 3: 14 simpul persinggahan (STEP 2-15) */}
          {CURRICULUM_STEPS.map((stepItem, idx) => {
            const { x, y } = stopPoints[idx];
            const isUnlocked = stepItem.step <= unlockedMax;
            const isSelected = selectedStep === stepItem.step;
            const isClassStep = stepItem.step === classStep;
            const stopNarrative = stopsStory?.find(
              (s) => s.stepId === stepItem.step,
            );

            return (
              <div
                key={stepItem.step}
                style={{
                  left: `${x}px`,
                  top: `${y}px`,
                  transform: 'translate(-50%, -50%)',
                }}
                className="absolute z-10 w-[198px]"
              >
                <button
                  type="button"
                  disabled={!isUnlocked}
                  onClick={() => onSelectStep(stepItem.step)}
                  title={
                    isUnlocked
                      ? `Pilih STEP ${stepItem.step}: ${stopNarrative?.name || stepItem.title}`
                      : `Selesaikan STEP ${stepItem.step - 1} atau tunggu kelas sampai di sini`
                  }
                  className={`w-full min-h-[126px] p-3.5 rounded-2xl border text-left flex flex-col justify-between gap-2 transition-all ${
                    !isUnlocked
                      ? 'bg-[#E6EDF0]/80 backdrop-blur-[2px] border-[#2E3A40]/16 text-[#5A6A72] cursor-not-allowed'
                      : isSelected
                        ? 'bg-[#FBF7EE] border-[#43684B] ring-2 ring-[#43684B] shadow-[0_0_28px_rgba(232,200,114,0.68)] cursor-pointer'
                        : 'bg-[#FBF7EE]/94 border-[#E8C872]/80 shadow-[0_0_22px_rgba(232,200,114,0.45)] hover:border-[#43684B] cursor-pointer'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-[#2E3A40]">
                      <span>STEP {stepItem.step}</span>
                      {isClassStep && (
                        <span
                          className="inline-flex items-center gap-0.5 text-[#A4741D]"
                          title="STEP kelas saat ini"
                        >
                          <LanternSvg className="w-3.5 h-3.5 shrink-0" />
                          <span>Kelas</span>
                        </span>
                      )}
                    </span>

                    <span className="inline-flex items-center gap-1 text-[11px] shrink-0">
                      {isUnlocked ? (
                        <>
                          <MapPin className="w-3 h-3 text-[#43684B]" />
                          <span className="text-[#43684B] font-medium">
                            {isSelected ? 'Dipilih' : 'Terbuka'}
                          </span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3 text-[#5A6A72]" />
                          <span>Terkunci</span>
                        </>
                      )}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-[#2E3A40] leading-snug line-clamp-1">
                      {stopNarrative?.name || stepItem.title}
                    </p>
                    <p className="text-[11px] text-[#5A6A72] leading-snug line-clamp-1">
                      {stepItem.materials
                        .map((m) => formatMaterialLabel(m.book, m.lesson))
                        .join(' · ')}
                    </p>
                    {!isUnlocked && (
                      <p className="text-[10px] text-[#5A6A72] leading-tight pt-0.5">
                        Selesaikan STEP {stepItem.step - 1} atau tunggu kelas
                        sampai di sini
                      </p>
                    )}
                  </div>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
