import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  BookOpenText,
  Flame,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  type ActiveDailyLaunch,
  DailyStepsSection,
  processDailyStepFinish,
} from '../components/DailyStepsSection';
import { DokkaiCasePlayer } from '../components/DokkaiCasePlayer';
import { JapaneseText } from '../components/JapaneseText';
import { JourneyMap } from '../components/JourneyMap';
import { KaiwaScenePlayer } from '../components/KaiwaScenePlayer';
import { KanjiPracticeSession } from '../components/KanjiPracticeSession';
import { LanternSvg } from '../components/LanternSvg';
import {
  RegionPanoramaSvg,
  getTimeOfDayByDeviceClock,
  getTimeOfDayLabel,
} from '../components/RegionPanoramaSvg';
import { TravelerAvatarSvg } from '../components/TravelerAvatarSvg';
import { Yura } from '../components/Yura';
import { useAuth } from '../context/AuthContext';
import {
  CURRICULUM_STEPS,
  formatMaterialLabel,
  getRegionById,
  getStepCurriculum,
} from '../data/curriculum';
import {
  KAIWA_DAILY_MIN_STARS,
  completeAllDailyStepsBatch,
  createEmptyUserDailyDoc,
  isAllDailyTasksDone,
} from '../lib/dailyService';
import { dayKey, formatJakartaDateLabel, weekKey } from '../lib/date';
import {
  clampStep,
  getRankStageIndex,
  getTravelerRank,
  getUnlockedMax,
  getXpProgressInLevel,
} from '../lib/progression';
import { markPrologueSeen } from '../lib/userService';
import { loadStoryContent } from '../services/storyService';
import type {
  DailyTaskId,
  GameId,
  RegionId,
  StoryContent,
  UserDailyDoc,
} from '../types/app';

const GAME_CARDS: {
  id: GameId;
  title: string;
  subtitle: string;
  description: string;
  icon: typeof Sparkles;
}[] = [
  {
    id: 'kotoba',
    title: 'Kotoba no Tabi',
    subtitle: 'Mengumpulkan Kata · Menenangkan Bayangan · Adu Kata',
    description:
      'Kumpulkan kosakata dan kanji yang memudar lewat latihan tenang dan duel kata.',
    icon: Sparkles,
  },
  {
    id: 'kaiwa',
    title: 'Pertemuan di Jalan',
    subtitle: 'Percakapan persinggahan',
    description:
      'Sapa penduduk di sepanjang jalur dan pilih ungkapan yang hangat.',
    icon: MessageCircle,
  },
  {
    id: 'dokkai',
    title: 'Naskah Kuno',
    subtitle: 'Membaca catatan lama',
    description:
      'Susun kembali makna surat dan catatan harian yang nyaris terhapus waktu.',
    icon: BookOpenText,
  },
];

function getSeenRegionsKey(uid: string): string {
  return `yura_seen_regions_${uid}`;
}

function getSeenPrologueKey(uid: string): string {
  return `yura_seen_prologue_${uid}`;
}

function readSeenRegions(uid: string): RegionId[] {
  try {
    const raw = localStorage.getItem(getSeenRegionsKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RegionId[]) : [];
  } catch {
    return [];
  }
}

function getLastRankKey(uid: string): string {
  return `yura_last_rank_${uid}`;
}

