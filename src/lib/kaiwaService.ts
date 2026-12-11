import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { evaluateAndAwardBadges } from './badgeService';
import {
  ContentUnavailableError,
  getKaiwa,
  getScene,
} from './contentService';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { addXp, saveProgress, updateStreak } from './userService';
import type {
  KaiwaScene,
  KaiwaSceneConfig,
  StartKaiwaSceneOptions,
  UserHyogenDoc,
} from '../types/app';

export { getKaiwa, getScene };

export class KaiwaContentUnavailableError extends Error {
  readonly stepId: number;

  constructor(stepId: number, message = 'Konten segera hadir') {
    super(message);
    this.name = 'KaiwaContentUnavailableError';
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

export function extractStepFromSceneId(sceneId: string): number {
  const match = /kaiwa_(\d{2})_/i.exec(sceneId);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isInteger(parsed) && parsed >= 2 && parsed <= 15) {
      return parsed;
    }
  }
  return 2;
}

/**
 * Fungsi publik untuk memulai satu scene visual novel Pertemuan di Jalan.
 */
export function startKaiwaScene(
  options: StartKaiwaSceneOptions,
): KaiwaSceneConfig {
  const resolvedStep =
    typeof options.stepId === 'number' && Number.isFinite(options.stepId)
      ? Math.max(2, Math.min(15, Math.floor(options.stepId)))
      : extractStepFromSceneId(options.sceneId);

  return {
    sceneId: options.sceneId.trim(),
    stepId: resolvedStep,
    onFinish: options.onFinish,
  };
}

/**
 * Memuat daftar adegan kaiwa untuk satu STEP dari Firestore (content/stepXX_kaiwa berstatus published).
 */
export async function loadKaiwaStepScenes(
  stepId: number,
): Promise<KaiwaScene[]> {
  const safeStep = Math.floor(stepId);
  try {
    return await getKaiwa(safeStep);
  } catch (error) {
    if (error instanceof ContentUnavailableError) {
      throw new KaiwaContentUnavailableError(safeStep, error.message);
    }
    throw error;
  }
}

/**
 * Mencari satu adegan Kaiwa berdasarkan sceneId (dan stepId opsional).
 */
export async function findKaiwaSceneById(
  sceneId: string,
  stepHint?: number,
): Promise<KaiwaScene> {
  try {
    return await getScene(sceneId, stepHint);
  } catch (error) {
    if (error instanceof ContentUnavailableError) {
      throw new KaiwaContentUnavailableError(error.stepId, error.message);
    }
    throw error;
  }
}

/**
 * Menghitung persentase skor dan jumlah bintang scene:
 * >= 80% = 3 bintang, >= 60% = 2 bintang, >= 30% = 1 bintang, lainnya 0.
 */
export function calculateKaiwaOutcome(
  score: number,
  choiceCount: number,
): {
  score: number;
  maxScore: number;
  percent: number;
  stars: number;
} {
  const safeScore = Math.max(0, Math.floor(score));
  const maxScore = Math.max(1, choiceCount) * 3;
  const percent =
    choiceCount > 0
      ? Math.min(100, Math.round((safeScore / maxScore) * 100))
      : 100;

  let stars = 0;
  if (percent >= 80) {
    stars = 3;
  } else if (percent >= 60) {
    stars = 2;
  } else if (percent >= 30) {
    stars = 1;
  }

  return {
    score: safeScore,
    maxScore,
    percent,
    stars,
  };
}

/**
 * Membaca progres scene Kaiwa pengguna dari users/{uid}/progress/kaiwa_{sceneId}.
 */
export async function fetchKaiwaProgressMap(): Promise<
  Record<string, { stars: number; score: number }>
