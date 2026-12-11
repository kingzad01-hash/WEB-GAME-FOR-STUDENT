import {
  Timestamp,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { findBlockedReason } from '../config/blockedNames';
import { isValidAvatarId, type TravelerAvatarId } from '../data/avatars';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

export const USERNAME_REGEX = /^[a-z][a-z0-9_]{2,15}$/;
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const TRAVELER_SUFFIXES = ['_tabi', '_kaze', '_mori', '_hana', '_yura', '_hoshi'];

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Pengguna belum masuk ke akun Google.');
  }
  return uid;
}

/**
 * Memvalidasi format username: 3-16 karakter, huruf kecil a-z, angka, garis bawah (_),
 * diawali huruf kecil a-z, serta bebas dari kata terlarang.
 */
export function validateUsernameInput(raw: string): string | null {
  const value = raw.trim().toLowerCase();
  if (value.length < 3) {
    return 'Nama panggilan minimal 3 karakter.';
  }
  if (value.length > 16) {
    return 'Nama panggilan maksimal 16 karakter.';
  }
  if (/^[0-9_]/.test(value)) {
    return 'Nama panggilan harus diawali huruf kecil (a-z), bukan angka atau garis bawah.';
  }
  if (!USERNAME_REGEX.test(value)) {
    return 'Gunakan hanya huruf a-z, angka, dan garis bawah (_); huruf besar otomatis menjadi huruf kecil.';
  }
  const blockedReason = findBlockedReason(value);
  if (blockedReason) {
    return blockedReason;
  }
  return null;
}

/**
 * Menghasilkan kandidat saran alternatif bernuansa pengelana + angka pendek.
 */
function buildSuggestionCandidates(base: string): string[] {
  const cleanBase = base.toLowerCase().replace(/[^a-z0-9_]/g, '').replace(/^[^a-z]+/, '') || 'pengelana';
  const candidates: string[] = [];

  for (const suffix of TRAVELER_SUFFIXES) {
    const trimmed = cleanBase.slice(0, 16 - suffix.length);
    const candidate = `${trimmed}${suffix}`;
    if (USERNAME_REGEX.test(candidate) && !findBlockedReason(candidate)) {
      candidates.push(candidate);
    }
  }

  for (const num of ['02', '07', '12', '24', '88']) {
    const trimmed = cleanBase.slice(0, 16 - num.length - 1);
    const candidate = `${trimmed}_${num}`;
    if (USERNAME_REGEX.test(candidate) && !findBlockedReason(candidate)) {
      candidates.push(candidate);
    }
  }

  return Array.from(new Set(candidates));
}

