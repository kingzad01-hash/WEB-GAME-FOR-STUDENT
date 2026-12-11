import {
  AlertCircle,
  ArrowRight,
  BookOpenText,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { loadContentMeta } from '../lib/contentService';
import {
  formatCountdownHms,
  getDevDayOffsetDays,
  msUntilMidnightWib,
  setDevDayOffsetDays,
} from '../lib/date';
import {
  KAIWA_DAILY_MIN_STARS,
  buildDailyPlan,
  completeAllDailyStepsBatch,
  countDoneDailyTasks,
  createEmptyUserDailyDoc,
  fetchUserDailyDoc,
  isAllDailyTasksDone,
  recordDailyTaskCompletion,
} from '../lib/dailyService';
import { startDokkaiCase } from '../lib/dokkaiService';
import { startKaiwaScene } from '../lib/kaiwaService';
import { startKanjiSession } from '../lib/kanjiSession';
import type {
  DailyChallengePlan,
  DailyTaskId,
  DokkaiCaseConfig,
  KaiwaSceneConfig,
  KanjiSessionConfig,
  UserDailyDoc,
  UserProfile,
} from '../types/app';
import { CloverProgressSvg } from './CloverProgressSvg';

export type ActiveDailyLaunch =
  | { type: 'kanji'; config: KanjiSessionConfig }
  | { type: 'kaiwa'; config: KaiwaSceneConfig }
  | { type: 'dokkai'; config: DokkaiCaseConfig };

interface DailyStepsSectionProps {
  classStep: number;
  dayKeyStr: string;
  weekKeyStr: string;
  userProfile: UserProfile;
  onStartGame: (launch: ActiveDailyLaunch) => void;
  /** Dipanggil oleh parent setiap kali sesi harian baru selesai agar state sinkron */
  dailyDoc: UserDailyDoc;
  onDailyDocChange: (nextDoc: UserDailyDoc) => void;
  savingBatch: boolean;
  batchError: string | null;
  onRetryBatch: () => void;
  stepFeedback: string | null;
  onDevDateShift?: () => void;
}

const KANJI_MODE_LABEL: Record<string, string> = {
  reading: 'Bacaan Kanji',
  meaning: 'Arti Kanji',
  compose: 'Susun Kata',
};

export function DailyStepsSection({
  classStep,
  dayKeyStr,
  weekKeyStr,
  userProfile,
  onStartGame,
  dailyDoc,
  onDailyDocChange,
  savingBatch,
  batchError,
  onRetryBatch,
  stepFeedback,
  onDevDateShift,
}: DailyStepsSectionProps) {
  const [plan, setPlan] = useState<DailyChallengePlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(true);
  const [planError, setPlanError] = useState<string | null>(null);
  const [countdownLabel, setCountdownLabel] = useState(() =>
    formatCountdownHms(msUntilMidnightWib()),
  );
  const [devOffset, setDevOffset] = useState(() => getDevDayOffsetDays());

  // Hitung mundur real-time menuju tengah malam 00:00 WIB
  useEffect(() => {
    const updateClock = () => {
      setCountdownLabel(formatCountdownHms(msUntilMidnightWib()));
    };
    updateClock();
    const timer = window.setInterval(updateClock, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadPlanAndStatus = useCallback(async (forceMetaRefresh = false) => {
    setLoadingPlan(true);
    setPlanError(null);
    try {
      if (forceMetaRefresh) {
        await loadContentMeta({ forceRefresh: true });
      }
      const [builtPlan, loadedDaily] = await Promise.all([
        buildDailyPlan(classStep, dayKeyStr, weekKeyStr),
        fetchUserDailyDoc(dayKeyStr),
      ]);
      setPlan(builtPlan);
      onDailyDocChange(loadedDaily);
    } catch (err) {
      console.error('Gagal memuat Langkah Hari Ini:', err);
      setPlanError(
        err instanceof Error
          ? err.message
          : 'Langkah Hari Ini belum dapat dimuat.',
      );
      onDailyDocChange(createEmptyUserDailyDoc(dayKeyStr));
    } finally {
      setLoadingPlan(false);
    }
  }, [classStep, dayKeyStr, weekKeyStr, onDailyDocChange]);

  useEffect(() => {
    void loadPlanAndStatus();
  }, [loadPlanAndStatus]);

  const doneCount = countDoneDailyTasks(dailyDoc);
  const streakCount = userProfile.streak?.count ?? 0;
  const rareFourthLeaf =
    streakCount >= 7 || (dailyDoc.allDone && streakCount >= 7);

  const handleShiftDevDays = (delta: number | 'reset') => {
    if (!import.meta.env.DEV) return;
    const next = delta === 'reset' ? 0 : devOffset + delta;
    const applied = setDevDayOffsetDays(next);
    setDevOffset(applied);
    onDevDateShift?.();
  };

  const handleLaunchKanji = () => {
    if (!plan?.kanji) return;
    const config = startKanjiSession({
      stepId: plan.kanji.stepId,
      mode: plan.kanji.mode,
      fixedItemIds: plan.kanji.fixedItemIds,
    });
    onStartGame({ type: 'kanji', config });
  };

  const handleLaunchKaiwa = () => {
    if (!plan?.kaiwa) return;
    const config = startKaiwaScene({
      sceneId: plan.kaiwa.scene.sceneId,
      stepId: plan.kaiwa.stepId,
    });
    onStartGame({ type: 'kaiwa', config });
  };

  const handleLaunchDokkai = () => {
    if (!plan?.dokkai) return;
    const config = startDokkaiCase({
      caseId: plan.dokkai.caseData.caseId,
      stepId: plan.dokkai.stepId,
    });
    onStartGame({ type: 'dokkai', config });
  };

  const kanjiTask = dailyDoc.tasks.kanji;
  const kaiwaTask = dailyDoc.tasks.kaiwa;
  const dokkaiTask = dailyDoc.tasks.dokkai;

  return (
    <section className="paper-card rounded-3xl p-5 sm:p-7 space-y-5 relative overflow-hidden">
      {/* Header Langkah Hari Ini + Semanggi + Hitung Mundur WIB */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-20 h-20 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 flex items-center justify-center shrink-0">
            <CloverProgressSvg
              leaves={[
                Boolean(kanjiTask?.done),
                Boolean(kaiwaTask?.done),
                Boolean(dokkaiTask?.done),
              ]}
              rareFourthLeaf={rareFourthLeaf}
              className="w-18 h-18"
            />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#43684B] font-medium">
              <span>Langkah Hari Ini · STEP {classStep} (Kelas)</span>
              <span className="text-[#5A6A72] tabular-nums">
                · {dayKeyStr}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-semibold text-[#2E3A40]">
              Jalan Setapak Harian{' '}
              <span className="text-[#43684B] tabular-nums">
                ({doneCount}/3)
              </span>
            </h2>
            <p className="text-xs sm:text-sm text-[#5A6A72]">
              {dailyDoc.allDone
                ? `Ketiga langkah tuntas! +${dailyDoc.xpEarned} XP tercatat di Daftar Pengelana.`
                : 'Selesaikan 3 langkah yang sama dengan teman sekelasmu untuk menyalakan api unggun.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 md:text-right shrink-0">
          <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/10 px-3.5 py-2.5 space-y-0.5">
            <p className="text-[11px] text-[#5A6A72] flex items-center gap-1">
              <Flame className="w-3.5 h-3.5 text-[#B88C28]" />
              <span>Api Unggun Menyala</span>
            </p>
            <p className="text-sm font-semibold text-[#2E3A40] tabular-nums">
              {streakCount} hari
              {rareFourthLeaf ? ' · Daun ke-4' : ''}
            </p>
          </div>

          <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/10 px-3.5 py-2.5 space-y-0.5">
            <p className="text-[11px] text-[#5A6A72] flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#43684B]" />
              <span>Reset 00:00 WIB</span>
            </p>
            <p className="text-sm font-semibold text-[#2E3A40] tabular-nums">
              {countdownLabel}
            </p>
          </div>
        </div>
      </div>

      {/* Status penyimpanan batch / offline / feedback */}
      {savingBatch ? (
        <div
          role="status"
          className="rounded-2xl bg-[#8FB996]/18 border border-[#43684B]/30 px-4 py-3 text-sm text-[#2E3A40] flex items-center gap-2.5"
        >
          <Loader2 className="w-4 h-4 animate-spin text-[#43684B] shrink-0" />
          <span>
            Menyimpan penyelesaian ketiga langkah ke Buku Perjalanan dan Daftar
            Pengelana...
          </span>
        </div>
      ) : null}

      {batchError ? (
        <div
          role="alert"
          className="rounded-2xl bg-[#E9B7B7]/30 border border-[#B45D5D]/40 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-[#7A2E2E]">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{batchError}</span>
          </div>
          <button
            type="button"
            onClick={onRetryBatch}
            className="min-h-[40px] px-4 rounded-xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : null}

      {stepFeedback ? (
        <div
          role="status"
          className="rounded-2xl bg-[#E8C872]/24 border border-[#B88C28]/35 px-4 py-3 text-sm text-[#2E3A40]"
        >
          {stepFeedback}
        </div>
      ) : null}

      {dailyDoc.allDone && rareFourthLeaf ? (
        <div className="rounded-2xl bg-[#E8C872]/22 border border-[#B88C28]/40 px-4 py-3 text-xs sm:text-sm text-[#2E3A40] flex items-center gap-2.5">
          <Sparkles className="w-4 h-4 text-[#B88C28] shrink-0" />
          <span>
            Api unggun menyala {streakCount} hari berturut-turut — daun semanggi
            ke-4 yang langka ikut bermekaran hari ini!
          </span>
        </div>
      ) : null}

      {/* Daftar 3 Langkah bertema Jalan Setapak */}
      {loadingPlan ? (
        <div className="py-8 flex items-center justify-center gap-2 text-sm text-[#5A6A72]">
          <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
          <span>Menyiapkan jalur Langkah Hari Ini...</span>
        </div>
      ) : planError || !plan ? (
        <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#5A6A72]">
            {planError || 'Jalur langkah harian belum dapat dimuat.'}
          </p>
          <button
            type="button"
            onClick={() => void loadPlanAndStatus(true)}
            className="min-h-[40px] px-4 rounded-xl bg-[#43684B] text-[#FBF7EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Coba Lagi</span>
          </button>
        </div>
      ) : (
        <div className="relative">
          {/* Garis jalur setapak putus-putus penghubung antar batu langkah (desktop) */}
          <div
            aria-hidden="true"
            className="hidden md:block absolute top-11 left-12 right-12 border-t-2 border-dashed border-[#43684B]/25 pointer-events-none"
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 relative z-10">
            {/* LANGKAH 1: KANJI */}
            <TrailStepCard
              stepNumber={1}
              icon={Sparkles}
              title="Latihan Kanji"
              subtitle={
                plan.kanji
                  ? `${plan.kanji.totalQuestions} soal ${KANJI_MODE_LABEL[plan.kanji.mode] ?? ''} · STEP ${plan.kanji.stepId}${
                      plan.kanji.dueCount > 0
                        ? ` (${plan.kanji.dueCount} SRS jatuh tempo)`
                        : ''
                    }`
                  : 'Konten kanji belum tersedia'
              }
              taskEntry={kanjiTask}
              requirementLabel="Selesaikan 10 soal sesi"
              actionLabel={kanjiTask?.done ? 'Ulangi Latihan' : 'Mulai Langkah'}
              disabled={!plan.kanji}
              onAction={handleLaunchKanji}
            />

            {/* LANGKAH 2: KAIWA */}
            <TrailStepCard
              stepNumber={2}
              icon={MessageCircle}
              title="Pertemuan di Jalan"
              subtitle={
                plan.kaiwa
                  ? `${plan.kaiwa.scene.title_id} · STEP ${plan.kaiwa.stepId}`
                  : 'Adegan percakapan belum tersedia'
              }
              taskEntry={kaiwaTask}
              requirementLabel={`Minimal ${KAIWA_DAILY_MIN_STARS} bintang`}
              actionLabel={
                kaiwaTask?.done ? 'Ulangi Percakapan' : 'Mulai Langkah'
              }
              disabled={!plan.kaiwa}
              onAction={handleLaunchKaiwa}
            />

            {/* LANGKAH 3: DOKKAI */}
            <TrailStepCard
              stepNumber={3}
              icon={BookOpenText}
              title="Naskah Kuno (Mini)"
              subtitle={
                plan.dokkai
                  ? `${plan.dokkai.caseData.title_id} · STEP ${plan.dokkai.stepId}`
                  : 'Kasus mini belum tersedia'
              }
              taskEntry={dokkaiTask}
              requirementLabel={`Minimal ${plan.dokkai?.minStars ?? 1} bintang`}
              actionLabel={
                dokkaiTask?.done ? 'Ulangi Kasus' : 'Mulai Langkah'
              }
              disabled={!plan.dokkai}
              onAction={handleLaunchDokkai}
            />
          </div>
        </div>
      )}

      {/* Ringkasan rumus hadiah harian yang transparan */}
      <p className="text-xs text-[#5A6A72] leading-relaxed">
        Hadiah tuntas ketiga langkah hari ini: 60 XP (3 langkah) + 30 XP bonus
        harian + 5 XP × streak (maks 35 XP, total maksimal 125 XP/hari). Langkah
        yang sudah selesai tidak memberi XP tambahan jika diulang.
      </p>

      {/* Kontrol Simulasi Tanggal Khusus DEV */}
      {import.meta.env.DEV ? (
        <div className="rounded-2xl border border-dashed border-[#43684B]/35 bg-[#F6EFE0]/80 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[#2E3A40] space-y-0.5">
            <p className="font-semibold">
              Simulasi Tanggal Uji (DEV) · Offset:{' '}
              <span className="tabular-nums">
                {devOffset >= 0 ? `+${devOffset}` : devOffset} hari
              </span>
            </p>
            <p className="text-[#5A6A72] tabular-nums">
              dayKey: {dayKeyStr} · weekKey: {weekKeyStr}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleShiftDevDays(-1)}
              className="min-h-[36px] px-3 rounded-xl bg-[#FBF7EE] border border-[#2E3A40]/18 text-xs font-medium text-[#2E3A40] cursor-pointer"
            >
              -1 Hari
            </button>
            <button
              type="button"
              onClick={() => handleShiftDevDays(1)}
              className="min-h-[36px] px-3 rounded-xl bg-[#43684B] text-[#FBF7EE] text-xs font-medium cursor-pointer"
            >
              +1 Hari (Streak)
            </button>
            <button
              type="button"
              onClick={() => handleShiftDevDays(7)}
              className="min-h-[36px] px-3 rounded-xl bg-[#B88C28] text-[#FBF7EE] text-xs font-medium cursor-pointer"
            >
              +7 Hari (Pekan Baru)
            </button>
            {devOffset !== 0 ? (
              <button
                type="button"
                onClick={() => handleShiftDevDays('reset')}
                className="min-h-[36px] px-3 rounded-xl border border-[#2E3A40]/18 text-xs font-medium text-[#5A6A72] inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </section>
  );
}

interface TrailStepCardProps {
  stepNumber: 1 | 2 | 3;
  icon: typeof Sparkles;
  title: string;
  subtitle: string;
  taskEntry?: { done: boolean; score: number };
  requirementLabel: string;
  actionLabel: string;
  disabled: boolean;
  onAction: () => void;
}

function TrailStepCard({
  stepNumber,
  icon: Icon,
  title,
  subtitle,
  taskEntry,
  requirementLabel,
  actionLabel,
  disabled,
  onAction,
}: TrailStepCardProps) {
  const isDone = taskEntry?.done === true;

  return (
    <div
      className={`rounded-2xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
        isDone
          ? 'bg-[#8FB996]/14 border-[#43684B]/40'
          : 'bg-[#F6EFE0]/85 border-[#2E3A40]/12'
      }`}
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center tabular-nums border ${
                isDone
                  ? 'bg-[#43684B] text-[#FBF7EE] border-[#43684B]'
                  : 'bg-[#FBF7EE] text-[#2E3A40] border-[#2E3A40]/20'
              }`}
            >
              {isDone ? <CheckCircle2 className="w-4 h-4" /> : stepNumber}
            </span>
            <span className="text-xs font-semibold text-[#43684B]">
              Langkah {stepNumber}
            </span>
          </div>

          <Icon
            className={`w-4 h-4 shrink-0 ${
              isDone ? 'text-[#43684B]' : 'text-[#5A6A72]'
            }`}
          />
        </div>

        <div className="space-y-1">
          <h3 className="text-base font-semibold text-[#2E3A40]">{title}</h3>
          <p className="text-xs text-[#2E3A40]/80 leading-relaxed">
            {subtitle}
          </p>
        </div>
      </div>

      <div className="space-y-2.5 pt-2 border-t border-[#2E3A40]/10">
        <div className="flex items-center justify-between text-xs tabular-nums">
          <span
            className={`font-semibold ${
              isDone ? 'text-[#43684B]' : 'text-[#5A6A72]'
            }`}
          >
            {isDone ? 'Selesai' : 'Belum selesai'}
          </span>
          <span className="text-[#5A6A72]">
            {taskEntry ? `Skor ${taskEntry.score}` : requirementLabel}
          </span>
        </div>

        <button
          type="button"
          disabled={disabled}
          onClick={onAction}
          className={`w-full min-h-[42px] px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
            isDone
              ? 'bg-[#FBF7EE] border border-[#43684B]/35 text-[#43684B] hover:bg-[#8FB996]/15'
              : 'bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE]'
          }`}
        >
          <span>{actionLabel}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

/**
 * Helper pembantu bagi CampfireHomePage untuk memproses penyelesaian langkah harian +
 * writeBatch otomatis saat ketiga langkah tuntas.
 */
export async function processDailyStepFinish(params: {
  dayKeyStr: string;
  weekKeyStr: string;
  taskId: DailyTaskId;
  passed: boolean;
  score: number;
  currentDoc: UserDailyDoc;
  userProfile: UserProfile;
}): Promise<{
  nextDoc: UserDailyDoc;
  batchResult: Awaited<ReturnType<typeof completeAllDailyStepsBatch>> | null;
  batchErrorMessage: string | null;
}> {
  const {
    dayKeyStr,
    weekKeyStr,
    taskId,
    passed,
    score,
    currentDoc,
    userProfile,
  } = params;

  const updatedDoc = await recordDailyTaskCompletion({
    dayKeyStr,
    taskId,
    done: passed,
    score,
    currentDoc,
  });

  if (isAllDailyTasksDone(updatedDoc) && !updatedDoc.allDone) {
    try {
      const batchResult = await completeAllDailyStepsBatch({
        dayKeyStr,
        weekKeyStr,
        userProfile,
        dailyDoc: updatedDoc,
      });
      return {
        nextDoc: batchResult.updatedDaily,
        batchResult,
        batchErrorMessage: null,
      };
    } catch (err) {
      console.error('Batch Langkah Hari Ini gagal:', err);
      return {
        nextDoc: updatedDoc,
        batchResult: null,
        batchErrorMessage:
          'Penyelesaian ketiga langkah belum tersimpan (periksa koneksi internetmu). Tekan "Coba Lagi" untuk menyimpan tanpa mengulang permainan.',
      };
    }
  }

  return {
    nextDoc: updatedDoc,
    batchResult: null,
    batchErrorMessage: null,
  };
}
