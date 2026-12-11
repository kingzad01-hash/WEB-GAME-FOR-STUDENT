import type { User } from 'firebase/auth';
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { dayKey, previousDayKey } from './date';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { calculateLevel } from './progression';
import type {
  ClassConfig,
  GameId,
  SaveProgressInput,
  UserProfile,
  UserSettings,
  UserStreak,
} from '../types/app';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Pengguna belum masuk ke akun Google.');
  }
  return uid;
}

/**
 * Membuat dokumen users/{uid} awal saat login pertama jika belum ada.
 */
export async function ensureInitialUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return;
    }

    const initialDoc: UserProfile = {
      email: (user.email || '').slice(0, 200),
      displayName: (user.displayName || 'Pengelana').slice(0, 120),
      createdAt: serverTimestamp(),
      xp: 0,
      level: 1,
      streak: {
        count: 0,
        lastDate: null,
      },
      settings: {
        furigana: true,
        romaji: false,
        sound: true,
        showOnBoard: true,
      },
      onboarding: {
        surveyDone: false,
        surveySkipped: false,
        placementDone: false,
      },
    };

    await setDoc(userRef, initialDoc);
  } catch (error) {
    console.error('Gagal menyiapkan profil awal users/{uid}:', error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Menambah XP pengguna dan menghitung ulang level = floor(sqrt(xp/50)) + 1.
 */
export async function addXp(
  amount: number,
): Promise<{ xp: number; level: number }> {
  const uid = requireUid();
  const safeAmount = Math.max(0, Math.floor(amount));
  const path = `users/${uid}`;

  try {
    return await runTransaction(db, async (tx) => {
      const ref = doc(db, 'users', uid);
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Profil pengguna belum ditemukan.');
      }
      const data = snap.data() as UserProfile;
      const nextXp = Math.max(0, (data.xp ?? 0) + safeAmount);
      const nextLevel = calculateLevel(nextXp);

      tx.update(ref, {
        xp: nextXp,
        level: nextLevel,
      });

      return { xp: nextXp, level: nextLevel };
    });
  } catch (error) {
    console.error('Gagal menambah XP:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Memperbarui streak harian ('Api Unggun Menyala') berdasarkan dayKey() WIB.
 * Naik jika bermain di dayKey berbeda secara berurutan.
 */
export async function updateStreak(): Promise<UserStreak> {
  const uid = requireUid();
  const path = `users/${uid}`;
  const today = dayKey();
  const yesterday = previousDayKey();

  try {
    return await runTransaction(db, async (tx) => {
      const ref = doc(db, 'users', uid);
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        throw new Error('Profil pengguna belum ditemukan.');
      }
      const data = snap.data() as UserProfile;
      const currentStreak = data.streak ?? { count: 0, lastDate: null };

      if (currentStreak.lastDate === today) {
        return currentStreak;
      }

      const nextCount =
        currentStreak.lastDate === yesterday ? (currentStreak.count ?? 0) + 1 : 1;

      const nextStreak: UserStreak = {
        count: nextCount,
        lastDate: today,
      };

      tx.update(ref, { streak: nextStreak });
      return nextStreak;
    });
  } catch (error) {
    console.error('Gagal memperbarui streak:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Menyimpan progres permainan ke users/{uid}/progress/{game}_{contentId}.
 */
export async function saveProgress(
  game: GameId,
  contentId: string,
  payload: SaveProgressInput,
): Promise<void> {
  const uid = requireUid();
  const docId = `${game}_${contentId}`;
  const path = `users/${uid}/progress/${docId}`;

  try {
    await setDoc(doc(db, 'users', uid, 'progress', docId), {
      game,
      contentId,
      stepId: payload.stepId,
      materialIds: payload.materialIds,
      stars: Math.max(0, Math.min(3, Math.floor(payload.stars))),
      score: Math.max(0, payload.score),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.error('Gagal menyimpan progres permainan:', error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Menyimpan perubahan preferensi tampilan teks/suara ke users/{uid}.settings.
 */
export async function updateUserSettings(
  settings: UserSettings,
): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}`;
  const safeShowOnBoard = Boolean(settings.showOnBoard);

  try {
    await updateDoc(doc(db, 'users', uid), {
      settings: {
        furigana: Boolean(settings.furigana),
        romaji: Boolean(settings.romaji),
        sound: Boolean(settings.sound),
        showOnBoard: safeShowOnBoard,
      },
    });

    try {
      const boardRef = doc(db, 'battleBoard', uid);
      const boardSnap = await getDoc(boardRef);
      if (boardSnap.exists()) {
        await updateDoc(boardRef, {
          showOnBoard: safeShowOnBoard,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (syncError) {
      console.error('Sinkronisasi battleBoard.showOnBoard dilewati:', syncError);
    }

    try {
      const lbRef = doc(db, 'leaderboard', uid);
      const lbSnap = await getDoc(lbRef);
      if (lbSnap.exists()) {
        await updateDoc(lbRef, {
          showOnBoard: safeShowOnBoard,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (syncError) {
      console.error('Sinkronisasi leaderboard.showOnBoard dilewati:', syncError);
    }
  } catch (error) {
    console.error('Gagal menyimpan pengaturan pengguna:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Membaca config/class { currentStep, updatedAt } (default currentStep = 2 jika belum ada).
 */
export async function fetchClassConfig(): Promise<ClassConfig> {
  const path = 'config/class';
  try {
    const snap = await getDoc(doc(db, 'config', 'class'));
    if (!snap.exists()) {
      return { currentStep: 2 };
    }
    const data = snap.data() as Partial<ClassConfig>;
    const step =
      typeof data.currentStep === 'number' &&
      data.currentStep >= 2 &&
      data.currentStep <= 15
        ? Math.floor(data.currentStep)
        : 2;
    return {
      currentStep: step,
      updatedAt: data.updatedAt,
    };
  } catch (error) {
    console.error('Gagal membaca config/class, memakai default STEP 2:', error);
    return { currentStep: 2 };
  }
}

/**
 * Menandai bahwa pengguna sudah membaca prolog awal Buku Perjalanan (sekali saja).
 */
export async function markPrologueSeen(): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      seenPrologue: true,
    });
  } catch (error) {
    console.error('Gagal menandai seenPrologue:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
