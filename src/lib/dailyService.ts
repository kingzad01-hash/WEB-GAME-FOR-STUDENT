import {
  Timestamp,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { getEffectiveNow, previousDayKeyFor } from './date';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { loadKaiwaStepScenes } from './kaiwaService';
import {
  fetchUserKanjiMastery,
  getDueKanjiIds,
  loadKanjiStepData,
} from './kanjiService';
import { KANJI_SESSION_QUESTION_COUNT } from './kanjiSession';
import { loadDokkaiStepCases } from './dokkaiService';
import { MIN_STEP, calculateLevel, clampStep } from './progression';
import type {
  DailyChallengePlan,
  DailyTaskEntry,
  DailyTaskId,
  KanjiMasteryDoc,
  KanjiPracticeMode,
  UserDailyDoc,
  UserProfile,
} from '../types/app';

export const DAILY_STEP_XP = 20;
export const DAILY_ALL_DONE_BONUS_XP = 30;
export const DAILY_STREAK_BONUS_PER_DAY = 5;
export const DAILY_STREAK_BONUS_CAP = 7;
export const DAILY_MAX_XP = 125;

export const KAIWA_DAILY_MIN_STARS = 2;
export const DOKKAI_DAILY_MIN_STARS = 1;

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Pengguna belum masuk ke akun Google.');
  }
  return uid;
}

function parseTimestamp(value: unknown): Date | undefined {
  if (value instanceof Timestamp) return value.toDate();
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  if (value instanceof Date) return value;
  return undefined;
}

/**
 * Fungsi hash string deterministik FNV-1a 32-bit tak bertanda.
 */