export function CampfireHomePage() {
  const {
    firebaseUser,
    userProfile,
    classConfig,
    announcementConfig,
    earnedBadgeIds,
    contentMeta,
    contentMetaLoading,
    contentMetaError,
    refreshContentMeta,
  } = useAuth();
  const navigate = useNavigate();
  const [story, setStory] = useState<StoryContent | null>(null);
  const [storyError, setStoryError] = useState<string | null>(null);
  const [showPrologueModal, setShowPrologueModal] = useState(false);
  const [showRegionIntro, setShowRegionIntro] = useState(false);
  const [dismissedAnnouncementKey, setDismissedAnnouncementKey] = useState<
    string | null
  >(null);
  const [justRankedUp, setJustRankedUp] = useState(false);

  const classStep = clampStep(classConfig.currentStep, 2);
  const unlockedMax = getUnlockedMax(userProfile, classStep, earnedBadgeIds);
  const defaultStep = Math.min(unlockedMax, classStep);
  const [selectedStep, setSelectedStep] = useState<number>(defaultStep);

  const [dayTick, setDayTick] = useState(0);
  const currentDayKey = useMemo(() => {
    void dayTick;
    return dayKey();
  }, [dayTick]);
  const currentWeekKey = useMemo(() => {
    void dayTick;
    return weekKey();
  }, [dayTick]);

  const [dailyDoc, setDailyDoc] = useState<UserDailyDoc>(() =>
    createEmptyUserDailyDoc(currentDayKey),
  );
  const [activeDailyLaunch, setActiveDailyLaunch] =
    useState<ActiveDailyLaunch | null>(null);
  const [savingBatch, setSavingBatch] = useState(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [stepFeedback, setStepFeedback] = useState<string | null>(null);

  const timeOfDay = useMemo(() => getTimeOfDayByDeviceClock(), []);
  const timeLabel = getTimeOfDayLabel(timeOfDay);

  const handleDailyTaskFinish = useCallback(
    async (taskId: DailyTaskId, result: { stars: number; score: number }) => {
      if (!userProfile) return;
      const passed =
        taskId === 'kanji'
          ? true
          : taskId === 'kaiwa'
            ? result.stars >= KAIWA_DAILY_MIN_STARS
            : result.stars >= 1;

      const wasDoneBefore = dailyDoc.tasks[taskId]?.done === true;

      setBatchError(null);
      try {
        if (isAllDailyTasksDone(dailyDoc) && dailyDoc.allDone) {
          setStepFeedback(
            'Ketiga Langkah Hari Ini sudah tuntas sebelumnya; latihan ulang tidak menambah XP harian.',
          );
          return;
        }

        if (wasDoneBefore) {
          setStepFeedback(
            'Langkah ini sudah tercatat selesai hari ini; mengulang langkah tidak menambah XP lagi.',
          );
          return;
        }

        if (taskId === 'kaiwa' && !passed) {
          setStepFeedback(
            `Kamu meraih ${result.stars} bintang. Capai minimal ${KAIWA_DAILY_MIN_STARS} bintang untuk menuntaskan Langkah Pertemuan di Jalan hari ini!`,
          );
        }

        // Cek apakah langkah ini melengkapi ketiga tugas -> tampilkan status penyimpanan
        const prospectiveAllDone =
          passed &&
          (taskId === 'kanji' || Boolean(dailyDoc.tasks.kanji?.done)) &&
          (taskId === 'kaiwa' || Boolean(dailyDoc.tasks.kaiwa?.done)) &&
          (taskId === 'dokkai' || Boolean(dailyDoc.tasks.dokkai?.done));

        if (prospectiveAllDone && !dailyDoc.allDone) {
          setSavingBatch(true);
        }

        const outcome = await processDailyStepFinish({
          dayKeyStr: currentDayKey,
          weekKeyStr: currentWeekKey,
          taskId,
          passed,
          score: result.score,
          currentDoc: dailyDoc,
          userProfile,
        });

        setDailyDoc(outcome.nextDoc);

        if (outcome.batchErrorMessage) {
          setBatchError(outcome.batchErrorMessage);
        } else if (outcome.batchResult) {
          const { xpEarned, streak, grantedRareLeaf } = outcome.batchResult;
          setStepFeedback(
            grantedRareLeaf
              ? `Ketiga Langkah Hari Ini tuntas! +${xpEarned} XP masuk ke Daftar Pengelana, dan daun semanggi ke-4 langka bermekaran (streak ${streak} hari)!`
              : `Ketiga Langkah Hari Ini tuntas! +${xpEarned} XP masuk ke Daftar Pengelana (streak ${streak} hari).`,
          );
        } else if (passed) {
          setStepFeedback(
            'Satu daun semanggi terisi! Selesaikan langkah tersisa untuk menyalakan Api Unggun hari ini.',
          );
        }
      } catch (err) {
        console.error('Gagal mencatat penyelesaian Langkah Hari Ini:', err);
        setBatchError(
          'Catatan langkah harian belum tersimpan karena gangguan koneksi. Coba lagi saat terhubung.',
        );
      } finally {
        setSavingBatch(false);
      }
    },
    [currentDayKey, currentWeekKey, dailyDoc, userProfile],
  );

  const handleRetryBatch = useCallback(async () => {
    if (!userProfile || !isAllDailyTasksDone(dailyDoc) || dailyDoc.allDone) {
      return;
    }
    setSavingBatch(true);
    setBatchError(null);
    try {
      const res = await completeAllDailyStepsBatch({
        dayKeyStr: currentDayKey,
        weekKeyStr: currentWeekKey,
        userProfile,
        dailyDoc,
      });
      setDailyDoc(res.updatedDaily);
      setStepFeedback(
        res.grantedRareLeaf
          ? `Ketiga Langkah Hari Ini tuntas! +${res.xpEarned} XP masuk ke Daftar Pengelana, dan daun semanggi ke-4 langka bermekaran (streak ${res.streak} hari)!`
          : `Ketiga Langkah Hari Ini tuntas! +${res.xpEarned} XP masuk ke Daftar Pengelana (streak ${res.streak} hari).`,
      );
    } catch (err) {
      console.error('Ulangi batch Langkah Hari Ini gagal:', err);
      setBatchError(
        'Masih belum dapat tersimpan ke server. Pastikan koneksi internet aktif lalu tekan "Coba Lagi".',
      );
    } finally {
      setSavingBatch(false);
    }
  }, [currentDayKey, currentWeekKey, dailyDoc, userProfile]);

  useEffect(() => {
    setSelectedStep((prev) =>
      prev >= 2 && prev <= unlockedMax ? prev : defaultStep,
    );
  }, [unlockedMax, defaultStep]);

  useEffect(() => {
    let active = true;
    loadStoryContent()
      .then((data) => {
        if (active) setStory(data);
      })
      .catch((err) => {
        if (active) {
          setStoryError(
            err instanceof Error
              ? err.message
              : 'Halaman cerita belum dapat dibuka saat ini.',
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Tampilkan prolog sekali saat pertama kali masuk Api Unggun
  useEffect(() => {
    if (!firebaseUser || !userProfile) return;
    const localSeen =
      localStorage.getItem(getSeenPrologueKey(firebaseUser.uid)) === '1';
    if (!userProfile.seenPrologue && !localSeen) {
      setShowPrologueModal(true);
    }
  }, [firebaseUser, userProfile]);

  const activeStepData =
    getStepCurriculum(selectedStep) ?? getStepCurriculum(2)!;
  const activeRegionMeta = getRegionById(activeStepData.regionId);
  const activeRegionStory = story?.regions.find(
    (r) => r.id === activeStepData.regionId,
  );
  const activeStopStory = story?.stops.find(
    (s) => s.stepId === activeStepData.step,
  );

  // Tampilkan narasi pembuka wilayah saat pertama kali memasuki wilayah terpilih
  useEffect(() => {
    if (!firebaseUser || !story || showPrologueModal) return;
    const regionId = activeStepData.regionId;
    const seen = readSeenRegions(firebaseUser.uid);
    if (!seen.includes(regionId)) {
      setShowRegionIntro(true);
      const nextSeen = [...seen, regionId];
      try {
        localStorage.setItem(
          getSeenRegionsKey(firebaseUser.uid),
          JSON.stringify(nextSeen),
        );
      } catch {
        // Abaikan jika penyimpanan lokal penuh
      }
    }
  }, [firebaseUser, story, activeStepData.regionId, showPrologueModal]);

  const currentRankStage = getRankStageIndex(userProfile?.level ?? 1);

  // Deteksi kenaikan Pangkat Pengelana untuk memicu animasi kilau pertumbuhan Yura
  useEffect(() => {
    if (!firebaseUser || !userProfile) return;
    const key = getLastRankKey(firebaseUser.uid);
    let timerId: number | undefined;
    try {
      const storedRaw = localStorage.getItem(key);
      if (storedRaw === null) {
        localStorage.setItem(key, String(currentRankStage));
      } else {
        const prevRank = Number(storedRaw);
        if (Number.isFinite(prevRank) && currentRankStage > prevRank) {
          localStorage.setItem(key, String(currentRankStage));
          setJustRankedUp(true);
          timerId = window.setTimeout(() => {
            setJustRankedUp(false);
          }, 4800);
        } else if (!Number.isFinite(prevRank) || currentRankStage < prevRank) {
          localStorage.setItem(key, String(currentRankStage));
        }
      }
    } catch {
      // Abaikan jika penyimpanan lokal dibatasi
    }
    return () => {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, [firebaseUser, userProfile, currentRankStage]);

  if (!userProfile) return null;

  const handleClosePrologue = () => {
    setShowPrologueModal(false);
    if (firebaseUser) {
      try {
        localStorage.setItem(getSeenPrologueKey(firebaseUser.uid), '1');
      } catch {
        // Abaikan jika penyimpanan lokal dibatasi
      }
    }
    if (!userProfile.seenPrologue) {
      void markPrologueSeen().catch((err) => {
        console.error('Gagal menyimpan penanda seenPrologue:', err);
      });
    }
  };

  const handleSelectStep = (step: number) => {
    setSelectedStep(step);
    const nextStepMeta = getStepCurriculum(step);
    if (nextStepMeta && firebaseUser) {
      const seen = readSeenRegions(firebaseUser.uid);
      if (!seen.includes(nextStepMeta.regionId)) {
        setShowRegionIntro(true);
      }
    }
  };

  const travelerName = userProfile.username || 'Pengelana';
  const rank = getTravelerRank(userProfile.level);
  const xpProgress = getXpProgressInLevel(userProfile.xp);
  const todayLabel = useMemo(() => {
    void dayTick;
    return formatJakartaDateLabel();
  }, [dayTick]);

  if (activeDailyLaunch) {
    return (
      <div className="space-y-4">
        <div className="paper-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="text-xs sm:text-sm text-[#2E3A40]">
            <span className="font-semibold text-[#43684B]">
              Langkah Hari Ini
            </span>{' '}
            · STEP {classStep} (Lentera Kelas)
          </div>
          <button
            type="button"
            onClick={() => setActiveDailyLaunch(null)}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#2E3A40]/15 bg-[#F6EFE0] hover:border-[#43684B]/50 text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Api Unggun</span>
          </button>
        </div>

        {activeDailyLaunch.type === 'kanji' ? (
          <KanjiPracticeSession
            session={activeDailyLaunch.config}
            onFinish={(res) => void handleDailyTaskFinish('kanji', res)}
            onExit={() => setActiveDailyLaunch(null)}
          />
        ) : activeDailyLaunch.type === 'kaiwa' ? (
          <KaiwaScenePlayer
            session={{
              ...activeDailyLaunch.config,
              onFinish: (res) => void handleDailyTaskFinish('kaiwa', res),
            }}
            onExit={() => setActiveDailyLaunch(null)}
          />
        ) : (
          <DokkaiCasePlayer
            session={{
              ...activeDailyLaunch.config,
              onFinish: (res) => void handleDailyTaskFinish('dokkai', res),
            }}
            onExit={() => setActiveDailyLaunch(null)}
          />
        )}
      </div>
    );
  }

  const announcementKey = announcementConfig
    ? `${announcementConfig.updatedAt?.getTime() ?? 0}:${announcementConfig.text}`
    : '';
  const showAnnouncementBanner = Boolean(
    announcementConfig &&
      announcementConfig.active &&
      announcementConfig.text.trim().length > 0 &&
      (!announcementConfig.until ||
        announcementConfig.until.getTime() > Date.now()) &&
      dismissedAnnouncementKey !== announcementKey,
  );

  return (
    <div className="space-y-8">
      {/* Banner pengumuman dari config/announcement */}
      {showAnnouncementBanner && announcementConfig && (
        <aside
          aria-label="Pengumuman kelas"
          className="paper-card rounded-2xl px-4 py-3.5 sm:px-5 border-[#B88C28]/35 bg-[#E8C872]/22 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#B88C28]/18 text-[#8A6512] flex items-center justify-center shrink-0 mt-0.5">
              <Megaphone className="w-4 h-4" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="text-xs font-semibold text-[#8A6512]">
                Catatan Pengajar
              </p>
              <p className="text-sm text-[#2E3A40] leading-relaxed whitespace-pre-line">
                {announcementConfig.text}
              </p>
              {announcementConfig.until && (
                <p className="text-[11px] text-[#5A6A72] tabular-nums">
                  Berlaku hingga{' '}
                  {new Intl.DateTimeFormat('id-ID', {
                    timeZone: 'Asia/Jakarta',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  }).format(announcementConfig.until)}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setDismissedAnnouncementKey(announcementKey)}
            aria-label="Tutup pengumuman"
            className="min-w-[36px] min-h-[36px] rounded-xl text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/8 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </aside>
      )}

      {/* Overlay Prolog Buku Perjalanan (tampil otomatis sekali saja saat kunjungan pertama) */}
      {showPrologueModal && story && (
        <div
          className="fixed inset-0 z-50 bg-[#2E3A40]/55 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="prologue-title"
        >
          <div className="paper-card rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-5 shadow-xl">
            <div className="flex items-center gap-4">
              <div className="w-18 h-18 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 flex items-center justify-center shrink-0">
                <Yura mood="tenang" className="w-16 h-16" />
              </div>
              <div>
                <p className="text-xs font-medium text-[#43684B]">
                  Halaman Pembuka · {story.title}
                </p>
                <h2
                  id="prologue-title"
                  className="text-xl sm:text-2xl font-semibold text-[#2E3A40]"
                >
                  Sebelum Cahaya Kata Memudar
                </h2>
              </div>
            </div>

            <div className="space-y-2.5 text-sm sm:text-[15px] text-[#2E3A40]/88 leading-relaxed">
              {story.prologue.map((line, index) => (
                <p key={index}>{line}</p>
              ))}
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={handleClosePrologue}
                className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Buka Halaman Pertama
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 1. Panorama Wilayah & Sapaan Yura */}
      <section className="paper-card rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 relative min-h-[220px] sm:min-h-[260px]">
          <RegionPanoramaSvg
            regionId={activeStepData.regionId}
            timeOfDay={timeOfDay}
            className="w-full h-full"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#2E3A40]/80 via-[#2E3A40]/20 to-transparent"
            aria-hidden="true"
          />
          <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-7 text-[#FBF7EE]">
            <p className="text-xs text-[#F6EFE0]/90">
              {activeRegionMeta.name} · {timeLabel} · {todayLabel} WIB
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold mt-1">
              Selamat datang di api unggun, {travelerName}
            </h1>
          </div>
        </div>

        <div className="lg:col-span-5 p-5 sm:p-7 flex flex-col justify-between gap-5">
          <div className="flex items-start gap-3.5">
            <div className="w-18 h-18 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 flex items-center justify-center shrink-0">
              <Yura
                mood={
                  storyError
                    ? 'sedih'
                    : justRankedUp
                      ? 'senang'
                      : activeRegionStory?.mood ?? 'tenang'
                }
                rankStage={currentRankStage}
                justRankedUp={justRankedUp}
                className="w-17 h-17"
              />
            </div>
            <div className="space-y-1.5 min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#43684B] tabular-nums">
                  Yura · {rank.title} (Wujud {currentRankStage}/5)
                </p>
                {story && (
                  <button
                    type="button"
                    onClick={() => setShowPrologueModal(true)}
                    className="text-[11px] font-medium text-[#5A6A72] hover:text-[#2E3A40] underline cursor-pointer whitespace-nowrap"
                  >
                    Baca prolog
                  </button>
                )}
              </div>
              {justRankedUp && (
                <p
                  role="status"
                  className="text-xs font-semibold text-[#8A6512] bg-[#E8C872]/25 border border-[#B88C28]/35 rounded-xl px-2.5 py-1.5"
                >
                  Pangkatmu naik ke {rank.title}! Wujud Yura ikut bertumbuh menemani langkahmu.
                </p>
              )}
              <p className="text-sm text-[#2E3A40]/88 leading-relaxed">
                {activeStopStory?.yuraId ||
                  story?.yuraGreeting ||
                  'Satu kata yang kau ingat hari ini sudah cukup menghangatkan malam.'}
              </p>
            </div>
          </div>

          {activeStopStory?.yuraJa ? (
            <div className="pt-4 border-t border-[#2E3A40]/10">
              <JapaneseText
                tokens={activeStopStory.yuraJa.tokens}
                romaji={activeStopStory.yuraJa.romaji}
                meaningId={activeStopStory.yuraJa.meaningId}
                showFurigana={userProfile.settings.furigana}
                showRomaji={userProfile.settings.romaji}
                soundEnabled={userProfile.settings.sound}
              />
            </div>
          ) : story?.samplePhrases?.[0] ? (
            <div className="pt-4 border-t border-[#2E3A40]/10">
              <JapaneseText
                tokens={story.samplePhrases[0].tokens}
                romaji={story.samplePhrases[0].romaji}
                meaningId={story.samplePhrases[0].meaningId}
                showFurigana={userProfile.settings.furigana}
                showRomaji={userProfile.settings.romaji}
                soundEnabled={userProfile.settings.sound}
              />
            </div>
          ) : null}

          {storyError && (
            <p className="text-xs text-[#B45D5D]" role="status">
              {storyError}
            </p>
          )}
        </div>
      </section>

      {/* 2. Ringkasan Pangkat Pengelana, XP, & Api Unggun Menyala */}
      <section className="paper-card rounded-3xl p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
        <div className="md:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <TravelerAvatarSvg
                avatarId={userProfile.avatarId}
                className="w-12 h-12 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs text-[#5A6A72]">
                  Pangkat Pengelana · Level{' '}
                  <span className="tabular-nums">{userProfile.level}</span>
                </p>
                <h2 className="text-xl sm:text-2xl font-semibold text-[#2E3A40] truncate">
                  {rank.title}
                </h2>
              </div>
            </div>
            <span className="text-sm font-semibold text-[#2E3A40] tabular-nums shrink-0">
              {userProfile.xp} XP
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="h-2.5 rounded-full bg-[#2E3A40]/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#43684B] transition-all duration-300"
                style={{ width: `${xpProgress.percent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-xs text-[#5A6A72] tabular-nums">
              <span>{rank.description}</span>
              <span className="shrink-0 ml-2">
                {xpProgress.currentInLevel} / {xpProgress.neededInLevel} XP
              </span>
            </div>
          </div>
        </div>

        <div className="md:col-span-5 md:border-l md:border-[#2E3A40]/10 md:pl-6 flex items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs text-[#5A6A72]">Api Unggun Menyala</p>
            <div className="flex items-center gap-2">
              <Flame className="w-5 h-5 text-[#B88C28] animate-campfire shrink-0" />
              <span className="text-xl font-semibold text-[#2E3A40] tabular-nums">
                {userProfile.streak?.count ?? 0} hari
              </span>
            </div>
          </div>

          <div className="text-right space-y-1">
            <p className="text-xs text-[#5A6A72]">Lentera Kelas</p>
            <p className="text-sm font-semibold text-[#2E3A40] tabular-nums inline-flex items-center justify-end gap-1.5">
              <LanternSvg className="w-4 h-4 shrink-0" />
              <span>STEP {classStep}</span>
            </p>
          </div>
        </div>
      </section>

      {/* 2B. Langkah Hari Ini (3 langkah deterministik lintas STEP kelas) */}
      <DailyStepsSection
        classStep={classStep}
        dayKeyStr={currentDayKey}
        weekKeyStr={currentWeekKey}
        userProfile={userProfile}
        onStartGame={(launch) => {
          setStepFeedback(null);
          setActiveDailyLaunch(launch);
        }}
        dailyDoc={dailyDoc}
        onDailyDocChange={setDailyDoc}
        savingBatch={savingBatch}
        batchError={batchError}
        onRetryBatch={() => void handleRetryBatch()}
        stepFeedback={stepFeedback}
        onDevDateShift={() => {
          setStepFeedback(null);
          setBatchError(null);
          setDayTick((t) => t + 1);
        }}
      />

      {/* 3. Peta Perjalanan Horizontal (14 Persinggahan STEP 2-15 dalam 6 Wilayah) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-semibold text-[#2E3A40]">
              Peta Perjalanan
            </h2>
            <p className="text-sm text-[#5A6A72] tabular-nums">
              STEP terbuka: 2 sampai {unlockedMax} · Ketuk persinggahan terbuka
              untuk memilih jalurmu.
            </p>
          </div>

          {activeRegionStory && (
            <button
              type="button"
              onClick={() => setShowRegionIntro((prev) => !prev)}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] hover:border-[#43684B]/50 text-xs font-medium text-[#2E3A40] inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#43684B]" />
              <span>
                {showRegionIntro
                  ? 'Tutup kisah wilayah'
                  : `Kisah ${activeRegionMeta.name}`}
              </span>
            </button>
          )}
        </div>

        {/* Narasi pembuka wilayah (muncul otomatis saat pertama masuk wilayah) */}
        {showRegionIntro && activeRegionStory && (
          <div className="paper-card rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row items-start gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 flex items-center justify-center shrink-0">
              <Yura mood={activeRegionStory.mood} className="w-15 h-15" />
            </div>
            <div className="flex-1 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#43684B]">
                  Kisah Pembuka · {activeRegionStory.name}
                </p>
                <button
                  type="button"
                  onClick={() => setShowRegionIntro(false)}
                  className="text-xs text-[#5A6A72] hover:text-[#2E3A40] underline cursor-pointer"
                >
                  Sembunyikan
                </button>
              </div>
              <p className="text-xs text-[#5A6A72] leading-relaxed">
                {activeRegionStory.description}
              </p>
              <div className="pt-1 space-y-1 text-sm text-[#2E3A40] leading-relaxed">
                {activeRegionStory.openingLines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            </div>
          </div>
        )}

        <JourneyMap
          selectedStep={selectedStep}
          unlockedMax={unlockedMax}
          classStep={classStep}
          timeOfDay={timeOfDay}
          stopsStory={story?.stops}
          onSelectStep={handleSelectStep}
        />

        {/* Catatan suasana persinggahan terpilih */}
        <div className="paper-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#43684B] tabular-nums">
              {activeRegionMeta.name} · STEP {activeStepData.step} ·{' '}
              {activeStepData.materials
                .map((m) => formatMaterialLabel(m.book, m.lesson))
                .join(' · ')}
            </p>
            <h3 className="text-base sm:text-lg font-semibold text-[#2E3A40]">
              {activeStopStory?.name || activeStepData.title} —{' '}
              <span className="font-normal text-[#5A6A72] text-sm">
                {activeStepData.title}
              </span>
            </h3>
            <p className="text-xs sm:text-sm text-[#5A6A72]">
              {activeStopStory?.atmosphere || activeStepData.subtitle}
            </p>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#5A6A72] shrink-0">
            <span className="whitespace-nowrap">Loncat STEP:</span>
            <select
              value={selectedStep}
              onChange={(e) => handleSelectStep(Number(e.target.value))}
              className="min-h-[44px] px-3 rounded-xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-sm font-medium text-[#2E3A40] tabular-nums cursor-pointer"
            >
              {CURRICULUM_STEPS.filter((s) => s.step <= unlockedMax).map(
                (item) => {
                  const isStepReady = contentMeta
                    ? contentMeta.stepsAvailable.includes(item.step)
                    : true;
                  return (
                    <option key={item.step} value={item.step}>
                      STEP {item.step} · {item.title}
                      {item.step === classStep ? ' (Kelas)' : ''}
                      {!isStepReady ? ' · Konten segera hadir' : ''}
                    </option>
                  );
                },
              )}
            </select>
          </label>
        </div>
      </section>

      {contentMetaError && !contentMeta && (
        <div
          role="alert"
          className="paper-card rounded-2xl p-4 sm:p-5 border-[#B45D5D]/35 bg-[#E9B7B7]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-sm text-[#2E3A40]">{contentMetaError}</p>
          <button
            type="button"
            disabled={contentMetaLoading}
            onClick={() => void refreshContentMeta()}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-60 text-[#FBF7EE] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${contentMetaLoading ? 'animate-spin' : ''}`}
            />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* 4. Tiga Kartu Game */}
      {(() => {
        const selectedStepContentReady = contentMeta
          ? contentMeta.stepsAvailable.includes(selectedStep)
          : !contentMetaError;

        return (
          <section className="space-y-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold text-[#2E3A40]">
                Lanjutkan Perjalanan di STEP {selectedStep}
              </h2>
              <p className="text-xs sm:text-sm text-[#5A6A72]">
                {selectedStepContentReady
                  ? 'Pilih cara bermain yang paling sesuai dengan langkahmu hari ini.'
                  : 'Konten segera hadir untuk STEP ini. Kamu dapat memilih STEP lain yang sudah tersedia atau tetap bermain Langkah Hari Ini.'}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {GAME_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    disabled={!selectedStepContentReady}
                    onClick={() =>
                      navigate(`/game/${card.id}?step=${selectedStep}`)
                    }
                    className={`paper-card rounded-3xl p-5 text-left flex flex-col justify-between gap-4 transition-colors ${
                      selectedStepContentReady
                        ? 'hover:border-[#43684B]/55 cursor-pointer'
                        : 'opacity-60 cursor-not-allowed'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="w-10 h-10 rounded-2xl bg-[#8FB996]/25 text-[#43684B] flex items-center justify-center">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold text-[#2E3A40]">
                          {card.title}
                        </h3>
                        <p className="text-xs text-[#5A6A72] mt-0.5">
                          {card.subtitle}
                        </p>
                      </div>
                      <p className="text-sm text-[#2E3A40]/80 leading-relaxed">
                        {card.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[#2E3A40]/10 flex items-center justify-between text-xs font-semibold text-[#43684B]">
                      <span>
                        {selectedStepContentReady
                          ? `Masuki STEP ${selectedStep}`
                          : 'Konten segera hadir'}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
