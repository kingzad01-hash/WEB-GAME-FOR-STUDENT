import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GitBranch,
  Heart,
  Languages,
  Loader2,
  RotateCcw,
  Star,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getRegionById, getStepCurriculum } from '../data/curriculum';
import { loadContentMeta } from '../lib/contentService';
import {
  KaiwaContentUnavailableError,
  calculateKaiwaOutcome,
  finalizeKaiwaScene,
  findKaiwaSceneById,
} from '../lib/kaiwaService';
import { isSpeechSupported, speakJapanese } from '../lib/speech';
import type {
  KaiwaCharacterExpression,
  KaiwaChoice,
  KaiwaChoiceQuality,
  KaiwaScene,
  KaiwaSceneConfig,
} from '../types/app';
import { KaiwaCharacterSvg } from './KaiwaCharacterSvg';
import {
  RegionPanoramaSvg,
  getTimeOfDayByDeviceClock,
} from './RegionPanoramaSvg';
import { Yura } from './Yura';

interface KaiwaScenePlayerProps {
  session: KaiwaSceneConfig;
  onExit: () => void;
  onProgressSaved?: () => void;
}

interface PendingFeedback {
  choice: KaiwaChoice;
  points: number;
}

const INITIAL_AFFINITY = 4;
const MAX_AFFINITY = 10;

const QUALITY_META: Record<
  KaiwaChoiceQuality,
  { label: string; tone: string; points: number }
> = {
  best: {
    label: 'Sopan & Tepat',
    tone: 'bg-[#8FB996]/22 border-[#43684B]/40 text-[#2E3A40]',
    points: 3,
  },
  ok: {
    label: 'Cukup Baik',
    tone: 'bg-[#E8C872]/25 border-[#B88C28]/40 text-[#2E3A40]',
    points: 1,
  },
  rude: {
    label: 'Kurang Sopan',
    tone: 'bg-[#E9B7B7]/30 border-[#B45D5D]/40 text-[#2E3A40]',
    points: 0,
  },
  wrong: {
    label: 'Salah Konteks',
    tone: 'bg-[#E9B7B7]/30 border-[#B45D5D]/40 text-[#2E3A40]',
    points: 0,
  },
};

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function normalizeText(value: string): string {
  return value.replace(/[\s\u3000]+/g, '');
}

