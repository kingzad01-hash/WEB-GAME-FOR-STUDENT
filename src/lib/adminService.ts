import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { dayKey, previousDayKeyFor, weekKey } from './date';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { clampStep, getUnlockedMax } from './progression';
import type {
  AdminDailyRecapData,
  AdminDoc,
  AdminLogEntry,
  AdminStudentDetail,
  AdminStudentProgressItem,
  AdminStudentRow,
  AnnouncementConfig,
  BattleBoardEntry,
  DuelRoom,
  LeaderboardEntry,
  SurveyAnswers,
  UserDailyDoc,
  UserProfile,
} from '../types/app';

const ONE_HOUR_MS = 60 * 60 * 1000;

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Pengguna belum masuk ke akun Google.');
  }
  return uid;
}

function toNullableDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (value instanceof Timestamp) return value.toDate();
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

function getLastNDaysKeys(endDayKey: string, count: number): string[] {
  const keys: string[] = [];
  let cursor = endDayKey;
  for (let i = 0; i < count; i += 1) {
    keys.push(cursor);
    cursor = previousDayKeyFor(cursor);
  }
  return keys;
}

function parseDayKeyToDate(dayKeyStr: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKeyStr)) return null;
  const [y, m, d] = dayKeyStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

function resolveLastActiveDate(
  profile: UserProfile,
  leaderboardUpdatedAt?: Date | null,
): Date | null {
  const candidates: number[] = [];
  if (profile.streak?.lastDate) {
    const parsed = parseDayKeyToDate(profile.streak.lastDate);
    if (parsed) candidates.push(parsed.getTime());
  }
  const created = toNullableDate(profile.createdAt);
  if (created) candidates.push(created.getTime());
  const surveyAt = toNullableDate(profile.onboarding?.surveyAt);
  if (surveyAt) candidates.push(surveyAt.getTime());
  const renamedAt = toNullableDate(profile.usernameChangedAt);
  if (renamedAt) candidates.push(renamedAt.getTime());
  if (leaderboardUpdatedAt) candidates.push(leaderboardUpdatedAt.getTime());

  if (candidates.length === 0) return null;
  return new Date(Math.max(...candidates));
}

export async function logAdminAction(
  action: string,
  target: string,
): Promise<void> {
  const adminUid = auth.currentUser?.uid;
  if (!adminUid) return;

  const safeAction = action.trim().slice(0, 80) || 'admin_action';
  const safeTarget = target.trim().slice(0, 200) || '-';

  try {
    await addDoc(collection(db, 'adminLogs'), {
      adminUid,
      action: safeAction,
      target: safeTarget,
      at: serverTimestamp(),
    });
  } catch (error) {
    console.error('Gagal mencatat log admin:', error);
  }
}

