import {
  ArrowLeft,
  BookOpenText,
  Lock,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import {
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { Yura } from '../components/Yura';
import { useAuth } from '../context/AuthContext';
import {
  CURRICULUM_STEPS,
  formatMaterialLabel,
  getRegionById,
  getStepCurriculum,
} from '../data/curriculum';
import { getUnlockedMax, resolveGameStepParam } from '../lib/progression';
import type { GameId } from '../types/app';

const GAME_META: Record<
  GameId,
  {
    title: string;
    subtitle: string;
    detail: string;
    icon: typeof Sparkles;
  }
> = {
  kotoba: {
    title: 'Kotoba no Tabi',
    subtitle: 'Mengumpulkan Kata · Menenangkan Bayangan · Adu Kata',
    detail:
      'Halaman permainan kosakata dan kanji (Latihan, Battle, dan Duel) sedang disiapkan untuk tahap berikutnya.',
    icon: Sparkles,
  },
  kanji: {
    title: 'Kotoba no Tabi',
    subtitle: 'Mengumpulkan Kata yang Memudar',
    detail:
      'Latihan pengenalan bacaan, arti, dan penyusunan kanji di Buku Perjalanan.',
    icon: Sparkles,
  },
  kaiwa: {
    title: 'Pertemuan di Jalan',
    subtitle: 'Visual novel percakapan',
    detail:
      'Halaman percakapan interaktif di setiap persinggahan sedang disiapkan untuk tahap berikutnya.',
    icon: MessageCircle,
  },
  dokkai: {
    title: 'Naskah Kuno',
    subtitle: 'Detektif membaca',
    detail:
      'Halaman teka-teki membaca naskah sedang disiapkan untuk tahap berikutnya.',
    icon: BookOpenText,
  },
};

export function GamePlaceholderPage() {
  const { gameId } = useParams<{ gameId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { userProfile, classConfig, earnedBadgeIds } = useAuth();

  const resolvedGameId: GameId =
    gameId === 'kaiwa' || gameId === 'dokkai' ? gameId : 'kotoba';
  const meta = GAME_META[resolvedGameId];
  const Icon = meta.icon;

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

  if (stepResolution.status === 'invalid') {
    return (
      <Navigate
        to={`/game/${resolvedGameId}?step=${stepResolution.fallbackStep}`}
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
                  Persinggahan Belum Terbuka · {meta.title}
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

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <button
        type="button"
        onClick={() => navigate('/')}
        className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 inline-flex items-center gap-2 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Kembali ke Api Unggun</span>
      </button>

      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-[#8FB996]/25 text-[#43684B] flex items-center justify-center shrink-0">
              <Icon className="w-6 h-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#43684B]">
                {meta.subtitle}
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#2E3A40]">
                {meta.title}
              </h1>
            </div>
          </div>

          <Yura mood="penasaran" className="w-16 h-16 shrink-0" />
        </div>

        <p className="text-sm text-[#5A6A72] leading-relaxed">{meta.detail}</p>

        <div className="pt-4 border-t border-[#2E3A40]/10 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs text-[#5A6A72]">
                {region.name} · STEP {stepData.step}
              </p>
              <h2 className="text-lg font-semibold text-[#2E3A40]">
                {stepData.title}
              </h2>
            </div>

            <select
              aria-label="Pilih STEP persinggahan"
              value={activeStep}
              onChange={(e) => setSearchParams({ step: e.target.value })}
              className="min-h-[44px] px-3 rounded-xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-sm font-medium text-[#2E3A40] tabular-nums cursor-pointer"
            >
              {CURRICULUM_STEPS.filter((s) => s.step <= unlockedMax).map(
                (item) => (
                  <option key={item.step} value={item.step}>
                    STEP {item.step} · {item.title}
                  </option>
                ),
              )}
            </select>
          </div>

          <p className="text-xs text-[#5A6A72]">
            Materi:{' '}
            <span className="text-[#2E3A40] font-medium">
              {stepData.materials
                .map((m) => formatMaterialLabel(m.book, m.lesson))
                .join(' · ')}
            </span>
          </p>
        </div>
      </section>
    </div>
  );
}