export function hashString(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function deterministicPickIds(ids: string[], seedStr: string): string[] {
  const copy = [...ids].sort();
  let state = hashString(seedStr) || 1;
  const nextRand = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(nextRand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Menghitung XP bonus penyelesaian 3 langkah hari ini:
 * 20*3 + 30 + min(streak, 7)*5 (maksimal 125 XP/hari).
 */
export function calculateDailyXpEarned(streakAfterCompletion: number): number {
  const safeStreak = Math.max(1, Math.floor(streakAfterCompletion));
  const base = DAILY_STEP_XP * 3 + DAILY_ALL_DONE_BONUS_XP;
  const streakBonus =
    Math.min(safeStreak, DAILY_STREAK_BONUS_CAP) * DAILY_STREAK_BONUS_PER_DAY;
  return Math.min(DAILY_MAX_XP, base + streakBonus);
}

/**
 * Memuat konten dengan fallback mundur ke STEP sebelumnya (minimal STEP 2)
 * bila STEP kelas aktif belum memiliki konten yang diminta.
 */
async function loadStepWithFallback<T>(
  startStep: number,
  loader: (stepId: number) => Promise<T>,
  isUsable: (value: T) => boolean,
): Promise<{ stepId: number; value: T } | null> {
  const safeStart = clampStep(startStep, MIN_STEP);
  for (let step = safeStart; step >= MIN_STEP; step -= 1) {
    try {
      const value = await loader(step);
      if (isUsable(value)) {
        return { stepId: step, value };
      }
    } catch {
      // Lanjut mencoba STEP sebelumnya
    }
  }
  return null;
}

/**
 * Menyusun rencana 3 Langkah Hari Ini deterministik dari STEP kelas (config/class.currentStep).
 * TIDAK bergantung pada getUnlockedMax.
 */
export async function buildDailyPlan(
  classStepRaw: number,
  dayKeyStr: string,
  weekKeyStr: string,
): Promise<DailyChallengePlan> {
  const classStep = clampStep(classStepRaw, MIN_STEP);

  let masteryMap: Record<string, KanjiMasteryDoc> = {};
  try {
    masteryMap = await fetchUserKanjiMastery();
  } catch {
    masteryMap = {};
  }

  const [kanjiRes, kaiwaRes, dokkaiMiniRes] = await Promise.all([
    loadStepWithFallback(
      classStep,
      loadKanjiStepData,
      (items) => Array.isArray(items) && items.length > 0,
    ),
    loadStepWithFallback(
      classStep,
      loadKaiwaStepScenes,
      (scenes) => Array.isArray(scenes) && scenes.length > 0,
    ),
    loadStepWithFallback(
      classStep,
      loadDokkaiStepCases,
      (cases) => Array.isArray(cases) && cases.some((c) => c.mini === true),
    ),
  ]);

  const dokkaiFinalRes =
    dokkaiMiniRes ??
    (await loadStepWithFallback(
      classStep,
      loadDokkaiStepCases,
      (cases) => Array.isArray(cases) && cases.length > 0,
    ));

  // 1) Kanji: 10 soal dari kanji STEP aktif (campur SRS jatuh tempo)
  let kanjiPlan: DailyChallengePlan['kanji'] = null;
  if (kanjiRes) {
    const items = kanjiRes.value;
    const dueIds = getDueKanjiIds(items, masteryMap, getEffectiveNow());
    const dueSet = new Set(dueIds);
    const orderedDue = deterministicPickIds(dueIds, `${dayKeyStr}:due`);
    const orderedRest = deterministicPickIds(
      items.filter((it) => !dueSet.has(it.id)).map((it) => it.id),
      `${dayKeyStr}:kanji`,
    );
    const fixedItemIds = [...orderedDue, ...orderedRest].slice(
      0,
      KANJI_SESSION_QUESTION_COUNT,
    );
    const kanjiModes: Array<
      Exclude<KanjiPracticeMode, 'dash' | 'daily_review'>
    > = ['reading', 'meaning', 'compose'];
    const mode = kanjiModes[hashString(`${dayKeyStr}k`) % kanjiModes.length];

    kanjiPlan = {
      stepId: kanjiRes.stepId,
      mode,
      fixedItemIds,
      dueCount: orderedDue.slice(0, KANJI_SESSION_QUESTION_COUNT).length,
      totalQuestions: fixedItemIds.length,
    };
  }

  // 2) Kaiwa: indeks hash(dayKey) % jumlahScene; selesai jika >= 2 bintang
  let kaiwaPlan: DailyChallengePlan['kaiwa'] = null;
  if (kaiwaRes) {
    const scenes = kaiwaRes.value;
    const idx = hashString(dayKeyStr) % scenes.length;
    kaiwaPlan = {
      stepId: kaiwaRes.stepId,
      scene: scenes[idx],
      minStars: KAIWA_DAILY_MIN_STARS,
    };
  }

  // 3) Dokkai: kasus mini dengan indeks hash(dayKey + 'd') % jumlahKasusMini; selesai jika >= 1 bintang
  let dokkaiPlan: DailyChallengePlan['dokkai'] = null;
  if (dokkaiFinalRes) {
    const miniPool = dokkaiFinalRes.value.filter((c) => c.mini === true);
    const pool = miniPool.length > 0 ? miniPool : dokkaiFinalRes.value;
    const idx = hashString(`${dayKeyStr}d`) % pool.length;
    dokkaiPlan = {
      stepId: dokkaiFinalRes.stepId,
      caseData: pool[idx],
      minStars: DOKKAI_DAILY_MIN_STARS,
    };
  }

  return {
    dayKey: dayKeyStr,
    weekKey: weekKeyStr,
    classStep,
    kanji: kanjiPlan,
    kaiwa: kaiwaPlan,
    dokkai: dokkaiPlan,
  };
}

export function createEmptyUserDailyDoc(dayKeyStr: string): UserDailyDoc {
  return {
    dayKey: dayKeyStr,
    tasks: {},
    allDone: false,
    xpEarned: 0,
  };
}

export function isAllDailyTasksDone(docData: UserDailyDoc): boolean {
  return Boolean(
    docData.tasks.kanji?.done &&
      docData.tasks.kaiwa?.done &&
      docData.tasks.dokkai?.done,
  );
}

export function countDoneDailyTasks(docData: UserDailyDoc): number {
  let count = 0;
  if (docData.tasks.kanji?.done) count += 1;
  if (docData.tasks.kaiwa?.done) count += 1;
  if (docData.tasks.dokkai?.done) count += 1;
  return count;
}

/**
 * Membaca status Langkah Hari Ini milik pengguna dari users/{uid}/daily/{dayKey}.
 */
export async function fetchUserDailyDoc(
  dayKeyStr: string,
): Promise<UserDailyDoc> {
  const uid = requireUid();
  const path = `users/${uid}/daily/${dayKeyStr}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'daily', dayKeyStr));
    if (!snap.exists()) {
      return createEmptyUserDailyDoc(dayKeyStr);
    }
    const raw = snap.data() as Record<string, unknown>;
    const rawTasks = (raw.tasks ?? {}) as Record<string, unknown>;
    const parseTask = (id: DailyTaskId): DailyTaskEntry | undefined => {
      const entry = rawTasks[id] as Record<string, unknown> | undefined;
      if (!entry || typeof entry !== 'object') return undefined;
      return {
        done: Boolean(entry.done),
        score:
          typeof entry.score === 'number'
            ? Math.max(0, Math.round(entry.score))
            : 0,
        at: parseTimestamp(entry.at),
      };
    };

    const tasks: UserDailyDoc['tasks'] = {};
    const kanjiTask = parseTask('kanji');
    const kaiwaTask = parseTask('kaiwa');
    const dokkaiTask = parseTask('dokkai');
    if (kanjiTask) tasks.kanji = kanjiTask;
    if (kaiwaTask) tasks.kaiwa = kaiwaTask;
    if (dokkaiTask) tasks.dokkai = dokkaiTask;

    return {
      dayKey: dayKeyStr,
      tasks,
      allDone: raw.allDone === true,
      xpEarned:
        typeof raw.xpEarned === 'number' ? Math.max(0, Math.floor(raw.xpEarned)) : 0,
      completedAt: parseTimestamp(raw.completedAt),
    };
  } catch (error) {
    console.error('Gagal memuat status Langkah Hari Ini:', error);
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Menyimpan hasil satu langkah ke users/{uid}/daily/{dayKey} menggunakan set(..., { merge: true }).
 * Langkah yang sudah done tidak dikembalikan ke false maupun memberi XP tambahan saat diulang.
 */
export async function recordDailyTaskCompletion(params: {
  dayKeyStr: string;
  taskId: DailyTaskId;
  done: boolean;
  score: number;
  currentDoc: UserDailyDoc;
}): Promise<UserDailyDoc> {
  const uid = requireUid();
  const path = `users/${uid}/daily/${params.dayKeyStr}`;
  const prevTask = params.currentDoc.tasks[params.taskId];
  const wasDone = prevTask?.done === true;

  // Jika langkah sudah done sebelumnya, jangan menulis ulang atau memberi XP tambahan
  if (wasDone) {
    return params.currentDoc;
  }

  const nextScore = Math.max(
    prevTask?.score ?? 0,
    Math.max(0, Math.round(params.score)),
  );
  const nextTaskEntry = {
    done: Boolean(params.done),
    score: nextScore,
    at: serverTimestamp(),
  };

  try {
    await setDoc(
      doc(db, 'users', uid, 'daily', params.dayKeyStr),
      {
        tasks: {
          [params.taskId]: nextTaskEntry,
        },
      },
      { merge: true },
    );

    return {
      ...params.currentDoc,
      tasks: {
        ...params.currentDoc.tasks,
        [params.taskId]: {
          done: Boolean(params.done),
          score: nextScore,
          at: new Date(),
        },
      },
    };
  } catch (error) {
    console.error('Gagal menyimpan progres langkah harian:', error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Menjalankan SATU writeBatch otomatis saat ketiga langkah done dan allDone belum true:
 * 1) users/{uid}/daily/{dayKey} (allDone=true, xpEarned, completedAt)
 * 2) leaderboard/{uid} (username, avatarId, showOnBoard, hiddenByAdmin, weeklyXp, weekKey, totalXp, daysCompleted, lastCompletedDay, updatedAt, streak)
 * 3) dailyBoard/{dayKey}/students/{uid} (username, avatarId, xpEarned, level, showOnBoard, completedAt)
 * + menyinkronkan XP dan streak pada users/{uid}.
 */
export async function completeAllDailyStepsBatch(params: {
  dayKeyStr: string;
  weekKeyStr: string;
  userProfile: UserProfile;
  dailyDoc: UserDailyDoc;
}): Promise<{
  updatedDaily: UserDailyDoc;
  xpEarned: number;
  streak: number;
  grantedRareLeaf: boolean;
}> {
  const uid = requireUid();
  const { dayKeyStr, weekKeyStr, userProfile, dailyDoc } = params;

  if (!isAllDailyTasksDone(dailyDoc)) {
    throw new Error('Ketiga langkah hari ini belum semuanya tuntas.');
  }

  if (dailyDoc.allDone) {
    return {
      updatedDaily: dailyDoc,
      xpEarned: dailyDoc.xpEarned,
      streak: Math.max(1, userProfile.streak?.count ?? 1),
      grantedRareLeaf: (userProfile.streak?.count ?? 0) >= 7,
    };
  }

  const lbRef = doc(db, 'leaderboard', uid);
  const dailyRef = doc(db, 'users', uid, 'daily', dayKeyStr);
  const dailyBoardRef = doc(db, 'dailyBoard', dayKeyStr, 'students', uid);
  const userRef = doc(db, 'users', uid);

  const safeUsername =
    userProfile.usernameLower || userProfile.username || 'pengelana';
  const safeAvatarId =
    typeof userProfile.avatarId === 'number' &&
    userProfile.avatarId >= 1 &&
    userProfile.avatarId <= 8
      ? Math.floor(userProfile.avatarId)
      : 1;
  const safeShowOnBoard = userProfile.settings?.showOnBoard !== false;
  const yesterdayStr = previousDayKeyFor(dayKeyStr);

  try {
    const lbSnap = await getDoc(lbRef);
    const prevLb = lbSnap.exists()
      ? (lbSnap.data() as Record<string, unknown>)
      : null;

    const prevLastDay =
      typeof prevLb?.lastCompletedDay === 'string'
        ? prevLb.lastCompletedDay
        : null;

    // Jika leaderboard sudah mencatat hari yang sama, hindari duplikasi write
    if (prevLastDay === dayKeyStr) {
      const alreadyXp = Math.max(95, dailyDoc.xpEarned || 95);
      const existingStreak =
        typeof prevLb?.streak === 'number' ? Math.max(1, prevLb.streak) : 1;
      return {
        updatedDaily: {
          ...dailyDoc,
          allDone: true,
          xpEarned: alreadyXp,
        },
        xpEarned: alreadyXp,
        streak: existingStreak,
        grantedRareLeaf: existingStreak >= 7,
      };
    }

    const prevStreak =
      typeof prevLb?.streak === 'number' && prevLb.streak >= 1
        ? Math.floor(prevLb.streak)
        : 0;
    const prevWeekKey =
      typeof prevLb?.weekKey === 'string' ? prevLb.weekKey : '';
    const prevWeeklyXp =
      typeof prevLb?.weeklyXp === 'number' ? Math.max(0, prevLb.weeklyXp) : 0;
    const prevTotalXp =
      typeof prevLb?.totalXp === 'number' ? Math.max(0, prevLb.totalXp) : 0;
    const prevDays =
      typeof prevLb?.daysCompleted === 'number'
        ? Math.max(0, Math.floor(prevLb.daysCompleted))
        : 0;
    const prevHidden =
      typeof prevLb?.hiddenByAdmin === 'boolean' ? prevLb.hiddenByAdmin : false;

    const nextStreak = prevLastDay === yesterdayStr ? prevStreak + 1 : 1;
    const xpEarned = calculateDailyXpEarned(nextStreak);
    const nextWeeklyXp =
      (prevWeekKey === weekKeyStr ? prevWeeklyXp : 0) + xpEarned;
    const nextTotalXp = prevTotalXp + xpEarned;
    const nextDaysCompleted = prevLb ? prevDays + 1 : 1;

    const nextUserXp = Math.max(0, (userProfile.xp ?? 0) + xpEarned);
    const nextUserLevel = calculateLevel(nextUserXp);
    const baseProfileStreak =
      userProfile.streak?.lastDate === dayKeyStr
        ? Math.max(1, userProfile.streak?.count ?? 1)
        : userProfile.streak?.lastDate === yesterdayStr
          ? Math.max(1, (userProfile.streak?.count ?? 0) + 1)
          : 1;
    const nextProfileStreakCount = Math.max(baseProfileStreak, nextStreak);

    const batch = writeBatch(db);

    // 1) users/{uid}/daily/{dayKey}
    batch.set(
      dailyRef,
      {
        allDone: true,
        xpEarned,
        completedAt: serverTimestamp(),
      },
      { merge: true },
    );

    // 2) leaderboard/{uid}
    batch.set(lbRef, {
      username: safeUsername,
      avatarId: safeAvatarId,
      showOnBoard: safeShowOnBoard,
      hiddenByAdmin: prevHidden,
      weeklyXp: nextWeeklyXp,
      weekKey: weekKeyStr,
      totalXp: nextTotalXp,
      daysCompleted: nextDaysCompleted,
      lastCompletedDay: dayKeyStr,
      streak: nextStreak,
      updatedAt: serverTimestamp(),
    });

    // 3) dailyBoard/{dayKey}/students/{uid}
    batch.set(dailyBoardRef, {
      username: safeUsername,
      avatarId: safeAvatarId,
      xpEarned,
      level: nextUserLevel,
      showOnBoard: safeShowOnBoard,
      completedAt: serverTimestamp(),
    });

    // 4) Sinkronkan XP & streak profil pengguna agar tampil langsung di Api Unggun & Profil
    batch.update(userRef, {
      xp: nextUserXp,
      level: nextUserLevel,
      streak: {
        count: nextProfileStreakCount,
        lastDate: dayKeyStr,
      },
    });

    await batch.commit();

    return {
      updatedDaily: {
        ...dailyDoc,
        allDone: true,
        xpEarned,
        completedAt: new Date(),
      },
      xpEarned,
      streak: nextStreak,
      grantedRareLeaf: nextStreak >= 7,
    };
  } catch (error) {
    console.error('Gagal menuntaskan batch Langkah Hari Ini:', error);
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/daily/${dayKeyStr}`);
  }
}
