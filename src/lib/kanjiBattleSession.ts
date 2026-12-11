import {
  Timestamp,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { evaluateAndAwardBadges } from './badgeService';
import { dayKey } from './date';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { recordKanjiAnswerSRS } from './kanjiService';
import { calculateLevel } from './progression';
import { updateStreak } from './userService';
import type {
  KanjiBattleConfig,
  KanjiBattleDailyDoc,
  KanjiBattleProgressDoc,
  KanjiBattleQuestion,
  KanjiBattleQuestionType,
  KanjiBattleStage,
  KanjiItem,
  KanjiMasteryDoc,
  StartKanjiBattleOptions,
  UserProfile,
} from '../types/app';

export const BATTLE_PLAYER_MAX_HP = 5;
export const BATTLE_SHADOW_MAX_HP = 5;
export const BATTLE_GUARDIAN_MAX_HP = 10;
export const BATTLE_ROUND_SECONDS = 10;
export const BATTLE_CRITICAL_MS = 3000;
export const BATTLE_COMBO_THRESHOLD = 3;
export const BATTLE_MAX_LENS = 2;
export const BATTLE_MAX_EMBUN = 1;
export const BATTLE_DAILY_XP_CAP = 30;
export const BATTLE_XP_SHADOW = 8;
export const BATTLE_XP_GUARDIAN = 20;

export const BATTLE_STAGES: readonly KanjiBattleStage[] = [1, 2, 3, 4];

const QUESTION_TYPES: readonly KanjiBattleQuestionType[] = [
  'kanji_to_reading',
  'kanji_to_meaning',
  'meaning_to_kanji',
  'reading_to_kanji',
];

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Pengguna belum masuk ke akun Google.');
  }
  return uid;
}

