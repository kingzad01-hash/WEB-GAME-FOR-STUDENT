import {
  Timestamp,
  collection,
  doc,
  getDocs,
  runTransaction,
} from 'firebase/firestore';
import {
  ContentUnavailableError,
  getKanji,
} from './contentService';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import type { KanjiItem, KanjiMasteryDoc } from '../types/app';

export { getKanji };

/** Interval Leitner 5 box (hari): box 1..5 -> 0, 1, 2, 4, 8 */
export const LEITNER_INTERVAL_DAYS = [0, 1, 2, 4, 8] as const;

export class KanjiContentUnavailableError extends Error {
  readonly stepId: number;

  constructor(stepId: number, message = 'Konten segera hadir') {
    super(message);
    this.name = 'KanjiContentUnavailableError';
    this.stepId = stepId;
  }
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Pengguna belum masuk ke akun Google.');
  }
  return uid;
}

function parseTimestampToDate(value: unknown): Date {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  if (value instanceof Date) {
    return value;
  }
  return new Date(0);
}

/**
 * Memuat daftar kanji untuk suatu STEP dari Firestore (content/stepXX_kanji berstatus published),
 * menggunakan cache memori & IndexedDB serta melempar KanjiContentUnavailableError jika belum tersedia.
 */
export async function loadKanjiStepData(stepId: number): Promise<KanjiItem[]> {
  const safeStep = Math.floor(stepId);
  try {
    return await getKanji(safeStep);
  } catch (error) {
    if (error instanceof ContentUnavailableError) {
      throw new KanjiContentUnavailableError(safeStep, error.message);
    }
    throw error;
  }
}

/**
 * Membaca seluruh catatan SRS Leitner pengguna dari users/{uid}/kanjiMastery.
 */
export async function fetchUserKanjiMastery(): Promise<
  Record<string, KanjiMasteryDoc>
> {
  const uid = requireUid();
  const path = `users/${uid}/kanjiMastery`;

  try {
    const snapshot = await getDocs(collection(db, 'users', uid, 'kanjiMastery'));
    const result: Record<string, KanjiMasteryDoc> = {};

    snapshot.forEach((docSnap) => {
      const raw = docSnap.data();
      const box =
        typeof raw.box === 'number' && raw.box >= 1 && raw.box <= 5
          ? Math.floor(raw.box)
          : 1;
      const correct =
        typeof raw.correct === 'number' && raw.correct >= 0
          ? Math.floor(raw.correct)
          : 0;
      const wrong =
        typeof raw.wrong === 'number' && raw.wrong >= 0
          ? Math.floor(raw.wrong)
          : 0;

      result[docSnap.id] = {
        kanjiId: docSnap.id,
        box,
        nextReview: parseTimestampToDate(raw.nextReview),
        correct,
        wrong,
      };
    });

    return result;
  } catch (error) {
    console.error('Gagal memuat catatan kanjiMastery:', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Mengembalikan daftar kanjiId yang sudah jatuh tempo SRS (nextReview <= now).
 */
export function getDueKanjiIds(
  items: KanjiItem[],
  masteryMap: Record<string, KanjiMasteryDoc>,
  now: Date = new Date(),
): string[] {
  const nowMs = now.getTime();
  return items
    .filter((item) => {
      const entry = masteryMap[item.id];
      return Boolean(entry && entry.nextReview.getTime() <= nowMs);
    })
    .map((item) => item.id);
}

/**
 * Menghitung box dan waktu ulasan berikutnya berdasarkan Leitner 5 box:
 * Benar -> min(5, box + 1); Salah -> box = 1.
 * Interval hari: [0, 1, 2, 4, 8].
 */
export function computeNextLeitnerState(
  currentBox: number | undefined,
  isCorrect: boolean,
  now: Date = new Date(),
): { box: number; nextReview: Date } {
  const baseBox =
    typeof currentBox === 'number' && currentBox >= 1 && currentBox <= 5
      ? Math.floor(currentBox)
      : 1;

  const nextBox = isCorrect ? Math.min(5, baseBox + 1) : 1;
  const intervalDays = LEITNER_INTERVAL_DAYS[nextBox - 1] ?? 0;
  const nextReview = new Date(now.getTime() + intervalDays * 24 * 60 * 60 * 1000);

  return { box: nextBox, nextReview };
}

/**
 * Menyimpan hasil jawaban satu kanji ke users/{uid}/kanjiMastery/{kanjiId}.
 */
export async function recordKanjiAnswerSRS(
  kanjiId: string,
  isCorrect: boolean,
): Promise<KanjiMasteryDoc> {
  const uid = requireUid();
  const path = `users/${uid}/kanjiMastery/${kanjiId}`;

  try {
    return await runTransaction(db, async (tx) => {
      const ref = doc(db, 'users', uid, 'kanjiMastery', kanjiId);
      const snap = await tx.get(ref);
      const existing = snap.exists() ? snap.data() : null;

      const currentBox =
        existing && typeof existing.box === 'number' ? existing.box : undefined;
      const prevCorrect =
        existing && typeof existing.correct === 'number' ? existing.correct : 0;
      const prevWrong =
        existing && typeof existing.wrong === 'number' ? existing.wrong : 0;

      const { box, nextReview } = computeNextLeitnerState(currentBox, isCorrect);
      const nextCorrect = Math.min(100000, prevCorrect + (isCorrect ? 1 : 0));
      const nextWrong = Math.min(100000, prevWrong + (isCorrect ? 0 : 1));

      tx.set(ref, {
        box,
        nextReview: Timestamp.fromDate(nextReview),
        correct: nextCorrect,
        wrong: nextWrong,
      });

      return {
        kanjiId,
        box,
        nextReview,
        correct: nextCorrect,
        wrong: nextWrong,
      };
    });
  } catch (error) {
    console.error(`Gagal memperbarui SRS untuk ${kanjiId}:`, error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