> {
  const uid = requireUid();
  const path = `users/${uid}/progress`;

  try {
    const snapshot = await getDocs(collection(db, 'users', uid, 'progress'));
    const map: Record<string, { stars: number; score: number }> = {};

    snapshot.forEach((docSnap) => {
      if (!docSnap.id.startsWith('kaiwa_')) return;
      const data = docSnap.data();
      const contentId =
        typeof data.contentId === 'string'
          ? data.contentId
          : docSnap.id.replace(/^kaiwa_/, '');

      map[contentId] = {
        stars:
          typeof data.stars === 'number'
            ? Math.max(0, Math.min(3, Math.floor(data.stars)))
            : 0,
        score:
          typeof data.score === 'number' ? Math.max(0, Math.floor(data.score)) : 0,
      };
    });

    return map;
  } catch (error) {
    console.error('Gagal memuat progres Pertemuan di Jalan:', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Membaca seluruh ungkapan yang sudah terbuka di Buku Ungkapan pengguna.
 */
export async function fetchUserHyogen(): Promise<UserHyogenDoc[]> {
  const uid = requireUid();
  const path = `users/${uid}/hyogen`;

  try {
    const snapshot = await getDocs(collection(db, 'users', uid, 'hyogen'));
    const items: UserHyogenDoc[] = [];

    snapshot.forEach((docSnap) => {
      const data = docSnap.data();
      const unlockedRaw = data.unlockedAt as
        | { toDate?: () => Date }
        | undefined;
      const unlockedAt =
        unlockedRaw && typeof unlockedRaw.toDate === 'function'
          ? unlockedRaw.toDate()
          : undefined;

      items.push({
        id: docSnap.id,
        sceneId: typeof data.sceneId === 'string' ? data.sceneId : '',
        stepId: typeof data.stepId === 'number' ? Math.floor(data.stepId) : 2,
        jp: typeof data.jp === 'string' ? data.jp : '',
        furigana: typeof data.furigana === 'string' ? data.furigana : '',
        romaji: typeof data.romaji === 'string' ? data.romaji : undefined,
        meaning_id:
          typeof data.meaning_id === 'string' ? data.meaning_id : '',
        usage_id: typeof data.usage_id === 'string' ? data.usage_id : '',
        unlockedAt,
      });
    });

    return items.sort((a, b) => {
      if (a.stepId !== b.stepId) return a.stepId - b.stepId;
      return a.id.localeCompare(b.id);
    });
  } catch (error) {
    console.error('Gagal memuat Buku Ungkapan:', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Membuka dan menyimpan seluruh hyogenUnlocks suatu scene ke users/{uid}/hyogen.
 */
export async function unlockSceneHyogen(scene: KaiwaScene): Promise<void> {
  const uid = requireUid();
  if (!scene.hyogenUnlocks || scene.hyogenUnlocks.length === 0) return;

  try {
    await Promise.all(
      scene.hyogenUnlocks.map((entry, idx) => {
        const docId = `${scene.sceneId}_${idx}`;
        const ref = doc(db, 'users', uid, 'hyogen', docId);
        const payload: Record<string, unknown> = {
          sceneId: scene.sceneId,
          stepId: scene.stepId,
          jp: entry.jp.slice(0, 200),
          furigana: entry.furigana.slice(0, 240),
          meaning_id: entry.meaning_id.slice(0, 240),
          usage_id: entry.usage_id.slice(0, 320),
          unlockedAt: serverTimestamp(),
        };
        if (entry.romaji && entry.romaji.trim().length > 0) {
          payload.romaji = entry.romaji.slice(0, 240);
        }
        return setDoc(ref, payload);
      }),
    );
  } catch (error) {
    console.error('Gagal menyimpan Buku Ungkapan:', error);
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/hyogen`);
  }
}

/**
 * Menyimpan hasil akhir adegan Kaiwa ke users/{uid}/progress/kaiwa_{sceneId},
 * membuka hyogenUnlocks (bila stars >= 1), menambah XP sesuai bintang, dan memperbarui streak.
 */
export async function finalizeKaiwaScene(
  scene: KaiwaScene,
  stars: number,
  score: number,
): Promise<void> {
  const safeMaterials =
    scene.materialIds.length > 0 ? scene.materialIds : ['BASIC'];

  await saveProgress('kaiwa', scene.sceneId, {
    stepId: scene.stepId,
    materialIds: safeMaterials,
    stars,
    score,
  });

  if (stars >= 1) {
    await unlockSceneHyogen(scene);
    await addXp(stars * 5);
  }

  await updateStreak();
  await evaluateAndAwardBadges().catch((err) => {
    console.error('Evaluasi Halaman Buku seusai adegan kaiwa gagal:', err);
  });
}