function shuffleArray<T>(input: readonly T[]): T[] {
  const arr = [...input];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Fungsi publik untuk memulai sesi Menenangkan Bayangan (dipakai UI Kotoba & misi harian P12).
 */
export function startKanjiBattle(
  options: StartKanjiBattleOptions,
): KanjiBattleConfig {
  const safeStep = Math.max(2, Math.min(15, Math.floor(options.stepId)));
  const safeStage: KanjiBattleStage =
    options.stage === 1 ||
    options.stage === 2 ||
    options.stage === 3 ||
    options.stage === 4
      ? options.stage
      : 1;

  return {
    stepId: safeStep,
    stage: safeStage,
    onFinish: options.onFinish,
  };
}

export function getStageEnemyMaxHp(stage: KanjiBattleStage): number {
  return stage === 4 ? BATTLE_GUARDIAN_MAX_HP : BATTLE_SHADOW_MAX_HP;
}

export function getStageName(stage: KanjiBattleStage): string {
  if (stage === 4) return 'Penjaga Persinggahan';
  return `Bayangan ${stage}`;
}

/**
 * Menghitung bintang berdasarkan sisa semangat (hp) pemain saat menang:
 * >=4 = 3 bintang, >=2 = 2 bintang, >=1 = 1 bintang. Kalah = 0.
 */
export function calculateBattleStars(remainingHp: number, won: boolean): number {
  if (!won || remainingHp <= 0) return 0;
  if (remainingHp >= 4) return 3;
  if (remainingHp >= 2) return 2;
  return 1;
}

/**
 * Membagi kanji STEP menjadi 3 kelompok untuk Bayangan 1-3,
 * dan memakai seluruh kanji STEP untuk Penjaga Persinggahan (stage 4).
 */
export function getStageKanjiPool(
  stepItems: KanjiItem[],
  stage: KanjiBattleStage,
): KanjiItem[] {
  if (stepItems.length === 0) return [];
  if (stage === 4 || stepItems.length < 6) {
    return stepItems;
  }

  const chunkSize = Math.ceil(stepItems.length / 3);
  const start = (stage - 1) * chunkSize;
  const end = stage === 3 ? stepItems.length : Math.min(stepItems.length, start + chunkSize);
  const sliced = stepItems.slice(start, end);
  return sliced.length > 0 ? sliced : stepItems;
}

/**
 * Membangun 1 soal acak (4 tipe acak, 4 pilihan dengan 1 jawaban benar pasti).
 */
export function buildBattleRoundQuestion(
  stagePool: KanjiItem[],
  allStepItems: KanjiItem[],
  roundIndex: number,
  lastKanjiId?: string,
): KanjiBattleQuestion {
  const candidates =
    stagePool.length > 1 && lastKanjiId
      ? stagePool.filter((it) => it.id !== lastKanjiId)
      : stagePool;
  const item = candidates[Math.floor(Math.random() * candidates.length)] ?? stagePool[0];
  const type = QUESTION_TYPES[Math.floor(Math.random() * QUESTION_TYPES.length)];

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

    for (const d of shuffleArray(item.distractors)) {
      if (distractors.length >= 3) break;
      tryAdd(d);
    }
    for (const other of shuffleArray(allStepItems)) {
      if (distractors.length >= 3) break;
      if (other.id === item.id) continue;
      tryAdd(other.onyomi[0] ?? other.kunyomi[0]);
    }
    for (const other of shuffleArray(allStepItems)) {
      if (distractors.length >= 3) break;
      if (other.id === item.id) continue;
      for (const r of [...other.onyomi, ...other.kunyomi]) {
        if (distractors.length >= 3) break;
        tryAdd(r);
      }
    }

    return {
      id: `battle_r${roundIndex}_${item.id}_${type}`,
      item,
      type,
      promptLabel: 'Pilih Bacaan Kanji',
      promptPrimary: item.kanji,
      options: shuffleArray([correctOption, ...distractors.slice(0, 3)]),
      correctOption,
      speakText: item.examples[0]?.furigana || correctOption,
    };
  }

  if (type === 'kanji_to_meaning') {
    const correctOption = item.meaning_id;
    const seen = new Set<string>([correctOption]);
    const distractors: string[] = [];

    for (const other of shuffleArray(allStepItems)) {
      if (other.id === item.id || seen.has(other.meaning_id)) continue;
      seen.add(other.meaning_id);
      distractors.push(other.meaning_id);
      if (distractors.length >= 3) break;
    }

    return {
      id: `battle_r${roundIndex}_${item.id}_${type}`,
      item,
      type,
      promptLabel: 'Pilih Arti Kanji',
      promptPrimary: item.kanji,
      options: shuffleArray([correctOption, ...distractors.slice(0, 3)]),
      correctOption,
      speakText:
        item.examples[0]?.furigana || item.onyomi[0] || item.kunyomi[0] || item.kanji,
    };
  }

  if (type === 'meaning_to_kanji') {
    const correctOption = item.kanji;
    const seen = new Set<string>([correctOption]);
    const distractors: string[] = [];

    for (const other of shuffleArray(allStepItems)) {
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
      id: `battle_r${roundIndex}_${item.id}_${type}`,
      item,
      type,
      promptLabel: 'Pilih Kanji yang Sesuai Artinya',
      promptPrimary: item.meaning_id,
      options: shuffleArray([correctOption, ...distractors.slice(0, 3)]),
      correctOption,
      speakText:
        item.examples[0]?.furigana || item.onyomi[0] || item.kunyomi[0] || item.kanji,
    };
  }

  // reading_to_kanji: hindari pengecoh kanji lain yang juga memakai bacaan yang sama
  const targetReading = item.onyomi[0] ?? item.kunyomi[0] ?? 'ー';
  const correctOption = item.kanji;
  const seen = new Set<string>([correctOption]);
  const distractors: string[] = [];

  for (const other of shuffleArray(allStepItems)) {
    if (other.id === item.id || seen.has(other.kanji)) continue;
    const otherReadings = [...other.onyomi, ...other.kunyomi];
    if (otherReadings.includes(targetReading)) continue;
    seen.add(other.kanji);
    distractors.push(other.kanji);
    if (distractors.length >= 3) break;
  }

  if (distractors.length < 3) {
    for (const other of shuffleArray(allStepItems)) {
      if (other.id === item.id || seen.has(other.kanji)) continue;
      seen.add(other.kanji);
      distractors.push(other.kanji);
      if (distractors.length >= 3) break;
    }
  }

  return {
    id: `battle_r${roundIndex}_${item.id}_${type}`,
    item,
    type,
    promptLabel: 'Pilih Kanji dari Bacaan Ini',
    promptPrimary: targetReading,
    options: shuffleArray([correctOption, ...distractors.slice(0, 3)]),
    correctOption,
    speakText: item.examples[0]?.furigana || targetReading,
  };
}

/**
 * Integrasi SRS khusus Menenangkan Bayangan:
 * - Salah / waktu habis -> kanjiMastery box = 1.
 * - Benar -> hanya memajukan box jika kartu itu memang jatuh tempo (nextReview <= now).
 */