export async function fetchDashboardSummary(classStep: number): Promise<{
  totalStudents: number;
  completedTodayCount: number;
  activeLast7DaysCount: number;
  currentStep: number;
  topWeeklyStudents: LeaderboardEntry[];
}> {
  const today = dayKey();
  const currentWeek = weekKey();
  const recentDayKeys = new Set(getLastNDaysKeys(today, 7));
  const sevenDaysAgoMs = Date.now() - 7 * 24 * 60 * 60 * 1000;

  try {
    const [usersSnap, todayBoardSnap, topWeeklySnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'dailyBoard', today, 'students')),
      getDocs(
        query(
          collection(db, 'leaderboard'),
          where('weekKey', '==', currentWeek),
          orderBy('weeklyXp', 'desc'),
          limit(10),
        ),
      ),
    ]);

    const todayDoneSet = new Set(todayBoardSnap.docs.map((d) => d.id));
    let activeLast7DaysCount = 0;

    usersSnap.docs.forEach((docSnap) => {
      const data = docSnap.data() as UserProfile;
      const lastDate = data.streak?.lastDate;
      const createdAt = toNullableDate(data.createdAt);
      const surveyAt = toNullableDate(data.onboarding?.surveyAt);

      const isActive =
        todayDoneSet.has(docSnap.id) ||
        (typeof lastDate === 'string' && recentDayKeys.has(lastDate)) ||
        (createdAt !== null && createdAt.getTime() >= sevenDaysAgoMs) ||
        (surveyAt !== null && surveyAt.getTime() >= sevenDaysAgoMs);

      if (isActive) {
        activeLast7DaysCount += 1;
      }
    });

    const topWeeklyStudents: LeaderboardEntry[] = topWeeklySnap.docs
      .map((docSnap) => {
        const d = docSnap.data() as Record<string, unknown>;
        return {
          uid: docSnap.id,
          username: typeof d.username === 'string' ? d.username : 'pengelana',
          avatarId: typeof d.avatarId === 'number' ? d.avatarId : 1,
          showOnBoard: d.showOnBoard !== false,
          hiddenByAdmin: d.hiddenByAdmin === true,
          weeklyXp: typeof d.weeklyXp === 'number' ? d.weeklyXp : 0,
          weekKey: typeof d.weekKey === 'string' ? d.weekKey : currentWeek,
          totalXp: typeof d.totalXp === 'number' ? d.totalXp : 0,
          daysCompleted: typeof d.daysCompleted === 'number' ? d.daysCompleted : 0,
          lastCompletedDay:
            typeof d.lastCompletedDay === 'string' ? d.lastCompletedDay : '',
          streak: typeof d.streak === 'number' ? d.streak : 0,
          updatedAt: toNullableDate(d.updatedAt) ?? undefined,
        };
      })
      .filter((entry) => !entry.hiddenByAdmin)
      .slice(0, 5);

    return {
      totalStudents: usersSnap.size,
      completedTodayCount: todayBoardSnap.size,
      activeLast7DaysCount,
      currentStep: clampStep(classStep, 2),
      topWeeklyStudents,
    };
  } catch (error) {
    console.error('Gagal memuat ringkasan dashboard admin:', error);
    handleFirestoreError(error, OperationType.LIST, 'users|dailyBoard|leaderboard');
  }
}