export function KaiwaScenePlayer({
  session,
  onExit,
  onProgressSaved,
}: KaiwaScenePlayerProps) {
  const { userProfile } = useAuth();
  const furiganaEnabled = userProfile?.settings.furigana ?? true;
  const romajiEnabled = userProfile?.settings.romaji ?? false;
  const soundEnabled = userProfile?.settings.sound ?? true;

  const [scene, setScene] = useState<KaiwaScene | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [currentNodeId, setCurrentNodeId] = useState<string>('');
  const [typedChars, setTypedChars] = useState<number>(0);
  const [typingDone, setTypingDone] = useState<boolean>(false);

  const [showTranslation, setShowTranslation] = useState<boolean>(false);
  const [showChoiceTranslations, setShowChoiceTranslations] =
    useState<boolean>(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  const [affinity, setAffinity] = useState<number>(INITIAL_AFFINITY);
  const [score, setScore] = useState<number>(0);
  const [choiceCount, setChoiceCount] = useState<number>(0);
  const [pendingFeedback, setPendingFeedback] =
    useState<PendingFeedback | null>(null);
  const [branchHighlightMode, setBranchHighlightMode] =
    useState<boolean>(false);
  const [triedChoiceMap, setTriedChoiceMap] = useState<Record<string, number[]>>(
    {},
  );

  const [isFinished, setIsFinished] = useState<boolean>(false);
  const [savingResult, setSavingResult] = useState<boolean>(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savedOnceRef = useRef(false);

  const timeOfDay = useMemo(() => getTimeOfDayByDeviceClock(), []);

  const loadScene = useCallback(
    async (forceMetaRefresh = false) => {
      setLoading(true);
      setUnavailable(false);
      setLoadError(null);

      try {
        if (forceMetaRefresh) {
          await loadContentMeta({ forceRefresh: true });
        }
        const loaded = await findKaiwaSceneById(session.sceneId, session.stepId);
        setScene(loaded);
        setCurrentNodeId(loaded.nodes[0]?.id ?? '');
        setAffinity(INITIAL_AFFINITY);
        setScore(0);
        setChoiceCount(0);
        setPendingFeedback(null);
        setIsFinished(false);
        savedOnceRef.current = false;
      } catch (err) {
        if (err instanceof KaiwaContentUnavailableError) {
          setUnavailable(true);
        } else {
          console.error('Gagal memuat adegan Pertemuan di Jalan:', err);
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Adegan percakapan belum dapat dibuka saat ini.',
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [session.sceneId, session.stepId],
  );

  useEffect(() => {
    void loadScene();
  }, [loadScene]);

  const currentNode = useMemo(() => {
    if (!scene) return null;
    return scene.nodes.find((n) => n.id === currentNodeId) ?? null;
  }, [scene, currentNodeId]);

  // Efek mengetik karakter demi karakter (bisa di-skip kapan pun)
  useEffect(() => {
    if (!currentNode || isFinished) return;
    const fullLength = currentNode.jp.length;
    setShowTranslation(false);
    setSpeechNotice(null);

    if (prefersReducedMotion() || fullLength === 0) {
      setTypedChars(fullLength);
      setTypingDone(true);
      return;
    }

    setTypedChars(0);
    setTypingDone(false);

    const timer = window.setInterval(() => {
      setTypedChars((prev) => {
        const next = prev + 1;
        if (next >= fullLength) {
          window.clearInterval(timer);
          setTypingDone(true);
          return fullLength;
        }
        return next;
      });
    }, 24);

    return () => {
      window.clearInterval(timer);
    };
  }, [currentNode, isFinished]);

  const handleSkipTyping = () => {
    if (!currentNode || typingDone) return;
    setTypedChars(currentNode.jp.length);
    setTypingDone(true);
  };

  const handleSpeak = (text: string) => {
    const res = speakJapanese(text, soundEnabled);
    if (!res.ok) {
      setSpeechNotice(
        res.error ?? 'Suara belum dapat diputar pada peramban ini.',
      );
    } else {
      setSpeechNotice(null);
    }
  };

  const completeScene = useCallback(
    async (finalScore: number, finalChoiceCount: number) => {
      if (!scene) return;
      setIsFinished(true);
      if (savedOnceRef.current) return;
      savedOnceRef.current = true;

      const outcome = calculateKaiwaOutcome(finalScore, finalChoiceCount);
      setSavingResult(true);
      setSaveError(null);

      try {
        await finalizeKaiwaScene(scene, outcome.stars, outcome.score);
        session.onFinish?.({
          stars: outcome.stars,
          score: outcome.score,
        });
        onProgressSaved?.();
      } catch (err) {
        console.error('Gagal menyimpan hasil Pertemuan di Jalan:', err);
        setSaveError(
          'Hasil percakapan belum tersimpan. Periksa koneksimu lalu coba ulangi.',
        );
      } finally {
        setSavingResult(false);
      }
    },
    [scene, session, onProgressSaved],
  );

  const handleSelectChoice = (choice: KaiwaChoice, choiceIdx: number) => {
    if (!currentNode || pendingFeedback) return;
    if (!typingDone) {
      handleSkipTyping();
    }

    const meta = QUALITY_META[choice.quality];
    setScore((prev) => prev + meta.points);
    setChoiceCount((prev) => prev + 1);
    setAffinity((prev) =>
      Math.max(0, Math.min(MAX_AFFINITY, prev + choice.affinityDelta)),
    );
    setTriedChoiceMap((prev) => {
      const existing = prev[currentNode.id] ?? [];
      if (existing.includes(choiceIdx)) return prev;
      return {
        ...prev,
        [currentNode.id]: [...existing, choiceIdx],
      };
    });
    setPendingFeedback({
      choice,
      points: meta.points,
    });
  };

  const handleContinueAfterFeedback = () => {
    if (!pendingFeedback || !scene) return;
    const nextId = pendingFeedback.choice.next;
    setPendingFeedback(null);

    const hasNextNode = scene.nodes.some((n) => n.id === nextId);
    if (hasNextNode) {
      setCurrentNodeId(nextId);
    } else {
      void completeScene(score, choiceCount);
    }
  };

  const handleNextLinear = () => {
    if (!currentNode || !scene) return;
    if (!typingDone) {
      handleSkipTyping();
      return;
    }

    if (currentNode.next) {
      const hasNext = scene.nodes.some((n) => n.id === currentNode.next);
      if (hasNext) {
        setCurrentNodeId(currentNode.next);
        return;
      }
    }
    void completeScene(score, choiceCount);
  };

  const handleReplay = (highlightOtherBranches: boolean) => {
    if (!scene) return;
    setBranchHighlightMode(highlightOtherBranches);
    setCurrentNodeId(scene.nodes[0]?.id ?? '');
    setAffinity(INITIAL_AFFINITY);
    setScore(0);
    setChoiceCount(0);
    setPendingFeedback(null);
    setShowTranslation(false);
    setIsFinished(false);
    savedOnceRef.current = false;
  };

  if (loading) {
    return (
      <div className="paper-card rounded-3xl p-8 flex flex-col items-center justify-center gap-3 min-h-[260px]">
        <Loader2 className="w-6 h-6 animate-spin text-[#43684B]" />
        <p className="text-sm text-[#5A6A72]">
          Membuka kisah persinggahan...
        </p>
      </div>
    );
  }

  if (unavailable) {
    return (
      <div className="paper-card rounded-3xl p-6 sm:p-8 space-y-4 max-w-xl mx-auto">
        <h2 className="text-xl font-semibold text-[#2E3A40]">
          Konten segera hadir
        </h2>
        <p className="text-sm text-[#5A6A72] leading-relaxed">
          Percakapan persinggahan untuk STEP {session.stepId} belum tersedia.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold cursor-pointer whitespace-nowrap"
        >
          Kembali ke Daftar Adegan
        </button>
      </div>
    );
  }

  if (loadError || !scene) {
    return (
      <div className="paper-card rounded-3xl p-6 sm:p-8 space-y-4 max-w-xl mx-auto">
        <h2 className="text-xl font-semibold text-[#2E3A40]">
          Adegan Belum Dapat Dibuka
        </h2>
        <p className="text-sm text-[#5A6A72] leading-relaxed">
          {loadError || 'Cerita untuk persinggahan ini belum ditemukan.'}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadScene(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Coba Lagi
          </button>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl border border-[#2E3A40]/20 hover:bg-[#2E3A40]/5 text-[#2E3A40] text-sm font-medium cursor-pointer whitespace-nowrap"
          >
            Kembali ke Daftar Adegan
          </button>
        </div>
      </div>
    );
  }

  const stepMeta = getStepCurriculum(scene.stepId);
  const region = getRegionById(stepMeta?.regionId ?? 'desa_awal');
  const outcome = calculateKaiwaOutcome(score, choiceCount);
  const primaryCharacter = scene.characters[0];

  // Tentukan karakter & ekspresi yang tampil di panggung
  const isYuraSpeaking = currentNode?.speaker === 'Yura';
  const activeNpc =
    scene.characters.find((c) => c.id === currentNode?.speakerId) ??
    primaryCharacter;

  let activeExpression: KaiwaCharacterExpression =
    currentNode?.expression ?? 'netral';
  if (pendingFeedback) {
    activeExpression =
      pendingFeedback.choice.quality === 'best' ||
      pendingFeedback.choice.quality === 'ok'
        ? 'senang'
        : 'bingung';
  }

  const showFuriganaGuide =
    Boolean(currentNode) &&
    furiganaEnabled &&
    normalizeText(currentNode!.furigana) !== normalizeText(currentNode!.jp);

  // Layar ringkasan akhir scene + Buku Ungkapan
  if (isFinished) {
    const unlockedHyogen = outcome.stars >= 1;

    return (
      <div className="space-y-6 max-w-3xl mx-auto">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Daftar Adegan</span>
        </button>

        <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#2E3A40]/10">
            <div className="flex items-center gap-4">
              {primaryCharacter ? (
                <KaiwaCharacterSvg
                  character={primaryCharacter}
                  expression={outcome.stars >= 2 ? 'senang' : 'netral'}
                  className="w-20 h-20 shrink-0"
                />
              ) : (
                <Yura
                  mood={outcome.stars >= 1 ? 'senang' : 'tenang'}
                  className="w-18 h-18 shrink-0"
                />
              )}
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#43684B]">
                  {region.name} · STEP {scene.stepId}
                </p>
                <h2 className="text-2xl font-semibold text-[#2E3A40]">
                  {scene.title_id}
                </h2>
                <p className="text-xs sm:text-sm text-[#5A6A72]">
                  {outcome.stars >= 3
                    ? 'Percakapan berlangsung sangat hangat dan sopan!'
                    : outcome.stars >= 1
                      ? 'Percakapan selesai! Ungkapan baru tercatat di bukumu.'
                      : 'Coba lagi dengan sapaan yang lebih sesuai konteks ya.'}
                </p>
              </div>
            </div>

            <div
              className="flex items-center gap-1.5 shrink-0"
              aria-label={`Meraih ${outcome.stars} dari 3 bintang`}
            >
              {[1, 2, 3].map((idx) => (
                <Star
                  key={idx}
                  className={`w-7 h-7 ${
                    idx <= outcome.stars
                      ? 'text-[#D4942A] fill-[#E7B65A]'
                      : 'text-[#2E3A40]/20'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Ringkasan angka */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-4 text-center">
              <p className="text-xs text-[#5A6A72]">Skor Percakapan</p>
              <p className="text-xl font-semibold text-[#2E3A40] tabular-nums mt-0.5">
                {outcome.score}/{outcome.maxScore}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-4 text-center">
              <p className="text-xs text-[#5A6A72]">Ketepatan</p>
              <p className="text-xl font-semibold text-[#43684B] tabular-nums mt-0.5">
                {outcome.percent}%
              </p>
            </div>
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-4 text-center">
              <p className="text-xs text-[#5A6A72]">Keakraban</p>
              <p className="text-xl font-semibold text-[#2E3A40] tabular-nums mt-0.5">
                {affinity}/{MAX_AFFINITY}
              </p>
            </div>
          </div>

          {savingResult && (
            <p className="text-xs text-[#5A6A72] inline-flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Menyimpan progres dan Buku Ungkapan...
            </p>
          )}
          {saveError && (
            <p className="text-xs text-[#B45D5D]" role="alert">
              {saveError}
            </p>
          )}

          {/* Buku Ungkapan hasil scene */}
          <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#43684B]" />
                <h3 className="text-lg font-semibold text-[#2E3A40]">
                  Buku Ungkapan
                </h3>
              </div>
              {unlockedHyogen ? (
                <span className="text-xs font-medium text-[#43684B] inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Tersimpan ke Profilmu
                </span>
              ) : (
                <span className="text-xs text-[#8D6526]">
                  Raih minimal 1 bintang untuk membuka ungkapan
                </span>
              )}
            </div>

            {unlockedHyogen ? (
              <div className="grid grid-cols-1 gap-3">
                {scene.hyogenUnlocks.map((item, idx) => (
                  <article
                    key={idx}
                    className="rounded-2xl bg-[#F6EFE0]/90 border border-[#2E3A40]/14 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="font-jp text-lg font-semibold text-[#2E3A40]">
                        {item.jp}
                      </p>
                      {furiganaEnabled &&
                        normalizeText(item.furigana) !==
                          normalizeText(item.jp) && (
                          <p className="font-jp text-xs text-[#5A6A72]">
                            {item.furigana}
                          </p>
                        )}
                      {romajiEnabled && item.romaji && (
                        <p className="text-xs text-[#5A6A72] italic">
                          {item.romaji}
                        </p>
                      )}
                      <p className="text-sm font-medium text-[#43684B]">
                        {item.meaning_id}
                      </p>
                      <p className="text-xs text-[#5A6A72] leading-relaxed">
                        {item.usage_id}
                      </p>
                    </div>

                    {isSpeechSupported() && (
                      <button
                        type="button"
                        onClick={() => handleSpeak(item.jp)}
                        aria-label={`Dengarkan pelafalan ${item.jp}`}
                        className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] hover:border-[#43684B]/50 text-[#2E3A40] inline-flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer shrink-0 self-start"
                      >
                        <Volume2 className="w-4 h-4 text-[#43684B]" />
                        <span>Dengar</span>
                      </button>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F6EFE0]/70 border border-[#2E3A40]/12 p-4 flex items-center gap-3">
                <Yura mood="tenang" className="w-12 h-12 shrink-0" />
                <p className="text-xs sm:text-sm text-[#5A6A72] leading-relaxed">
                  Belum ada ungkapan yang terbuka kali ini. Ulangi percakapan
                  dengan jawaban yang lebih ramah agar {primaryCharacter?.name}{' '}
                  berkenan berbagi catatan bahasanya!
                </p>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#2E3A40]/10 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => handleReplay(false)}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Ulangi</span>
            </button>
            <button
              type="button"
              onClick={() => handleReplay(true)}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl border border-[#43684B]/40 bg-[#8FB996]/20 hover:bg-[#8FB996]/35 text-[#2E3A40] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <GitBranch className="w-4 h-4 text-[#43684B]" />
              <span>Lihat jalur lain</span>
            </button>
            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl border border-[#2E3A40]/18 hover:bg-[#2E3A40]/5 text-[#2E3A40] text-sm font-medium cursor-pointer whitespace-nowrap"
            >
              Kembali
            </button>
          </div>
        </section>
      </div>
    );
  }

  const visibleJapaneseText = currentNode
    ? currentNode.jp.slice(0, typedChars)
    : '';

  return (
    <div className="space-y-4 max-w-3xl mx-auto">
      {/* Bar atas: kembali, judul adegan, dan meter Keakraban */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Daftar Adegan</span>
        </button>

        <div className="flex items-center gap-3">
          {branchHighlightMode && (
            <span className="text-xs font-medium text-[#43684B] inline-flex items-center gap-1">
              <GitBranch className="w-3.5 h-3.5" />
              <span>Jelajah Jalur</span>
            </span>
          )}
          <div
            className="px-3.5 py-2 rounded-2xl bg-[#FBF7EE] border border-[#2E3A40]/15 flex items-center gap-2 text-xs font-semibold text-[#2E3A40] tabular-nums"
            aria-label={`Keakraban dengan ${primaryCharacter?.name ?? 'tokoh'}: ${affinity} dari ${MAX_AFFINITY}`}
          >
            <Heart className="w-4 h-4 text-[#B45D5D] fill-[#E9B7B7]" />
            <span>
              Keakraban: {affinity}/{MAX_AFFINITY}
            </span>
          </div>
        </div>
      </div>

      {/* Panggung Visual Novel: Latar Wilayah + Tokoh */}
      <section className="paper-card rounded-3xl overflow-hidden">
        <div className="relative min-h-[230px] sm:min-h-[270px] flex flex-col justify-between">
          <RegionPanoramaSvg
            regionId={region.id}
            timeOfDay={timeOfDay}
            className="absolute inset-0 w-full h-full"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#2E3A40]/75 via-[#2E3A40]/15 to-[#2E3A40]/20"
            aria-hidden="true"
          />

          {/* Info lokasi adegan */}
          <div className="relative z-10 p-4 sm:p-5 flex items-start justify-between gap-3">
            <div className="rounded-2xl bg-[#FBF7EE]/92 backdrop-blur-xs px-3.5 py-2 border border-[#2E3A40]/12 max-w-md">
              <p className="text-[11px] font-medium text-[#43684B]">
                {region.name} · STEP {scene.stepId}
              </p>
              <h2 className="text-sm sm:text-base font-semibold text-[#2E3A40]">
                {scene.title_id}
              </h2>
              <p className="text-[11px] text-[#5A6A72] mt-0.5">
                {scene.setting}
              </p>
            </div>
          </div>

          {/* Panggung karakter */}
          <div className="relative z-10 px-5 pb-4 pt-2 flex items-end justify-center gap-6">
            {isYuraSpeaking ? (
              <div className="flex flex-col items-center">
                <div className="rounded-3xl bg-[#FBF7EE]/90 border border-[#2E3A40]/12 px-5 py-3 shadow-sm">
                  <Yura
                    mood={
                      currentNode?.expression === 'senang'
                        ? 'senang'
                        : currentNode?.expression === 'bingung'
                          ? 'penasaran'
                          : 'tenang'
                    }
                    className="w-24 h-24"
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <div className="rounded-3xl bg-[#FBF7EE]/92 border border-[#2E3A40]/12 px-5 py-2 shadow-sm">
                  <KaiwaCharacterSvg
                    character={activeNpc}
                    expression={activeExpression}
                    className="w-28 h-28 sm:w-32 sm:h-32"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Kotak Dialog */}
        {currentNode && (
          <div className="p-5 sm:p-7 space-y-5 bg-[#FBF7EE]">
            <div
              onClick={handleSkipTyping}
              role={!typingDone ? 'button' : undefined}
              tabIndex={!typingDone ? 0 : undefined}
              onKeyDown={(e) => {
                if (!typingDone && (e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  handleSkipTyping();
                }
              }}
              className={`rounded-2xl bg-[#F6EFE0]/85 border border-[#2E3A40]/14 p-4 sm:p-5 space-y-3 ${
                !typingDone ? 'cursor-pointer' : ''
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-sm font-semibold text-[#43684B]">
                    {currentNode.speaker}
                  </span>
                  {!isYuraSpeaking && activeNpc?.role_id && (
                    <span className="text-xs text-[#5A6A72] ml-2">
                      · {activeNpc.role_id}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {!typingDone && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSkipTyping();
                      }}
                      className="min-h-[36px] px-2.5 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] text-xs font-medium text-[#5A6A72] hover:text-[#2E3A40] cursor-pointer whitespace-nowrap"
                    >
                      Lewati ketikan
                    </button>
                  )}

                  {isSpeechSupported() && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSpeak(currentNode.jp);
                      }}
                      aria-label="Putar audio dialog bahasa Jepang"
                      className="min-h-[38px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] hover:border-[#43684B]/50 text-xs font-medium text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Volume2 className="w-4 h-4 text-[#43684B]" />
                      <span>Dengar</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowTranslation((prev) => !prev);
                    }}
                    aria-pressed={showTranslation}
                    className="min-h-[38px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] hover:border-[#43684B]/50 text-xs font-medium text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <Languages className="w-4 h-4 text-[#43684B]" />
                    <span>
                      {showTranslation ? 'Tutup arti' : 'Terjemahan'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Teks dialog utama */}
              <div className="space-y-1.5">
                {showFuriganaGuide && (
                  <p className="font-jp text-xs text-[#5A6A72]">
                    {currentNode.furigana}
                  </p>
                )}
                <p className="font-jp text-lg sm:text-xl font-medium text-[#2E3A40] leading-relaxed min-h-[2.2em]">
                  {visibleJapaneseText}
                  {!typingDone && (
                    <span
                      className="inline-block w-0.5 h-5 bg-[#43684B] ml-0.5 align-middle animate-pulse"
                      aria-hidden="true"
                    />
                  )}
                </p>
                {romajiEnabled && typingDone && (
                  <p className="text-xs sm:text-sm text-[#5A6A72] italic">
                    {currentNode.romaji}
                  </p>
                )}
                {showTranslation && (
                  <p className="text-sm text-[#2E3A40]/90 pt-2 border-t border-[#2E3A40]/10">
                    {currentNode.translation_id}
                  </p>
                )}
              </div>

              {speechNotice && (
                <p className="text-xs text-[#8D6526]" role="status">
                  {speechNotice}
                </p>
              )}
            </div>

            {/* Area Umpan Balik Pilihan atau Pilihan Balasan atau Tombol Lanjut */}
            {pendingFeedback ? (
              <div
                className={`rounded-2xl border p-4 sm:p-5 space-y-3 ${
                  QUALITY_META[pendingFeedback.choice.quality].tone
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    {QUALITY_META[pendingFeedback.choice.quality].label} · +
                    {pendingFeedback.points} poin
                  </span>
                  <span className="text-xs font-medium tabular-nums">
                    Keakraban{' '}
                    {pendingFeedback.choice.affinityDelta >= 0
                      ? `+${pendingFeedback.choice.affinityDelta}`
                      : pendingFeedback.choice.affinityDelta}
                  </span>
                </div>

                <p className="text-sm leading-relaxed">
                  {pendingFeedback.choice.feedback_id}
                </p>

                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={handleContinueAfterFeedback}
                    className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <span>Lanjutkan</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : currentNode.choices && currentNode.choices.length > 0 ? (
              typingDone ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#5A6A72]">
                      Pilih balasanmu:
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowChoiceTranslations((prev) => !prev)}
                      className="text-xs font-medium text-[#43684B] hover:underline cursor-pointer"
                    >
                      {showChoiceTranslations
                        ? 'Sembunyikan arti pilihan'
                        : 'Lihat arti pilihan'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5">
                    {currentNode.choices.map((choice, idx) => {
                      const alreadyTried = (
                        triedChoiceMap[currentNode.id] ?? []
                      ).includes(idx);

                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleSelectChoice(choice, idx)}
                          className="w-full min-h-[56px] p-4 rounded-2xl border border-[#2E3A40]/16 bg-[#F6EFE0]/70 hover:bg-[#8FB996]/18 hover:border-[#43684B]/55 text-left transition-colors cursor-pointer space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-jp text-base font-medium text-[#2E3A40]">
                              {choice.jp}
                            </span>
                            {branchHighlightMode && (
                              <span className="text-[11px] font-medium text-[#5A6A72] shrink-0">
                                {alreadyTried ? 'Sudah dicoba' : 'Jalur baru'}
                              </span>
                            )}
                          </div>
                          {furiganaEnabled &&
                            normalizeText(choice.furigana) !==
                              normalizeText(choice.jp) && (
                              <p className="font-jp text-xs text-[#5A6A72]">
                                {choice.furigana}
                              </p>
                            )}
                          {romajiEnabled && choice.romaji && (
                            <p className="text-xs text-[#5A6A72] italic">
                              {choice.romaji}
                            </p>
                          )}
                          {showChoiceTranslations && (
                            <p className="text-xs text-[#43684B] pt-0.5">
                              {choice.translation_id}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleSkipTyping}
                    className="min-h-[44px] px-4 py-2 rounded-2xl border border-[#2E3A40]/18 text-xs font-medium text-[#5A6A72] hover:text-[#2E3A40] cursor-pointer"
                  >
                    Tampilkan seluruh kalimat
                  </button>
                </div>
              )
            ) : (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleNextLinear}
                  className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <span>
                    {!typingDone
                      ? 'Lewati ketikan'
                      : currentNode.next
                        ? 'Lanjutkan'
                        : 'Selesaikan Percakapan'}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