export async function checkUsernameWithSuggestions(
  username: string,
  currentUid?: string,
): Promise<{
  available: boolean;
  reason?: string;
  suggestions: string[];
}> {
  const validationErr = validateUsernameInput(username);
  if (validationErr) {
    return { available: false, reason: validationErr, suggestions: [] };
  }

  const lower = username.trim().toLowerCase();
  const path = `usernames/${lower}`;

  try {
    const snap = await getDoc(doc(db, 'usernames', lower));
    if (!snap.exists()) {
      return { available: true, suggestions: [] };
    }
    const existing = snap.data();
    if (currentUid && existing?.uid === currentUid) {
      return { available: true, suggestions: [] };
    }

    const candidates = buildSuggestionCandidates(lower);
    const availableSuggestions: string[] = [];

    for (const candidate of candidates) {
      if (availableSuggestions.length >= 3) break;
      const candSnap = await getDoc(doc(db, 'usernames', candidate));
      if (!candSnap.exists()) {
        availableSuggestions.push(candidate);
      }
    }

    return {
      available: false,
      reason: 'Nama panggilan ini sudah dipakai pengelana lain.',
      suggestions: availableSuggestions,
    };
  } catch (error) {
    console.error('Gagal memeriksa ketersediaan username:', error);
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Menyimpan username + avatarId pertama kali secara atomik (runTransaction).
 */
export async function claimInitialUsernameAndAvatar(params: {
  username: string;
  avatarId: TravelerAvatarId;
}): Promise<void> {
  const uid = requireUid();
  const clean = params.username.trim().toLowerCase();
  const lower = clean;

  const validationErr = validateUsernameInput(clean);
  if (validationErr) {
    throw new Error(validationErr);
  }
  if (!isValidAvatarId(params.avatarId)) {
    throw new Error('Pilih avatar pengelana yang valid (1–8).');
  }

  const usernameRef = doc(db, 'usernames', lower);
  const userRef = doc(db, 'users', uid);

  try {
    await runTransaction(db, async (tx) => {
      const existingUsername = await tx.get(usernameRef);
      if (existingUsername.exists()) {
        throw new Error('USERNAME_TAKEN');
      }

      const now = serverTimestamp();
      tx.set(usernameRef, {
        uid,
        display: clean,
        createdAt: now,
      });

      tx.update(userRef, {
        username: clean,
        usernameLower: lower,
        avatarId: params.avatarId,
        usernameChangedAt: now,
      });
    });

    await syncPublicBoardFields(uid, {
      username: clean,
      avatarId: params.avatarId,
    });
  } catch (error) {
    if (error instanceof Error && error.message === 'USERNAME_TAKEN') {
      throw new Error('nama sudah dipakai');
    }
    console.error('Gagal mengklaim username awal:', error);
    handleFirestoreError(error, OperationType.WRITE, `usernames/${lower}`);
  }
}

export function getRenameCooldownStatus(usernameChangedAt: unknown): {
  canRename: boolean;
  nextAllowedDate: Date | null;
  remainingDays: number;
} {
  if (!usernameChangedAt) {
    return { canRename: true, nextAllowedDate: null, remainingDays: 0 };
  }

  let changedMs: number | null = null;
  if (usernameChangedAt instanceof Timestamp) {
    changedMs = usernameChangedAt.toMillis();
  } else if (
    typeof usernameChangedAt === 'object' &&
    usernameChangedAt !== null &&
    'toMillis' in usernameChangedAt &&
    typeof (usernameChangedAt as { toMillis: () => number }).toMillis === 'function'
  ) {
    changedMs = (usernameChangedAt as { toMillis: () => number }).toMillis();
  } else if (usernameChangedAt instanceof Date) {
    changedMs = usernameChangedAt.getTime();
  }

  if (changedMs === null) {
    return { canRename: true, nextAllowedDate: null, remainingDays: 0 };
  }

  const nextMs = changedMs + THIRTY_DAYS_MS;
  const nowMs = Date.now();
  if (nowMs >= nextMs) {
    return { canRename: true, nextAllowedDate: null, remainingDays: 0 };
  }

  return {
    canRename: false,
    nextAllowedDate: new Date(nextMs),
    remainingDays: Math.ceil((nextMs - nowMs) / (24 * 60 * 60 * 1000)),
  };
}

async function syncPublicBoardFields(
  uid: string,
  fields: { username?: string; avatarId?: TravelerAvatarId },
): Promise<void> {
  const boardNames = ['leaderboard', 'battleBoard'] as const;
  for (const col of boardNames) {
    try {
      const ref = doc(db, col, uid);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, {
          ...fields,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      // Koleksi leaderboard/battleBoard dibuat pada prompt berikutnya; catat jika belum ada akses
      console.error(`Sinkronisasi ${col}/${uid} dilewati:`, error);
    }
  }
}

/**
 * Mengganti avatar kapan pun (bebas batas 30 hari) dan menyinkronkan ke leaderboard/battleBoard jika ada.
 */
export async function updateTravelerAvatar(
  avatarId: TravelerAvatarId,
): Promise<void> {
  const uid = requireUid();
  if (!isValidAvatarId(avatarId)) {
    throw new Error('Pilih avatar pengelana yang valid (1–8).');
  }

  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), { avatarId });
    await syncPublicBoardFields(uid, { avatarId });
  } catch (error) {
    console.error('Gagal memperbarui avatar:', error);
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

/**
 * Mengganti username di Profil (maks 1x per 30 hari): hapus usernames/{lama}, buat usernames/{baru},
 * perbarui users/{uid}, dan sinkronkan leaderboard & battleBoard jika dokumen milik sendiri sudah ada.
 */
export async function changeTravelerUsername(params: {
  oldUsernameLower?: string;
  newUsername: string;
  usernameChangedAt?: unknown;
}): Promise<void> {
  const uid = requireUid();
  const cooldown = getRenameCooldownStatus(params.usernameChangedAt);
  if (!cooldown.canRename && cooldown.nextAllowedDate) {
    throw new Error(
      `Nama panggilan baru dapat diganti lagi dalam ${cooldown.remainingDays} hari.`,
    );
  }

  const clean = params.newUsername.trim().toLowerCase();
  const nextLower = clean;
  const validationErr = validateUsernameInput(clean);
  if (validationErr) {
    throw new Error(validationErr);
  }

  if (params.oldUsernameLower === nextLower) {
    return;
  }

  const newUsernameRef = doc(db, 'usernames', nextLower);
  const oldUsernameRef = params.oldUsernameLower
    ? doc(db, 'usernames', params.oldUsernameLower)
    : null;
  const userRef = doc(db, 'users', uid);

  try {
    await runTransaction(db, async (tx) => {
      const nextSnap = await tx.get(newUsernameRef);
      if (nextSnap.exists()) {
        throw new Error('USERNAME_TAKEN');
      }

      if (oldUsernameRef) {
        const oldSnap = await tx.get(oldUsernameRef);
        if (oldSnap.exists() && oldSnap.data()?.uid === uid) {
          tx.delete(oldUsernameRef);
        }
      }

      const now = serverTimestamp();
      tx.set(newUsernameRef, {
        uid,
        display: clean,
        createdAt: now,
      });

      tx.update(userRef, {
        username: clean,
        usernameLower: nextLower,
        usernameChangedAt: now,
      });
    });

    await syncPublicBoardFields(uid, { username: clean });
  } catch (error) {
    if (error instanceof Error && error.message === 'USERNAME_TAKEN') {
      throw new Error('nama sudah dipakai');
    }
    console.error('Gagal mengganti username:', error);
    handleFirestoreError(error, OperationType.WRITE, `usernames/${nextLower}`);
  }
}
