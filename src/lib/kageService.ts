import { collection, getDocs, limit, query } from 'firebase/firestore';
import kageJsonData from '../data/kage.json';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import type {
  KageCharacterId,
  KageContent,
  KageGuardianCharacter,
  KageShadowCharacter,
  KanjiBattleStage,
} from '../types/app';

const BUNDLED_KAGE_CONTENT = kageJsonData as unknown as KageContent;

/**
 * Memuat data tokoh Bayangan dan Penjaga Persinggahan.
 */
export async function loadKageContent(): Promise<KageContent> {
  return BUNDLED_KAGE_CONTENT;
}

/**
 * Pemilih lawan untuk stage 1-3: bayangan[(step + stage) % 4].
 */
export function selectShadowForStage(
  shadows: KageShadowCharacter[],
  stepId: number,
  stage: 1 | 2 | 3,
): KageShadowCharacter {
  const index = (Math.floor(stepId) + stage) % 4;
  return shadows[index] ?? shadows[0];
}

/**
 * Indeks warna jubah Penjaga berdasarkan wilayah:
 * STEP 2 -> 0, STEP 3-4 -> 1, STEP 5-6 -> 2, STEP 7-9 -> 3, STEP 10-12 -> 4, STEP 13-15 -> 5.
 */
export function getGuardianCloakIndexForStep(stepId: number): number {
  const s = Math.floor(stepId);
  if (s <= 2) return 0;
  if (s <= 4) return 1;
  if (s <= 6) return 2;
  if (s <= 9) return 3;
  if (s <= 12) return 4;
  return 5;
}

export function getGuardianCloakColor(
  guardian: KageGuardianCharacter,
  stepId: number,
): string {
  const idx = getGuardianCloakIndexForStep(stepId);
  return guardian.cloakColors[idx] ?? guardian.cloakColors[0];
}

export function getOpponentMetaForStage(
  kage: KageContent,
  stepId: number,
  stage: KanjiBattleStage,
):
  | { kind: 'shadow'; character: KageShadowCharacter; cloakColor?: undefined }
  | { kind: 'guardian'; character: KageGuardianCharacter; cloakColor: string } {
  if (stage === 4) {
    return {
      kind: 'guardian',
      character: kage.guardian,
      cloakColor: getGuardianCloakColor(kage.guardian, stepId),
    };
  }
  return {
    kind: 'shadow',
    character: selectShadowForStage(kage.shadows, stepId, stage),
  };
}

/**
 * Memeriksa seluruh progres battle milik pengguna lintas STEP untuk membuka kartu
 * pada galeri Buku Bayangan secara global.
 */
export async function fetchUnlockedKageIds(
  shadows: KageShadowCharacter[],
): Promise<Set<KageCharacterId>> {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    return new Set();
  }

  const path = `users/${uid}/progress`;
  try {
    const q = query(collection(db, 'users', uid, 'progress'), limit(120));
    const snapshot = await getDocs(q);
    const unlocked = new Set<KageCharacterId>();

    snapshot.forEach((docSnap) => {
      const match = /^kanjiBattle_(\d+)_([1-4])$/.exec(docSnap.id);
      if (!match) return;
      const raw = docSnap.data();
      if (!raw?.cleared) return;

      const stepId = Number(match[1]);
      const stage = Number(match[2]) as KanjiBattleStage;
      if (stage === 4) {
        unlocked.add('kuragariou');
      } else {
        const shadow = selectShadowForStage(shadows, stepId, stage);
        if (shadow) {
          unlocked.add(shadow.id);
        }
      }
    });

    return unlocked;
  } catch (error) {
    console.error('Gagal membaca koleksi Buku Bayangan:', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