export async function fetchAllStudents(
  classStep: number,
): Promise<AdminStudentRow[]> {
  try {
    const [usersSnap, lbSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'leaderboard')).catch(() => null),
    ]);

    const lbMap = new Map<string, Date | null>();
    lbSnap?.docs.forEach((d) => {
      lbMap.set(d.id, toNullableDate(d.data()?.updatedAt));
    });

    return usersSnap.docs.map((docSnap) => {
      const profile = docSnap.data() as UserProfile;
      return {
        uid: docSnap.id,
        profile,
        unlockedMax: getUnlockedMax(profile, classStep),
        lastActiveAt: resolveLastActiveDate(profile, lbMap.get(docSnap.id)),
      };
    });
  } catch (error) {
    console.error('Gagal memuat daftar siswa:', error);
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function fetchStudentDetail(
  uid: string,
  classStep: number,
): Promise<AdminStudentDetail> {
  try {
    const [
      userSnap,
      dailySnap,
      progressSnap,
      hyogenSnap,
      badgesSnap,
      masterySnap,
      surveySnap,
      battleSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDocs(collection(db, 'users', uid, 'daily')),
      getDocs(collection(db, 'users', uid, 'progress')),
      getDocs(collection(db, 'users', uid, 'hyogen')),
      getDocs(collection(db, 'users', uid, 'badges')),
      getDocs(collection(db, 'users', uid, 'kanjiMastery')),
      getDocs(collection(db, 'users', uid, 'survey')),
      getDoc(doc(db, 'battleBoard', uid)),
    ]);

    if (!userSnap.exists()) {
      throw new Error('Dokumen siswa tidak ditemukan.');
    }

    const profile = userSnap.data() as UserProfile;

    const dailyRecords: UserDailyDoc[] = dailySnap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        const tasksRaw = (raw.tasks as Record<string, Record<string, unknown>>) || {};
        const parseTask = (key: string) => {
          const item = tasksRaw[key];
          if (!item) return undefined;
          return {
            done: item.done === true,
            score: typeof item.score === 'number' ? item.score : 0,
            at: toNullableDate(item.at) ?? undefined,
          };
        };
        return {
          dayKey: d.id,
          tasks: {
            kanji: parseTask('kanji'),
            kaiwa: parseTask('kaiwa'),
            dokkai: parseTask('dokkai'),
          },
          allDone: raw.allDone === true,
          xpEarned: typeof raw.xpEarned === 'number' ? raw.xpEarned : 0,
          completedAt: toNullableDate(raw.completedAt) ?? undefined,
        };
      })
      .sort((a, b) => b.dayKey.localeCompare(a.dayKey));

    const progressItems: AdminStudentProgressItem[] = progressSnap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        // Tangani dokumen progress biasa maupun kanjiBattle_{step}_{stage}
        const isBattleStage = d.id.startsWith('kanjiBattle_');
        if (isBattleStage) {
          const [, stepPart, stagePart] = d.id.split('_');
          return {
            id: d.id,
            game: 'kanji_battle',
            contentId: `Stage ${stagePart || '?'}`,
            stepId: Number(stepPart) || 2,
            stars: typeof raw.stars === 'number' ? raw.stars : 0,
            score: typeof raw.bestHp === 'number' ? raw.bestHp : 0,
            updatedAt: toNullableDate(raw.lastPlayed),
          };
        }
        return {
          id: d.id,
          game: typeof raw.game === 'string' ? raw.game : 'unknown',
          contentId: typeof raw.contentId === 'string' ? raw.contentId : d.id,
          stepId: typeof raw.stepId === 'number' ? raw.stepId : 2,
          stars: typeof raw.stars === 'number' ? raw.stars : 0,
          score: typeof raw.score === 'number' ? raw.score : 0,
          updatedAt: toNullableDate(raw.updatedAt),
        };
      })
      .sort((a, b) => {
        const ta = a.updatedAt?.getTime() ?? 0;
        const tb = b.updatedAt?.getTime() ?? 0;
        return tb - ta;
      });

    let kanjiMasteredCount = 0;
    masterySnap.docs.forEach((d) => {
      const box = d.data()?.box;
      if (typeof box === 'number' && box >= 4) {
        kanjiMasteredCount += 1;
      }
    });

    const firstSurvey = surveySnap.docs[0];
    const surveyData = firstSurvey?.data() as
      | { answers?: SurveyAnswers; at?: unknown }
      | undefined;

    const battleBoard: BattleBoardEntry | null = battleSnap.exists()
      ? ({
          uid: battleSnap.id,
          ...(battleSnap.data() as Omit<BattleBoardEntry, 'uid'>),
        } as BattleBoardEntry)
      : null;

    const badgeIds = badgesSnap.docs.map((d) => d.id);

    return {
      uid,
      profile,
      unlockedMax: getUnlockedMax(profile, classStep, badgeIds),
      dailyRecords,
      progressItems,
      hyogenCount: hyogenSnap.size,
      badgeIds,
      kanjiMasteredCount,
      kanjiTotalCount: masterySnap.size,
      battleBoard,
      surveyAnswers: surveyData?.answers ?? null,
      surveyAt: toNullableDate(surveyData?.at),
    };
  } catch (error) {
    console.error('Gagal memuat detail siswa:', error);
    handleFirestoreError(error, OperationType.GET, `users/${uid}`);
  }
}

