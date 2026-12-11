import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  Puzzle,
  RefreshCw,
  Shield,
  Sparkles,
  Star,
  Swords,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { AduKataArena } from '../components/AduKataArena';
import { AduKataLobby, type AduKataRoomLaunch } from '../components/AduKataLobby';
import { BukuBayanganPanel } from '../components/BukuBayanganPanel';
import { KageCharacterSvg } from '../components/KageCharacterSvg';
import { KanjiBattleArena } from '../components/KanjiBattleArena';
import { KanjiPracticeSession } from '../components/KanjiPracticeSession';
import { ShadowSpiritSvg } from '../components/ShadowSpiritSvg';
import { Yura } from '../components/Yura';
import { useAuth } from '../context/AuthContext';
import {
  CURRICULUM_STEPS,
  formatMaterialLabel,
  getRegionById,
  getStepCurriculum,
} from '../data/curriculum';
import {
  fetchUnlockedKageIds,
  getGuardianCloakColor,
  getOpponentMetaForStage,
  loadKageContent,
} from '../lib/kageService';
import {
  BATTLE_DAILY_XP_CAP,
  BATTLE_STAGES,
  BATTLE_XP_GUARDIAN,
  BATTLE_XP_SHADOW,
  fetchBattleDailyStatus,
  fetchStepBattleProgress,
  getStageEnemyMaxHp,
  getStageName,
  startKanjiBattle,
} from '../lib/kanjiBattleSession';
import { loadContentMeta } from '../lib/contentService';
import {
  KanjiContentUnavailableError,
  fetchUserKanjiMastery,
  getDueKanjiIds,
  loadKanjiStepData,
} from '../lib/kanjiService';
import { startKanjiSession } from '../lib/kanjiSession';
import { getUnlockedMax, resolveGameStepParam } from '../lib/progression';
import type {
  KageCharacterId,
  KageContent,
  KanjiBattleConfig,
  KanjiBattleDailyDoc,
  KanjiBattleProgressDoc,
  KanjiBattleStage,
  KanjiItem,
  KanjiMasteryDoc,
  KanjiPracticeMode,
  KanjiSessionConfig,
} from '../types/app';

type KotobaTab = 'practice' | 'battle' | 'duel';

interface ModeCardDef {
  mode: KanjiPracticeMode;
  title: string;
  description: string;
  badge: string;
  icon: typeof BookOpen;
}

const PRACTICE_MODES: ModeCardDef[] = [
  {
    mode: 'reading',
    title: 'Pilih Bacaan',
    description:
      'Lihat satu kanji besar dan temukan bacaan hiragana yang tepat.',
    badge: '10 Soal',
    icon: Volume2,
  },
  {
    mode: 'meaning',
    title: 'Pilih Arti',
    description:
      'Kenali makna kanji yang disorot di dalam kata contoh sehari-hari.',
    badge: '10 Soal',
    icon: BookOpen,
  },
  {
    mode: 'dash',
    title: 'Kanji Dash',
    description:
      'Pacu ingatanmu dalam 60 detik. Raih 5 benar beruntun untuk Combo ×2!',
    badge: '60 Detik',
    icon: Clock,
  },
  {
    mode: 'compose',
    title: 'Susun Kata',
    description:
      'Lengkapi kata contoh yang rumpang dengan kanji yang paling sesuai.',
    badge: '10 Soal',
    icon: Puzzle,
  },
  {
    mode: 'daily_review',
    title: 'Ulangan Harian',
    description:
      'Latih ulang kanji yang sudah jatuh tempo berdasarkan jadwal kotak SRS.',
    badge: 'Leitner SRS',
    icon: CalendarClock,
  },
];

