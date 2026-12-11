import {
  Timestamp,
  collection,
  doc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { CURRICULUM_STEPS, REGIONS } from '../data/curriculum';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { getStageKanjiPool } from './kanjiBattleSession';
import { loadKanjiStepData } from './kanjiService';
import type { KanjiBattleStage, UserBadgeDoc } from '../types/app';

export function getStepBadgeId(stepId: number): string {
  return `step_${Math.floor(stepId)}`;
}

export function getGuardianBadgeId(stepId: number): string {
  return `guardian_${Math.floor(stepId)}`;
}

export function getRegionBadgeId(regionId: string): string {
  return `region_${regionId}`;
}

export interface ProgressSnapshotSummary {
  kanjiStarsByMaterial: Record<string, number>;
  kaiwaStarsByMaterial: Record<string, number>;
  dokkaiStarsByMaterial: Record<string, number>;
  clearedGuardians: Set<number>;
}

const KNOWN_MATERIAL_IDS = new Set<string>(
  CURRICULUM_STEPS.flatMap((step) =>
    step.materials.map((m) => m.id).filter((id) => id !== 'BASIC'),
  ),
);

function bumpMaxStar(
  record: Record<string, number>,
  materialId: string,
  stars: number,
): void {
  if (!materialId || materialId === 'BASIC') return;
  if (!KNOWN_MATERIAL_IDS.has(materialId)) return;
  const clamped = Math.max(0, Math.min(3, Math.floor(stars)));
  if (clamped <= 0) return;
  const prev = record[materialId] ?? 0;
  if (clamped > prev) {
    record[materialId] = clamped;
  }
}

function parseTimestamp(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

/**
 * Menghitung seluruh ID badge yang berhak diterima pengguna dari ringkasan progres
 * (Halaman Materi, Halaman STEP, Daun Hadiah Penjaga, dan Stempel Wilayah).
 * Materi 'BASIC' selalu diabaikan.
 */
export function computeEligibleBadgeIds(
  summary: ProgressSnapshotSummary,
  existingBadgeIds: ReadonlySet<string> = new Set<string>(),
): string[] {
  const earnedSet = new Set<string>(existingBadgeIds);

  // 1) Halaman Materi: >= 2 bintang di game kanji (latihan/battle), kaiwa, atau dokkai
  for (const materialId of KNOWN_MATERIAL_IDS) {
    const bestStars = Math.max(
      summary.kanjiStarsByMaterial[materialId] ?? 0,
      summary.kaiwaStarsByMaterial[materialId] ?? 0,
      summary.dokkaiStarsByMaterial[materialId] ?? 0,
    );
    if (bestStars >= 2) {
      earnedSet.add(materialId);
    }
  }

  // 2) Halaman STEP: setiap materi di STEP tersebut punya >= 1 bintang di ketiga game (kanji, kaiwa, dokkai)
  for (const stepInfo of CURRICULUM_STEPS) {
    const materials = stepInfo.materials.filter((m) => m.id !== 'BASIC');
    if (materials.length === 0) continue;

    const allThreeGamesCompleted = materials.every(
      (m) =>
        (summary.kanjiStarsByMaterial[m.id] ?? 0) >= 1 &&
        (summary.kaiwaStarsByMaterial[m.id] ?? 0) >= 1 &&
        (summary.dokkaiStarsByMaterial[m.id] ?? 0) >= 1,
    );

    if (allThreeGamesCompleted) {
      earnedSet.add(getStepBadgeId(stepInfo.step));
    }
  }

  // 3) Daun Hadiah Penjaga: Penjaga Persinggahan (stage 4) STEP itu dikalahkan
  for (const stepId of summary.clearedGuardians) {
    if (stepId >= 2 && stepId <= 15) {
      earnedSet.add(getGuardianBadgeId(stepId));
    }
  }

  // 4) Stempel Wilayah: seluruh STEP di wilayah itu memiliki Halaman STEP
  for (const region of REGIONS) {
    if (region.steps.length === 0) continue;
    const allStepsEarned = region.steps.every((stepId) =>
      earnedSet.has(getStepBadgeId(stepId)),
    );
    if (allStepsEarned) {
      earnedSet.add(getRegionBadgeId(region.id));
    }
  }

  return Array.from(earnedSet);
}

/**
 * Membaca seluruh badge Halaman Buku milik pengguna dari users/{uid}/badges.
 */
export async function fetchUserBadgesMap(
  targetUid?: string,
): Promise<Record<string, UserBadgeDoc>> {
  const uid = targetUid ?? auth.currentUser?.uid;
  if (!uid) {
    return {};
  }

  const path = `users/${uid}/badges`;
  try {
    const snap = await getDocs(collection(db, 'users', uid, 'badges'));
    const map: Record<string, UserBadgeDoc> = {};
    snap.forEach((docSnap) => {
      const raw = docSnap.data();
      map[docSnap.id] = {
        id: docSnap.id,
        earnedAt: parseTimestamp(raw.earnedAt),
      };
    });
    return map;
  } catch (error) {
    console.error('Gagal membaca Halaman Buku pengguna:', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Mengevaluasi progres game pengguna dan mencatat badge baru yang belum tersimpan
 * ke users/{uid}/badges/{badgeId} { earnedAt: serverTimestamp() }.
 * Mengembalikan daftar badgeId baru yang berhasil dibuka pada pemanggilan ini.
 */
export async function evaluateAndAwardBadges(): Promise<string[]> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    return [];
  }

  const progressPath = `users/${uid}/progress`;
  const badgesPath = `users/${uid}/badges`;

  try {
    const [progressSnap, existingBadgesSnap] = await Promise.all([
      getDocs(collection(db, 'users', uid, 'progress')),
      getDocs(collection(db, 'users', uid, 'badges')),
    ]);

    const existingSet = new Set<string>();
    existingBadgesSnap.forEach((docSnap) => {
      existingSet.add(docSnap.id);
    });

    const summary: ProgressSnapshotSummary = {
      kanjiStarsByMaterial: {},
      kaiwaStarsByMaterial: {},
      dokkaiStarsByMaterial: {},
      clearedGuardians: new Set<number>(),
    };

    const battleStagesToResolve: Array<{
      stepId: number;
      stage: KanjiBattleStage;
      stars: number;
    }> = [];

    progressSnap.forEach((docSnap) => {
      const data = docSnap.data();
      const docId = docSnap.id;

      // Progres stage Menenangkan Bayangan: kanjiBattle_{stepId}_{stage}
      const battleMatch = /^kanjiBattle_(\d+)_([1-4])$/.exec(docId);
      if (battleMatch) {
        const stepId = Number(battleMatch[1]);
        const stage = Number(battleMatch[2]) as KanjiBattleStage;
        const stars = typeof data.stars === 'number' ? data.stars : 0;
        const cleared = Boolean(data.cleared);

        if (stage === 4 && cleared) {
          summary.clearedGuardians.add(stepId);
        }
        if (stars >= 1) {
          battleStagesToResolve.push({ stepId, stage, stars });
        }
        return;
      }

      const game = typeof data.game === 'string' ? data.game : '';
      const stars = typeof data.stars === 'number' ? data.stars : 0;
      const materialIds = Array.isArray(data.materialIds)
        ? data.materialIds.filter((v): v is string => typeof v === 'string')
        : [];

      if (game === 'kanji') {
        for (const matId of materialIds) {
          bumpMaxStar(summary.kanjiStarsByMaterial, matId, stars);
        }
      } else if (game === 'kaiwa') {
        for (const matId of materialIds) {
          bumpMaxStar(summary.kaiwaStarsByMaterial, matId, stars);
        }
      } else if (game === 'dokkai') {
        for (const matId of materialIds) {
          bumpMaxStar(summary.dokkaiStarsByMaterial, matId, stars);
        }
      }
    });

    // Hubungkan stage Mengalahkan Bayangan ke materialIds dari data kanji STEP terkait
    if (battleStagesToResolve.length > 0) {
      const uniqueSteps = Array.from(
        new Set(battleStagesToResolve.map((entry) => entry.stepId)),
      );
      const stepItemsMap = new Map<number, Awaited<ReturnType<typeof loadKanjiStepData>>>();

      await Promise.all(
        uniqueSteps.map(async (stepId) => {
          try {
            const items = await loadKanjiStepData(stepId);
            stepItemsMap.set(stepId, items);
          } catch {
            // Jika konten JSON STEP belum tersedia, lewati ke fallback kurikulum
          }
        }),
      );

      for (const entry of battleStagesToResolve) {
        const items = stepItemsMap.get(entry.stepId);
        const pool = items ? getStageKanjiPool(items, entry.stage) : [];
        const coveredMaterials = new Set<string>();

        for (const item of pool) {
          for (const matId of item.materialIds) {
            if (matId !== 'BASIC') {
              coveredMaterials.add(matId);
            }
          }
        }

        if (coveredMaterials.size === 0) {
          const stepCurr = CURRICULUM_STEPS.find((s) => s.step === entry.stepId);
          stepCurr?.materials.forEach((m) => {
            if (m.id !== 'BASIC') {
              coveredMaterials.add(m.id);
            }
          });
        }

        for (const matId of coveredMaterials) {
          bumpMaxStar(summary.kanjiStarsByMaterial, matId, entry.stars);
        }
      }
    }

    const eligibleIds = computeEligibleBadgeIds(summary, existingSet);
    const newlyEarned = eligibleIds.filter((id) => !existingSet.has(id));

    if (newlyEarned.length === 0) {
      return [];
    }

    await Promise.all(
      newlyEarned.map((badgeId) =>
        setDoc(doc(db, 'users', uid, 'badges', badgeId), {
          earnedAt: serverTimestamp(),
        }),
      ),
    );

    return newlyEarned;
  } catch (error) {
    console.error('Gagal mengevaluasi Halaman Buku:', error);
    handleFirestoreError(error, OperationType.WRITE, `${progressPath} -> ${badgesPath}`);
  }
}
