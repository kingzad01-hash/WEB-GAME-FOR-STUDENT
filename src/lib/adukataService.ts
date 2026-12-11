import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  DUEL_DAILY_MAX_COUNT,
  DUEL_ROUNDS,
  DUEL_ROOM_EXPIRY_MS,
  DUEL_XP_DRAW,
  DUEL_XP_LOSS,
  DUEL_XP_WIN,
  ELO_INITIAL,
  calculateEloUpdate,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  sumDuelAnswersScore,
  type DuelOutcome,
} from './adukataSession';
import { dayKey } from './date';
import {
  OperationType,
  auth,
  buildFirestoreErrorInfo,
  db,
  handleFirestoreError,
} from './firebase';
import { BATTLE_DAILY_XP_CAP } from './kanjiBattleSession';
import { loadKanjiStepData } from './kanjiService';
import { calculateLevel } from './progression';
import { updateStreak } from './userService';
import type {
  BattleBoardEntry,
  DuelAnswer,
  DuelPlayer,
  DuelRoom,
  DuelRoomStatus,
  UserProfile,
} from '../types/app';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Pengguna belum masuk ke akun Google.');
  }
  return uid;
}

export function timestampToMs(ts: unknown): number | null {
  if (!ts) return null;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (ts instanceof Date) return ts.getTime();
  if (
    typeof ts === 'object' &&
    ts !== null &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return null;
}

function getSafePublicIdentity(userProfile: UserProfile | null): {
  username: string;
  avatarId: number;
  showOnBoard: boolean;
} {
  const rawName = userProfile?.username?.trim().toLowerCase() ?? '';
  const username = /^[a-z][a-z0-9_]{2,15}$/.test(rawName)
    ? rawName
    : 'pengelana';
  const rawAvatar = userProfile?.avatarId;
  const avatarId =
    typeof rawAvatar === 'number' && rawAvatar >= 1 && rawAvatar <= 8
      ? Math.floor(rawAvatar)
      : 1;
  const showOnBoard = userProfile?.settings?.showOnBoard ?? true;

  return { username, avatarId, showOnBoard };
}

function parseDuelPlayer(raw: unknown): DuelPlayer {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const rawAnswers =
    obj.answers && typeof obj.answers === 'object'
      ? (obj.answers as Record<string, unknown>)
      : {};

  const answers: Record<string, DuelAnswer> = {};
  for (const [k, v] of Object.entries(rawAnswers)) {
    if (v && typeof v === 'object') {
      const a = v as Record<string, unknown>;
      answers[k] = {
        choice: typeof a.choice === 'number' ? a.choice : -1,
        ms: typeof a.ms === 'number' ? a.ms : 10000,
        correct: Boolean(a.correct),
      };
    }
  }

  return {
    username: typeof obj.username === 'string' ? obj.username : 'pengelana',
    avatarId: typeof obj.avatarId === 'number' ? obj.avatarId : 1,
    rating: typeof obj.rating === 'number' ? obj.rating : ELO_INITIAL,
    score: typeof obj.score === 'number' ? obj.score : 0,
    lastSeen: obj.lastSeen ?? null,
    answers,
  };
}

function parseDuelRoom(code: string, raw: Record<string, unknown>): DuelRoom {
  const rawPlayers =
    raw.players && typeof raw.players === 'object'
      ? (raw.players as Record<string, unknown>)
      : {};
  const players: Record<string, DuelPlayer> = {};
  for (const [uid, p] of Object.entries(rawPlayers)) {
    players[uid] = parseDuelPlayer(p);
  }

  const status: DuelRoomStatus =
    raw.status === 'playing' || raw.status === 'finished'
      ? raw.status
      : 'waiting';

  return {
    code,
    hostUid: typeof raw.hostUid === 'string' ? raw.hostUid : '',
    guestUid: typeof raw.guestUid === 'string' ? raw.guestUid : null,
    stepId: typeof raw.stepId === 'number' ? raw.stepId : 2,
    rounds: typeof raw.rounds === 'number' ? raw.rounds : DUEL_ROUNDS,
    seed: typeof raw.seed === 'number' ? raw.seed : 1,
    status,
    currentRound: typeof raw.currentRound === 'number' ? raw.currentRound : 0,
    roundStartedAt: raw.roundStartedAt ?? null,
    createdAt: raw.createdAt ?? null,
    players,
    winnerUid: typeof raw.winnerUid === 'string' ? raw.winnerUid : null,
  };
}

export function isRoomExpired(room: DuelRoom, nowMs: number = Date.now()): boolean {
  const createdMs = timestampToMs(room.createdAt);
  if (createdMs === null) return false;
  return nowMs - createdMs > DUEL_ROOM_EXPIRY_MS;
}

/**
 * Membaca rating Adu Kata milik sendiri dari battleBoard/{uid} (default 1000).
 */
export async function fetchMyBattleBoardRating(): Promise<number> {
  const uid = requireUid();
  try {
    const snap = await getDoc(doc(db, 'battleBoard', uid));
    if (!snap.exists()) return ELO_INITIAL;
    const raw = snap.data();
    return typeof raw.rating === 'number' ? raw.rating : ELO_INITIAL;
  } catch (error) {
    console.error('Gagal membaca rating Adu Kata pribadi:', error);
    return ELO_INITIAL;
  }
}

/**
 * Membuat ruangan Adu Kata baru dengan kode acak 6 karakter tanpa 0, O, 1, I.
 */
export async function createDuelRoom(params: {
  stepId: number;
  userProfile: UserProfile | null;
}): Promise<string> {
  const uid = requireUid();
  const safeStep = Math.max(2, Math.min(15, Math.floor(params.stepId)));

  // Pastikan daftar kanji STEP tersedia sebelum membuka ruangan
  await loadKanjiStepData(safeStep);

  const identity = getSafePublicIdentity(params.userProfile);
  const myRating = await fetchMyBattleBoardRating();

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const code = generateRoomCode();
    const roomRef = doc(db, 'rooms', code);

    try {
      const existing = await getDoc(roomRef);
      if (existing.exists()) continue;

      const seed = Math.floor(Math.random() * 2147483646) + 1;
      const now = serverTimestamp();

      await setDoc(roomRef, {
        hostUid: uid,
        guestUid: null,
        stepId: safeStep,
        rounds: DUEL_ROUNDS,
        seed,
        status: 'waiting',
        currentRound: 0,
        roundStartedAt: null,
        createdAt: now,
        winnerUid: null,
        players: {
          [uid]: {
            username: identity.username,
            avatarId: identity.avatarId,
            rating: myRating,
            score: 0,
            lastSeen: now,
            answers: {},
          },
        },
      });

      return code;
    } catch (error) {
      if (attempt === 5) {
        console.error('Gagal membuat ruangan Adu Kata:', error);
        handleFirestoreError(error, OperationType.WRITE, `rooms/${code}`);
      }
    }
  }

  throw new Error('Tidak dapat membuat kode ruangan unik. Coba lagi.');
}