export function KotobaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { firebaseUser, userProfile, classConfig, earnedBadgeIds, contentMeta } =
    useAuth();

  const [activeTab, setActiveTab] = useState<KotobaTab>('practice');
  const [activeSession, setActiveSession] = useState<KanjiSessionConfig | null>(
    null,
  );
  const [activeBattle, setActiveBattle] = useState<KanjiBattleConfig | null>(
    null,
  );
  const [activeDuel, setActiveDuel] = useState<AduKataRoomLaunch | null>(null);

  const [stepItems, setStepItems] = useState<KanjiItem[]>([]);
  const [masteryMap, setMasteryMap] = useState<Record<string, KanjiMasteryDoc>>(
    {},
  );
  const [battleProgress, setBattleProgress] = useState<
    Record<KanjiBattleStage, KanjiBattleProgressDoc> | null
  >(null);
  const [battleDaily, setBattleDaily] = useState<KanjiBattleDailyDoc>({
    xp: 0,
    rewardedStages: [],
  });
  const [kageContent, setKageContent] = useState<KageContent | null>(null);
  const [unlockedKageIds, setUnlockedKageIds] = useState<Set<KageCharacterId>>(
    () => new Set(),
  );
  const [stepAvailable, setStepAvailable] = useState(true);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);

  const romajiEnabled = userProfile?.settings.romaji ?? false;
  const soundEnabled = userProfile?.settings.sound ?? true;

  const unlockedMax = getUnlockedMax(
    userProfile,
    classConfig.currentStep,
    earnedBadgeIds,
  );
  const stepResolution = resolveGameStepParam(
    searchParams.get('step'),
    unlockedMax,
    classConfig.currentStep,
  );

  const resolvedStep =
    stepResolution.status === 'ok' ? stepResolution.step : null;

  const refreshStepOverview = useCallback(
    async (forceMetaRefresh = false) => {
      if (!resolvedStep) return;
      setSummaryLoading(true);
      setContentError(null);
      try {
        if (forceMetaRefresh) {
          await loadContentMeta({ forceRefresh: true });
        }
        const [battleProg, dailyStat, kage] = await Promise.all([
          fetchStepBattleProgress(resolvedStep),
          fetchBattleDailyStatus(),
          loadKageContent(),
        ]);
        setBattleProgress(battleProg);
        setBattleDaily(dailyStat);
        setKageContent(kage);

        const unlockedSet = await fetchUnlockedKageIds(kage.shadows);
        setUnlockedKageIds(unlockedSet);

        try {
          const [items, mastery] = await Promise.all([
            loadKanjiStepData(resolvedStep),
            fetchUserKanjiMastery(),
          ]);
          setStepItems(items);
          setMasteryMap(mastery);
          setStepAvailable(true);
        } catch (contentErr) {
          if (contentErr instanceof KanjiContentUnavailableError) {
            setStepItems([]);
            setStepAvailable(false);
          } else {
            throw contentErr;
          }
        }
      } catch (err) {
        console.error('Gagal memuat ringkasan kanji STEP:', err);
        setContentError(
          err instanceof Error
            ? err.message
            : 'Materi kanji belum dapat dimuat saat ini. Periksa koneksi lalu coba lagi.',
        );
      } finally {
        setSummaryLoading(false);
      }
    },
    [resolvedStep],
  );

  useEffect(() => {
    void refreshStepOverview();
  }, [refreshStepOverview]);

  if (stepResolution.status === 'invalid') {
    return (
      <Navigate
        to={`/game/kotoba?step=${stepResolution.fallbackStep}`}
        replace
      />
    );
  }

  if (stepResolution.status === 'locked') {
    const lockedStep = stepResolution.requestedStep;
    return (
      <div className="space-y-6 max-w-2xl mx-auto">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Api Unggun</span>
        </button>

        <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-[#9DB4C0]/25 text-[#2E3A40] flex items-center justify-center shrink-0">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#5A6A72]">
                  Persinggahan Belum Terbuka · Kotoba no Tabi
                </p>
                <h1 className="text-xl sm:text-2xl font-semibold text-[#2E3A40] tabular-nums">
                  STEP {lockedStep} Masih Terkunci
                </h1>
              </div>
            </div>
            <Yura mood="sedih" className="w-14 h-14 shrink-0" />
          </div>

          <p className="text-sm sm:text-[15px] text-[#2E3A40]/85 leading-relaxed">
            Selesaikan STEP {lockedStep - 1} atau tunggu kelas sampai di sini.
            Saat ini persinggahanmu terbuka dari STEP 2 sampai STEP{' '}
            <span className="font-semibold tabular-nums">{unlockedMax}</span>.
          </p>

          <div className="pt-2 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              Kembali ke Api Unggun
            </button>
            <button
              type="button"
              onClick={() => setSearchParams({ step: String(unlockedMax) })}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl border border-[#2E3A40]/20 hover:bg-[#2E3A40]/5 text-[#2E3A40] text-sm font-medium cursor-pointer whitespace-nowrap tabular-nums"
            >
              Buka STEP {unlockedMax}
            </button>
          </div>
        </section>
      </div>
    );
  }

  const activeStep = stepResolution.step;
  const stepData = getStepCurriculum(activeStep) ?? CURRICULUM_STEPS[0];
  const region = getRegionById(stepData.regionId);
  const dueIds = getDueKanjiIds(stepItems, masteryMap);
  const collectedCount = stepItems.filter((item) =>
    Boolean(masteryMap[item.id] && masteryMap[item.id].correct > 0),
  ).length;

  const isStepPublished = contentMeta
    ? contentMeta.stepsAvailable.includes(activeStep)
    : stepAvailable;
  const canLaunchStepContent =
    isStepPublished && stepAvailable && !contentError && !summaryLoading;

  const handleLaunchMode = (mode: KanjiPracticeMode) => {
    if (!canLaunchStepContent) return;
    const config = startKanjiSession({
      stepId: activeStep,
      mode,
    });
    setActiveSession(config);
  };

  const handleLaunchBattle = (stage: KanjiBattleStage) => {
    if (!canLaunchStepContent) return;
    const config = startKanjiBattle({
      stepId: activeStep,
      stage,
    });
    setActiveBattle(config);
  };

  if (activeSession) {
    return (
      <div className="space-y-4">
        <KanjiPracticeSession
          session={activeSession}
          onExit={() => {
            setActiveSession(null);
            void refreshStepOverview();
          }}
          onProgressSaved={() => {
            void refreshStepOverview();
          }}
        />
      </div>
    );
  }

  if (activeBattle) {
    return (
      <div className="space-y-4">
        <KanjiBattleArena
          session={activeBattle}
          onExit={() => {
            setActiveBattle(null);
            void refreshStepOverview();
          }}
          onProgressSaved={() => {
            void refreshStepOverview();
          }}
        />
      </div>
    );
  }

  if (activeDuel) {
    return (
      <div className="space-y-4">
        <AduKataArena
          launch={activeDuel}
          unlockedMax={unlockedMax}
          onExit={() => {
            setActiveDuel(null);
            void refreshStepOverview();
          }}
          onSwitchLaunch={(nextLaunch) => setActiveDuel(nextLaunch)}
          onProgressSaved={() => {
            void refreshStepOverview();
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 inline-flex items-center gap-2 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Kembali ke Api Unggun</span>
      </button>

      {/* Header Kotoba no Tabi & Tab Navigasi */}
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#8FB996]/25 text-[#43684B] flex items-center justify-center shrink-0">
              <Sparkles className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#43684B]">
                {region.name} · STEP {stepData.step}
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#2E3A40]">
                Kotoba no Tabi
              </h1>
              <p className="text-sm text-[#5A6A72] leading-relaxed">
                Kumpulkan kembali kata yang memudar ke dalam Buku Perjalananmu
                agar sinarnya tidak hilang dari ingatan.
              </p>
            </div>
          </div>

          <Yura
            mood="tenang"
            className="w-16 h-16 shrink-0 self-end sm:self-start"
          />
        </div>

        {/* Pilih STEP yang sudah terbuka */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-[#2E3A40]/10">
          <div>
            <h2 className="text-base font-semibold text-[#2E3A40]">
              {stepData.title}
            </h2>
            <p className="text-xs text-[#5A6A72]">
              Materi:{' '}
              <span className="text-[#2E3A40] font-medium">
                {stepData.materials
                  .map((m) => formatMaterialLabel(m.book, m.lesson))
                  .join(' · ')}
              </span>
            </p>
          </div>

          <select
            aria-label="Pilih STEP persinggahan"
            value={activeStep}
            onChange={(e) => setSearchParams({ step: e.target.value })}
            className="min-h-[44px] px-3 rounded-xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-sm font-medium text-[#2E3A40] tabular-nums cursor-pointer"
          >
            {CURRICULUM_STEPS.filter((s) => s.step <= unlockedMax).map(
              (item) => {
                const isReady = contentMeta
                  ? contentMeta.stepsAvailable.includes(item.step)
                  : true;
                return (
                  <option key={item.step} value={item.step}>
                    STEP {item.step} · {item.title}
                    {!isReady ? ' · Konten segera hadir' : ''}
                  </option>
                );
              },
            )}
          </select>
        </div>

        {/* 3 Tab Kotoba no Tabi */}
        <div
          role="tablist"
          aria-label="Mode permainan Kotoba no Tabi"
          className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'practice'}
            onClick={() => setActiveTab('practice')}
            className={`min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'practice'
                ? 'bg-[#43684B] border-[#43684B] text-[#FBF7EE]'
                : 'bg-[#F6EFE0] border-[#2E3A40]/15 text-[#2E3A40] hover:bg-[#2E3A40]/5'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Mengumpulkan Kata</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'battle'}
            onClick={() => setActiveTab('battle')}
            className={`min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'battle'
                ? 'bg-[#43684B] border-[#43684B] text-[#FBF7EE]'
                : 'bg-[#F6EFE0] border-[#2E3A40]/15 text-[#2E3A40] hover:bg-[#2E3A40]/5'
            }`}
          >
            <Shield className="w-4 h-4 shrink-0" />
            <span>Menenangkan Bayangan</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'duel'}
            onClick={() => setActiveTab('duel')}
            className={`min-h-[48px] px-4 py-2.5 rounded-2xl border text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
              activeTab === 'duel'
                ? 'bg-[#43684B] border-[#43684B] text-[#FBF7EE]'
                : 'bg-[#F6EFE0] border-[#2E3A40]/15 text-[#2E3A40] hover:bg-[#2E3A40]/5'
            }`}
          >
            <Swords className="w-4 h-4 shrink-0" />
            <span>Adu Kata</span>
          </button>
        </div>
      </section>

      {contentError && (
        <div
          role="alert"
          className="paper-card rounded-2xl p-4 sm:p-5 border-[#B45D5D]/35 bg-[#E9B7B7]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-sm text-[#2E3A40]">{contentError}</p>
          <button
            type="button"
            disabled={summaryLoading}
            onClick={() => void refreshStepOverview(true)}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-60 text-[#FBF7EE] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${summaryLoading ? 'animate-spin' : ''}`}
            />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* Isi Tab 1: Mengumpulkan Kata */}
      {activeTab === 'practice' ? (
        <section className="space-y-4">
          <div className="paper-card rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm text-[#2E3A40]">
              <CheckCircle2 className="w-4 h-4 text-[#43684B] shrink-0" />
              {summaryLoading ? (
                <span className="text-[#5A6A72]">
                  Memeriksa catatan Buku Perjalanan...
                </span>
              ) : contentError ? (
                <span className="text-[#B45D5D]">
                  Belum dapat memuat materi STEP {activeStep}.
                </span>
              ) : isStepPublished && stepAvailable ? (
                <span>
                  Kata terkumpul di STEP {activeStep}:{' '}
                  <strong className="tabular-nums">
                    {collectedCount}/{stepItems.length}
                  </strong>
                </span>
              ) : (
                <span className="font-semibold text-[#8D6526]">
                  Konten segera hadir untuk STEP {activeStep}.
                </span>
              )}
            </div>

            {isStepPublished && stepAvailable && !summaryLoading && !contentError ? (
              <span className="text-xs font-medium text-[#43684B] tabular-nums">
                {dueIds.length} jatuh tempo ulangan
              </span>
            ) : null}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PRACTICE_MODES.map((item) => {
              const Icon = item.icon;
              const isDailyEmpty =
                item.mode === 'daily_review' &&
                isStepPublished &&
                stepAvailable &&
                dueIds.length === 0;
              const disabled = !canLaunchStepContent;

              return (
                <button
                  key={item.mode}
                  type="button"
                  disabled={disabled}
                  onClick={() => handleLaunchMode(item.mode)}
                  className={`paper-card rounded-3xl p-5 sm:p-6 text-left transition-colors flex flex-col justify-between gap-4 min-h-[144px] ${
                    disabled
                      ? 'opacity-60 cursor-not-allowed'
                      : 'hover:border-[#43684B]/45 cursor-pointer'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-[#8FB996]/25 text-[#43684B] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-xs font-medium text-[#5A6A72] tabular-nums">
                      {!isStepPublished && !summaryLoading && !contentError
                        ? 'Konten segera hadir'
                        : item.mode === 'daily_review' && stepAvailable
                          ? `${dueIds.length} jatuh tempo`
                          : item.badge}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <h3 className="text-lg font-semibold text-[#2E3A40]">
                      {item.title}
                    </h3>
                    <p className="text-sm text-[#5A6A72] leading-relaxed">
                      {!isStepPublished && !summaryLoading && !contentError
                        ? 'Konten segera hadir untuk STEP ini.'
                        : isDailyEmpty
                          ? 'Belum ada kanji jatuh tempo hari ini — ketuk untuk melihat status SRS.'
                          : item.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Isi Tab 2: Menenangkan Bayangan + Buku Bayangan */}
      {activeTab === 'battle' ? (
        <div className="space-y-6">
          <section className="space-y-4">
            <div className="paper-card rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-sm text-[#2E3A40]">
                  Bayangan adalah kata yang kehilangan maknanya dan menjadi
                  gelisah. Tenangkan berurutan hingga Penjaga Persinggahan!
                </p>
                {(!isStepPublished || !stepAvailable) &&
                !summaryLoading &&
                !contentError ? (
                  <p className="text-xs font-semibold text-[#8D6526]">
                    Konten segera hadir untuk STEP {activeStep}.
                  </p>
                ) : null}
              </div>

              <div className="text-xs font-semibold text-[#43684B] tabular-nums shrink-0">
                XP Battle Hari Ini: {battleDaily.xp}/{BATTLE_DAILY_XP_CAP}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {BATTLE_STAGES.map((stage) => {
                const stageProg = battleProgress?.[stage];
                const prevCleared =
                  stage === 1
                    ? true
                    : Boolean(
                        battleProgress?.[((stage - 1) as KanjiBattleStage)]
                          ?.cleared,
                      );
                const isUnlocked = prevCleared;
                const isPlayable = isUnlocked && canLaunchStepContent;
                const isGuardian = stage === 4;
                const enemyTarget = getStageEnemyMaxHp(stage);
                const xpReward = isGuardian
                  ? BATTLE_XP_GUARDIAN
                  : BATTLE_XP_SHADOW;
                const stageKey = `${activeStep}_${stage}`;
                const rewardedToday =
                  battleDaily.rewardedStages.includes(stageKey);

                const opponentMeta = kageContent
                  ? getOpponentMetaForStage(kageContent, activeStep, stage)
                  : null;
                const opponentTitle = opponentMeta
                  ? `${opponentMeta.character.name} (${getStageName(stage)})`
                  : getStageName(stage);

                return (
                  <button
                    key={stage}
                    type="button"
                    disabled={!isPlayable}
                    onClick={() => handleLaunchBattle(stage)}
                    className={`paper-card rounded-3xl p-5 sm:p-6 text-left transition-colors flex flex-col justify-between gap-4 min-h-[168px] ${
                      isPlayable
                        ? 'hover:border-[#43684B]/50 cursor-pointer'
                        : 'opacity-65 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {opponentMeta ? (
                          <KageCharacterSvg
                            characterId={opponentMeta.character.id}
                            expression={
                              stageProg?.cleared ? 'tenang' : 'idle'
                            }
                            cloakColor={opponentMeta.cloakColor}
                            className="w-16 h-16 shrink-0"
                          />
                        ) : (
                          <ShadowSpiritSvg
                            isGuardian={isGuardian}
                            calmed={Boolean(stageProg?.cleared)}
                            className="w-14 h-14 shrink-0"
                          />
                        )}
                        <div>
                          <p className="text-xs text-[#5A6A72] tabular-nums">
                            {isGuardian
                              ? `Bos STEP ${activeStep} · ${enemyTarget} Tenang`
                              : `Tahap ${stage} · ${enemyTarget} Tenang`}
                          </p>
                          <h3 className="text-lg font-semibold text-[#2E3A40]">
                            {opponentTitle}
                          </h3>
                        </div>
                      </div>

                      {!isUnlocked ? (
                        <Lock className="w-5 h-5 text-[#5A6A72] shrink-0" />
                      ) : stageProg?.cleared ? (
                        <div
                          className="flex items-center gap-0.5 shrink-0"
                          aria-label={`${stageProg.stars} bintang`}
                        >
                          {[1, 2, 3].map((idx) => (
                            <Star
                              key={idx}
                              className={`w-4 h-4 ${
                                idx <= stageProg.stars
                                  ? 'text-[#D4942A] fill-[#E7B65A]'
                                  : 'text-[#2E3A40]/20'
                              }`}
                            />
                          ))}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-[#5A6A72] pt-2 border-t border-[#2E3A40]/10 tabular-nums">
                      {!isUnlocked ? (
                        <span>
                          Tenangkan{' '}
                          {getStageName((stage - 1) as KanjiBattleStage)}{' '}
                          terlebih dahulu
                        </span>
                      ) : (
                        <>
                          <span>
                            {isGuardian
                              ? 'Semua kanji STEP ini'
                              : 'Sebagian kanji STEP ini'}
                            {stageProg?.bestHp
                              ? ` · Terbaik ${stageProg.bestHp}/5 Semangat`
                              : ''}
                          </span>
                          <span className="font-semibold text-[#43684B] shrink-0">
                            {rewardedToday
                              ? 'XP hari ini sudah'
                              : `+${xpReward} XP`}
                          </span>
                        </>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {kageContent ? (
            <BukuBayanganPanel
              kageContent={kageContent}
              unlockedIds={unlockedKageIds}
              guardianCloakColor={getGuardianCloakColor(
                kageContent.guardian,
                activeStep,
              )}
              showRomaji={romajiEnabled}
              soundEnabled={soundEnabled}
            />
          ) : null}
        </div>
      ) : null}

      {/* Isi Tab 3: Adu Kata */}
      {activeTab === 'duel' ? (
        <AduKataLobby
          activeStep={activeStep}
          unlockedMax={unlockedMax}
          userProfile={userProfile}
          currentUid={firebaseUser?.uid ?? null}
          battleDaily={battleDaily}
          onEnterRoom={(launch) => setActiveDuel(launch)}
        />
      ) : null}
    </div>
  );
}
