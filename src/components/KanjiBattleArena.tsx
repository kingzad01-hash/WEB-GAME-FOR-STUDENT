import {
  ArrowRight,
  Award,
  CheckCircle2,
  Droplets,
  Eye,
  Flame,
  Leaf,
  Loader2,
  RotateCcw,
  Star,
  Volume2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getStepCurriculum } from '../data/curriculum';
import { loadContentMeta } from '../lib/contentService';
import { getOpponentMetaForStage, loadKageContent } from '../lib/kageService';
import {
  BATTLE_COMBO_THRESHOLD,
  BATTLE_CRITICAL_MS,
  BATTLE_MAX_EMBUN,
  BATTLE_MAX_LENS,
  BATTLE_PLAYER_MAX_HP,
  BATTLE_ROUND_SECONDS,
  applyBattleSrsUpdate,
  buildBattleRoundQuestion,
  calculateBattleStars,
  finalizeKanjiBattle,
  getStageEnemyMaxHp,
  getStageKanjiPool,
  getStageName,
} from '../lib/kanjiBattleSession';
import {
  KanjiContentUnavailableError,
  fetchUserKanjiMastery,
  loadKanjiStepData,
} from '../lib/kanjiService';
import { speakJapanese } from '../lib/speech';
import { loadStoryContent } from '../services/storyService';
import type {
  KageContent,
  KageExpression,
  KageLine,
  KanjiBattleConfig,
  KanjiBattleQuestion,
  KanjiItem,
  KanjiMasteryDoc,
} from '../types/app';
import { KageCharacterSvg } from './KageCharacterSvg';
import { KageDialogueBox } from './KageDialogueBox';
import { Yura } from './Yura';

export interface KanjiBattleArenaProps {
  session: KanjiBattleConfig;
  onFinish?: (result: { stars: number; won: boolean }) => void;
  onExit?: () => void;
  onProgressSaved?: () => void;
}

type ArenaScreenPhase = 'intro' | 'battle' | 'ended';
type RoundStatus = 'playing' | 'answered';

interface ActiveDialogue {
  speaker: string;
  line: KageLine;
  tone: 'neutral' | 'warning' | 'calm';
}