export async function applyBattleSrsUpdate(
  kanjiId: string,
  isCorrect: boolean,
  masteryMap: Record<string, KanjiMasteryDoc>,
): Promise<KanjiMasteryDoc | null> {
  if (!isCorrect) {
    return recordKanjiAnswerSRS(kanjiId, false);
  }

  const entry = masteryMap[kanjiId];
  const isDue = Boolean(entry && entry.nextReview.getTime() <= Date.now());
  if (!isDue) {
    return null;
  }

  return recordKanjiAnswerSRS(kanjiId, true);
}

/**
 * Membaca progres 4 stage Menenangkan Bayangan untuk suatu STEP.
 */
export async function fetchStepBattleProgress(
  stepId: number,
): Promise<Record<KanjiBattleStage, KanjiBattleProgressDoc>> {
  const uid = requireUid();
  const safeStep = Math.floor(stepId);

  try {
    const snaps = await Promise.all(
      BATTLE_STAGES.map((stage) =>
        getDoc(doc(db, 'users', uid, 'progress', `kanjiBattle_${safeStep}_${stage}`)),
      ),
    );

    const result = {} as Record<KanjiBattleStage, KanjiBattleProgressDoc>;
    BATTLE_STAGES.forEach((stage, idx) => {
      const snap = snaps[idx];
      if (!snap.exists()) {
        result[stage] = {
          stage,
          stars: 0,
          cleared: false,
          bestHp: 0,
        };
        return;
      }

      const raw = snap.data();
      const lastPlayed =
        raw.lastPlayed instanceof Timestamp
          ? raw.lastPlayed.toDate()
          : undefined;

      result[stage] = {
        stage,
        stars:
          typeof raw.stars === 'number'
            ? Math.max(0, Math.min(3, Math.floor(raw.stars)))
            : 0,
        cleared: Boolean(raw.cleared),
        bestHp:
          typeof raw.bestHp === 'number'
            ? Math.max(0, Math.min(BATTLE_PLAYER_MAX_HP, Math.floor(raw.bestHp)))
            : 0,
        lastPlayed,
      };
    });

    return result;
  } catch (error) {
    console.error('Gagal memuat progres Menenangkan Bayangan:', error);
    handleFirestoreError(
      error,
      OperationType.GET,
      `users/${uid}/progress/kanjiBattle_${safeStep}`,
    );
  }
}

/**
 * Membaca catatan XP battle hari ini (users/{uid}/battleDaily/{dayKey}).
 */
