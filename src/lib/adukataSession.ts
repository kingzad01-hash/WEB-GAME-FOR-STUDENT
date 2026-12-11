import type {
  DuelAnswer,
  KanjiBattleQuestion,
  KanjiBattleQuestionType,
  KanjiItem,
} from '../types/app';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_REGEX = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

export const DUEL_ROUNDS = 10;
export const DUEL_ROUND_SECONDS = 10;
export const DUEL_HOST_ADVANCE_SECONDS = 12;
export const DUEL_INACTIVE_CLAIM_SECONDS = 20;
export const DUEL_ROOM_EXPIRY_MS = 60 * 60 * 1000;
export const DUEL_HEARTBEAT_MS = 5000;

export const ELO_INITIAL = 1000;
export const ELO_MIN = 100;
export const ELO_K = 24;

export const DUEL_XP_WIN = 15;
export const DUEL_XP_DRAW = 8;
export const DUEL_XP_LOSS = 5;
export const DUEL_DAILY_MAX_COUNT = 3;

const QUESTION_TYPES: readonly KanjiBattleQuestionType[] = [
  'kanji_to_reading',
  'kanji_to_meaning',
  'meaning_to_kanji',
  'reading_to_kanji',
];

/**
 * Menormalisasi kode ruangan (huruf besar, buang spasi/karakter non-alfanumerik).
 */
export function normalizeRoomCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_REGEX.test(code);
}

/**
 * Menghasilkan kode ruangan acak 6 karakter tanpa 0, O, 1, I.
 */
export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(Math.random() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx];
  }
  return code;
}

/**
 * PRNG deterministik Mulberry32 berbasis benih integer 32-bit.
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function nextRandom(): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function deterministicShuffle<T>(
  input: readonly T[],
  rng: () => number,
): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildSingleDeterministicQuestion(
  item: KanjiItem,
  allStepItems: KanjiItem[],
  roundIndex: number,
  type: KanjiBattleQuestionType,
  rng: () => number,
): KanjiBattleQuestion {
  if (type === 'kanji_to_reading') {
    const correctOption = item.onyomi[0] ?? item.kunyomi[0] ?? 'ー';
    const forbidden = new Set<string>([...item.onyomi, ...item.kunyomi]);
    const seen = new Set<string>([correctOption]);
    const distractors: string[] = [];

    const tryAdd = (val: string | undefined) => {
      if (!val || forbidden.has(val) || seen.has(val)) return;
      seen.add(val);
      distractors.push(val);
    };

    for (const d of deterministicShuffle(item.distractors, rng)) {
      if (distractors.length >= 3) break;
      tryAdd(d);
    }
    for (const other of deterministicShuffle(allStepItems, rng)) {
      if (distractors.length >= 3) break;
      if (other.id === item.id) continue;
      tryAdd(other.onyomi[0] ?? other.kunyomi[0]);
    }
    for (const other of deterministicShuffle(allStepItems, rng)) {
      if (distractors.length >= 3) break;
      if (other.id === item.id) continue;
      for (const r of [...other.onyomi, ...other.kunyomi]) {
        if (distractors.length >= 3) break;
        tryAdd(r);
      }
    }

    return {
      id: `duel_r${roundIndex}_${item.id}_${type}`,
      item,
      type,
      promptLabel: 'Pilih Bacaan Kanji',
      promptPrimary: item.kanji,
      options: deterministicShuffle(
        [correctOption, ...distractors.slice(0, 3)],
        rng,
      ),
      correctOption,
      speakText: item.examples[0]?.furigana || correctOption,
    };
  }

  if (type === 'kanji_to_meaning') {
    const correctOption = item.meaning_id;
    const seen = new Set<string>([correctOption]);
    const distractors: string[] = [];

    for (const other of deterministicShuffle(allStepItems, rng)) {
      if (other.id === item.id || seen.has(other.meaning_id)) continue;
      seen.add(other.meaning_id);
      distractors.push(other.meaning_id);
      if (distractors.length >= 3) break;
    }

    return {
      id: `duel_r${roundIndex}_${item.id}_${type}`,
      item,
      type,
      promptLabel: 'Pilih Arti Kanji',
      promptPrimary: item.kanji,
      options: deterministicShuffle(
        [correctOption, ...distractors.slice(0, 3)],
        rng,
      ),
      correctOption,
      speakText:
        item.examples[0]?.furigana ||
        item.onyomi[0] ||
        item.kunyomi[0] ||
        item.kanji,
    };
  }

  if (type === 'meaning_to_kanji') {
    const correctOption = item.kanji;
    const seen = new Set<string>([correctOption]);
    const distractors: string[] = [];

    for (const other of deterministicShuffle(allStepItems, rng)) {
      if (
        other.id === item.id ||
        other.meaning_id === item.meaning_id ||
        seen.has(other.kanji)
      ) {
        continue;
      }
      seen.add(other.kanji);
      distractors.push(other.kanji);
      if (distractors.length >= 3) break;
    }

    return {
      id: `duel_r${roundIndex}_${item.id}_${type}`,
      item,
      type,
      promptLabel: 'Pilih Kanji yang Sesuai Artinya',
      promptPrimary: item.meaning_id,
      options: deterministicShuffle(
        [correctOption, ...distractors.slice(0, 3)],
        rng,
      ),
      correctOption,
      speakText:
        item.examples[0]?.furigana ||
        item.onyomi[0] ||
        item.kunyomi[0] ||
        item.kanji,
    };
  }

  // reading_to_kanji: hindari kanji lain yang memiliki bacaan identik
  const targetReading = item.onyomi[0] ?? item.kunyomi[0] ?? 'ー';
  const correctOption = item.kanji;
  const seen = new Set<string>([correctOption]);
  const distractors: string[] = [];

  for (const other of deterministicShuffle(allStepItems, rng)) {
    if (other.id === item.id || seen.has(other.kanji)) continue;
    const otherReadings = [...other.onyomi, ...other.kunyomi];
    if (otherReadings.includes(targetReading)) continue;
    seen.add(other.kanji);
    distractors.push(other.kanji);
    if (distractors.length >= 3) break;
  }

  if (distractors.length < 3) {
    for (const other of deterministicShuffle(allStepItems, rng)) {
      if (other.id === item.id || seen.has(other.kanji)) continue;
      seen.add(other.kanji);
      distractors.push(other.kanji);
      if (distractors.length >= 3) break;
    }
  }

  return {
    id: `duel_r${roundIndex}_${item.id}_${type}`,
    item,
    type,
    promptLabel: 'Pilih Kanji dari Bacaan Ini',
    promptPrimary: targetReading,
    options: deterministicShuffle(
      [correctOption, ...distractors.slice(0, 3)],
      rng,
    ),
    correctOption,
    speakText: item.examples[0]?.furigana || targetReading,
  };
}

/**
 * Menghasilkan daftar soal duel deterministik dari seed memakai mulberry32
 * sehingga host dan tamu menerima urutan soal & opsi yang persis sama.
 */