export async function updateStudentUnlockOverride(
  uid: string,
  nextOverride: number | null,
  studentLabel?: string,
): Promise<void> {
  requireUid();
  const path = `users/${uid}`;
  try {
    const safeVal = nextOverride === null ? null : clampStep(nextOverride, 2);
    await updateDoc(doc(db, 'users', uid), {
      unlockOverride: safeVal === null ? deleteField() : safeVal,
    });
    await logAdminAction(
      'set_unlock_override',
      `${studentLabel || uid} -> ${safeVal === null ? 'Bawaan kelas' : `STEP ${safeVal}`}`,
    );
  } catch (error) {
    console.error('Gagal mengubah unlockOverride siswa:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resetStudentUsername(
  uid: string,
  usernameLower?: string,
): Promise<void> {
  requireUid();
  const path = `users/${uid}`;
  try {
    if (usernameLower) {
      const unameRef = doc(db, 'usernames', usernameLower);
      const unameSnap = await getDoc(unameRef);
      if (unameSnap.exists()) {
        await deleteDoc(unameRef);
      }
    }

    await updateDoc(doc(db, 'users', uid), {
      username: deleteField(),
      usernameLower: deleteField(),
      usernameChangedAt: deleteField(),
    });

    await logAdminAction(
      'reset_username',
      `${uid}${usernameLower ? ` (${usernameLower})` : ''}`,
    );
  } catch (error) {
    console.error('Gagal mereset username siswa:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateClassStep(nextStep: number): Promise<void> {
  requireUid();
  const safeStep = clampStep(nextStep, 2);
  try {
    await setDoc(doc(db, 'config', 'class'), {
      currentStep: safeStep,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction('update_class_step', `STEP ${safeStep}`);
  } catch (error) {
    console.error('Gagal mengubah config/class:', error);
    handleFirestoreError(error, OperationType.WRITE, 'config/class');
  }
}

export async function saveAnnouncement(payload: {
  text: string;
  active: boolean;
  until: Date | null;
}): Promise<void> {
  requireUid();
  const cleanText = payload.text.trim().slice(0, 500);
  try {
    await setDoc(doc(db, 'config', 'announcement'), {
      text: cleanText,
      active: Boolean(payload.active),
      until: payload.until ? Timestamp.fromDate(payload.until) : null,
      updatedAt: serverTimestamp(),
    });
    await logAdminAction(
      'update_announcement',
      `${payload.active ? 'Aktif' : 'Nonaktif'}: ${cleanText.slice(0, 120) || '(kosong)'}`,
    );
  } catch (error) {
    console.error('Gagal menyimpan config/announcement:', error);
    handleFirestoreError(error, OperationType.WRITE, 'config/announcement');
  }
}

export async function fetchDailyRecap(
  targetDayKey: string,
  classStep: number,
): Promise<AdminDailyRecapData> {
  const prev1 = previousDayKeyFor(targetDayKey);
  const prev2 = previousDayKeyFor(prev1);

  try {
    const [usersSnap, day0Snap, day1Snap, day2Snap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'dailyBoard', targetDayKey, 'students')),
      getDocs(collection(db, 'dailyBoard', prev1, 'students')),
      getDocs(collection(db, 'dailyBoard', prev2, 'students')),
    ]);

    const day0Map = new Map<
      string,
      { username: string; avatarId: number; xpEarned: number; completedAt: Date | null }
    >();
    day0Snap.docs.forEach((d) => {
      const raw = d.data() as Record<string, unknown>;
      day0Map.set(d.id, {
        username: typeof raw.username === 'string' ? raw.username : 'pengelana',
        avatarId: typeof raw.avatarId === 'number' ? raw.avatarId : 1,
        xpEarned: typeof raw.xpEarned === 'number' ? raw.xpEarned : 0,
        completedAt: toNullableDate(raw.completedAt),
      });
    });

    const day1Set = new Set(day1Snap.docs.map((d) => d.id));
    const day2Set = new Set(day2Snap.docs.map((d) => d.id));

    const finished: AdminDailyRecapData['finished'] = [];
    const unfinished: AdminDailyRecapData['unfinished'] = [];

    usersSnap.docs.forEach((docSnap) => {
      const profile = docSnap.data() as UserProfile;
      const uid = docSnap.id;
      const unlockedMax = getUnlockedMax(profile, classStep);
      const doneToday = day0Map.get(uid);

      if (doneToday) {
        finished.push({
          uid,
          username: profile.username || doneToday.username || 'Belum memilih nama',
          email: profile.email || '',
          avatarId: profile.avatarId ?? doneToday.avatarId ?? 1,
          xpEarned: doneToday.xpEarned,
          completedAt: doneToday.completedAt,
          unlockedMax,
        });
      } else {
        const missedThreeDays = !day1Set.has(uid) && !day2Set.has(uid);
        unfinished.push({
          uid,
          username: profile.username || 'Belum memilih nama',
          email: profile.email || '',
          avatarId: profile.avatarId ?? 1,
          streakCount: profile.streak?.count ?? 0,
          unlockedMax,
          missedThreeDays,
        });
      }
    });

    finished.sort((a, b) => a.username.localeCompare(b.username));
    unfinished.sort((a, b) => {
      if (a.missedThreeDays !== b.missedThreeDays) {
        return a.missedThreeDays ? -1 : 1;
      }
      return a.username.localeCompare(b.username);
    });

    return {
      dayKey: targetDayKey,
      finished,
      unfinished,
    };
  } catch (error) {
    console.error('Gagal memuat rekap harian:', error);
    handleFirestoreError(error, OperationType.LIST, `dailyBoard/${targetDayKey}`);
  }
}

export async function fetchAllLeaderboardEntries(): Promise<LeaderboardEntry[]> {
  try {
    const snap = await getDocs(collection(db, 'leaderboard'));
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          uid: d.id,
          username: typeof raw.username === 'string' ? raw.username : 'pengelana',
          avatarId: typeof raw.avatarId === 'number' ? raw.avatarId : 1,
          showOnBoard: raw.showOnBoard !== false,
          hiddenByAdmin: raw.hiddenByAdmin === true,
          weeklyXp: typeof raw.weeklyXp === 'number' ? raw.weeklyXp : 0,
          weekKey: typeof raw.weekKey === 'string' ? raw.weekKey : '',
          totalXp: typeof raw.totalXp === 'number' ? raw.totalXp : 0,
          daysCompleted:
            typeof raw.daysCompleted === 'number' ? raw.daysCompleted : 0,
          lastCompletedDay:
            typeof raw.lastCompletedDay === 'string' ? raw.lastCompletedDay : '',
          streak: typeof raw.streak === 'number' ? raw.streak : 0,
          updatedAt: toNullableDate(raw.updatedAt) ?? undefined,
        };
      })
      .sort((a, b) => b.weeklyXp - a.weeklyXp || b.totalXp - a.totalXp);
  } catch (error) {
    console.error('Gagal memuat semua entri leaderboard:', error);
    handleFirestoreError(error, OperationType.LIST, 'leaderboard');
  }
}

