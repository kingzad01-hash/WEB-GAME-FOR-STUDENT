import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  RotateCcw,
  Swords,
  Trophy,
  Volume2,
  WifiOff,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  advanceDuelRound,
  claimDisconnectVictory,
  createDuelRoom,
  finishDuelRoom,
  isRoomExpired,
  recordDuelCompletion,
  startFirstDuelRound,
  submitDuelAnswer,
  subscribeDuelRoom,
  timestampToMs,
  updateRoomHeartbeat,
  type DuelCompletionOutcome,
} from '../lib/adukataService';
import {
  DUEL_DAILY_MAX_COUNT,
  DUEL_HEARTBEAT_MS,
  DUEL_HOST_ADVANCE_SECONDS,
  DUEL_INACTIVE_CLAIM_SECONDS,
  DUEL_ROUNDS,
  DUEL_ROUND_SECONDS,
  ELO_INITIAL,
  buildDeterministicDuelQuestions,
  calculateRoundPoints,
  sumDuelAnswersScore,
} from '../lib/adukataSession';
import { BATTLE_DAILY_XP_CAP } from '../lib/kanjiBattleSession';
import { loadKanjiStepData } from '../lib/kanjiService';
import { speakJapanese } from '../lib/speech';
import type {
  DuelAnswer,
  DuelRoom,
  KanjiBattleQuestion,
  KanjiItem,
} from '../types/app';
import type { AduKataRoomLaunch } from './AduKataLobby';
import { TravelerAvatarSvg } from './TravelerAvatarSvg';
import { Yura } from './Yura';

interface AduKataArenaProps {
  launch: AduKataRoomLaunch;
  unlockedMax: number;
  onExit: () => void;
  onSwitchLaunch: (nextLaunch: AduKataRoomLaunch) => void;
  onProgressSaved?: () => void;
}