export interface JoinDuelRoomOutcome {
  code: string;
  stepId: number;
  stepLockedWarning: boolean;
  rejoined: boolean;
}

/**
 * Bergabung ke ruangan Adu Kata lewat kode 6 karakter.
 * Mengabaikan ruangan kedaluwarsa (> 1 jam), dan tetap mengizinkan tamu masuk
 * meskipun STEP host belum terbuka (sambil mengembalikan stepLockedWarning = true).
 */
export async function joinDuelRoom(params: {
  rawCode: string;
  unlockedMax: number;
  userProfile: UserProfile | null;
}): Promise<JoinDuelRoomOutcome> {
  const uid = requireUid();
  const code = normalizeRoomCode(params.rawCode);

  if (!isValidRoomCode(code)) {
    throw new Error(
      'Kode ruangan harus 6 karakter huruf besar atau angka (tanpa 0, O, 1, atau I).',
    );
  }

  const roomRef = doc(db, 'rooms', code);
  const identity = getSafePublicIdentity(params.userProfile);
  const myRating = await fetchMyBattleBoardRating();

  let preloadedRoom: DuelRoom | null = null;
  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      throw new Error('Ruangan dengan kode tersebut tidak ditemukan.');
    }
    preloadedRoom = parseDuelRoom(code, snap.data() as Record<string, unknown>);
  } catch (error) {
    if (error instanceof Error && error.message.includes('Ruangan')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `rooms/${code}`);
  }

  if (!preloadedRoom) {
    throw new Error('Ruangan tidak ditemukan.');
  }

  if (isRoomExpired(preloadedRoom)) {
    throw new Error('Ruangan sudah kedaluwarsa (dibuat lebih dari 1 jam lalu).');
  }

  // Pastikan STEP host memiliki konten kanji sebelum bergabung
  await loadKanjiStepData(preloadedRoom.stepId);

  const stepLockedWarning = preloadedRoom.stepId > params.unlockedMax;

  if (preloadedRoom.hostUid === uid) {
    if (preloadedRoom.status === 'finished') {
      throw new Error('Duel di ruangan ini sudah selesai.');
    }
    return {
      code,
      stepId: preloadedRoom.stepId,
      stepLockedWarning: false,
      rejoined: true,
    };
  }

  if (preloadedRoom.guestUid === uid) {
    if (preloadedRoom.status === 'finished') {
      throw new Error('Duel di ruangan ini sudah selesai.');
    }
    return {
      code,
      stepId: preloadedRoom.stepId,
      stepLockedWarning,
      rejoined: true,
    };
  }

  if (preloadedRoom.guestUid !== null || preloadedRoom.status !== 'waiting') {
    throw new Error('Ruangan sudah penuh atau duel sedang berlangsung.');
  }

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(roomRef);
      if (!snap.exists()) {
        throw new Error('ROOM_NOT_FOUND');
      }
      const latest = parseDuelRoom(code, snap.data() as Record<string, unknown>);
      if (isRoomExpired(latest)) {
        throw new Error('ROOM_EXPIRED');
      }
      if (latest.guestUid !== null || latest.status !== 'waiting') {
        throw new Error('ROOM_FULL');
      }

      const now = serverTimestamp();
      tx.update(roomRef, {
        guestUid: uid,
        status: 'playing',
        [`players.${uid}`]: {
          username: identity.username,
          avatarId: identity.avatarId,
          rating: myRating,
          score: 0,
          lastSeen: now,
          answers: {},
        },
      });
    });

    return {
      code,
      stepId: preloadedRoom.stepId,
      stepLockedWarning,
      rejoined: false,
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'ROOM_NOT_FOUND') {
        throw new Error('Ruangan dengan kode tersebut tidak ditemukan.');
      }
      if (error.message === 'ROOM_EXPIRED') {
        throw new Error('Ruangan sudah kedaluwarsa (dibuat lebih dari 1 jam lalu).');
      }
      if (error.message === 'ROOM_FULL') {
        throw new Error('Ruangan sudah penuh atau duel sudah dimulai.');
      }
    }
    console.error('Gagal bergabung ke ruangan Adu Kata:', error);
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${code}`);
  }
}

/**
 * Berlangganan pembaruan ruangan real-time via onSnapshot.
 */
export function subscribeDuelRoom(
  code: string,
  onRoom: (room: DuelRoom | null) => void,
  onError: (message: string) => void,
): () => void {
  const path = `rooms/${code}`;
  return onSnapshot(
    doc(db, 'rooms', code),
    (snapshot) => {
      if (!snapshot.exists()) {
        onRoom(null);
        return;
      }
      const parsed = parseDuelRoom(
        code,
        snapshot.data() as Record<string, unknown>,
      );
      onRoom(parsed);
    },
    (error) => {
      const info = buildFirestoreErrorInfo(error, OperationType.GET, path);
      console.error('Firestore rooms listener error:', JSON.stringify(info));
      onError('Koneksi ke ruangan terputus. Periksa jaringanmu.');
    },
  );
}

/**
 * Memperbarui detak jantung kehadiran (lastSeen) pemain setiap 5 detik.
 */
export async function updateRoomHeartbeat(code: string): Promise<void> {
  const uid = requireUid();
  try {
    await updateDoc(doc(db, 'rooms', code), {
      [`players.${uid}.lastSeen`]: serverTimestamp(),
    });
  } catch (error) {
    console.error('Gagal mengirim heartbeat Adu Kata:', error);
  }
}

/**
 * Mengirim jawaban ronde pemain dan memperbarui total skor serta lastSeen.
 */
export async function submitDuelAnswer(params: {
  code: string;
  roundIdx: number;
  answer: DuelAnswer;
  existingAnswers: Record<string, DuelAnswer>;
}): Promise<void> {
  const uid = requireUid();
  const roundKey = String(params.roundIdx);
  const mergedAnswers: Record<string, DuelAnswer> = {
    ...params.existingAnswers,
    [roundKey]: params.answer,
  };
  const nextScore = sumDuelAnswersScore(mergedAnswers);
  const path = `rooms/${params.code}`;

  try {
    await updateDoc(doc(db, 'rooms', params.code), {
      [`players.${uid}.answers.${roundKey}`]: params.answer,
      [`players.${uid}.score`]: nextScore,
      [`players.${uid}.lastSeen`]: serverTimestamp(),
    });
  } catch (error) {
    console.error('Gagal mengirim jawaban duel:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Host memulai ronde 0 setelah hitung mundur 3-2-1 selesai.
 */
export async function startFirstDuelRound(code: string): Promise<void> {
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      currentRound: 0,
      roundStartedAt: serverTimestamp(),
      status: 'playing',
      winnerUid: null,
    });
  } catch (error) {
    console.error('Gagal memulai ronde pertama duel:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Host memajukan ronde ke ronde berikutnya.
 */
export async function advanceDuelRound(
  code: string,
  nextRound: number,
): Promise<void> {
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      currentRound: nextRound,
      roundStartedAt: serverTimestamp(),
      status: 'playing',
      winnerUid: null,
    });
  } catch (error) {
    console.error('Gagal memajukan ronde duel:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Host menutup duel setelah ronde terakhir dan menetapkan winnerUid (null = seri).
 */
export async function finishDuelRoom(
  code: string,
  currentRound: number,
  winnerUid: string | null,
): Promise<void> {
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      currentRound,
      status: 'finished',
      winnerUid,
    });
  } catch (error) {
    console.error('Gagal menyelesaikan duel:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Pemain bertahan mengklaim kemenangan saat lawan tidak aktif > 20 detik.
 */
export async function claimDisconnectVictory(code: string): Promise<void> {
  const uid = requireUid();
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      status: 'finished',
      winnerUid: uid,
    });
  } catch (error) {
    console.error('Gagal mengklaim kemenangan disconnect:', error);
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface DuelCompletionOutcome {
  outcome: DuelOutcome;
  prevRating: number;
  nextRating: number;
  ratingDelta: number;
  alreadyRecordedBoard: boolean;
  xpAwarded: number;
  duelCountToday: number;
  dailyXpUsed: number;
  dailyCapReached: boolean;
}

/**
 * Mencatat hasil duel untuk pemain sendiri:
 * 1) battleBoard/{uid} (hanya sekali per lastRoomId, Elo K=24, min 100)
 * 2) users/{uid}/battleDaily/{dayKey} (maks 3 duel/hari, berbagi batas 30 XP/hari dengan P7)
 * 3) users/{uid}.xp & level (tanpa menyentuh leaderboard misi harian)
 */
export async function recordDuelCompletion(params: {
  room: DuelRoom;
  userProfile: UserProfile | null;
}): Promise<DuelCompletionOutcome> {
  const uid = requireUid();
  const { room, userProfile } = params;
  const identity = getSafePublicIdentity(userProfile);

  const outcome: DuelOutcome =
    room.winnerUid === uid
      ? 'win'
      : room.winnerUid === null
        ? 'draw'
        : 'loss';

  const opponentUid =
    room.hostUid === uid ? room.guestUid : room.hostUid;
  const opponentRating =
    opponentUid && room.players[opponentUid]
      ? room.players[opponentUid].rating
      : ELO_INITIAL;

  const boardRef = doc(db, 'battleBoard', uid);
  const recordedRoomRef = doc(db, 'battleBoard', uid, 'recordedRooms', room.code);
  const boardPath = `battleBoard/${uid}`;

  let prevRating = ELO_INITIAL;
  let nextRating = ELO_INITIAL;
  let ratingDelta = 0;
  let alreadyRecordedBoard = false;

  try {
    const boardRes = await runTransaction(db, async (tx) => {
      const [snap, recordedRoomSnap] = await Promise.all([
        tx.get(boardRef),
        tx.get(recordedRoomRef),
      ]);

      if (recordedRoomSnap.exists()) {
        const currentRating =
          snap.exists() && typeof snap.data().rating === 'number'
            ? snap.data().rating
            : ELO_INITIAL;
        return {
          prevRating: currentRating,
          nextRating: currentRating,
          ratingDelta: 0,
          alreadyRecordedBoard: true,
        };
      }

      if (snap.exists()) {
        const raw = snap.data();
        const currentRating =
          typeof raw.rating === 'number' ? raw.rating : ELO_INITIAL;
        if (raw.lastRoomId === room.code) {
          return {
            prevRating: currentRating,
            nextRating: currentRating,
            ratingDelta: 0,
            alreadyRecordedBoard: true,
          };
        }

        const elo = calculateEloUpdate(currentRating, opponentRating, outcome);
        const wins = (typeof raw.wins === 'number' ? raw.wins : 0) + (outcome === 'win' ? 1 : 0);
        const losses = (typeof raw.losses === 'number' ? raw.losses : 0) + (outcome === 'loss' ? 1 : 0);
        const draws = (typeof raw.draws === 'number' ? raw.draws : 0) + (outcome === 'draw' ? 1 : 0);

        tx.set(recordedRoomRef, {
          roomCode: room.code,
          recordedAt: serverTimestamp(),
        });

        tx.update(boardRef, {
          username: identity.username,
          avatarId: identity.avatarId,
          wins,
          losses,
          draws,
          rating: elo.nextRating,
          lastRoomId: room.code,
          updatedAt: serverTimestamp(),
          showOnBoard: identity.showOnBoard,
          hiddenByAdmin: Boolean(raw.hiddenByAdmin),
        });

        return {
          prevRating: currentRating,
          nextRating: elo.nextRating,
          ratingDelta: elo.delta,
          alreadyRecordedBoard: false,
        };
      }

      const elo = calculateEloUpdate(ELO_INITIAL, opponentRating, outcome);
      tx.set(recordedRoomRef, {
        roomCode: room.code,
        recordedAt: serverTimestamp(),
      });
      tx.set(boardRef, {
        username: identity.username,
        avatarId: identity.avatarId,
        wins: outcome === 'win' ? 1 : 0,
        losses: outcome === 'loss' ? 1 : 0,
        draws: outcome === 'draw' ? 1 : 0,
        rating: elo.nextRating,
        lastRoomId: room.code,
        updatedAt: serverTimestamp(),
        showOnBoard: identity.showOnBoard,
        hiddenByAdmin: false,
      });

      return {
        prevRating: ELO_INITIAL,
        nextRating: elo.nextRating,
        ratingDelta: elo.delta,
        alreadyRecordedBoard: false,
      };
    });

    prevRating = boardRes.prevRating;
    nextRating = boardRes.nextRating;
    ratingDelta = boardRes.ratingDelta;
    alreadyRecordedBoard = boardRes.alreadyRecordedBoard;
  } catch (error) {
    console.error('Gagal memperbarui battleBoard Elo:', error);
    handleFirestoreError(error, OperationType.WRITE, boardPath);
  }

  // Catat XP duel harian (3 duel pertama/hari, berbagi batas 30 XP/hari dengan P7)
  const today = dayKey();
  const dailyPath = `users/${uid}/battleDaily/${today}`;
  let xpAwarded = 0;
  let duelCountToday = 0;
  let dailyXpUsed = 0;

  try {
    const xpRes = await runTransaction(db, async (tx) => {
      const userRef = doc(db, 'users', uid);
      const dailyRef = doc(db, 'users', uid, 'battleDaily', today);

      const [userSnap, dailySnap] = await Promise.all([
        tx.get(userRef),
        tx.get(dailyRef),
      ]);

      if (!userSnap.exists()) {
        throw new Error('Profil pengguna belum ditemukan.');
      }

      const dailyRaw = dailySnap.exists() ? dailySnap.data() : null;
      const currentDailyXp =
        dailyRaw && typeof dailyRaw.xp === 'number'
          ? Math.max(0, Math.min(BATTLE_DAILY_XP_CAP, Math.floor(dailyRaw.xp)))
          : 0;
      const rewardedStages = Array.isArray(dailyRaw?.rewardedStages)
        ? dailyRaw.rewardedStages.filter(
            (v: unknown): v is string => typeof v === 'string',
          )
        : [];
      const currentDuelCount =
        dailyRaw && typeof dailyRaw.duelCount === 'number'
          ? Math.max(0, Math.floor(dailyRaw.duelCount))
          : 0;
      const rewardedRooms = Array.isArray(dailyRaw?.rewardedRooms)
        ? dailyRaw.rewardedRooms.filter(
            (v: unknown): v is string => typeof v === 'string',
          )
        : [];

      const alreadyRewardedRoom = rewardedRooms.includes(room.code);
      if (alreadyRewardedRoom) {
        return {
          xpAwarded: 0,
          duelCountToday: currentDuelCount,
          dailyXpUsed: currentDailyXp,
        };
      }

      const nextDuelCount = currentDuelCount + 1;
      const nextRewardedRooms = [...rewardedRooms, room.code].slice(0, 50);

      let earned = 0;
      if (currentDuelCount < DUEL_DAILY_MAX_COUNT && currentDailyXp < BATTLE_DAILY_XP_CAP) {
        const baseXp =
          outcome === 'win'
            ? DUEL_XP_WIN
            : outcome === 'draw'
              ? DUEL_XP_DRAW
              : DUEL_XP_LOSS;
        earned = Math.min(baseXp, BATTLE_DAILY_XP_CAP - currentDailyXp);
      }

      const nextDailyXp = currentDailyXp + earned;
      tx.set(dailyRef, {
        xp: nextDailyXp,
        rewardedStages,
        duelCount: nextDuelCount,
        rewardedRooms: nextRewardedRooms,
      });

      if (earned > 0) {
        const userData = userSnap.data() as UserProfile;
        const nextTotalXp = Math.max(0, (userData.xp ?? 0) + earned);
        const nextLevel = calculateLevel(nextTotalXp);
        tx.update(userRef, {
          xp: nextTotalXp,
          level: nextLevel,
        });
      }

      return {
        xpAwarded: earned,
        duelCountToday: nextDuelCount,
        dailyXpUsed: nextDailyXp,
      };
    });

    xpAwarded = xpRes.xpAwarded;
    duelCountToday = xpRes.duelCountToday;
    dailyXpUsed = xpRes.dailyXpUsed;

    await updateStreak();
  } catch (error) {
    console.error('Gagal mencatat XP Adu Kata harian:', error);
    handleFirestoreError(error, OperationType.WRITE, dailyPath);
  }

  return {
    outcome,
    prevRating,
    nextRating,
    ratingDelta,
    alreadyRecordedBoard,
    xpAwarded,
    duelCountToday,
    dailyXpUsed,
    dailyCapReached: dailyXpUsed >= BATTLE_DAILY_XP_CAP,
  };
}

/**
 * Mengambil 50 pemain teratas di Papan Adu Kata (showOnBoard == true && hiddenByAdmin == false).
 */
export async function fetchBattleBoardTop50(): Promise<BattleBoardEntry[]> {
  const path = 'battleBoard';
  try {
    const q = query(
      collection(db, 'battleBoard'),
      where('showOnBoard', '==', true),
      where('hiddenByAdmin', '==', false),
      orderBy('rating', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const raw = d.data();
      return {
        uid: d.id,
        username: typeof raw.username === 'string' ? raw.username : 'pengelana',
        avatarId: typeof raw.avatarId === 'number' ? raw.avatarId : 1,
        wins: typeof raw.wins === 'number' ? raw.wins : 0,
        losses: typeof raw.losses === 'number' ? raw.losses : 0,
        draws: typeof raw.draws === 'number' ? raw.draws : 0,
        rating: typeof raw.rating === 'number' ? raw.rating : ELO_INITIAL,
        lastRoomId: typeof raw.lastRoomId === 'string' ? raw.lastRoomId : '',
        updatedAt: raw.updatedAt,
        showOnBoard: Boolean(raw.showOnBoard),
        hiddenByAdmin: Boolean(raw.hiddenByAdmin),
      };
    });
  } catch (error) {
    console.error('Gagal memuat Papan Adu Kata:', error);
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
