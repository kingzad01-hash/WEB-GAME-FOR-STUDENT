import { FirebaseError } from 'firebase/app';
import {
  collection,
  doc,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type { SurveyAnswers, UserProfile } from '../types/app';
import { auth, db } from './firebase';

export type OnboardingRoutePath = '/buat-nama' | '/survey' | '/';

const WRITE_TIMEOUT_MS = 12000;

/**
 * Fungsi pusat penentu langkah onboarding berikutnya HANYA dari dokumen users/{uid}.
 * Tidak ada tes penempatan: setelah survey selesai langsung menuju Api Unggun (/).
 */
export function nextOnboardingStep(
  userDoc: UserProfile | null | undefined,
): OnboardingRoutePath {
  if (!userDoc || !userDoc.username) {
    return '/buat-nama';
  }
  if (!userDoc.onboarding?.surveyDone) {
    return '/survey';
  }
  return '/';
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Sesi akun tidak ditemukan. Masuk kembali lalu coba lagi.');
  }
  return uid;
}

function assertOnline(): void {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const err = new Error('Perangkat sedang luring.');
    console.error('Firestore Error [offline]:', err.message);
    throw new Error(
      'Koneksi internet sedang terputus. Sambungkan jaringan lalu tekan Coba lagi.',
    );
  }
}

async function withNetworkTimeout<T>(promise: Promise<T>): Promise<T> {
  let timerId: number | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timerId = window.setTimeout(() => {
      reject(new Error('NETWORK_TIMEOUT'));
    }, WRITE_TIMEOUT_MS);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timerId !== undefined) {
      window.clearTimeout(timerId);
    }
  }
}

function logAndFormatFirestoreError(
  contextLabel: string,
  error: unknown,
): Error {
  if (error instanceof FirebaseError) {
    console.error(`${contextLabel} [${error.code}]: ${error.message}`, error);
    if (error.code === 'unavailable') {
      return new Error(
        'Server perkemahan tidak terjangkau (luring). Periksa internet lalu coba lagi.',
      );
    }
    if (error.code === 'permission-denied') {
      return new Error(
        'Izin penyimpanan ditolak. Pastikan akun Google sudah terverifikasi dan coba lagi.',
      );
    }
    return new Error(
      `Gagal menyimpan data (${error.code}). Silakan coba lagi sebentar.`,
    );
  }

  if (error instanceof Error && error.message === 'NETWORK_TIMEOUT') {
    console.error(
      `${contextLabel} [timeout]: Penulisan melewati batas waktu (${WRITE_TIMEOUT_MS} ms).`,
    );
    return new Error(
      'Koneksi terlalu lambat atau terputus. Periksa jaringan lalu tekan Coba lagi.',
    );
  }

  const msg = error instanceof Error ? error.message : String(error);
  console.error(`${contextLabel}:`, msg, error);
  return new Error(
    msg || 'Terjadi gangguan saat menyimpan. Silakan tekan Coba lagi.',
  );
}

/**
 * Mengirim jawaban survey secara atomik dalam SATU writeBatch:
 * 1) create users/{uid}/survey/{autoId} = { answers, at: serverTimestamp() }
 * 2) update users/{uid} onboarding.surveyDone=true, onboarding.surveySkipped=false, onboarding.surveyAt=serverTimestamp()
 */
export async function submitSurveyAnswers(
  answers: SurveyAnswers,
): Promise<void> {
  assertOnline();
  const uid = requireUid();

  try {
    const batch = writeBatch(db);
    const surveyRef = doc(collection(db, 'users', uid, 'survey'));
    const userRef = doc(db, 'users', uid);

    batch.set(surveyRef, {
      answers,
      at: serverTimestamp(),
    });

    batch.update(userRef, {
      'onboarding.surveyDone': true,
      'onboarding.surveySkipped': false,
      'onboarding.surveyAt': serverTimestamp(),
    });

    await withNetworkTimeout(batch.commit());
  } catch (error) {
    throw logAndFormatFirestoreError('Gagal mengirim survey awal', error);
  }
}

/**
 * Melewati survey memakai updateDoc dot-notation agar tidak menimpa seluruh objek onboarding.
 */
export async function skipSurveyOnboarding(): Promise<void> {
  assertOnline();
  const uid = requireUid();

  try {
    const userRef = doc(db, 'users', uid);
    await withNetworkTimeout(
      updateDoc(userRef, {
        'onboarding.surveyDone': true,
        'onboarding.surveySkipped': true,
      }),
    );
  } catch (error) {
    throw logAndFormatFirestoreError('Gagal melewati survey awal', error);
  }
}