export function KanjiBattleArena({
  session,
  onFinish,
  onExit,
  onProgressSaved,
}: KanjiBattleArenaProps) {
  const { userProfile } = useAuth();
  const soundEnabled = userProfile?.settings.sound ?? true;
  const romajiEnabled = userProfile?.settings.romaji ?? false;
  const isGuardian = session.stage === 4;
  const enemyMaxHp = getStageEnemyMaxHp(session.stage);
  const stageName = getStageName(session.stage);

  const [loading, setLoading] = useState(true);
  const [unavailableMessage, setUnavailableMessage] = useState<string | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [regionClosingLine, setRegionClosingLine] = useState<string | null>(
    null,
  );

  const [kageContent, setKageContent] = useState<KageContent | null>(null);
  const [stepItems, setStepItems] = useState<KanjiItem[]>([]);
  const [stagePool, setStagePool] = useState<KanjiItem[]>([]);
  const masteryRef = useRef<Record<string, KanjiMasteryDoc>>({});

  // Fase layar: intro -> battle -> ended
  const [screenPhase, setScreenPhase] = useState<ArenaScreenPhase>('intro');

  // Status HP (nilai di kode tetap hp; UI menampilkan 'Tenang' dan 'Semangat')
  const [enemyHp, setEnemyHp] = useState(0);
  const [playerHp, setPlayerHp] = useState(BATTLE_PLAYER_MAX_HP);
  const [streak, setStreak] = useState(0);

  // Fase 2 & pengakuan Penjaga
  const [phase2Active, setPhase2Active] = useState(false);
  const [confessionShown, setConfessionShown] = useState(false);
  const [activeDialogue, setActiveDialogue] = useState<ActiveDialogue | null>(
    null,
  );

  // Item per sesi: Lensa (max 2) & Embun (max 1)
  const [lensLeft, setLensLeft] = useState(BATTLE_MAX_LENS);
  const [embunLeft, setEmbunLeft] = useState(BATTLE_MAX_EMBUN);
  const [eliminatedOptions, setEliminatedOptions] = useState<string[]>([]);
  const [lensUsedThisRound, setLensUsedThisRound] = useState(false);

  // Status ronde aktif
  const [roundIndex, setRoundIndex] = useState(1);
  const [question, setQuestion] = useState<KanjiBattleQuestion | null>(null);
  const [roundStatus, setRoundStatus] = useState<RoundStatus>('playing');
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [timedOut, setTimedOut] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(BATTLE_ROUND_SECONDS);
  const [roundTags, setRoundTags] = useState<string[]>([]);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  // Status akhir sesi
  const [battleOutcome, setBattleOutcome] = useState<'won' | 'lost' | null>(
    null,
  );
  const [savingResult, setSavingResult] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [xpAwarded, setXpAwarded] = useState(0);
  const [dailyXpUsed, setDailyXpUsed] = useState(0);
  const [alreadyRewardedToday, setAlreadyRewardedToday] = useState(false);
  const [dailyCapReached, setDailyCapReached] = useState(false);

  const roundStartMsRef = useRef<number>(Date.now());
  const finishedSavedRef = useRef(false);

  const prepareBattleRun = useCallback(
    (items: KanjiItem[], pool: KanjiItem[], initialScreen: ArenaScreenPhase) => {
      const firstQ = buildBattleRoundQuestion(pool, items, 1);
      setScreenPhase(initialScreen);
      setEnemyHp(0);
      setPlayerHp(BATTLE_PLAYER_MAX_HP);
      setStreak(0);
      setPhase2Active(false);
      setConfessionShown(false);
      setActiveDialogue(null);
      setLensLeft(BATTLE_MAX_LENS);
      setEmbunLeft(BATTLE_MAX_EMBUN);
      setEliminatedOptions([]);
      setLensUsedThisRound(false);
      setRoundIndex(1);
      setQuestion(firstQ);
      setRoundStatus('playing');
      setSelectedOption(null);
      setTimedOut(false);
      setSecondsLeft(BATTLE_ROUND_SECONDS);
      setRoundTags([]);
      setSpeechNotice(null);
      setBattleOutcome(null);
      setSaveError(null);
      setXpAwarded(0);
      setAlreadyRewardedToday(false);
      setDailyCapReached(false);
      finishedSavedRef.current = false;
      roundStartMsRef.current = Date.now();
    },
    [],
  );

  const loadData = useCallback(
    async (forceMetaRefresh = false) => {
      setLoading(true);
      setUnavailableMessage(null);
      setLoadError(null);

      try {
        if (forceMetaRefresh) {
          await loadContentMeta({ forceRefresh: true });
        }
        const [items, masteryMap, kage, story] = await Promise.all([
          loadKanjiStepData(session.stepId),
          fetchUserKanjiMastery(),
          loadKageContent(),
          isGuardian ? loadStoryContent().catch(() => null) : Promise.resolve(null),
        ]);

      const pool = getStageKanjiPool(items, session.stage);
      masteryRef.current = masteryMap;
      setKageContent(kage);
      setStepItems(items);
      setStagePool(pool);

      if (isGuardian && story) {
        const stepMeta = getStepCurriculum(session.stepId);
        const regionStory = story.regions.find(
          (r) => r.id === stepMeta?.regionId,
        );
        const isLastStepInRegion =
          regionStory &&
          regionStory.steps[regionStory.steps.length - 1] === session.stepId;
        setRegionClosingLine(
          isLastStepInRegion ? regionStory.closingLine : null,
        );
      } else {
        setRegionClosingLine(null);
      }

      prepareBattleRun(items, pool, 'intro');
    } catch (err) {
      if (err instanceof KanjiContentUnavailableError) {
        setUnavailableMessage(err.message);
      } else {
        console.error('Gagal menyiapkan arena Menenangkan Bayangan:', err);
        setLoadError(
          err instanceof Error
            ? err.message
            : 'Arena pertempuran belum bisa dibuka saat ini.',
        );
      }
    } finally {
      setLoading(false);
    }
  }, [isGuardian, prepareBattleRun, session.stage, session.stepId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const opponentMeta = kageContent
    ? getOpponentMetaForStage(kageContent, session.stepId, session.stage)
    : null;

  const currentRoundLimitSeconds =
    isGuardian && phase2Active && kageContent
      ? kageContent.guardian.phase2TimerSec
      : BATTLE_ROUND_SECONDS;

  const handleRoundFailure = useCallback(
    (selected: string | null, wasTimeout: boolean) => {
      if (!question || roundStatus !== 'playing') return;

      setRoundStatus('answered');
      setSelectedOption(selected);
      setTimedOut(wasTimeout);
      setStreak(0);
      setPlayerHp((prev) => Math.max(0, prev - 1));
      setRoundTags([
        wasTimeout ? 'Waktu habis (-1 Semangat)' : 'Belum tepat (-1 Semangat)',
      ]);

      if (opponentMeta) {
        setActiveDialogue({
          speaker: opponentMeta.character.name,
          line: opponentMeta.character.lines.playerWrong,
          tone: 'warning',
        });
      }

      void applyBattleSrsUpdate(question.item.id, false, masteryRef.current)
        .then((updated) => {
          if (updated) {
            masteryRef.current[question.item.id] = updated;
          }
        })
        .catch((err) => {
          console.error('Gagal memperbarui SRS saat salah:', err);
        });
    },
    [opponentMeta, question, roundStatus],
  );

  // Timer 10 detik (atau phase2TimerSec = 7 detik saat Fase 2 Penjaga)
  useEffect(() => {
    if (
      loading ||
      screenPhase !== 'battle' ||
      battleOutcome !== null ||
      roundStatus !== 'playing' ||
      !question
    ) {
      return;
    }

    const timerId = window.setInterval(() => {
      const elapsedSec = Math.floor(
        (Date.now() - roundStartMsRef.current) / 1000,
      );
      const remaining = Math.max(0, currentRoundLimitSeconds - elapsedSec);
      setSecondsLeft(remaining);
      if (remaining <= 0) {
        window.clearInterval(timerId);
        handleRoundFailure(null, true);
      }
    }, 200);

    return () => window.clearInterval(timerId);
  }, [
    battleOutcome,
    currentRoundLimitSeconds,
    handleRoundFailure,
    loading,
    question,
    roundStatus,
    screenPhase,
  ]);

  const handleBeginBattle = () => {
    setScreenPhase('battle');
    setSecondsLeft(BATTLE_ROUND_SECONDS);
    roundStartMsRef.current = Date.now();
  };

  const handleSelectOption = (option: string) => {
    if (
      !question ||
      screenPhase !== 'battle' ||
      roundStatus !== 'playing' ||
      eliminatedOptions.includes(option)
    ) {
      return;
    }

    if (option !== question.correctOption) {
      handleRoundFailure(option, false);
      return;
    }

    const elapsedMs = Date.now() - roundStartMsRef.current;
    const isCritical = elapsedMs <= BATTLE_CRITICAL_MS;
    const hasComboBonus = streak >= BATTLE_COMBO_THRESHOLD;
    const calmGain = 1 + (isCritical ? 1 : 0) + (hasComboBonus ? 1 : 0);

    const nextEnemyHp = Math.min(enemyMaxHp, enemyHp + calmGain);
    const remainingAfterHit = Math.max(0, enemyMaxHp - nextEnemyHp);

    const tags = ['+1 Tenang'];
    if (isCritical) tags.push('Kritis <=3d (+1)');
    if (hasComboBonus) tags.push('Combo 3x (+1)');

    setRoundStatus('answered');
    setSelectedOption(option);
    setTimedOut(false);
    setRoundTags(tags);
    setStreak((prev) => prev + 1);
    setEnemyHp(nextEnemyHp);

    if (opponentMeta) {
      if (opponentMeta.kind === 'guardian') {
        const guardian = opponentMeta.character;
        const shouldTriggerPhase2 =
          !phase2Active && remainingAfterHit <= guardian.phase2AtHp;
        const shouldShowConfession =
          !confessionShown && remainingAfterHit <= 2 && remainingAfterHit > 0;

        if (shouldTriggerPhase2) {
          setPhase2Active(true);
        }

        if (shouldShowConfession) {
          setConfessionShown(true);
          setActiveDialogue({
            speaker: guardian.name,
            line: guardian.lines.confession,
            tone: 'neutral',
          });
        } else if (shouldTriggerPhase2) {
          setActiveDialogue({
            speaker: guardian.name,
            line: guardian.lines.phase2,
            tone: 'warning',
          });
        } else {
          setActiveDialogue({
            speaker: guardian.name,
            line: guardian.lines.hit,
            tone: 'calm',
          });
        }
      } else {
        setActiveDialogue({
          speaker: opponentMeta.character.name,
          line: opponentMeta.character.lines.hit,
          tone: 'calm',
        });
      }
    }

    if (soundEnabled) {
      speakJapanese(question.speakText, true);
    }

    void applyBattleSrsUpdate(question.item.id, true, masteryRef.current)
      .then((updated) => {
        if (updated) {
          masteryRef.current[question.item.id] = updated;
        }
      })
      .catch((err) => {
        console.error('Gagal memperbarui SRS saat benar:', err);
      });
  };

  const handleUseLens = () => {
    if (
      !question ||
      roundStatus !== 'playing' ||
      lensLeft <= 0 ||
      lensUsedThisRound
    ) {
      return;
    }

    const wrongOptions = question.options.filter(
      (opt) => opt !== question.correctOption && !eliminatedOptions.includes(opt),
    );
    const toRemove = wrongOptions.slice(0, 2);
    if (toRemove.length === 0) return;

    setEliminatedOptions((prev) => [...prev, ...toRemove]);
    setLensLeft((prev) => Math.max(0, prev - 1));
    setLensUsedThisRound(true);
  };

  const handleUseEmbun = () => {
    if (
      embunLeft <= 0 ||
      playerHp >= BATTLE_PLAYER_MAX_HP ||
      battleOutcome !== null
    ) {
      return;
    }
    setPlayerHp((prev) => Math.min(BATTLE_PLAYER_MAX_HP, prev + 1));
    setEmbunLeft((prev) => Math.max(0, prev - 1));
  };

  const persistBattleOutcome = useCallback(
    async (won: boolean, remainingHp: number) => {
      setSavingResult(true);
      setSaveError(null);
      calculateBattleStars(remainingHp, won);

      try {
        const result = await finalizeKanjiBattle({
          stepId: session.stepId,
          stage: session.stage,
          won,
          remainingHp,
        });
        setXpAwarded(result.xpAwarded);
        setDailyXpUsed(result.dailyXpUsed);
        setAlreadyRewardedToday(result.alreadyRewardedToday);
        setDailyCapReached(result.dailyCapReached);
        onProgressSaved?.();
        session.onFinish?.({ stars: result.stars, won });
        onFinish?.({ stars: result.stars, won });
      } catch (err) {
        console.error('Gagal menyimpan hasil battle:', err);
        setSaveError(
          'Hasil pertarungan belum tersimpan ke Buku Perjalanan. Periksa koneksi lalu coba simpan ulang.',
        );
      } finally {
        setSavingResult(false);
      }
    },
    [onFinish, onProgressSaved, session],
  );

  const handleNextRound = () => {
    if (enemyHp >= enemyMaxHp) {
      setScreenPhase('ended');
      setBattleOutcome('won');
      if (!finishedSavedRef.current) {
        finishedSavedRef.current = true;
        void persistBattleOutcome(true, playerHp);
      }
      return;
    }

    if (playerHp <= 0) {
      setScreenPhase('ended');
      setBattleOutcome('lost');
      if (!finishedSavedRef.current) {
        finishedSavedRef.current = true;
        void persistBattleOutcome(false, 0);
      }
      return;
    }

    const nextIdx = roundIndex + 1;
    const nextQ = buildBattleRoundQuestion(
      stagePool,
      stepItems,
      nextIdx,
      question?.item.id,
    );
    const nextLimit =
      isGuardian && phase2Active && kageContent
        ? kageContent.guardian.phase2TimerSec
        : BATTLE_ROUND_SECONDS;

    setRoundIndex(nextIdx);
    setQuestion(nextQ);
    setRoundStatus('playing');
    setSelectedOption(null);
    setTimedOut(false);
    setEliminatedOptions([]);
    setLensUsedThisRound(false);
    setSecondsLeft(nextLimit);
    setRoundTags([]);
    setSpeechNotice(null);
    roundStartMsRef.current = Date.now();
  };

  const handleSpeak = (text: string) => {
    const res = speakJapanese(text, soundEnabled);
    if (!res.ok && res.error) {
      setSpeechNotice(res.error);
    } else {
      setSpeechNotice(null);
    }
  };

  if (loading) {
    return (
      <div className="paper-card rounded-3xl p-8 flex flex-col items-center justify-center gap-3 min-h-[320px] text-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#43684B]" />
        <p className="text-sm text-[#5A6A72]">
          Menghampiri {stageName} di STEP {session.stepId}...
        </p>
      </div>
    );
  }

  if (unavailableMessage) {
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-5 text-center max-w-xl mx-auto">
        <div className="flex justify-center">
          <Yura mood="penasaran" className="w-20 h-20" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-[#2E3A40]">
            Konten segera hadir
          </h2>
          <p className="text-sm text-[#5A6A72] leading-relaxed">
            Materi kanji untuk STEP {session.stepId} belum diterbitkan. Silakan
            pilih STEP lain yang sudah tersedia.
          </p>
        </div>
        {onExit ? (
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] text-[#FBF7EE] text-sm font-semibold cursor-pointer"
          >
            Kembali
          </button>
        ) : null}
      </section>
    );
  }

  if (loadError || !opponentMeta || !kageContent) {
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-5 max-w-xl mx-auto text-center">
        <div className="flex justify-center">
          <Yura mood="sedih" className="w-20 h-20" />
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-[#2E3A40]">
            Arena Belum Bisa Dibuka
          </h2>
          <p className="text-sm text-[#5A6A72]">
            {loadError ?? 'Data tokoh Bayangan belum tersedia.'}
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => void loadData(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] text-[#FBF7EE] text-sm font-semibold cursor-pointer"
          >
            Coba Lagi
          </button>
          {onExit ? (
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl border border-[#2E3A40]/20 text-[#2E3A40] text-sm font-medium cursor-pointer"
            >
              Kembali
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  const opponent = opponentMeta.character;
  const cloakColor = opponentMeta.cloakColor;

  // 1. Layar Pembuka Stage
  if (screenPhase === 'intro') {
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6 max-w-2xl mx-auto">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#43684B] tabular-nums">
              {stageName} · STEP {session.stepId}
            </p>
            <h2 className="text-2xl sm:text-3xl font-semibold text-[#2E3A40]">
              {opponent.name}{' '}
              <span className="font-jp text-lg font-normal text-[#5A6A72]">
                ({opponent.jp})
              </span>
            </h2>
          </div>

          {onExit ? (
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 cursor-pointer"
            >
              Kembali
            </button>
          ) : null}
        </div>

        <div className="rounded-3xl bg-[#F6EFE0]/90 border border-[#2E3A40]/12 p-6 flex flex-col sm:flex-row items-center gap-5">
          <KageCharacterSvg
            characterId={opponent.id}
            expression="idle"
            cloakColor={cloakColor}
            className="w-32 h-32 shrink-0"
          />

          <div className="space-y-2 text-center sm:text-left">
            <p className="text-sm text-[#2E3A40] leading-relaxed">
              {opponent.look}
            </p>
            <p className="text-xs text-[#5A6A72] tabular-nums">
              Sasaran ketenangan: {enemyMaxHp} Tenang · Semangatmu:{' '}
              {BATTLE_PLAYER_MAX_HP} Daun
              {isGuardian ? ' · Fase 2 aktif saat sisa <= 5 Tenang' : ''}
            </p>
          </div>
        </div>

        <KageDialogueBox
          speaker={opponent.name}
          line={opponent.lines.intro}
          showRomaji={romajiEnabled}
          soundEnabled={soundEnabled}
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleBeginBattle}
            className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <span>Mulai Tenangkan</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>
    );
  }

  // 2. Layar Kalah: 'Yura butuh istirahat'
  if (battleOutcome === 'lost') {
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6 max-w-xl mx-auto text-center">
        <div className="flex items-center justify-center gap-4">
          <Yura mood="sedih" className="w-20 h-20" />
          <KageCharacterSvg
            characterId={opponent.id}
            expression="serang"
            cloakColor={cloakColor}
            className="w-22 h-22 opacity-90"
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[#5A6A72]">
            {opponent.name} · STEP {session.stepId}
          </p>
          <h2 className="text-2xl font-semibold text-[#2E3A40]">
            Yura butuh istirahat
          </h2>
          <p className="text-sm text-[#5A6A72] leading-relaxed">
            Semangatmu habis sebelum {opponent.name} benar-benar tenang. Tidak
            ada hukuman—tarik napas sejenak dan coba lagi kapan pun kamu siap.
          </p>
        </div>

        <div className="text-left">
          <KageDialogueBox
            speaker={opponent.name}
            line={opponent.lines.playerWrong}
            showRomaji={romajiEnabled}
            soundEnabled={soundEnabled}
            accentTone="warning"
          />
        </div>

        {saveError ? (
          <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/30 p-3.5 space-y-2">
            <p className="text-xs text-[#8D3E29]">{saveError}</p>
            <button
              type="button"
              onClick={() => void persistBattleOutcome(false, 0)}
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#B85D43] text-[#FBF7EE] text-xs font-semibold cursor-pointer"
            >
              Simpan Ulang
            </button>
          </div>
        ) : null}

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => prepareBattleRun(stepItems, stagePool, 'battle')}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Coba Lagi</span>
          </button>
          {onExit ? (
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl border border-[#2E3A40]/20 hover:bg-[#2E3A40]/5 text-[#2E3A40] text-sm font-medium cursor-pointer"
            >
              Kembali ke Daftar Stage
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  // 3. Layar Menang & Adegan Akhir Penjaga
  if (battleOutcome === 'won') {
    const earnedStars = calculateBattleStars(playerHp, true);
    const guardian = opponentMeta.kind === 'guardian' ? opponentMeta.character : null;

    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6 max-w-2xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#43684B]">
              {stageName} · STEP {session.stepId}
            </p>
            <h2 className="text-2xl font-semibold text-[#2E3A40]">
              {guardian
                ? `${guardian.name} Telah Tenang!`
                : `${opponent.name} Kembali Tenang!`}
            </h2>
            <p className="text-sm text-[#5A6A72]">
              Kata-kata yang sempat gelisah kini kembali menetap di Buku
              Perjalanan.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <KageCharacterSvg
              characterId={opponent.id}
              expression="tenang"
              cloakColor={cloakColor}
              className="w-20 h-20"
            />
            <Yura mood="senang" className="w-16 h-16" />
          </div>
        </div>

        {/* Adegan akhir tokoh: pengakuan (jika belum sempat muncul) + defeat + balasan Yura */}
        <div className="space-y-3">
          {guardian && !confessionShown ? (
            <KageDialogueBox
              speaker={guardian.name}
              line={guardian.lines.confession}
              showRomaji={romajiEnabled}
              soundEnabled={soundEnabled}
            />
          ) : null}

          <KageDialogueBox
            speaker={opponent.name}
            line={opponent.lines.defeat}
            showRomaji={romajiEnabled}
            soundEnabled={soundEnabled}
            accentTone="calm"
          />

          {guardian ? (
            <KageDialogueBox
              speaker="Yura"
              line={guardian.lines.yuraReply}
              showRomaji={romajiEnabled}
              soundEnabled={soundEnabled}
              accentTone="calm"
            />
          ) : null}
        </div>

        {/* Daun Hadiah dari Yura saat Penjaga STEP dikalahkan */}
        {guardian ? (
          <div className="rounded-2xl bg-[#F6EFE0] border border-[#E7B65A]/55 p-4 flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#8FB996]/25 border border-[#43684B]/30 text-[#43684B] flex items-center justify-center shrink-0">
              <Award className="w-6 h-6" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-semibold text-[#43684B] tabular-nums">
                Daun Hadiah · Lencana Penjaga STEP {session.stepId}
              </p>
              <p className="text-sm text-[#2E3A40]">
                Yura menyerahkan sehelai Daun Hadiah sebagai tanda persinggahan
                STEP {session.stepId} telah tenang.
              </p>
            </div>
          </div>
        ) : null}

        {/* Narasi penutup wilayah saat Penjaga Persinggahan akhir wilayah dikalahkan */}
        {regionClosingLine ? (
          <div className="rounded-2xl bg-[#8FB996]/18 border border-[#43684B]/30 p-4 flex items-start gap-3">
            <Yura mood="tenang" className="w-12 h-12 shrink-0" />
            <div className="space-y-1">
              <p className="text-xs font-semibold text-[#43684B]">
                Kisah Penutup Wilayah
              </p>
              <p className="text-sm text-[#2E3A40] leading-relaxed">
                {regionClosingLine}
              </p>
            </div>
          </div>
        ) : null}

        {/* Bintang & Rincian Hadiah */}
        <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-5 space-y-4">
          <div
            className="flex items-center justify-center gap-3"
            aria-label={`Perolehan ${earnedStars} dari 3 bintang`}
          >
            {[1, 2, 3].map((idx) => (
              <Star
                key={idx}
                className={`w-9 h-9 ${
                  idx <= earnedStars
                    ? 'text-[#D4942A] fill-[#E7B65A]'
                    : 'text-[#2E3A40]/20'
                }`}
              />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="rounded-xl bg-[#FBF7EE] p-3 border border-[#2E3A40]/10">
              <p className="text-[11px] text-[#5A6A72]">Sisa Semangat</p>
              <p className="text-lg font-semibold text-[#2E3A40] tabular-nums">
                {playerHp}/{BATTLE_PLAYER_MAX_HP}
              </p>
            </div>
            <div className="rounded-xl bg-[#FBF7EE] p-3 border border-[#2E3A40]/10">
              <p className="text-[11px] text-[#5A6A72]">XP Battle</p>
              <p className="text-lg font-semibold text-[#43684B] tabular-nums">
                +{xpAwarded}
              </p>
            </div>
            <div className="rounded-xl bg-[#FBF7EE] p-3 border border-[#2E3A40]/10">
              <p className="text-[11px] text-[#5A6A72]">Batas Harian</p>
              <p className="text-lg font-semibold text-[#2E3A40] tabular-nums">
                {dailyXpUsed}/30 XP
              </p>
            </div>
          </div>

          {!savingResult && xpAwarded === 0 ? (
            <p className="text-xs text-center text-[#5A6A72]">
              {alreadyRewardedToday
                ? 'XP kemenangan pertama stage ini hari ini sudah diterima. Coba stage lain untuk menambah XP battle!'
                : dailyCapReached
                  ? 'Batas 30 XP battle hari ini sudah penuh. Kemenangan tetap tercatat pada progresmu!'
                  : null}
            </p>
          ) : null}
        </div>

        {savingResult ? (
          <p className="text-xs text-[#5A6A72] flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#43684B]" />
            <span>Menyimpan ketenangan {opponent.name} ke Buku Perjalanan...</span>
          </p>
        ) : null}

        {saveError ? (
          <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#8D3E29]">{saveError}</p>
            <button
              type="button"
              onClick={() => void persistBattleOutcome(true, playerHp)}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B85D43] text-[#FBF7EE] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Simpan Ulang
            </button>
          </div>
        ) : null}

        <div className="pt-2 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={() => prepareBattleRun(stepItems, stagePool, 'battle')}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl border border-[#2E3A40]/20 hover:bg-[#2E3A40]/5 text-[#2E3A40] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Main Lagi</span>
          </button>
          {onExit ? (
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold cursor-pointer"
            >
              Selesai
            </button>
          ) : null}
        </div>
      </section>
    );
  }

  if (!question) {
    return null;
  }

  const enemyCalmPercent = Math.round((enemyHp / enemyMaxHp) * 100);
  const ringRadius = 22;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference * (1 - secondsLeft / currentRoundLimitSeconds);
  const isComboReady = streak >= BATTLE_COMBO_THRESHOLD;
  const isCorrect =
    roundStatus === 'answered' && selectedOption === question.correctOption;

  const currentExpression: KageExpression =
    enemyHp >= enemyMaxHp
      ? 'tenang'
      : roundStatus === 'answered'
        ? isCorrect
          ? 'terkena'
          : 'serang'
        : 'idle';

  return (
    <section className="paper-card rounded-3xl p-5 sm:p-7 space-y-5 max-w-2xl mx-auto">
      {/* Header keluar + info stage */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#2E3A40]/10">
        <div className="flex items-center gap-2.5">
          {onExit ? (
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 cursor-pointer"
            >
              Keluar
            </button>
          ) : null}
          <div>
            <p className="text-[11px] font-medium text-[#43684B]">
              Menenangkan Bayangan · STEP {session.stepId}
              {isGuardian && phase2Active ? ' · Fase 2 (7d)' : ''}
            </p>
            <p className="text-sm font-semibold text-[#2E3A40] tabular-nums">
              {opponent.name} ({stageName}) · Ronde {roundIndex}
            </p>
          </div>
        </div>

        {/* Cincin hitung mundur */}
        <div
          className="relative w-14 h-14 flex items-center justify-center shrink-0"
          aria-label={`Sisa waktu ${secondsLeft} detik`}
        >
          <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
            <circle
              cx="28"
              cy="28"
              r={ringRadius}
              fill="none"
              stroke="rgba(46, 58, 64, 0.12)"
              strokeWidth="4.5"
            />
            <circle
              cx="28"
              cy="28"
              r={ringRadius}
              fill="none"
              stroke={
                secondsLeft <= 3 || (isGuardian && phase2Active)
                  ? '#B85D43'
                  : '#43684B'
              }
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringOffset}
              className="transition-[stroke-dashoffset] duration-200"
            />
          </svg>
          <span
            className={`absolute text-sm font-semibold tabular-nums ${
              secondsLeft <= 3 ? 'text-[#8D3E29]' : 'text-[#2E3A40]'
            }`}
          >
            {secondsLeft}d
          </span>
        </div>
      </div>

      {/* Arena Lawan (Bayangan/Penjaga) & Bar Tenang */}
      <div className="rounded-3xl bg-[#F6EFE0]/90 border border-[#2E3A40]/12 p-4 sm:p-5 flex flex-col sm:flex-row items-center gap-4">
        <KageCharacterSvg
          characterId={opponent.id}
          expression={currentExpression}
          cloakColor={cloakColor}
          className="w-26 h-26 shrink-0"
        />

        <div className="flex-1 w-full space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#2E3A40]">
              {opponent.name}{' '}
              <span className="font-jp text-xs font-normal text-[#5A6A72]">
                ({opponent.jp})
              </span>
            </span>
            <span className="text-xs font-semibold text-[#43684B] tabular-nums">
              Tenang {enemyHp} / {enemyMaxHp}
            </span>
          </div>

          <div className="w-full h-3 rounded-full bg-[#2E3A40]/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-[#43684B] transition-all duration-300"
              style={{ width: `${enemyCalmPercent}%` }}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6A72]">
            <span>
              {enemyHp >= enemyMaxHp
                ? `${opponent.name} sudah tenang sepenuhnya!`
                : isGuardian && phase2Active
                  ? `Fase 2 aktif · waktu ${currentRoundLimitSeconds} detik per ronde.`
                  : 'Jawab cepat <=3 detik untuk serangan kritis.'}
            </span>
            <span
              className={`font-medium tabular-nums inline-flex items-center gap-1 ${
                isComboReady ? 'text-[#8D6526]' : 'text-[#5A6A72]'
              }`}
            >
              <Flame className="w-3.5 h-3.5" />
              {isComboReady
                ? 'Combo Siap (+1 Tenang berikutnya)'
                : `Combo ${streak}/${BATTLE_COMBO_THRESHOLD}`}
            </span>
          </div>
        </div>
      </div>

      {/* Dialog tokoh saat ronde dijawab */}
      {roundStatus === 'answered' && activeDialogue ? (
        <KageDialogueBox
          key={`${roundIndex}_${activeDialogue.line.jp}`}
          speaker={activeDialogue.speaker}
          line={activeDialogue.line}
          showRomaji={romajiEnabled}
          soundEnabled={soundEnabled}
          accentTone={activeDialogue.tone}
        />
      ) : null}

      {/* Bar Pemain ('Semangat') & Item Lensa / Embun */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <div className="flex items-center gap-2.5">
          <Yura
            mood={
              playerHp <= 1 ? 'sedih' : isComboReady ? 'senang' : 'tenang'
            }
            className="w-10 h-10 shrink-0"
          />
          <div>
            <p className="text-xs font-semibold text-[#2E3A40] tabular-nums">
              Semangat {playerHp} / {BATTLE_PLAYER_MAX_HP}
            </p>
            <div
              className="flex items-center gap-1 mt-0.5"
              aria-label={`Semangat tersisa ${playerHp} dari ${BATTLE_PLAYER_MAX_HP}`}
            >
              {Array.from({ length: BATTLE_PLAYER_MAX_HP }).map((_, idx) => {
                const active = idx < playerHp;
                return (
                  <Leaf
                    key={idx}
                    className={`w-4 h-4 ${
                      active
                        ? 'text-[#43684B] fill-[#8FB996]'
                        : 'text-[#2E3A40]/20'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={
              roundStatus !== 'playing' || lensLeft <= 0 || lensUsedThisRound
            }
            onClick={handleUseLens}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#2E3A40]/18 bg-[#FBF7EE] hover:bg-[#F6EFE0] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer tabular-nums whitespace-nowrap"
          >
            <Eye className="w-4 h-4 text-[#43684B]" />
            <span>Lensa ({lensLeft})</span>
          </button>

          <button
            type="button"
            disabled={
              embunLeft <= 0 ||
              playerHp >= BATTLE_PLAYER_MAX_HP ||
              battleOutcome !== null
            }
            onClick={handleUseEmbun}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#2E3A40]/18 bg-[#FBF7EE] hover:bg-[#F6EFE0] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer tabular-nums whitespace-nowrap"
          >
            <Droplets className="w-4 h-4 text-[#43684B]" />
            <span>
              Embun ({embunLeft})
              {playerHp >= BATTLE_PLAYER_MAX_HP && embunLeft > 0 ? ' · Penuh' : ''}
            </span>
          </button>
        </div>
      </div>

      {/* Kartu Soal */}
      <div className="rounded-3xl bg-[#F6EFE0]/70 border border-[#2E3A40]/12 p-6 text-center space-y-3">
        <p className="text-xs font-medium text-[#5A6A72]">
          {question.promptLabel}
        </p>

        <div
          className={
            question.type === 'kanji_to_reading' ||
            question.type === 'kanji_to_meaning'
              ? 'text-6xl font-serif text-[#2E3A40] py-1'
              : question.type === 'reading_to_kanji'
                ? 'text-3xl sm:text-4xl font-jp font-semibold text-[#2E3A40] py-2'
                : 'text-2xl sm:text-3xl font-semibold text-[#2E3A40] py-2'
          }
        >
          {question.promptPrimary}
        </div>
      </div>

      {/* 4 Pilihan Jawaban */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {question.options.map((option) => {
          const isEliminated = eliminatedOptions.includes(option);
          const isAnswered = roundStatus === 'answered';
          const isSelected = selectedOption === option;
          const isThisCorrect = option === question.correctOption;

          let cardClass =
            'bg-[#FBF7EE] hover:bg-[#F6EFE0] border-[#2E3A40]/18 text-[#2E3A40]';
          if (isEliminated) {
            cardClass =
              'bg-[#F6EFE0]/40 border-[#2E3A40]/8 text-[#5A6A72]/35 line-through';
          } else if (isAnswered) {
            if (isThisCorrect) {
              cardClass =
                'bg-[#8FB996]/28 border-[#43684B] text-[#28442E] font-semibold';
            } else if (isSelected) {
              cardClass =
                'bg-[#B85D43]/15 border-[#B85D43] text-[#7F321E] font-semibold';
            } else {
              cardClass =
                'bg-[#FBF7EE]/60 border-[#2E3A40]/10 text-[#5A6A72]/70';
            }
          }

          const isKanjiChoice =
            question.type === 'meaning_to_kanji' ||
            question.type === 'reading_to_kanji';

          return (
            <button
              key={option}
              type="button"
              disabled={isAnswered || isEliminated}
              onClick={() => handleSelectOption(option)}
              className={`min-h-[56px] px-4 py-3 rounded-2xl border transition-colors flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${cardClass}`}
            >
              <span
                className={
                  isKanjiChoice
                    ? 'text-2xl font-serif mx-auto'
                    : 'text-base sm:text-lg font-medium'
                }
              >
                {option}
              </span>
              {isAnswered && isThisCorrect ? (
                <CheckCircle2 className="w-5 h-5 text-[#43684B] shrink-0" />
              ) : null}
              {isAnswered && isSelected && !isThisCorrect ? (
                <XCircle className="w-5 h-5 text-[#B85D43] shrink-0" />
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Umpan Balik Setelah Jawaban */}
      {roundStatus === 'answered' ? (
        <div
          className={`rounded-2xl border p-4 space-y-3 ${
            isCorrect
              ? 'bg-[#8FB996]/18 border-[#43684B]/35 text-[#28442E]'
              : 'bg-[#B85D43]/10 border-[#B85D43]/35 text-[#6D2A18]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              {isCorrect ? (
                <Zap className="w-4 h-4 text-[#43684B]" />
              ) : (
                <XCircle className="w-4 h-4 text-[#B85D43]" />
              )}
              <span>
                {isCorrect
                  ? 'Tepat! Ketegangan Bayangan berkurang.'
                  : timedOut
                    ? `Waktu habis — jawaban benar: ${question.correctOption}`
                    : `Belum tepat — jawaban benar: ${question.correctOption}`}
              </span>
            </div>

            <span className="text-xs font-medium opacity-90">
              {roundTags.join(' · ')}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-current/10">
            <div className="space-y-0.5 text-xs">
              <p className="font-semibold">
                {question.item.kanji} ({question.item.meaning_id}) ·{' '}
                {[...question.item.onyomi, ...question.item.kunyomi].join(', ')}
              </p>
              {question.item.examples[0] ? (
                <p className="opacity-90">
                  Contoh: {question.item.examples[0].jp} (
                  {question.item.examples[0].furigana}) —{' '}
                  {question.item.examples[0].meaning_id}
                </p>
              ) : null}
              {speechNotice ? (
                <p className="opacity-80">{speechNotice}</p>
              ) : null}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                aria-label="Putar pelafalan kanji"
                onClick={() => handleSpeak(question.speakText)}
                className="min-h-[44px] min-w-[44px] px-3 rounded-xl bg-[#FBF7EE] border border-[#2E3A40]/15 text-[#43684B] inline-flex items-center justify-center cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleNextRound}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <span>
                  {enemyHp >= enemyMaxHp || playerHp <= 0
                    ? 'Lihat Hasil'
                    : 'Lanjut Ronde'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
