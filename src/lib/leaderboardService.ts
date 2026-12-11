import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import type { DailyBoardStudent, LeaderboardEntry } from '../types/app';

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
  return undefined;
}

function mapLeaderboardEntry(
  uid: string,
  data: Record<string, unknown>,
): LeaderboardEntry {
  return {
    uid,
    username: typeof data.username === 'string' ? data.username : 'pengelana',
    avatarId:
      typeof data.avatarId === 'number' && data.avatarId >= 1 && data.avatarId <= 8
        ? Math.floor(data.avatarId)
        : 1,
    showOnBoard: data.showOnBoard !== false,
    hiddenByAdmin: data.hiddenByAdmin === true,
    weeklyXp: typeof data.weeklyXp === 'number' ? Math.max(0, data.weeklyXp) : 0,
    weekKey: typeof data.weekKey === 'string' ? data.weekKey : '',
    totalXp: typeof data.totalXp === 'number' ? Math.max(0, data.totalXp) : 0,
    daysCompleted:
      typeof data.daysCompleted === 'number' ? Math.max(0, data.daysCompleted) : 0,
    lastCompletedDay:
      typeof data.lastCompletedDay === 'string' ? data.lastCompletedDay : '',
    streak: typeof data.streak === 'number' ? Math.max(0, data.streak) : 0,
    updatedAt: parseTimestamp(data.updatedAt),
  };
}

/**
 * Tab 'Minggu Ini': leaderboard where showOnBoard==true, hiddenByAdmin==false, weekKey==currentWeekKey,
 * urutkan weeklyXp DESC, limit 50.
 */
export async function fetchWeeklyLeaderboard(
  currentWeekKey: string,
): Promise<LeaderboardEntry[]> {
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('showOnBoard', '==', true),
      where('hiddenByAdmin', '==', false),
      where('weekKey', '==', currentWeekKey),
      orderBy('weeklyXp', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapLeaderboardEntry(d.id, d.data() as Record<string, unknown>),
    );
  } catch (error) {
    console.error('Gagal memuat Daftar Pengelana Minggu Ini:', error);
    handleFirestoreError(error, OperationType.LIST, 'leaderboard');
  }
}

/**
 * Tab 'Total': leaderboard where showOnBoard==true, hiddenByAdmin==false, urutkan totalXp DESC, limit 50.
 */
export async function fetchTotalLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const q = query(
      collection(db, 'leaderboard'),
      where('showOnBoard', '==', true),
      where('hiddenByAdmin', '==', false),
      orderBy('totalXp', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) =>
      mapLeaderboardEntry(d.id, d.data() as Record<string, unknown>),
    );
  } catch (error) {
    console.error('Gagal memuat Daftar Pengelana Total:', error);
    handleFirestoreError(error, OperationType.LIST, 'leaderboard');
  }
}

/**
 * Tab 'Hari Ini': dailyBoard/{dayKey}/students where showOnBoard==true, urutkan completedAt ASC, limit 50.
 */
export async function fetchTodayBoard(
  dayKeyStr: string,
): Promise<DailyBoardStudent[]> {
  const path = `dailyBoard/${dayKeyStr}/students`;
  try {
    const q = query(
      collection(db, 'dailyBoard', dayKeyStr, 'students'),
      where('showOnBoard', '==', true),
      orderBy('completedAt', 'asc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        uid: d.id,
        username: typeof raw.username === 'string' ? raw.username : 'pengelana',
        avatarId:
          typeof raw.avatarId === 'number' && raw.avatarId >= 1 && raw.avatarId <= 8
            ? Math.floor(raw.avatarId)
            : 1,
        xpEarned: typeof raw.xpEarned === 'number' ? Math.max(0, raw.xpEarned) : 0,
        level:
          typeof raw.level === 'number' && raw.level >= 1
            ? Math.floor(raw.level)
            : undefined,
        showOnBoard: raw.showOnBoard !== false,
        completedAt: parseTimestamp(raw.completedAt),
      };
    });
  } catch (error) {
    console.error('Gagal memuat Daftar Pengelana Hari Ini:', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Mengambil catatan leaderboard milik pengguna sendiri secara terpisah
 * agar tetap tampil meski di luar 50 besar atau saat showOnBoard == false.
 */
export async function fetchOwnLeaderboardEntry(): Promise<LeaderboardEntry | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'leaderboard', uid));
    if (!snap.exists()) return null;
    return mapLeaderboardEntry(snap.id, snap.data() as Record<string, unknown>);
  } catch (error) {
    console.error('Gagal membaca catatan leaderboard pribadi:', error);
    return null;
  }
}

/**
 * Mengambil catatan dailyBoard milik pengguna sendiri pada hari aktif.
 */
export async function fetchOwnDailyBoardEntry(
  dayKeyStr: string,
): Promise<DailyBoardStudent | null> {
  const uid = auth.currentUser?.uid;
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'dailyBoard', dayKeyStr, 'students', uid));
    if (!snap.exists()) return null;
    const raw = snap.data() as Record<string, unknown>;
    return {
      uid: snap.id,
      username: typeof raw.username === 'string' ? raw.username : 'pengelana',
      avatarId:
        typeof raw.avatarId === 'number' && raw.avatarId >= 1 && raw.avatarId <= 8
          ? Math.floor(raw.avatarId)
          : 1,
      xpEarned: typeof raw.xpEarned === 'number' ? Math.max(0, raw.xpEarned) : 0,
      level:
        typeof raw.level === 'number' && raw.level >= 1
          ? Math.floor(raw.level)
          : undefined,
      showOnBoard: raw.showOnBoard !== false,
      completedAt: parseTimestamp(raw.completedAt),
    };
  } catch (error) {
    console.error('Gagal membaca catatan dailyBoard pribadi:', error);
    return null;
  }
}
