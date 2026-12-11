import type { TravelerRankInfo, UserProfile } from '../types/app';

export const MIN_STEP = 2;
export const MAX_STEP = 15;

export function clampStep(value: unknown, fallback = MIN_STEP): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  const rounded = Math.floor(value);
  if (rounded < MIN_STEP) return MIN_STEP;
  if (rounded > MAX_STEP) return MAX_STEP;
  return rounded;
}

/**
 * Rumus resmi level: floor(sqrt(xp / 50)) + 1.
 */
export function calculateLevel(xp: number): number {
  const safeXp = Math.max(0, Math.floor(xp));
  return Math.floor(Math.sqrt(safeXp / 50)) + 1;
}

/**
 * progressStep = (STEP tertinggi yang Halaman STEP-nya sudah didapat) + 1, minimal 2.
 */
export function getProgressStep(
  _user?: UserProfile | null,
  earnedBadgeIds?: readonly string[],
): number {
  if (!earnedBadgeIds || earnedBadgeIds.length === 0) {
    return MIN_STEP;
  }

  let highestStep = 0;
  for (const id of earnedBadgeIds) {
    const match = /^step_(\d+)$/.exec(id);
    if (!match) continue;
    const stepNum = Number(match[1]);
    if (Number.isInteger(stepNum) && stepNum >= MIN_STEP && stepNum <= MAX_STEP) {
      if (stepNum > highestStep) {
        highestStep = stepNum;
      }
    }
  }

  if (highestStep < MIN_STEP) {
    return MIN_STEP;
  }

  return Math.min(MAX_STEP, highestStep + 1);
}

/**
 * Fungsi pusat aturan buka STEP:
 * unlockedMax = min(15, max(classStep, progressStep, overrideStep || 2)).
 * Wajib dipakai oleh Api Unggun, Profil, dan semua halaman game.
 */
export function getUnlockedMax(
  user?: UserProfile | null,
  classStep?: number,
  earnedBadgeIds?: readonly string[],
): number {
  const safeClassStep = clampStep(classStep, MIN_STEP);
  const progressStep = Math.max(MIN_STEP, getProgressStep(user, earnedBadgeIds));
  const overrideStep =
    typeof user?.unlockOverride === 'number' &&
    Number.isFinite(user.unlockOverride)
      ? clampStep(user.unlockOverride, MIN_STEP)
      : MIN_STEP;

  return Math.min(
    MAX_STEP,
    Math.max(safeClassStep, progressStep, overrideStep),
  );
}

/**
 * Validasi parameter ?step= pada URL rute game agar STEP terkunci tidak bisa dibuka lewat URL.
 */
export function resolveGameStepParam(
  rawStepParam: string | null,
  unlockedMax: number,
  defaultStep = MIN_STEP,
):
  | { status: 'ok'; step: number }
  | { status: 'locked'; requestedStep: number }
  | { status: 'invalid'; fallbackStep: number } {
  const safeDefault = Math.min(unlockedMax, clampStep(defaultStep, MIN_STEP));
  if (rawStepParam === null || rawStepParam.trim() === '') {
    return { status: 'ok', step: safeDefault };
  }

  const parsed = Number(rawStepParam);
  if (!Number.isInteger(parsed) || parsed < MIN_STEP || parsed > MAX_STEP) {
    return { status: 'invalid', fallbackStep: safeDefault };
  }

  if (parsed > unlockedMax) {
    return { status: 'locked', requestedStep: parsed };
  }

  return { status: 'ok', step: parsed };
}

const RANKS: TravelerRankInfo[] = [
  {
    title: 'Pemula',
    minLevel: 1,
    maxLevel: 2,
    description:
      'Baru menyalakan api unggun di halaman pertama Buku Perjalanan.',
  },
  {
    title: 'Penjelajah',
    minLevel: 3,
    maxLevel: 5,
    description: 'Melangkah pelan menyusuri jalan setapak yang berkabut.',
  },
  {
    title: 'Penjaga Kata',
    minLevel: 6,
    maxLevel: 9,
    description: 'Mengumpulkan kembali ungkapan yang hampir memudar.',
  },
  {
    title: 'Penuntun',
    minLevel: 10,
    maxLevel: 14,
    description: 'Menjadi lentera tenang bagi perjalanan berikutnya.',
  },
  {
    title: 'Penulis Peta',
    minLevel: 15,
    maxLevel: null,
    description: 'Melengkapi seluruh persinggahan hingga puncak menara langit.',
  },
];

export function getTravelerRank(level: number): TravelerRankInfo {
  const safeLevel = Math.max(1, Math.floor(level));
  return (
    RANKS.find(
      (rank) =>
        safeLevel >= rank.minLevel &&
        (rank.maxLevel === null || safeLevel <= rank.maxLevel),
    ) ?? RANKS[0]
  );
}

/**
 * Mengembalikan tahap pertumbuhan Yura (1..5) berdasarkan level Pangkat Pengelana:
 * 1: Pemula (1-2), 2: Penjelajah (3-5), 3: Penjaga Kata (6-9),
 * 4: Penuntun (10-14), 5: Penulis Peta (15+).
 */
export function getRankStageIndex(level: number): 1 | 2 | 3 | 4 | 5 {
  const safeLevel = Math.max(1, Math.floor(level));
  if (safeLevel >= 15) return 5;
  if (safeLevel >= 10) return 4;
  if (safeLevel >= 6) return 3;
  if (safeLevel >= 3) return 2;
  return 1;
}

export function getXpProgressInLevel(xp: number): {
  level: number;
  currentInLevel: number;
  neededInLevel: number;
  percent: number;
} {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = calculateLevel(safeXp);
  const currentFloor = Math.pow(level - 1, 2) * 50;
  const nextFloor = Math.pow(level, 2) * 50;
  const neededInLevel = Math.max(50, nextFloor - currentFloor);
  const currentInLevel = Math.max(0, safeXp - currentFloor);
  return {
    level,
    currentInLevel,
    neededInLevel,
    percent: Math.min(100, Math.round((currentInLevel / neededInLevel) * 100)),
  };
}
