import { evaluateAndAwardBadges } from './badgeService';
import { addXp, saveProgress, updateStreak } from './userService';
import type {
  KanjiItem,
  KanjiPracticeMode,
  KanjiQuestion,
  KanjiSessionConfig,
  StartKanjiSessionOptions,
} from '../types/app';

export const KANJI_SESSION_QUESTION_COUNT = 10;
export const KANJI_DASH_SECONDS = 60;
export const KANJI_DASH_COMBO_THRESHOLD = 5;

const STAR_BONUS_XP: Record<number, number> = {
  0: 0,
  1: 5,
  2: 10,
  3: 15,
};

function shuffleArray<T>(input: readonly T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Fungsi publik untuk memulai sesi Kotoba no Tabi (mode Latihan & langkah harian P12).
 */
export function startKanjiSession(
  options: StartKanjiSessionOptions,
): KanjiSessionConfig {
  const safeStep = Math.max(2, Math.min(15, Math.floor(options.stepId)));
  return {
    stepId: safeStep,
    mode: options.mode,
    fixedItemIds:
      options.fixedItemIds && options.fixedItemIds.length > 0
        ? [...options.fixedItemIds]
        : undefined,
  };
}

/**
 * Menghitung bintang sesi: >=90% = 3, >=70% = 2, >=50% = 1, lainnya 0.
 */
export function calculateKanjiStars(
  correctCount: number,
  totalQuestions: number,
): number {
  if (totalQuestions <= 0) return 0;
  const accuracy = correctCount / totalQuestions;
  if (accuracy >= 0.9) return 3;
  if (accuracy >= 0.7) return 2;
  if (accuracy >= 0.5) return 1;
  return 0;
}

/**
 * Menghitung XP latihan: 5 per jawaban benar + bonus bintang (1★:+5, 2★:+10, 3★:+15).
 */
export function calculateKanjiXp(correctCount: number, stars: number): number {
  const baseXp = Math.max(0, Math.floor(correctCount)) * 5;
  const bonus = STAR_BONUS_XP[stars] ?? 0;
  return baseXp + bonus;
}

function buildReadingQuestion(
  item: KanjiItem,
  allItems: KanjiItem[],
  questionIndex: number,
): KanjiQuestion {
  const correctOption = item.onyomi[0] ?? item.kunyomi[0] ?? 'ー';
  const forbidden = new Set<string>([...item.onyomi, ...item.kunyomi]);

  const distractors: string[] = [];
  const seen = new Set<string>([correctOption]);

  const pushCandidate = (candidate: string | undefined) => {
    if (!candidate) return;
    if (forbidden.has(candidate) || seen.has(candidate)) return;
    seen.add(candidate);
    distractors.push(candidate);
  };

  for (const d of shuffleArray(item.distractors)) {
    if (distractors.length >= 3) break;
    pushCandidate(d);
  }

  if (distractors.length < 3) {
    for (const other of shuffleArray(allItems)) {
      if (other.id === item.id) continue;
      if (distractors.length >= 3) break;
      pushCandidate(other.onyomi[0] ?? other.kunyomi[0]);
    }
  }

  if (distractors.length < 3) {
    for (const other of shuffleArray(allItems)) {
      if (other.id === item.id) continue;
      for (const r of [...other.onyomi, ...other.kunyomi]) {
        if (distractors.length >= 3) break;
        pushCandidate(r);
      }
    }
  }

  return {
    id: `q_${questionIndex}_${item.id}_reading`,
    item,
    mode: 'reading',
    promptLabel: 'Pilih Bacaan',
    promptPrimary: item.kanji,
    promptSecondary: `Arti: ${item.meaning_id}`,
    options: shuffleArray([correctOption, ...distractors.slice(0, 3)]),
    correctOption,
    speakText: item.examples[0]?.furigana || correctOption,
  };
}

function buildMeaningQuestion(
  item: KanjiItem,
  allItems: KanjiItem[],
  questionIndex: number,
): KanjiQuestion {
  const example = item.examples[0] ?? {
    jp: item.kanji,
    furigana: item.onyomi[0] ?? item.kunyomi[0] ?? '',
    meaning_id: item.meaning_id,
  };

  const correctOption = item.meaning_id;
  const seen = new Set<string>([correctOption]);
  const distractors: string[] = [];

  for (const other of shuffleArray(allItems)) {
    if (other.id === item.id) continue;
    if (seen.has(other.meaning_id)) continue;
    seen.add(other.meaning_id);
    distractors.push(other.meaning_id);
    if (distractors.length >= 3) break;
  }

  return {
    id: `q_${questionIndex}_${item.id}_meaning`,
    item,
    mode: 'meaning',
    promptLabel: 'Pilih Arti Kanji',
    promptPrimary: example.jp,
    promptSecondary: example.furigana,
    promptExample: example,
    options: shuffleArray([correctOption, ...distractors.slice(0, 3)]),
    correctOption,
    speakText: example.furigana || example.jp,
  };
}

function buildComposeQuestion(
  item: KanjiItem,
  allItems: KanjiItem[],
  questionIndex: number,
): KanjiQuestion {
  const example =
    item.examples.find((ex) => ex.jp.includes(item.kanji)) ??
    item.examples[0] ?? {
      jp: item.kanji,
      furigana: item.onyomi[0] ?? item.kunyomi[0] ?? '',
      meaning_id: item.meaning_id,
    };

  const maskedWord = example.jp.includes(item.kanji)
    ? example.jp.split(item.kanji).join('＿')
    : `＿ (${item.meaning_id})`;

  const correctOption = item.kanji;
  const seen = new Set<string>([correctOption]);
  const distractors: string[] = [];

  for (const other of shuffleArray(allItems)) {
    if (other.id === item.id) continue;
    if (seen.has(other.kanji)) continue;
    if (maskedWord.includes(other.kanji)) continue;
    seen.add(other.kanji);
    distractors.push(other.kanji);
    if (distractors.length >= 3) break;
  }

  if (distractors.length < 3) {
    for (const other of shuffleArray(allItems)) {
      if (seen.has(other.kanji)) continue;
      seen.add(other.kanji);
      distractors.push(other.kanji);
      if (distractors.length >= 3) break;
    }
  }

  return {
    id: `q_${questionIndex}_${item.id}_compose`,
    item,
    mode: 'compose',
    promptLabel: 'Susun Kata',
    promptPrimary: maskedWord,
    promptSecondary: `${example.furigana} · ${example.meaning_id}`,
    promptExample: example,
    options: shuffleArray([correctOption, ...distractors.slice(0, 3)]),
    correctOption,
    speakText: example.furigana || example.jp,
  };
}

export interface BuildKanjiQuestionsParams {
  items: KanjiItem[];
  mode: KanjiPracticeMode;
  dueIds?: string[];
  fixedItemIds?: string[];
  prioritizeIds?: string[];
}

/**
 * Menyusun daftar soal sesi latihan (maksimal 10 soal) dengan 1 jawaban benar pasti.
 */
export function buildKanjiQuestions({
  items,
  mode,
  dueIds,
  fixedItemIds,
  prioritizeIds,
}: BuildKanjiQuestionsParams): KanjiQuestion[] {
  if (items.length === 0) return [];

  let pool: KanjiItem[] = [...items];

  if (fixedItemIds && fixedItemIds.length > 0) {
    const fixedSet = new Set(fixedItemIds);
    const filtered = items.filter((it) => fixedSet.has(it.id));
    if (filtered.length > 0) {
      pool = filtered;
    }
  }

  if (mode === 'daily_review') {
    const dueSet = new Set(dueIds ?? []);
    pool = pool.filter((it) => dueSet.has(it.id));
    if (pool.length === 0) {
      return [];
    }
  }

  let selectedItems: KanjiItem[];
  if (prioritizeIds && prioritizeIds.length > 0) {
    const prioritySet = new Set(prioritizeIds);
    const prioritized = shuffleArray(pool.filter((it) => prioritySet.has(it.id)));
    const rest = shuffleArray(pool.filter((it) => !prioritySet.has(it.id)));
    selectedItems = [...prioritized, ...rest].slice(0, KANJI_SESSION_QUESTION_COUNT);
  } else {
    selectedItems = shuffleArray(pool).slice(0, KANJI_SESSION_QUESTION_COUNT);
  }

  const mixModes: Array<Exclude<KanjiPracticeMode, 'dash' | 'daily_review'>> = [
    'reading',
    'meaning',
    'compose',
  ];

  return selectedItems.map((item, idx) => {
    const subMode =
      mode === 'dash' || mode === 'daily_review'
        ? mixModes[idx % mixModes.length]
        : mode;

    if (subMode === 'reading') {
      return buildReadingQuestion(item, items, idx);
    }
    if (subMode === 'meaning') {
      return buildMeaningQuestion(item, items, idx);
    }
    return buildComposeQuestion(item, items, idx);
  });
}

export interface FinalizeKanjiSessionParams {
  stepId: number;
  mode: KanjiPracticeMode;
  materialIds: string[];
  stars: number;
  score: number;
  xpEarned: number;
}

/**
 * Menyimpan hasil sesi ke Firestore via saveProgress('kanji', ...) dan memberi XP + streak.
 */
export async function finalizeKanjiSession(
  params: FinalizeKanjiSessionParams,
): Promise<void> {
  const safeMaterials =
    params.materialIds.length > 0 ? params.materialIds : ['BASIC'];
  const contentId = `${params.mode}_step${params.stepId}`;

  await saveProgress('kanji', contentId, {
    stepId: params.stepId,
    materialIds: safeMaterials,
    stars: params.stars,
    score: params.score,
  });

  if (params.xpEarned > 0) {
    await addXp(params.xpEarned);
  }

  await updateStreak();
  await evaluateAndAwardBadges().catch((err) => {
    console.error('Evaluasi Halaman Buku seusai sesi kanji gagal:', err);
  });
}