export function buildDeterministicDuelQuestions(
  stepItems: KanjiItem[],
  seed: number,
  rounds: number = DUEL_ROUNDS,
): KanjiBattleQuestion[] {
  if (stepItems.length === 0) return [];

  const sortedItems = [...stepItems].sort((a, b) => a.id.localeCompare(b.id));
  const rng = mulberry32(seed);
  const selectedItems: KanjiItem[] = [];

  while (selectedItems.length < rounds) {
    const batch = deterministicShuffle(sortedItems, rng);
    for (const item of batch) {
      if (selectedItems.length >= rounds) break;
      const last = selectedItems[selectedItems.length - 1];
      if (sortedItems.length > 1 && last && last.id === item.id) {
        continue;
      }
      selectedItems.push(item);
    }
  }

  return selectedItems.map((item, idx) => {
    const type = QUESTION_TYPES[Math.floor(rng() * QUESTION_TYPES.length)];
    return buildSingleDeterministicQuestion(item, sortedItems, idx, type, rng);
  });
}

/**
 * Skor ronde: jika benar = 100 + max(0, 50 - floor(ms / 200)), salah/habis waktu = 0.
 */
export function calculateRoundPoints(correct: boolean, ms: number): number {
  if (!correct) return 0;
  const safeMs = Math.max(0, Math.floor(ms));
  return 100 + Math.max(0, 50 - Math.floor(safeMs / 200));
}

export function sumDuelAnswersScore(
  answers: Record<string, DuelAnswer>,
): number {
  let total = 0;
  for (const ans of Object.values(answers)) {
    total += calculateRoundPoints(ans.correct, ans.ms);
  }
  return total;
}

export type DuelOutcome = 'win' | 'loss' | 'draw';

/**
 * Rumus Elo K=24 dengan batas minimum rating 100.
 */
export function calculateEloUpdate(
  myRating: number,
  opponentRating: number,
  outcome: DuelOutcome,
): { nextRating: number; delta: number } {
  const safeMy = Math.max(ELO_MIN, Math.round(myRating));
  const safeOpp = Math.max(ELO_MIN, Math.round(opponentRating));
  const expected = 1 / (1 + Math.pow(10, (safeOpp - safeMy) / 400));
  const actual = outcome === 'win' ? 1 : outcome === 'draw' ? 0.5 : 0;
  const rawDelta = Math.round(ELO_K * (actual - expected));
  const nextRating = Math.max(ELO_MIN, safeMy + rawDelta);
  return {
    nextRating,
    delta: nextRating - safeMy,
  };
}