export async function fetchBattleDailyStatus(
  today: string = dayKey(),
): Promise<KanjiBattleDailyDoc> {
  const uid = requireUid();
  const path = `users/${uid}/battleDaily/${today}`;

  try {
    const snap = await getDoc(doc(db, 'users', uid, 'battleDaily', today));
    if (!snap.exists()) {
      return { xp: 0, rewardedStages: [], duelCount: 0, rewardedRooms: [] };
    }
    const raw = snap.data();
    return {
      xp:
        typeof raw.xp === 'number'
          ? Math.max(0, Math.min(BATTLE_DAILY_XP_CAP, Math.floor(raw.xp)))
          : 0,
      rewardedStages: Array.isArray(raw.rewardedStages)
        ? raw.rewardedStages.filter((v): v is string => typeof v === 'string')
        : [],
      duelCount:
        typeof raw.duelCount === 'number'
          ? Math.max(0, Math.floor(raw.duelCount))
          : 0,
      rewardedRooms: Array.isArray(raw.rewardedRooms)
        ? raw.rewardedRooms.filter((v): v is string => typeof v === 'string')
        : [],
    };
  } catch (error) {
    console.error('Gagal membaca battleDaily hari ini:', error);
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export interface FinalizeKanjiBattleParams {
  stepId: number;
  stage: KanjiBattleStage;
  won: boolean;
  remainingHp: number;
}

export interface FinalizeKanjiBattleOutcome {
  stars: number;
  xpAwarded: number;
  dailyXpUsed: number;
  alreadyRewardedToday: boolean;
  dailyCapReached: boolean;
}

/**
 * Menyimpan hasil battle ke:
 * - users/{uid}/progress/kanjiBattle_{stepId}_{stage} {stars, cleared, bestHp, lastPlayed}
 * - users/{uid}/battleDaily/{dayKey} {xp, rewardedStages}
 * - users/{uid}.xp (+ level) HANYA pada kemenangan pertama stage per hari (maks 30 XP/hari).
 * Tidak menyentuh leaderboard.weeklyXp atau totalXp.
 */
export async function finalizeKanjiBattle({
  stepId,
  stage,
  won,
  remainingHp,
}: FinalizeKanjiBattleParams): Promise<FinalizeKanjiBattleOutcome> {
  const uid = requireUid();
  const safeStep = Math.floor(stepId);
  const safeHp = Math.max(0, Math.min(BATTLE_PLAYER_MAX_HP, Math.floor(remainingHp)));
  const earnedStars = calculateBattleStars(safeHp, won);
  const today = dayKey();
  const stageKey = `${safeStep}_${stage}`;
  const progressDocId = `kanjiBattle_${safeStep}_${stage}`;
  const progressPath = `users/${uid}/progress/${progressDocId}`;

  try {
    const outcome = await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', uid);
      const dailyRef = doc(db, 'users', uid, 'battleDaily', today);
      const progRef = doc(db, 'users', uid, 'progress', progressDocId);

      const [userSnap, dailySnap, progSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(dailyRef),
        tx.get(progRef),
      ]);

      if (!userSnap.exists()) {
        throw new Error('Profil pengguna belum ditemukan.');
      }

      const prevProg = progSnap.exists() ? progSnap.data() : null;
      const prevStars =
        prevProg && typeof prevProg.stars === 'number' ? prevProg.stars : 0;
      const prevCleared = Boolean(prevProg?.cleared);
      const prevBestHp =
        prevProg && typeof prevProg.bestHp === 'number' ? prevProg.bestHp : 0;

      const nextStars = won ? Math.max(prevStars, earnedStars) : prevStars;
      const nextCleared = prevCleared || won;
      const nextBestHp = won ? Math.max(prevBestHp, safeHp) : prevBestHp;

      const dailyRaw = dailySnap.exists() ? dailySnap.data() : null;
      const currentDailyXp =
        dailyRaw && typeof dailyRaw.xp === 'number'
          ? Math.max(0, Math.min(BATTLE_DAILY_XP_CAP, Math.floor(dailyRaw.xp)))
          : 0;
      const rewardedStages = Array.isArray(dailyRaw?.rewardedStages)
        ? dailyRaw.rewardedStages.filter(
            (v: unknown): v is string => typeof v === 'string',
          )
        : [];

      const alreadyRewardedToday = rewardedStages.includes(stageKey);
      const dailyCapReachedBefore = currentDailyXp >= BATTLE_DAILY_XP_CAP;

      let xpAwarded = 0;
      let nextDailyXp = currentDailyXp;

      if (won && !alreadyRewardedToday && !dailyCapReachedBefore) {
        const baseXp = stage === 4 ? BATTLE_XP_GUARDIAN : BATTLE_XP_SHADOW;
        xpAwarded = Math.min(baseXp, BATTLE_DAILY_XP_CAP - currentDailyXp);
        nextDailyXp = currentDailyXp + xpAwarded;

        const nextRewardedStages = [...rewardedStages, stageKey].slice(0, 60);
        const existingDuelCount =
          typeof dailyRaw?.duelCount === 'number'
            ? Math.max(0, Math.floor(dailyRaw.duelCount))
            : undefined;
        const existingRewardedRooms = Array.isArray(dailyRaw?.rewardedRooms)
          ? dailyRaw.rewardedRooms.filter(
              (v: unknown): v is string => typeof v === 'string',
            )
          : undefined;

        tx.set(dailyRef, {
          xp: nextDailyXp,
          rewardedStages: nextRewardedStages,
          ...(existingDuelCount !== undefined
            ? { duelCount: existingDuelCount }
            : {}),
          ...(existingRewardedRooms !== undefined
            ? { rewardedRooms: existingRewardedRooms }
            : {}),
        });

        if (xpAwarded > 0) {
          const userData = userSnap.data() as UserProfile;
          const nextXp = Math.max(0, (userData.xp ?? 0) + xpAwarded);
          const nextLevel = calculateLevel(nextXp);
          tx.update(userRef, {
            xp: nextXp,
            level: nextLevel,
          });
        }
      }

      tx.set(progRef, {
        stars: nextStars,
        cleared: nextCleared,
        bestHp: nextBestHp,
        lastPlayed: serverTimestamp(),
      });

      return {
        stars: earnedStars,
        xpAwarded,
        dailyXpUsed: nextDailyXp,
        alreadyRewardedToday,
        dailyCapReached: nextDailyXp >= BATTLE_DAILY_XP_CAP,
      };
    });

    if (won) {
      await updateStreak();
    }

    await evaluateAndAwardBadges().catch((err) => {
      console.error('Evaluasi Halaman Buku seusai battle kanji gagal:', err);
    });

    return outcome;
  } catch (error) {
    console.error('Gagal menyimpan hasil battle Menenangkan Bayangan:', error);
    handleFirestoreError(error, OperationType.WRITE, progressPath);
  }
}
