import { collection, getDocs } from 'firebase/firestore';
import { evaluateAndAwardBadges } from './badgeService';
import {
  ContentUnavailableError,
  getCase,
  getDokkai,
  getMiniCases,
} from './contentService';
import { OperationType, auth, db, handleFirestoreError } from './firebase';
import { addXp, saveProgress, updateStreak } from './userService';
import type {
  DokkaiCase,
  DokkaiCaseConfig,
  DokkaiDocumentType,
  DokkaiSettingId,
  StartDokkaiCaseOptions,
} from '../types/app';

export { getCase, getDokkai, getMiniCases };

export const DOKKAI_MAX_LENSES = 3;

export class DokkaiContentUnavailableError extends Error {
  readonly stepId: number;

  constructor(stepId: number, message = 'Konten segera hadir') {
    super(message);
    this.name = 'DokkaiContentUnavailableError';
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

export function extractStepFromCaseId(caseId: string): number {
  const match = /dokkai_(\d{2})_/i.exec(caseId);
  if (match) {
    const parsed = Number(match[1]);
    if (Number.isInteger(parsed) && parsed >= 2 && parsed <= 15) {
      return parsed;
    }
  }
  return 2;
}

/**
 * Fungsi publik untuk memulai satu kasus Naskah Kuno.
 */
export function startDokkaiCase(
  options: StartDokkaiCaseOptions,
): DokkaiCaseConfig {
  const resolvedStep =
    typeof options.stepId === 'number' && Number.isFinite(options.stepId)
      ? Math.max(2, Math.min(15, Math.floor(options.stepId)))
      : extractStepFromCaseId(options.caseId);

  return {
    caseId: options.caseId.trim(),
    stepId: resolvedStep,
    onFinish: options.onFinish,
  };
}

/**
 * Memuat daftar kasus dokkai untuk suatu STEP dari Firestore (content/stepXX_dokkai berstatus published).
 */
export async function loadDokkaiStepCases(
  stepId: number,
): Promise<DokkaiCase[]> {
  const safeStep = Math.floor(stepId);
  try {
    return await getDokkai(safeStep);
  } catch (error) {
    if (error instanceof ContentUnavailableError) {
      throw new DokkaiContentUnavailableError(safeStep, error.message);
    }
    throw error;
  }
}

/**
 * Mencari satu kasus dokkai berdasarkan caseId (dan stepId opsional).
 */
export async function findDokkaiCaseById(
  caseId: string,
  stepHint?: number,
): Promise<DokkaiCase> {
  try {
    return await getCase(caseId, stepHint);
  } catch (error) {
    if (error instanceof ContentUnavailableError) {
      throw new DokkaiContentUnavailableError(error.stepId, error.message);
    }
    throw error;
  }
}

/**
 * Memecah teks dokumen Jepang menjadi daftar kalimat terindeks.
 */
export function splitDokkaiSentences(input: string | string[]): string[] {
  if (Array.isArray(input)) {
    return input.map((s) => s.trim()).filter((s) => s.length > 0);
  }
  const normalized = input.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  if (normalized.includes('\n')) {
    return normalized
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }

  const parts = normalized.match(/[^。！？]+[。！？]?/g);
  if (!parts) return [normalized];
  return parts.map((s) => s.trim()).filter((s) => s.length > 0);
}

export function getDokkaiDocumentTypeLabel(type: DokkaiDocumentType): string {
  switch (type) {
    case 'notice':
      return 'Papan Pengumuman';
    case 'email':
      return 'Pesan Singkat';
    case 'schedule':
      return 'Jadwal';
    case 'sign':
      return 'Papan Petunjuk';
    case 'story':
      return 'Catatan Cerita';
  }
}

export function getDokkaiSettingLabel(setting?: DokkaiSettingId): string {
  switch (setting) {
    case 'penginapan':
      return 'Penginapan Persinggahan';
    case 'pasar_sungai':
      return 'Pasar Sungai';
    case 'perpustakaan_tua':
      return 'Perpustakaan Tua';
    case 'stasiun_kereta_uap':
      return 'Stasiun Kereta Uap';
    case 'menara':
      return 'Menara Persinggahan';
    default:
      return 'Persinggahan Perjalanan';
  }
}

export interface CalculateDokkaiOutcomeInput {
  correctAnswers: number;
  totalQuestions: number;
  foundCluesManual: number;
  totalClues: number;
  lensesUsed: number;
  wrongDeductions: number;
}

/**
 * Skor akhir = akurasi jawaban (maks 60) + petunjuk ditemukan mandiri (maks 40)
 * - lensa terpakai (6 per lensa) - tebakan salah penyimpulan (4 per kali), rentang 0..100.
 * Bintang 1-3: >= 80 = 3, >= 55 = 2, lainnya 1.
 */
export function calculateDokkaiOutcome(input: CalculateDokkaiOutcomeInput): {
  answerPoints: number;
  cluePoints: number;
  lensPenalty: number;
  score: number;
  stars: number;
} {
  const safeQ = Math.max(1, input.totalQuestions);
  const safeC = Math.max(1, input.totalClues);

  const answerPoints = Math.round((input.correctAnswers / safeQ) * 60);
  const cluePoints = Math.round((input.foundCluesManual / safeC) * 40);
  const lensPenalty = Math.max(0, input.lensesUsed) * 6;
  const deductionPenalty = Math.max(0, input.wrongDeductions) * 4;

  const rawScore = answerPoints + cluePoints - lensPenalty - deductionPenalty;
  const score = Math.max(0, Math.min(100, rawScore));

  let stars = 1;
  if (score >= 80) {
    stars = 3;
  } else if (score >= 55) {
    stars = 2;
  }

  return {
    answerPoints,
    cluePoints,
    lensPenalty,
    score,
    stars,
  };
}

/**
 * Membaca progres kasus Naskah Kuno pengguna dari users/{uid}/progress/dokkai_{caseId}.
 */
export async function fetchDokkaiProgressMap(): Promise<
  Record<string, { stars: number; score: number }>
> {
  const uid = requireUid();
  const path = `users/${uid}/progress`;

  try {
    const snapshot = await getDocs(collection(db, 'users', uid, 'progress'));
    const map: Record<string, { stars: number; score: number }> = {};

    snapshot.forEach((docSnap) => {
      if (!docSnap.id.startsWith('dokkai_')) return;
      const data = docSnap.data();
      const contentId =
        typeof data.contentId === 'string'
          ? data.contentId
          : docSnap.id.replace(/^dokkai_/, '');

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
    console.error('Gagal memuat progres Naskah Kuno:', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Menyimpan hasil kasus Naskah Kuno ke users/{uid}/progress/dokkai_{caseId},
 * menambah XP, dan memperbarui streak harian.
 */
export async function finalizeDokkaiCase(
  caseData: DokkaiCase,
  stars: number,
  score: number,
): Promise<void> {
  const safeMaterials =
    caseData.materialIds.length > 0 ? caseData.materialIds : ['BASIC'];

  await saveProgress('dokkai', caseData.caseId, {
    stepId: caseData.stepId,
    materialIds: safeMaterials,
    stars,
    score,
  });

  await addXp(stars * 5);
  await updateStreak();
  await evaluateAndAwardBadges().catch((err) => {
    console.error('Evaluasi Halaman Buku seusai kasus dokkai gagal:', err);
  });
}