export async function fetchAllBattleBoardEntries(): Promise<BattleBoardEntry[]> {
  try {
    const snap = await getDocs(collection(db, 'battleBoard'));
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          uid: d.id,
          username: typeof raw.username === 'string' ? raw.username : 'pengelana',
          avatarId: typeof raw.avatarId === 'number' ? raw.avatarId : 1,
          wins: typeof raw.wins === 'number' ? raw.wins : 0,
          losses: typeof raw.losses === 'number' ? raw.losses : 0,
          draws: typeof raw.draws === 'number' ? raw.draws : 0,
          rating: typeof raw.rating === 'number' ? raw.rating : 1000,
          lastRoomId: typeof raw.lastRoomId === 'string' ? raw.lastRoomId : '',
          updatedAt: toNullableDate(raw.updatedAt),
          showOnBoard: raw.showOnBoard !== false,
          hiddenByAdmin: raw.hiddenByAdmin === true,
        };
      })
      .sort((a, b) => b.rating - a.rating || b.wins - a.wins);
  } catch (error) {
    console.error('Gagal memuat semua entri battleBoard:', error);
    handleFirestoreError(error, OperationType.LIST, 'battleBoard');
  }
}

export async function toggleBoardHidden(
  board: 'leaderboard' | 'battleBoard',
  uid: string,
  nextHidden: boolean,
  usernameLabel?: string,
): Promise<void> {
  requireUid();
  const path = `${board}/${uid}`;
  try {
    await updateDoc(doc(db, board, uid), {
      hiddenByAdmin: nextHidden,
    });
    await logAdminAction(
      nextHidden ? `hide_${board}` : `unhide_${board}`,
      usernameLabel || uid,
    );
  } catch (error) {
    console.error(`Gagal moderasi ${path}:`, error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBoardEntry(
  board: 'leaderboard' | 'battleBoard',
  uid: string,
  usernameLabel?: string,
): Promise<void> {
  requireUid();
  const path = `${board}/${uid}`;
  try {
    await deleteDoc(doc(db, board, uid));
    await logAdminAction(`delete_${board}_entry`, usernameLabel || uid);
  } catch (error) {
    console.error(`Gagal menghapus ${path}:`, error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function resetWeeklyLeaderboard(): Promise<number> {
  requireUid();
  const currentWeek = weekKey();
  try {
    const snap = await getDocs(collection(db, 'leaderboard'));
    const docs = snap.docs;
    const CHUNK = 400;
    for (let i = 0; i < docs.length; i += CHUNK) {
      const batch = writeBatch(db);
      docs.slice(i, i + CHUNK).forEach((d) => {
        batch.update(d.ref, {
          weeklyXp: 0,
          weekKey: currentWeek,
        });
      });
      await batch.commit();
    }
    await logAdminAction(
      'reset_weekly_leaderboard',
      `${docs.length} entri (${currentWeek})`,
    );
    return docs.length;
  } catch (error) {
    console.error('Gagal mereset XP mingguan leaderboard:', error);
    handleFirestoreError(error, OperationType.UPDATE, 'leaderboard');
  }
}

export interface AdminDuelRoomRow {
  code: string;
  room: DuelRoom;
  createdAtDate: Date | null;
  isExpired: boolean;
}

export async function fetchAllDuelRooms(): Promise<AdminDuelRoomRow[]> {
  try {
    const snap = await getDocs(collection(db, 'rooms'));
    const nowMs = Date.now();
    return snap.docs
      .map((d) => {
        const raw = d.data() as Omit<DuelRoom, 'code'>;
        const createdAtDate = toNullableDate(raw.createdAt);
        const isExpired =
          createdAtDate !== null && nowMs - createdAtDate.getTime() > ONE_HOUR_MS;
        return {
          code: d.id,
          room: {
            ...raw,
            code: d.id,
          },
          createdAtDate,
          isExpired,
        };
      })
      .sort((a, b) => {
        const ta = a.createdAtDate?.getTime() ?? 0;
        const tb = b.createdAtDate?.getTime() ?? 0;
        return tb - ta;
      });
  } catch (error) {
    console.error('Gagal memuat daftar ruangan Adu Kata:', error);
    handleFirestoreError(error, OperationType.LIST, 'rooms');
  }
}

export async function deleteDuelRoom(code: string): Promise<void> {
  requireUid();
  const path = `rooms/${code}`;
  try {
    await deleteDoc(doc(db, 'rooms', code));
    await logAdminAction('delete_room', code);
  } catch (error) {
    console.error(`Gagal menghapus ruangan ${code}:`, error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cleanupExpiredDuelRooms(codes: string[]): Promise<number> {
  requireUid();
  if (codes.length === 0) return 0;
  try {
    const CHUNK = 400;
    for (let i = 0; i < codes.length; i += CHUNK) {
      const batch = writeBatch(db);
      codes.slice(i, i + CHUNK).forEach((code) => {
        batch.delete(doc(db, 'rooms', code));
      });
      await batch.commit();
    }
    await logAdminAction(
      'cleanup_expired_rooms',
      `${codes.length} ruangan (>1 jam)`,
    );
    return codes.length;
  } catch (error) {
    console.error('Gagal membersihkan ruangan kedaluwarsa:', error);
    handleFirestoreError(error, OperationType.DELETE, 'rooms');
  }
}

export async function fetchAdminsList(): Promise<AdminDoc[]> {
  try {
    const snap = await getDocs(collection(db, 'admins'));
    return snap.docs
      .map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          uid: d.id,
          email: typeof raw.email === 'string' ? raw.email : '',
          role: raw.role === 'owner' ? 'owner' : 'teacher',
          addedAt: toNullableDate(raw.addedAt),
          addedBy: typeof raw.addedBy === 'string' ? raw.addedBy : '',
        } satisfies AdminDoc;
      })
      .sort((a, b) => {
        if (a.role !== b.role) return a.role === 'owner' ? -1 : 1;
        return a.email.localeCompare(b.email);
      });
  } catch (error) {
    console.error('Gagal memuat daftar admin:', error);
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function addTeacherAdmin(params: {
  targetUid: string;
  email: string;
}): Promise<void> {
  const actorUid = requireUid();
  const path = `admins/${params.targetUid}`;
  try {
    await setDoc(doc(db, 'admins', params.targetUid), {
      email: params.email.trim().slice(0, 200),
      role: 'teacher',
      addedAt: serverTimestamp(),
      addedBy: actorUid,
    });
    await logAdminAction(
      'add_admin',
      `${params.email || params.targetUid} (teacher)`,
    );
  } catch (error) {
    console.error('Gagal menambah pengajar admin:', error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function revokeAdminRole(params: {
  targetUid: string;
  adminsList: AdminDoc[];
}): Promise<void> {
  const actorUid = requireUid();
  if (params.targetUid === actorUid) {
    throw new Error('Owner tidak dapat mencabut hak akses dirinya sendiri.');
  }

  const targetDoc = params.adminsList.find((a) => a.uid === params.targetUid);
  const ownerCount = params.adminsList.filter((a) => a.role === 'owner').length;
  if (targetDoc?.role === 'owner' && ownerCount <= 1) {
    throw new Error('Minimal satu owner harus selalu tersisa.');
  }

  const path = `admins/${params.targetUid}`;
  try {
    await deleteDoc(doc(db, 'admins', params.targetUid));
    await logAdminAction(
      'remove_admin',
      targetDoc?.email || params.targetUid,
    );
  } catch (error) {
    console.error('Gagal mencabut hak admin:', error);
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAdminLogs(maxRows = 50): Promise<AdminLogEntry[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'adminLogs'), orderBy('at', 'desc'), limit(maxRows)),
    );
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        adminUid: typeof raw.adminUid === 'string' ? raw.adminUid : '',
        action: typeof raw.action === 'string' ? raw.action : '',
        target: typeof raw.target === 'string' ? raw.target : '',
        at: toNullableDate(raw.at),
      };
    });
  } catch (error) {
    console.error('Gagal memuat log aktivitas admin:', error);
    handleFirestoreError(error, OperationType.LIST, 'adminLogs');
  }
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(raw)) {
    return `"${raw.replace(/"/g, '""')}"`;
  }
  return raw;
}

function triggerCsvDownload(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadStudentsCsv(
  students: AdminStudentRow[],
): Promise<void> {
  const today = dayKey();
  const rows = students.map((s) => [
    s.uid,
    s.profile.username || '(belum pilih nama)',
    s.profile.email || '',
    s.unlockedMax,
    s.profile.unlockOverride ?? '',
    s.profile.xp ?? 0,
    s.profile.level ?? 1,
    s.profile.streak?.count ?? 0,
    s.profile.streak?.lastDate ?? '',
    s.lastActiveAt ? s.lastActiveAt.toISOString() : '',
  ]);

  triggerCsvDownload(
    `yura-siswa-${today}.csv`,
    [
      'UID',
      'Username',
      'Email',
      'STEP Terbuka',
      'Unlock Override',
      'Total XP',
      'Level',
      'Streak (Hari)',
      'Tanggal Terakhir Streak',
      'Terakhir Aktif (ISO)',
    ],
    rows,
  );
  await logAdminAction('export_csv_students', `${students.length} siswa`);
}

export async function downloadDailyRecapCsv(
  recap: AdminDailyRecapData,
): Promise<void> {
  const rows = [
    ...recap.finished.map((item) => [
      recap.dayKey,
      'Selesai',
      item.uid,
      item.username,
      item.email,
      item.unlockedMax,
      item.xpEarned,
      item.completedAt ? item.completedAt.toISOString() : '',
      'Tidak',
    ]),
    ...recap.unfinished.map((item) => [
      recap.dayKey,
      'Belum Selesai',
      item.uid,
      item.username,
      item.email,
      item.unlockedMax,
      0,
      '',
      item.missedThreeDays ? 'Ya (3+ hari berturut-turut)' : 'Tidak',
    ]),
  ];

  triggerCsvDownload(
    `yura-rekap-${recap.dayKey}.csv`,
    [
      'Tanggal (WIB)',
      'Status',
      'UID',
      'Username',
      'Email',
      'STEP Terbuka',
      'XP Harian',
      'Waktu Selesai (ISO)',
      'Belum Selesai 3 Hari Berturut',
    ],
    rows,
  );
  await logAdminAction(
    'export_csv_daily',
    `${recap.dayKey} (${recap.finished.length} selesai, ${recap.unfinished.length} belum)`,
  );
}
