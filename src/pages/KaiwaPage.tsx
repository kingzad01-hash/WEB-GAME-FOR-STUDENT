import {
  ArrowLeft,
  ArrowRight,
  Lock,
  MessageCircle,
  RefreshCw,
  Star,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { BukuUngkapanPanel } from '../components/BukuUngkapanPanel';
import { KaiwaCharacterSvg } from '../components/KaiwaCharacterSvg';
import { KaiwaScenePlayer } from '../components/KaiwaScenePlayer';
import { Yura } from '../components/Yura';
import { useAuth } from '../context/AuthContext';
import {
  CURRICULUM_STEPS,
  formatMaterialLabel,
  getRegionById,
  getStepCurriculum,
} from '../data/curriculum';
import { loadContentMeta } from '../lib/contentService';
import {
  KaiwaContentUnavailableError,
  fetchKaiwaProgressMap,
  fetchUserHyogen,
  loadKaiwaStepScenes,
  startKaiwaScene,
} from '../lib/kaiwaService';
import { getUnlockedMax, resolveGameStepParam } from '../lib/progression';
import type {
  KaiwaScene,
  KaiwaSceneConfig,
  UserHyogenDoc,
} from '../types/app';

export function KaiwaPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { userProfile, classConfig, earnedBadgeIds, contentMeta } = useAuth();

  const [activeSceneConfig, setActiveSceneConfig] =
    useState<KaiwaSceneConfig | null>(null);
  const [scenes, setScenes] = useState<KaiwaScene[]>([]);
  const [progressMap, setProgressMap] = useState<
    Record<string, { stars: number; score: number }>
  >({});
  const [hyogenList, setHyogenList] = useState<UserHyogenDoc[]>([]);
  const [stepAvailable, setStepAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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

  const refreshOverview = useCallback(
    async (forceMetaRefresh = false) => {
      if (!resolvedStep) return;
      setLoading(true);
      setErrorMessage(null);

      try {
        if (forceMetaRefresh) {
          await loadContentMeta({ forceRefresh: true });
        }
        const [progMap, hyogen] = await Promise.all([
          fetchKaiwaProgressMap(),
          fetchUserHyogen(),
        ]);
        setProgressMap(progMap);
        setHyogenList(hyogen);

        try {
          const loadedScenes = await loadKaiwaStepScenes(resolvedStep);
          setScenes(loadedScenes);
          setStepAvailable(true);
        } catch (contentErr) {
          if (contentErr instanceof KaiwaContentUnavailableError) {
            setScenes([]);
            setStepAvailable(false);
          } else {
            throw contentErr;
          }
        }
      } catch (err) {
        console.error('Gagal memuat daftar adegan Pertemuan di Jalan:', err);
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Daftar percakapan belum dapat dimuat saat ini.',
        );
      } finally {
        setLoading(false);
      }
    },
    [resolvedStep],
  );

  useEffect(() => {
    void refreshOverview();
  }, [refreshOverview]);

  if (stepResolution.status === 'invalid') {
    return (
      <Navigate
        to={`/game/kaiwa?step=${stepResolution.fallbackStep}`}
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
                  Persinggahan Belum Terbuka · Pertemuan di Jalan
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

  const handleLaunchScene = (sceneId: string) => {
    const config = startKaiwaScene({
      sceneId,
      stepId: activeStep,
      onFinish: () => {
        void refreshOverview();
      },
    });
    setActiveSceneConfig(config);
  };

  if (activeSceneConfig) {
    return (
      <KaiwaScenePlayer
        session={activeSceneConfig}
        onExit={() => {
          setActiveSceneConfig(null);
          void refreshOverview();
        }}
        onProgressSaved={() => {
          void refreshOverview();
        }}
      />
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

      {/* Header Pertemuan di Jalan */}
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#8FB996]/25 text-[#43684B] flex items-center justify-center shrink-0">
              <MessageCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#43684B]">
                {region.name} · STEP {stepData.step}
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#2E3A40]">
                Pertemuan di Jalan
              </h1>
              <p className="text-sm text-[#5A6A72] leading-relaxed">
                Sapa penduduk desa dan sesama pengelana di persinggahan.
                Percakapan yang ramah akan menambah ungkapan baru ke Buku
                Perjalananmu.
              </p>
            </div>
          </div>

          <Yura
            mood="senang"
            className="w-16 h-16 shrink-0 self-end sm:self-start"
          />
        </div>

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
      </section>

      {errorMessage && (
        <div
          role="alert"
          className="paper-card rounded-2xl p-4 sm:p-5 border-[#B45D5D]/35 bg-[#E9B7B7]/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <p className="text-sm text-[#2E3A40]">{errorMessage}</p>
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshOverview(true)}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-60 text-[#FBF7EE] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {/* Daftar Adegan STEP */}
      {loading ? (
        <div className="paper-card rounded-3xl p-6 text-sm text-[#5A6A72]">
          Memuat adegan percakapan STEP {activeStep}...
        </div>
      ) : errorMessage && scenes.length === 0 ? null : !stepAvailable ||
        (contentMeta && !contentMeta.stepsAvailable.includes(activeStep)) ||
        scenes.length === 0 ? (
        <section className="paper-card rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-5">
          <Yura mood="penasaran" className="w-18 h-18 shrink-0" />
          <div className="space-y-1.5 text-center sm:text-left">
            <h2 className="text-lg font-semibold text-[#2E3A40]">
              Konten segera hadir
            </h2>
            <p className="text-sm text-[#5A6A72] leading-relaxed">
              Percakapan persinggahan untuk STEP {activeStep} belum tersedia.
              Silakan pilih STEP lain yang sudah terbit atau pelajari catatan
              Buku Ungkapan di bawah.
            </p>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 gap-4">
          {scenes.map((scene, index) => {
            const leadCharacter = scene.characters[0];
            const prog = progressMap[scene.sceneId];

            return (
              <article
                key={scene.sceneId}
                className="paper-card rounded-3xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[#43684B]/45 transition-colors"
              >
                <div className="flex items-start sm:items-center gap-4">
                  <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-1.5 shrink-0">
                    <KaiwaCharacterSvg
                      character={leadCharacter}
                      expression={prog && prog.stars >= 2 ? 'senang' : 'netral'}
                      className="w-18 h-18"
                    />
                  </div>

                  <div className="space-y-1 min-w-0">
                    <p className="text-xs font-medium text-[#43684B] tabular-nums">
                      Adegan {index + 1} · {leadCharacter?.name ?? 'Penduduk'} (
                      {leadCharacter?.role_id ?? 'Persinggahan'})
                    </p>
                    <h3 className="text-lg font-semibold text-[#2E3A40]">
                      {scene.title_id}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#5A6A72] leading-relaxed">
                      {scene.setting}
                    </p>
                    <p className="text-xs text-[#5A6A72] tabular-nums pt-0.5">
                      {scene.hyogenUnlocks.length} ungkapan Buku Ungkapan
                      {prog ? ` · Skor terbaik ${prog.score}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex sm:flex-col items-center sm:items-end justify-between gap-3 shrink-0">
                  <div
                    className="flex items-center gap-1"
                    aria-label={
                      prog ? `${prog.stars} bintang` : 'Belum dimainkan'
                    }
                  >
                    {[1, 2, 3].map((starIdx) => (
                      <Star
                        key={starIdx}
                        className={`w-4 h-4 ${
                          prog && starIdx <= prog.stars
                            ? 'text-[#D4942A] fill-[#E7B65A]'
                            : 'text-[#2E3A40]/20'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleLaunchScene(scene.sceneId)}
                    className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <span>{prog ? 'Mainkan Lagi' : 'Mulai Percakapan'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </article>
            );
          })}
        </section>
      )}

      {/* Panel Buku Ungkapan & Kartu Belajar */}
      <BukuUngkapanPanel
        items={hyogenList}
        loading={loading}
        showFurigana={userProfile?.settings.furigana ?? true}
        showRomaji={userProfile?.settings.romaji ?? false}
        soundEnabled={userProfile?.settings.sound ?? true}
      />
    </div>
  );
}