export function AduKataArena({
  launch,
  unlockedMax,
  onExit,
  onSwitchLaunch,
  onProgressSaved,
}: AduKataArenaProps) {
  const { firebaseUser, userProfile } = useAuth();
  const myUid = firebaseUser?.uid ?? 'local_player';
  const soundEnabled = userProfile?.settings.sound ?? true;

  // State real-time Firestore room (null saat mode dev_bot)
  const [room, setRoom] = useState<DuelRoom | null>(null);
  const [roomLoading, setRoomLoading] = useState(launch.mode === 'realtime');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Konten kanji untuk stepId ruangan
  const [stepItems, setStepItems] = useState<KanjiItem[]>([]);
  const [itemsLoading, setItemsLoading] = useState(false);

  // Hitung mundur 3-2-1 sebelum ronde 1
  const [countdownNum, setCountdownNum] = useState<number>(3);
  const countdownStartedRef = useRef(false);

  // State ronde aktif di layar
  const [timeLeftSec, setTimeLeftSec] = useState<number>(DUEL_ROUND_SECONDS);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Anti-disconnect & sinkronisasi clock
  const lastHeartbeatLocalRef = useRef<number>(Date.now());
  const serverOffsetMsRef = useRef<number>(0);
  const lastOppObservedTsRef = useRef<number>(0);
  const lastOppObservedLocalRef = useRef<number>(Date.now());
  const [opponentInactiveSec, setOpponentInactiveSec] = useState<number>(0);
  const [claimingVictory, setClaimingVictory] = useState(false);

  // Hasil akhir, Elo, XP, & Adu Ulang
  const recordedRoomRef = useRef<string | null>(null);
  const [completionInfo, setCompletionInfo] =
    useState<DuelCompletionOutcome | null>(null);
  const [rematchLoading, setRematchLoading] = useState(false);
  const [rematchError, setRematchError] = useState<string | null>(null);

  // Timing & guard referensi per ronde
  const roundShownPerfRef = useRef<number>(performance.now());
  const roundObservedAtRef = useRef<number>(Date.now());
  const lastRoundKeyRef = useRef<string>('');
  const advancingRoundRef = useRef<number>(-1);
  const earlyAdvanceTimerRef = useRef<number | null>(null);
  const timeoutSubmittedRoundRef = useRef<number>(-1);

  // Mode DEV Bot lokal (tanpa menulis Firestore)
  const [botRoom, setBotRoom] = useState<DuelRoom | null>(() => {
    if (launch.mode !== 'dev_bot') return null;
    const seed = Math.floor(Math.random() * 2147483646) + 1;
    const botUid = 'bot_uji';
    return {
      code: 'BOTUJI',
      hostUid: myUid,
      guestUid: botUid,
      stepId: launch.stepId,
      rounds: DUEL_ROUNDS,
      seed,
      status: 'playing',
      currentRound: 0,
      roundStartedAt: null,
      createdAt: new Date(),
      winnerUid: null,
      players: {
        [myUid]: {
          username: userProfile?.username || 'pengelana',
          avatarId: userProfile?.avatarId ?? 1,
          rating: ELO_INITIAL,
          score: 0,
          lastSeen: new Date(),
          answers: {},
        },
        [botUid]: {
          username: 'yura_bot',
          avatarId: 8,
          rating: 1000,
          score: 0,
          lastSeen: new Date(),
          answers: {},
        },
      },
    };
  });

  // Reset state saat pindah ruangan / Adu Ulang
  useEffect(() => {
    countdownStartedRef.current = false;
    setCountdownNum(3);
    setSelectedChoice(null);
    setSubmittingAnswer(false);
    setConfirmLeave(false);
    setOpponentInactiveSec(0);
    setCompletionInfo(null);
    setRematchError(null);
    recordedRoomRef.current = null;
    lastRoundKeyRef.current = '';
    advancingRoundRef.current = -1;
    timeoutSubmittedRoundRef.current = -1;
    if (earlyAdvanceTimerRef.current !== null) {
      window.clearTimeout(earlyAdvanceTimerRef.current);
      earlyAdvanceTimerRef.current = null;
    }
  }, [launch]);

  // Berlangganan Firestore rooms/{code} pada mode real-time
  useEffect(() => {
    if (launch.mode !== 'realtime') {
      setRoomLoading(false);
      return;
    }

    setRoomLoading(true);
    setRoomError(null);

    const unsubscribe = subscribeDuelRoom(
      launch.code,
      (nextRoom) => {
        setRoomLoading(false);
        if (!nextRoom) {
          setRoom(null);
          setRoomError('Ruangan tidak ditemukan atau sudah ditutup.');
          return;
        }
        setRoom(nextRoom);
      },
      (errMsg) => {
        setRoomLoading(false);
        setRoomError(errMsg);
      },
    );

    return unsubscribe;
  }, [launch]);

  const activeRoom = launch.mode === 'dev_bot' ? botRoom : room;
  const stepIdToLoad =
    launch.mode === 'dev_bot' ? launch.stepId : activeRoom?.stepId ?? null;

  // Muat daftar kanji STEP ruangan
  useEffect(() => {
    if (!stepIdToLoad) return;
    let cancelled = false;
    setItemsLoading(true);
    void loadKanjiStepData(stepIdToLoad)
      .then((items) => {
        if (!cancelled) {
          setStepItems(items);
          setItemsLoading(false);
        }
      })
      .catch((err) => {
        console.error('Gagal memuat kanji duel:', err);
        if (!cancelled) {
          setRoomError('Daftar kanji untuk STEP ruangan ini gagal dimuat.');
          setItemsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [stepIdToLoad]);

  // Bangun 10 soal deterministik yang identik untuk kedua pemain
  const questions: KanjiBattleQuestion[] = useMemo(() => {
    if (!activeRoom || stepItems.length === 0) return [];
    return buildDeterministicDuelQuestions(
      stepItems,
      activeRoom.seed,
      activeRoom.rounds,
    );
  }, [activeRoom?.seed, activeRoom?.rounds, stepItems]);

  const isHost = Boolean(activeRoom && activeRoom.hostUid === myUid);
  const opponentUid = activeRoom
    ? activeRoom.hostUid === myUid
      ? activeRoom.guestUid
      : activeRoom.hostUid
    : null;
  const myPlayer = activeRoom?.players[myUid] ?? null;
  const opponentPlayer =
    activeRoom && opponentUid ? activeRoom.players[opponentUid] ?? null : null;

  // Heartbeat setiap 5 detik pada mode real-time
  useEffect(() => {
    if (launch.mode !== 'realtime' || !activeRoom) return;
    if (activeRoom.status !== 'waiting' && activeRoom.status !== 'playing') {
      return;
    }

    const beat = () => {
      lastHeartbeatLocalRef.current = Date.now();
      void updateRoomHeartbeat(activeRoom.code);
    };
    beat();
    const id = window.setInterval(beat, DUEL_HEARTBEAT_MS);
    return () => window.clearInterval(id);
  }, [launch.mode, activeRoom?.code, activeRoom?.status]);

  // Hitung estimasi offset server & pantau keterlambatan lastSeen lawan (>20d)
  const opponentLastSeenMsRef = useRef<number | null>(null);

  useEffect(() => {
    if (launch.mode !== 'realtime' || !activeRoom) return;

    const myTs = timestampToMs(myPlayer?.lastSeen);
    if (myTs !== null) {
      serverOffsetMsRef.current = myTs - lastHeartbeatLocalRef.current;
    }

    const oppTs = timestampToMs(opponentPlayer?.lastSeen);
    opponentLastSeenMsRef.current = oppTs;
    if (oppTs !== null && oppTs !== lastOppObservedTsRef.current) {
      lastOppObservedTsRef.current = oppTs;
      lastOppObservedLocalRef.current = Date.now();
    }
  }, [launch.mode, myPlayer?.lastSeen, opponentPlayer?.lastSeen, activeRoom]);

  useEffect(() => {
    if (
      launch.mode !== 'realtime' ||
      !activeRoom ||
      activeRoom.status !== 'playing' ||
      !opponentUid
    ) {
      setOpponentInactiveSec(0);
      return;
    }

    lastOppObservedLocalRef.current = Date.now();
    const timer = window.setInterval(() => {
      const oppTs = opponentLastSeenMsRef.current;
      const localElapsedSec = Math.floor(
        (Date.now() - lastOppObservedLocalRef.current) / 1000,
      );
      let serverElapsedSec = 0;
      if (oppTs !== null) {
        const approxServerNow = Date.now() + serverOffsetMsRef.current;
        serverElapsedSec = Math.floor((approxServerNow - oppTs) / 1000);
      }
      setOpponentInactiveSec(
        Math.max(
          0,
          Math.min(localElapsedSec, serverElapsedSec || localElapsedSec),
        ),
      );
    }, 1000);

    return () => window.clearInterval(timer);
  }, [launch.mode, activeRoom?.code, activeRoom?.status, opponentUid]);

  // Hitung mundur 3-2-1 saat kedua pemain sudah ada & roundStartedAt masih null
  useEffect(() => {
    if (!activeRoom || activeRoom.status !== 'playing') return;
    if (activeRoom.roundStartedAt !== null) return;
    if (questions.length === 0) return;

    if (!countdownStartedRef.current) {
      countdownStartedRef.current = true;
      setCountdownNum(3);
    }

    const interval = window.setInterval(() => {
      setCountdownNum((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          if (launch.mode === 'dev_bot') {
            setBotRoom((curr) =>
              curr && curr.roundStartedAt === null
                ? { ...curr, currentRound: 0, roundStartedAt: new Date() }
                : curr,
            );
          } else if (isHost) {
            void startFirstDuelRound(activeRoom.code);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(interval);
  }, [
    activeRoom?.code,
    activeRoom?.status,
    activeRoom?.roundStartedAt,
    questions.length,
    isHost,
    launch.mode,
  ]);

  // Reset state lokal saat memasuki ronde baru
  useEffect(() => {
    if (
      !activeRoom ||
      activeRoom.status !== 'playing' ||
      activeRoom.roundStartedAt === null
    ) {
      return;
    }

    const roundKey = `${activeRoom.code}_${activeRoom.currentRound}`;
    if (lastRoundKeyRef.current === roundKey) return;

    lastRoundKeyRef.current = roundKey;
    roundShownPerfRef.current = performance.now();
    roundObservedAtRef.current = Date.now();
    timeoutSubmittedRoundRef.current = -1;

    const existingAns = myPlayer?.answers[String(activeRoom.currentRound)];
    setSelectedChoice(existingAns ? existingAns.choice : null);
    setSubmittingAnswer(false);
    setTimeLeftSec(DUEL_ROUND_SECONDS);

    if (earlyAdvanceTimerRef.current !== null) {
      window.clearTimeout(earlyAdvanceTimerRef.current);
      earlyAdvanceTimerRef.current = null;
    }
  }, [
    activeRoom?.code,
    activeRoom?.status,
    activeRoom?.currentRound,
    activeRoom?.roundStartedAt,
    myPlayer?.answers,
  ]);

  const currentQuestion =
    activeRoom && activeRoom.status === 'playing'
      ? questions[activeRoom.currentRound] ?? null
      : null;

  const submitAnswerForCurrentRound = useCallback(
    async (choiceIdx: number) => {
      if (!activeRoom || activeRoom.status !== 'playing' || !currentQuestion) {
        return;
      }
      const roundIdx = activeRoom.currentRound;
      const roundKey = String(roundIdx);
      if (myPlayer?.answers[roundKey] || submittingAnswer) return;

      const ms =
        choiceIdx < 0
          ? DUEL_ROUND_SECONDS * 1000
          : Math.max(
              0,
              Math.min(
                DUEL_ROUND_SECONDS * 1000,
                Math.round(performance.now() - roundShownPerfRef.current),
              ),
            );
      const chosenOpt =
        choiceIdx >= 0 ? currentQuestion.options[choiceIdx] : undefined;
      const correct = chosenOpt === currentQuestion.correctOption;

      setSelectedChoice(choiceIdx);
      setSubmittingAnswer(true);

      if (correct && soundEnabled) {
        speakJapanese(currentQuestion.speakText);
      }

      const answer: DuelAnswer = { choice: choiceIdx, ms, correct };

      if (launch.mode === 'dev_bot') {
        setBotRoom((curr) => {
          if (!curr) return curr;
          const prevPlayer = curr.players[myUid];
          const nextAnswers = { ...prevPlayer.answers, [roundKey]: answer };
          return {
            ...curr,
            players: {
              ...curr.players,
              [myUid]: {
                ...prevPlayer,
                answers: nextAnswers,
                score: sumDuelAnswersScore(nextAnswers),
                lastSeen: new Date(),
              },
            },
          };
        });
        setSubmittingAnswer(false);
        return;
      }

      try {
        await submitDuelAnswer({
          code: activeRoom.code,
          roundIdx,
          answer,
          existingAnswers: myPlayer?.answers ?? {},
        });
      } finally {
        setSubmittingAnswer(false);
      }
    },
    [
      activeRoom,
      currentQuestion,
      myPlayer?.answers,
      submittingAnswer,
      soundEnabled,
      launch.mode,
      myUid,
    ],
  );

  // Timer lokal 10 detik per ronde
  useEffect(() => {
    if (
      !activeRoom ||
      activeRoom.status !== 'playing' ||
      activeRoom.roundStartedAt === null ||
      !currentQuestion
    ) {
      return;
    }

    const roundIdx = activeRoom.currentRound;
    const roundKey = String(roundIdx);
    const alreadyAnswered = Boolean(
      myPlayer?.answers[roundKey] || selectedChoice !== null,
    );

    const tick = window.setInterval(() => {
      const elapsedSec = (Date.now() - roundObservedAtRef.current) / 1000;
      const remain = Math.max(0, Math.ceil(DUEL_ROUND_SECONDS - elapsedSec));
      setTimeLeftSec(remain);

      if (
        elapsedSec >= DUEL_ROUND_SECONDS &&
        !alreadyAnswered &&
        timeoutSubmittedRoundRef.current !== roundIdx
      ) {
        timeoutSubmittedRoundRef.current = roundIdx;
        void submitAnswerForCurrentRound(-1);
      }
    }, 100);

    return () => window.clearInterval(tick);
  }, [
    activeRoom?.status,
    activeRoom?.currentRound,
    activeRoom?.roundStartedAt,
    currentQuestion,
    myPlayer?.answers,
    selectedChoice,
    submitAnswerForCurrentRound,
  ]);

  // Simulasi jawaban bot lokal pada mode DEV Bot
  useEffect(() => {
    if (
      launch.mode !== 'dev_bot' ||
      !botRoom ||
      botRoom.status !== 'playing' ||
      botRoom.roundStartedAt === null ||
      !currentQuestion
    ) {
      return;
    }

    const roundIdx = botRoom.currentRound;
    const roundKey = String(roundIdx);
    const botUid = 'bot_uji';
    if (botRoom.players[botUid]?.answers[roundKey]) return;

    const delayMs = 1500 + Math.floor(Math.random() * 3800);
    const id = window.setTimeout(() => {
      const correctIdx = currentQuestion.options.indexOf(
        currentQuestion.correctOption,
      );
      const willHit = Math.random() < 0.72;
      const wrongIndices = [0, 1, 2, 3].filter((i) => i !== correctIdx);
      const choice = willHit
        ? correctIdx
        : wrongIndices[Math.floor(Math.random() * wrongIndices.length)] ?? 0;

      const botAnswer: DuelAnswer = {
        choice,
        ms: delayMs,
        correct: choice === correctIdx,
      };

      setBotRoom((curr) => {
        if (!curr || curr.currentRound !== roundIdx) return curr;
        const prevBot = curr.players[botUid];
        if (prevBot.answers[roundKey]) return curr;
        const nextAnswers = { ...prevBot.answers, [roundKey]: botAnswer };
        return {
          ...curr,
          players: {
            ...curr.players,
            [botUid]: {
              ...prevBot,
              answers: nextAnswers,
              score: sumDuelAnswersScore(nextAnswers),
            },
          },
        };
      });
    }, delayMs);

    return () => window.clearTimeout(id);
  }, [launch.mode, botRoom, currentQuestion]);

  // Host menggerakkan ronde ketika kedua pemain menjawab atau 12 detik berlalu
  const performHostAdvanceOrFinish = useCallback(
    async (currRoom: DuelRoom) => {
      const currRound = currRoom.currentRound;
      if (advancingRoundRef.current === currRound) return;
      advancingRoundRef.current = currRound;

      const hostScore = currRoom.players[currRoom.hostUid]?.score ?? 0;
      const guestScore = currRoom.guestUid
        ? currRoom.players[currRoom.guestUid]?.score ?? 0
        : 0;

      if (currRound + 1 < currRoom.rounds) {
        const nextRound = currRound + 1;
        if (launch.mode === 'dev_bot') {
          setBotRoom((prev) =>
            prev && prev.currentRound === currRound
              ? { ...prev, currentRound: nextRound, roundStartedAt: new Date() }
              : prev,
          );
          return;
        }
        await advanceDuelRound(currRoom.code, nextRound);
      } else {
        const winnerUid =
          hostScore > guestScore
            ? currRoom.hostUid
            : guestScore > hostScore
              ? currRoom.guestUid
              : null;

        if (launch.mode === 'dev_bot') {
          setBotRoom((prev) =>
            prev
              ? { ...prev, status: 'finished', winnerUid }
              : prev,
          );
          return;
        }
        await finishDuelRoom(currRoom.code, currRound, winnerUid);
      }
    },
    [launch.mode],
  );

  useEffect(() => {
    if (
      !activeRoom ||
      !isHost ||
      activeRoom.status !== 'playing' ||
      activeRoom.roundStartedAt === null ||
      !activeRoom.guestUid
    ) {
      return;
    }

    const currRound = activeRoom.currentRound;
    const roundKey = String(currRound);
    const hostAnswered = Boolean(
      activeRoom.players[activeRoom.hostUid]?.answers[roundKey],
    );
    const guestAnswered = Boolean(
      activeRoom.players[activeRoom.guestUid]?.answers[roundKey],
    );

    if (hostAnswered && guestAnswered) {
      if (earlyAdvanceTimerRef.current === null) {
        earlyAdvanceTimerRef.current = window.setTimeout(() => {
          earlyAdvanceTimerRef.current = null;
          void performHostAdvanceOrFinish(activeRoom);
        }, 850);
      }
    }

    const checker = window.setInterval(() => {
      const localElapsedMs = Date.now() - roundObservedAtRef.current;
      const startedMs = timestampToMs(activeRoom.roundStartedAt);
      const serverElapsedMs =
        startedMs !== null
          ? Date.now() + serverOffsetMsRef.current - startedMs
          : 0;
      const maxElapsedMs = Math.max(localElapsedMs, serverElapsedMs);

      if (maxElapsedMs >= DUEL_HOST_ADVANCE_SECONDS * 1000) {
        if (earlyAdvanceTimerRef.current !== null) {
          window.clearTimeout(earlyAdvanceTimerRef.current);
          earlyAdvanceTimerRef.current = null;
        }
        void performHostAdvanceOrFinish(activeRoom);
      }
    }, 250);

    return () => window.clearInterval(checker);
  }, [activeRoom, isHost, performHostAdvanceOrFinish]);

  // Catat Elo (battleBoard/{uid}) dan XP harian (battleDaily/{dayKey}) sekali saat status finished
  useEffect(() => {
    if (
      launch.mode !== 'realtime' ||
      !activeRoom ||
      activeRoom.status !== 'finished'
    ) {
      return;
    }
    if (recordedRoomRef.current === activeRoom.code) return;
    recordedRoomRef.current = activeRoom.code;

    void recordDuelCompletion({
      room: activeRoom,
      userProfile,
    })
      .then((res) => {
        setCompletionInfo(res);
        onProgressSaved?.();
      })
      .catch((err) => {
        console.error('Gagal mencatat hasil duel Adu Kata:', err);
      });
  }, [launch.mode, activeRoom, userProfile, onProgressSaved]);

  const handleCopyCode = async () => {
    if (!activeRoom) return;
    try {
      await navigator.clipboard.writeText(activeRoom.code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Abaikan bila clipboard ditolak
    }
  };

  const handleClaimVictory = async () => {
    if (!activeRoom || launch.mode !== 'realtime') return;
    setClaimingVictory(true);
    try {
      await claimDisconnectVictory(activeRoom.code);
    } catch (err) {
      console.error('Gagal mengklaim kemenangan:', err);
    } finally {
      setClaimingVictory(false);
    }
  };

  const handleRematch = async () => {
    if (!activeRoom) return;
    if (launch.mode === 'dev_bot') {
      onSwitchLaunch({ mode: 'dev_bot', stepId: activeRoom.stepId });
      return;
    }

    setRematchLoading(true);
    setRematchError(null);
    try {
      const targetStep =
        activeRoom.stepId <= unlockedMax ? activeRoom.stepId : unlockedMax;
      const newCode = await createDuelRoom({
        stepId: targetStep,
        userProfile,
      });
      onSwitchLaunch({
        mode: 'realtime',
        code: newCode,
        stepLockedWarning: false,
      });
    } catch (err) {
      setRematchError(
        err instanceof Error
          ? err.message
          : 'Gagal membuat ruangan baru untuk Adu Ulang.',
      );
    } finally {
      setRematchLoading(false);
    }
  };

  if (roomLoading || itemsLoading) {
    return (
      <section className="paper-card rounded-3xl p-8 flex flex-col items-center justify-center gap-3 min-h-[260px]">
        <Loader2 className="w-6 h-6 animate-spin text-[#43684B]" />
        <p className="text-sm text-[#5A6A72]">
          Menyiapkan arena Adu Kata...
        </p>
      </section>
    );
  }

  if (roomError || !activeRoom) {
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-5 max-w-xl mx-auto">
        <div className="flex items-start gap-4">
          <Yura mood="sedih" className="w-16 h-16 shrink-0" />
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-[#2E3A40]">
              Ruangan Tidak Dapat Dibuka
            </h2>
            <p className="text-sm text-[#5A6A72] leading-relaxed">
              {roomError || 'Ruangan tidak ditemukan atau koneksi terputus.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-5 rounded-2xl bg-[#43684B] text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Lobi</span>
        </button>
      </section>
    );
  }

  if (
    launch.mode === 'realtime' &&
    activeRoom.status === 'waiting' &&
    isRoomExpired(activeRoom)
  ) {
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-5 max-w-xl mx-auto">
        <div className="flex items-start gap-4">
          <Yura mood="sedih" className="w-16 h-16 shrink-0" />
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-[#2E3A40]">
              Ruangan Kedaluwarsa
            </h2>
            <p className="text-sm text-[#5A6A72] leading-relaxed">
              Ruangan ini dibuat lebih dari 1 jam lalu dan sudah ditutup. Buat
              ruangan baru di lobi untuk bertanding.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-5 rounded-2xl bg-[#43684B] text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Lobi</span>
        </button>
      </section>
    );
  }

  // 1) Layar Ruang Tunggu (waiting)
  if (activeRoom.status === 'waiting') {
    const host = activeRoom.players[activeRoom.hostUid];
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6 max-w-2xl mx-auto">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#43684B] tabular-nums">
              Adu Kata · STEP {activeRoom.stepId} · {activeRoom.rounds} Ronde
            </p>
            <h2 className="text-xl sm:text-2xl font-semibold text-[#2E3A40]">
              Menunggu Lawan Bergabung
            </h2>
          </div>
          <Yura mood="penasaran" className="w-14 h-14 shrink-0" />
        </div>

        <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/15 p-5 text-center space-y-3">
          <p className="text-xs font-medium text-[#5A6A72]">
            Bagikan Kode Ruangan Ini
          </p>
          <p className="text-3xl sm:text-4xl font-bold tracking-[0.28em] text-[#2E3A40] tabular-nums select-all">
            {activeRoom.code}
          </p>
          <button
            type="button"
            onClick={handleCopyCode}
            className="min-h-[40px] px-4 rounded-xl border border-[#43684B]/30 bg-[#FBF7EE] hover:bg-[#8FB996]/18 text-xs font-semibold text-[#43684B] inline-flex items-center gap-2 cursor-pointer"
          >
            {copiedCode ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Kode Tersalin</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Salin Kode</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl border border-[#43684B]/25 bg-[#FBF7EE] p-4 flex items-center gap-3">
            <TravelerAvatarSvg
              avatarId={host?.avatarId ?? 1}
              className="w-12 h-12 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs text-[#43684B] font-semibold">Host</p>
              <p className="text-sm font-semibold text-[#2E3A40] truncate">
                @{host?.username ?? 'pengelana'}
              </p>
              <p className="text-xs text-[#5A6A72] tabular-nums">
                Elo {host?.rating ?? ELO_INITIAL}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-dashed border-[#2E3A40]/20 bg-[#F6EFE0]/60 p-4 flex items-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#5A6A72] shrink-0" />
            <div>
              <p className="text-xs text-[#5A6A72] font-medium">Tamu</p>
              <p className="text-sm font-medium text-[#5A6A72]">
                Menunggu teman masuk...
              </p>
            </div>
          </div>
        </div>

        <div className="flex justify-start">
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] px-4 rounded-xl border border-[#2E3A40]/18 hover:bg-[#2E3A40]/5 text-sm font-medium text-[#2E3A40] inline-flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Batalkan & Kembali ke Lobi</span>
          </button>
        </div>
      </section>
    );
  }

  // 2) Hitung Mundur 3-2-1 sebelum Ronde 1 dimulai
  if (activeRoom.status === 'playing' && activeRoom.roundStartedAt === null) {
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6 max-w-2xl mx-auto text-center">
        {launch.mode === 'realtime' && launch.stepLockedWarning ? (
          <div className="rounded-2xl border border-[#D4942A]/40 bg-[#E8C872]/25 px-4 py-3 text-xs sm:text-sm text-[#6F4B10] flex items-start gap-2.5 text-left">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              Perhatian: STEP {activeRoom.stepId} belum terbuka di Buku
              Perjalananmu, tetapi kamu tetap boleh mengikuti duel ini.
            </span>
          </div>
        ) : null}

        <div className="flex items-center justify-center gap-4 sm:gap-8">
          <div className="flex flex-col items-center gap-1.5 min-w-[100px]">
            <TravelerAvatarSvg
              avatarId={myPlayer?.avatarId ?? 1}
              className="w-16 h-16"
            />
            <p className="text-sm font-semibold text-[#2E3A40]">
              @{myPlayer?.username ?? 'kamu'}
            </p>
            <p className="text-xs text-[#5A6A72] tabular-nums">
              Elo {myPlayer?.rating ?? ELO_INITIAL}
            </p>
          </div>

          <div className="flex flex-col items-center gap-1">
            <Swords className="w-6 h-6 text-[#43684B]" />
            <span className="text-xs font-semibold text-[#5A6A72]">VS</span>
          </div>

          <div className="flex flex-col items-center gap-1.5 min-w-[100px]">
            <TravelerAvatarSvg
              avatarId={opponentPlayer?.avatarId ?? 2}
              className="w-16 h-16"
            />
            <p className="text-sm font-semibold text-[#2E3A40]">
              @{opponentPlayer?.username ?? 'lawan'}
            </p>
            <p className="text-xs text-[#5A6A72] tabular-nums">
              Elo {opponentPlayer?.rating ?? ELO_INITIAL}
            </p>
          </div>
        </div>

        <div className="py-4 space-y-2">
          <p className="text-xs font-medium text-[#5A6A72] tabular-nums">
            STEP {activeRoom.stepId} · {activeRoom.rounds} Ronde · Bersiap!
          </p>
          <p className="text-6xl font-bold text-[#43684B] tabular-nums">
            {countdownNum > 0 ? countdownNum : 'Mulai!'}
          </p>
        </div>
      </section>
    );
  }

  // 3) Ringkasan Akhir Duel (finished)
  if (activeRoom.status === 'finished') {
    const myScore = myPlayer?.score ?? 0;
    const oppScore = opponentPlayer?.score ?? 0;
    const iWon = activeRoom.winnerUid === myUid;
    const isDraw = activeRoom.winnerUid === null;
    const yuraMood = iWon ? 'senang' : isDraw ? 'tenang' : 'penasaran';

    const title = iWon
      ? 'Kamu Memenangkan Adu Kata!'
      : isDraw
        ? 'Pertandingan Berakhir Seri!'
        : 'Lawan Lebih Unggul Kali Ini';

    return (
      <div className="space-y-5 max-w-3xl mx-auto">
        <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Yura mood={yuraMood} className="w-16 h-16 shrink-0" />
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#43684B] tabular-nums">
                  {launch.mode === 'dev_bot'
                    ? 'Mode Uji Bot Lokal'
                    : `Ruangan ${activeRoom.code}`}{' '}
                  · STEP {activeRoom.stepId}
                </p>
                <h2 className="text-xl sm:text-2xl font-semibold text-[#2E3A40]">
                  {title}
                </h2>
              </div>
            </div>

            {iWon ? (
              <div className="w-12 h-12 rounded-2xl bg-[#E8C872]/35 text-[#B57B1B] flex items-center justify-center shrink-0">
                <Trophy className="w-6 h-6" />
              </div>
            ) : null}
          </div>

          {/* Perbandingan Skor Akhir */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div
              className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${
                iWon
                  ? 'border-[#43684B]/45 bg-[#8FB996]/18'
                  : 'border-[#2E3A40]/15 bg-[#F6EFE0]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <TravelerAvatarSvg
                  avatarId={myPlayer?.avatarId ?? 1}
                  className="w-11 h-11 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs text-[#43684B] font-semibold">Kamu</p>
                  <p className="text-sm font-semibold text-[#2E3A40] truncate">
                    @{myPlayer?.username ?? 'kamu'}
                  </p>
                </div>
              </div>
              <span className="text-2xl font-bold text-[#2E3A40] tabular-nums">
                {myScore}
              </span>
            </div>

            <div
              className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${
                !iWon && !isDraw
                  ? 'border-[#D4942A]/45 bg-[#E8C872]/18'
                  : 'border-[#2E3A40]/15 bg-[#F6EFE0]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <TravelerAvatarSvg
                  avatarId={opponentPlayer?.avatarId ?? 2}
                  className="w-11 h-11 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs text-[#5A6A72] font-medium">Lawan</p>
                  <p className="text-sm font-semibold text-[#2E3A40] truncate">
                    @{opponentPlayer?.username ?? 'lawan'}
                  </p>
                </div>
              </div>
              <span className="text-2xl font-bold text-[#2E3A40] tabular-nums">
                {oppScore}
              </span>
            </div>
          </div>

          {/* Kartu Rating Elo & XP Harian */}
          {launch.mode === 'realtime' ? (
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm tabular-nums">
              {completionInfo ? (
                <>
                  <div>
                    <p className="text-xs text-[#5A6A72]">Rating Elo Adu Kata</p>
                    <p className="text-base font-bold text-[#2E3A40]">
                      {completionInfo.nextRating}{' '}
                      <span
                        className={`text-sm font-semibold ${
                          completionInfo.ratingDelta >= 0
                            ? 'text-[#43684B]'
                            : 'text-[#B34A4A]'
                        }`}
                      >
                        (
                        {completionInfo.ratingDelta >= 0
                          ? `+${completionInfo.ratingDelta}`
                          : completionInfo.ratingDelta}
                        )
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#5A6A72]">XP Duel Hari Ini</p>
                    <p className="text-base font-bold text-[#43684B]">
                      +{completionInfo.xpAwarded} XP
                    </p>
                    <p className="text-[11px] text-[#5A6A72]">
                      Duel ke-{Math.min(completionInfo.duelCountToday, DUEL_DAILY_MAX_COUNT)}/
                      {DUEL_DAILY_MAX_COUNT} ber-XP · Total battle hari ini{' '}
                      {completionInfo.dailyXpUsed}/{BATTLE_DAILY_XP_CAP} XP
                    </p>
                  </div>
                </>
              ) : (
                <div className="col-span-full flex items-center gap-2 text-xs text-[#5A6A72]">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan peringkat Elo dan XP harianmu...</span>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 px-4 py-3 text-xs text-[#5A6A72]">
              Mode Uji Bot Lokal selesai — Elo dan XP tidak dicatat ke akun.
            </div>
          )}

          {rematchError ? (
            <div className="rounded-xl bg-[#E9B7B7]/25 border border-[#C66B6B]/35 px-4 py-2.5 text-xs text-[#7A2E2E]">
              {rematchError}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={rematchLoading}
              onClick={handleRematch}
              className="min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-60 text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              {rematchLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RotateCcw className="w-4 h-4" />
              )}
              <span>Adu Ulang (Ruang Baru)</span>
            </button>

            <button
              type="button"
              onClick={onExit}
              className="min-h-[48px] px-5 py-2.5 rounded-2xl border border-[#2E3A40]/20 hover:bg-[#2E3A40]/5 text-[#2E3A40] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Lobi</span>
            </button>
          </div>
        </section>

        {/* Ringkasan Ronde demi Ronde */}
        <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-semibold text-[#2E3A40]">
            Ringkasan Ronde demi Ronde
          </h3>
          <div className="divide-y divide-[#2E3A40]/10">
            {questions.map((q, idx) => {
              const rKey = String(idx);
              const myAns = myPlayer?.answers[rKey];
              const oppAns = opponentPlayer?.answers[rKey];
              const myPts = myAns
                ? calculateRoundPoints(myAns.correct, myAns.ms)
                : 0;
              const oppPts = oppAns
                ? calculateRoundPoints(oppAns.correct, oppAns.ms)
                : 0;

              return (
                <div
                  key={q.id}
                  className="py-3 grid grid-cols-1 sm:grid-cols-12 gap-2 sm:gap-3 items-center text-sm"
                >
                  <div className="sm:col-span-5 flex items-center gap-3">
                    <span className="w-6 text-xs font-semibold text-[#5A6A72] tabular-nums shrink-0">
                      #{idx + 1}
                    </span>
                    <div>
                      <p className="font-semibold text-[#2E3A40]">
                        {q.item.kanji}{' '}
                        <span className="font-normal text-[#5A6A72]">
                          → {q.correctOption}
                        </span>
                      </p>
                      <p className="text-xs text-[#5A6A72]">
                        {q.item.meaning_id}
                      </p>
                    </div>
                  </div>

                  <div className="sm:col-span-3 flex items-center gap-1.5 text-xs tabular-nums">
                    {myAns?.correct ? (
                      <CheckCircle2 className="w-4 h-4 text-[#43684B] shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#C66B6B] shrink-0" />
                    )}
                    <span className="text-[#2E3A40] font-medium">
                      Kamu: +{myPts}
                    </span>
                    {myAns && myAns.choice >= 0 ? (
                      <span className="text-[#5A6A72]">
                        ({(myAns.ms / 1000).toFixed(1)}d)
                      </span>
                    ) : (
                      <span className="text-[#5A6A72]">(Habis)</span>
                    )}
                  </div>

                  <div className="sm:col-span-4 flex items-center gap-1.5 text-xs tabular-nums">
                    {oppAns?.correct ? (
                      <CheckCircle2 className="w-4 h-4 text-[#43684B] shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-[#C66B6B] shrink-0" />
                    )}
                    <span className="text-[#2E3A40] font-medium">
                      Lawan: +{oppPts}
                    </span>
                    {oppAns && oppAns.choice >= 0 ? (
                      <span className="text-[#5A6A72]">
                        ({(oppAns.ms / 1000).toFixed(1)}d)
                      </span>
                    ) : (
                      <span className="text-[#5A6A72]">(Habis)</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // 4) Layar Pertandingan Aktif (playing & roundStartedAt !== null)
  const roundIdx = activeRoom.currentRound;
  const roundKey = String(roundIdx);
  const myRoundAns = myPlayer?.answers[roundKey];
  const oppRoundAns = opponentPlayer?.answers[roundKey];
  const hasLockedAnswer = Boolean(myRoundAns || selectedChoice !== null);
  const timerRatio = Math.max(0, Math.min(1, timeLeftSec / DUEL_ROUND_SECONDS));
  const ringCircumference = 2 * Math.PI * 22;

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      {launch.mode === 'realtime' && launch.stepLockedWarning ? (
        <div className="rounded-2xl border border-[#D4942A]/40 bg-[#E8C872]/25 px-4 py-2.5 text-xs text-[#6F4B10] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            STEP {activeRoom.stepId} belum terbuka di akunmu, namun duel tetap
            sah diikuti.
          </span>
        </div>
      ) : null}

      {launch.mode === 'realtime' &&
      opponentInactiveSec >= DUEL_INACTIVE_CLAIM_SECONDS ? (
        <div
          role="alert"
          className="rounded-2xl border border-[#D4942A]/45 bg-[#E8C872]/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-[#5E3E0B]">
            <WifiOff className="w-4 h-4 mt-0.5 shrink-0" />
            <span>
              Lawan tidak terhubung selama lebih dari{' '}
              {DUEL_INACTIVE_CLAIM_SECONDS} detik. Kamu dapat mengklaim
              kemenangan sekarang.
            </span>
          </div>
          <button
            type="button"
            disabled={claimingVictory}
            onClick={handleClaimVictory}
            className="min-h-[40px] px-4 rounded-xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-xs font-semibold shrink-0 cursor-pointer"
          >
            {claimingVictory ? 'Mengakhiri...' : 'Klaim kemenangan'}
          </button>
        </div>
      ) : null}

      {/* Papan Skor Langsung & Cincin Timer */}
      <section className="paper-card rounded-3xl p-4 sm:p-5">
        <div className="grid grid-cols-3 items-center gap-2">
          {/* Pemain Sendiri */}
          <div className="flex items-center gap-2.5 min-w-0">
            <TravelerAvatarSvg
              avatarId={myPlayer?.avatarId ?? 1}
              className="w-11 h-11 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#2E3A40] truncate">
                @{myPlayer?.username ?? 'kamu'}
              </p>
              <p className="text-lg font-bold text-[#43684B] tabular-nums leading-tight">
                {myPlayer?.score ?? 0}
              </p>
              <p className="text-[11px] text-[#5A6A72]">
                {myRoundAns ? 'Sudah jawab' : 'Menjawab...'}
              </p>
            </div>
          </div>

          {/* Ronde & Timer */}
          <div className="flex flex-col items-center justify-center gap-1">
            <span className="text-xs font-semibold text-[#5A6A72] tabular-nums">
              Ronde {roundIdx + 1}/{activeRoom.rounds}
            </span>
            <div className="relative w-14 h-14 flex items-center justify-center">
              <svg className="w-14 h-14 -rotate-90" viewBox="0 0 52 52">
                <circle
                  cx="26"
                  cy="26"
                  r="22"
                  fill="none"
                  stroke="#2E3A40"
                  strokeOpacity="0.12"
                  strokeWidth="4"
                />
                <circle
                  cx="26"
                  cy="26"
                  r="22"
                  fill="none"
                  stroke={timeLeftSec <= 3 ? '#C66B6B' : '#43684B'}
                  strokeWidth="4"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringCircumference * (1 - timerRatio)}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute text-base font-bold text-[#2E3A40] tabular-nums">
                {timeLeftSec}
              </span>
            </div>
          </div>

          {/* Lawan */}
          <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#2E3A40] truncate">
                @{opponentPlayer?.username ?? 'lawan'}
              </p>
              <p className="text-lg font-bold text-[#8D6526] tabular-nums leading-tight">
                {opponentPlayer?.score ?? 0}
              </p>
              <p className="text-[11px] text-[#5A6A72]">
                {oppRoundAns ? 'Sudah jawab' : 'Berpikir...'}
              </p>
            </div>
            <TravelerAvatarSvg
              avatarId={opponentPlayer?.avatarId ?? 2}
              className="w-11 h-11 shrink-0"
            />
          </div>
        </div>
      </section>

      {/* Kartu Soal & 4 Opsi Deterministik */}
      {currentQuestion ? (
        <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-3">
            <div className="flex items-center justify-center gap-2">
              <p className="text-xs font-medium text-[#5A6A72]">
                {currentQuestion.promptLabel}
              </p>
              {soundEnabled ? (
                <button
                  type="button"
                  aria-label="Dengarkan pelafalan"
                  onClick={() => speakJapanese(currentQuestion.speakText)}
                  className="w-8 h-8 rounded-full bg-[#F6EFE0] hover:bg-[#8FB996]/25 text-[#43684B] inline-flex items-center justify-center cursor-pointer"
                >
                  <Volume2 className="w-4 h-4" />
                </button>
              ) : null}
            </div>

            <p
              className={`font-semibold text-[#2E3A40] ${
                currentQuestion.type === 'meaning_to_kanji'
                  ? 'text-2xl sm:text-3xl'
                  : 'text-5xl sm:text-6xl'
              }`}
            >
              {currentQuestion.promptPrimary}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {currentQuestion.options.map((opt, idx) => {
              const isChosen =
                (myRoundAns ? myRoundAns.choice : selectedChoice) === idx;
              const isCorrectOpt = opt === currentQuestion.correctOption;

              let btnStyle =
                'bg-[#F6EFE0] border-[#2E3A40]/18 hover:border-[#43684B] text-[#2E3A40]';
              if (hasLockedAnswer) {
                if (isCorrectOpt) {
                  btnStyle =
                    'bg-[#8FB996]/30 border-[#43684B] text-[#234129] font-semibold';
                } else if (isChosen) {
                  btnStyle =
                    'bg-[#E9B7B7]/40 border-[#C66B6B] text-[#7A2E2E]';
                } else {
                  btnStyle =
                    'bg-[#F6EFE0]/60 border-[#2E3A40]/10 text-[#5A6A72] opacity-70';
                }
              }

              return (
                <button
                  key={`${currentQuestion.id}_${idx}`}
                  type="button"
                  disabled={hasLockedAnswer}
                  onClick={() => void submitAnswerForCurrentRound(idx)}
                  className={`min-h-[56px] px-4 py-3 rounded-2xl border-2 text-base sm:text-lg font-medium transition-colors flex items-center justify-center text-center cursor-pointer disabled:cursor-default ${btnStyle}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          {hasLockedAnswer ? (
            <div className="rounded-2xl bg-[#F6EFE0] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
              {myRoundAns?.correct ? (
                <span className="font-semibold text-[#43684B] tabular-nums">
                  Benar! +{calculateRoundPoints(true, myRoundAns.ms)} poin (
                  {(myRoundAns.ms / 1000).toFixed(2)}d)
                </span>
              ) : selectedChoice === -1 || myRoundAns?.choice === -1 ? (
                <span className="font-semibold text-[#7A2E2E]">
                  Waktu habis · Jawaban benar: {currentQuestion.correctOption}
                </span>
              ) : (
                <span className="font-semibold text-[#7A2E2E]">
                  Kurang tepat · Jawaban benar: {currentQuestion.correctOption}
                </span>
              )}

              <span className="text-[#5A6A72]">
                {oppRoundAns
                  ? 'Menuju ronde berikutnya...'
                  : 'Menunggu lawan mengunci jawaban...'}
              </span>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Tombol Keluar dengan konfirmasi bila duel sedang berjalan */}
      <div className="flex justify-start">
        {!confirmLeave ? (
          <button
            type="button"
            onClick={() => setConfirmLeave(true)}
            className="min-h-[40px] px-3.5 rounded-xl text-xs font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 cursor-pointer"
          >
            Keluar dari Duel
          </button>
        ) : (
          <div className="rounded-2xl border border-[#C66B6B]/35 bg-[#E9B7B7]/20 px-4 py-3 flex flex-wrap items-center gap-3 text-xs text-[#2E3A40]">
            <span>
              Keluar di tengah duel? Lawan dapat mengklaim kemenangan setelah 20
              detik.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onExit}
                className="min-h-[36px] px-3 rounded-lg bg-[#B34A4A] text-[#FBF7EE] font-semibold cursor-pointer"
              >
                Ya, Keluar
              </button>
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                className="min-h-[36px] px-3 rounded-lg border border-[#2E3A40]/20 bg-[#FBF7EE] font-medium cursor-pointer"
              >
                Lanjut Duel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
