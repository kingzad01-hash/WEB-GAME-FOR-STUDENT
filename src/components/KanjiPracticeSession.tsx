import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  RotateCcw,
  Star,
  Volume2,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { loadContentMeta } from '../lib/contentService';
import {
  KanjiContentUnavailableError,
  fetchUserKanjiMastery,
  getDueKanjiIds,
  loadKanjiStepData,
  recordKanjiAnswerSRS,
} from '../lib/kanjiService';
import {
  KANJI_DASH_COMBO_THRESHOLD,
  KANJI_DASH_SECONDS,
  buildKanjiQuestions,
  calculateKanjiStars,
  calculateKanjiXp,
  finalizeKanjiSession,
} from '../lib/kanjiSession';
import { speakJapanese } from '../lib/speech';
import type {
  KanjiItem,
  KanjiPracticeMode,
  KanjiQuestion,
  KanjiSessionConfig,
  YuraMood,
} from '../types/app';
import { Yura } from './Yura';

const MODE_LABELS: Record<KanjiPracticeMode, string> = {
  reading: 'Pilih Bacaan',
  meaning: 'Pilih Arti',
  dash: 'Kanji Dash',
  compose: 'Susun Kata',
  daily_review: 'Ulangan Harian',
};

export interface KanjiPracticeSessionProps {
  session: KanjiSessionConfig;
  onFinish?: (result: { stars: number; score: number }) => void;
  onExit?: () => void;
  onProgressSaved?: () => void;
}

function renderHighlightedKanji(word: string, targetKanji: string) {
  if (!targetKanji || !word.includes(targetKanji)) {
    return <span>{word}</span>;
  }

  const parts = word.split(targetKanji);
  return (
    <span>
      {parts.map((part, idx) => (
        <span key={`${part}_${idx}`}>
          {part}
          {idx < parts.length - 1 ? (
            <span className="inline-block px-1.5 mx-0.5 rounded-lg bg-[#E7B65A]/25 text-[#43684B] border border-[#E7B65A]/55">
              {targetKanji}
            </span>
          ) : null}
        </span>
      ))}
    </span>
  );
}

export function KanjiPracticeSession({
  session,
  onFinish,
  onExit,
  onProgressSaved,
}: KanjiPracticeSessionProps) {
  const { userProfile } = useAuth();
  const soundEnabled = userProfile?.settings.sound ?? true;
  const furiganaEnabled = userProfile?.settings.furigana ?? true;

  const [loading, setLoading] = useState(true);
  const [unavailableMessage, setUnavailableMessage] = useState<string | null>(
    null,
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [allItems, setAllItems] = useState<KanjiItem[]>([]);
  const [dueIds, setDueIds] = useState<string[]>([]);
  const [questions, setQuestions] = useState<KanjiQuestion[]>([]);
  const [runKey, setRunKey] = useState(0);
  const [prioritizeIds, setPrioritizeIds] = useState<string[] | undefined>(
    undefined,
  );

  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [isCorrectAnswer, setIsCorrectAnswer] = useState<boolean | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [score, setScore] = useState(0);
  const [consecutiveCorrect, setConsecutiveCorrect] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [missedItems, setMissedItems] = useState<KanjiItem[]>([]);

  const [flyingKanji, setFlyingKanji] = useState<{
    id: number;
    kanji: string;
  } | null>(null);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);
  const [srsWarning, setSrsWarning] = useState<string | null>(null);

  const [secondsLeft, setSecondsLeft] = useState(KANJI_DASH_SECONDS);
  const [isFinished, setIsFinished] = useState(false);

  const [savingResult, setSavingResult] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedXp, setSavedXp] = useState(0);
  const [savedStars, setSavedStars] = useState(0);

  const finishedSavedRef = useRef(false);
  const dashAutoTimerRef = useRef<number | null>(null);

  const loadSessionData = useCallback(
    async (retryPrioritize?: string[], forceMetaRefresh = false) => {
      setLoading(true);
      setUnavailableMessage(null);
      setLoadError(null);
      setSrsWarning(null);
      setSpeechNotice(null);
      setSaveError(null);
      finishedSavedRef.current = false;

      if (dashAutoTimerRef.current !== null) {
        window.clearTimeout(dashAutoTimerRef.current);
        dashAutoTimerRef.current = null;
      }

      try {
        if (forceMetaRefresh) {
          await loadContentMeta({ forceRefresh: true });
        }
        const [items, masteryMap] = await Promise.all([
          loadKanjiStepData(session.stepId),
          fetchUserKanjiMastery(),
        ]);

        const currentDueIds = getDueKanjiIds(items, masteryMap);
        const built = buildKanjiQuestions({
          items,
          mode: session.mode,
          dueIds: currentDueIds,
          fixedItemIds: session.fixedItemIds,
          prioritizeIds: retryPrioritize,
        });

        setAllItems(items);
        setDueIds(currentDueIds);
        setQuestions(built);
        setCurrentIndex(0);
        setSelectedOption(null);
        setIsCorrectAnswer(null);
        setCorrectCount(0);
        setScore(0);
        setConsecutiveCorrect(0);
        setMaxCombo(0);
        setMissedItems([]);
        setSecondsLeft(KANJI_DASH_SECONDS);
        setIsFinished(false);
      } catch (err) {
        if (err instanceof KanjiContentUnavailableError) {
          setUnavailableMessage(err.message);
        } else {
          console.error('Gagal menyiapkan sesi Kotoba no Tabi:', err);
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Belum bisa memuat latihan kanji saat ini.',
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [session.fixedItemIds, session.mode, session.stepId],
  );

  useEffect(() => {
    void loadSessionData(prioritizeIds);
    return () => {
      if (dashAutoTimerRef.current !== null) {
        window.clearTimeout(dashAutoTimerRef.current);
      }
    };
  }, [loadSessionData, prioritizeIds, runKey]);

  // Timer 60 detik khusus mode Kanji Dash
  useEffect(() => {
    if (
      session.mode !== 'dash' ||
      loading ||
      isFinished ||
      questions.length === 0
    ) {
      return;
    }

    const intervalId = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(intervalId);
          setIsFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [session.mode, loading, isFinished, questions.length]);

  const persistCompletedSession = useCallback(
    async (finalCorrect: number, totalQ: number, finalScore: number) => {
      const stars = calculateKanjiStars(finalCorrect, totalQ);
      const xpEarned = calculateKanjiXp(finalCorrect, stars);
      setSavedStars(stars);
      setSavedXp(xpEarned);

      setSavingResult(true);
      setSaveError(null);

      const materialSet = new Set<string>();
      for (const q of questions) {
        for (const m of q.item.materialIds) {
          materialSet.add(m);
        }
      }

      try {
        await finalizeKanjiSession({
          stepId: session.stepId,
          mode: session.mode,
          materialIds: Array.from(materialSet),
          stars,
          score: finalScore,
          xpEarned,
        });
        onProgressSaved?.();
        onFinish?.({ stars, score: finalScore });
      } catch (err) {
        console.error('Gagal menyimpan hasil sesi kanji:', err);
        setSaveError(
          'Hasil latihan belum tersimpan ke Buku Perjalanan. Periksa koneksi lalu coba simpan ulang.',
        );
      } finally {
        setSavingResult(false);
      }
    },
    [onFinish, onProgressSaved, questions, session.mode, session.stepId],
  );

  useEffect(() => {
    if (!isFinished || finishedSavedRef.current || questions.length === 0) {
      return;
    }
    finishedSavedRef.current = true;
    void persistCompletedSession(correctCount, questions.length, score);
  }, [
    correctCount,
    isFinished,
    persistCompletedSession,
    questions.length,
    score,
  ]);

  const currentQuestion = questions[currentIndex] ?? null;

  const handleAdvance = useCallback(() => {
    if (dashAutoTimerRef.current !== null) {
      window.clearTimeout(dashAutoTimerRef.current);
      dashAutoTimerRef.current = null;
    }

    if (currentIndex + 1 >= questions.length) {
      setIsFinished(true);
      return;
    }

    setCurrentIndex((prev) => prev + 1);
    setSelectedOption(null);
    setIsCorrectAnswer(null);
    setSpeechNotice(null);
  }, [currentIndex, questions.length]);

  const handleSelectOption = (option: string) => {
    if (!currentQuestion || selectedOption !== null || isFinished) return;

    const correct = option === currentQuestion.correctOption;
    setSelectedOption(option);
    setIsCorrectAnswer(correct);

    if (correct) {
      const isComboActive =
        session.mode === 'dash' &&
        consecutiveCorrect >= KANJI_DASH_COMBO_THRESHOLD;
      const points = isComboActive ? 20 : 10;
      const nextStreak = consecutiveCorrect + 1;

      setCorrectCount((prev) => prev + 1);
      setScore((prev) => prev + points);
      setConsecutiveCorrect(nextStreak);
      setMaxCombo((prev) => Math.max(prev, nextStreak));
      setFlyingKanji({
        id: Date.now(),
        kanji: currentQuestion.item.kanji,
      });

      if (soundEnabled) {
        speakJapanese(currentQuestion.speakText, true);
      }
    } else {
      setConsecutiveCorrect(0);
      setMissedItems((prev) =>
        prev.some((m) => m.id === currentQuestion.item.id)
          ? prev
          : [...prev, currentQuestion.item],
      );
    }

    // Perbarui Leitner SRS di latar belakang tanpa menahan alur soal
    void recordKanjiAnswerSRS(currentQuestion.item.id, correct).catch((err) => {
      console.error('SRS update warning:', err);
      setSrsWarning(
        'Catatan SRS beberapa kata mungkin perlu disinkronkan ulang nanti.',
      );
    });

    if (session.mode === 'dash') {
      dashAutoTimerRef.current = window.setTimeout(
        () => {
          handleAdvance();
        },
        correct ? 650 : 1100,
      );
    }
  };

  const handleSpeak = (text: string) => {
    const res = speakJapanese(text, soundEnabled);
    if (!res.ok && res.error) {
      setSpeechNotice(res.error);
    } else {
      setSpeechNotice(null);
    }
  };

  const handleRetry = () => {
    const missedIds = missedItems.map((m) => m.id);
    setPrioritizeIds(missedIds.length > 0 ? missedIds : undefined);
    setRunKey((k) => k + 1);
  };

  const handleFreshReplay = () => {
    setPrioritizeIds(undefined);
    setRunKey((k) => k + 1);
  };

  const resultMood: YuraMood = useMemo(() => {
    if (savedStars >= 2) return 'senang';
    if (savedStars === 1) return 'tenang';
    return 'penasaran';
  }, [savedStars]);

  if (loading) {
    return (
      <div className="paper-card rounded-3xl p-8 flex flex-col items-center justify-center gap-3 min-h-[320px] text-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#43684B]" />
        <p className="text-sm text-[#5A6A72]">
          Membuka halaman kata yang memudar...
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
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold cursor-pointer"
          >
            Kembali ke Menu Kotoba
          </button>
        ) : null}
      </section>
    );
  }

  if (loadError) {
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-5 max-w-xl mx-auto text-center">
        <div className="flex justify-center">
          <Yura mood="sedih" className="w-20 h-20" />
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-[#2E3A40]">
            Buku Perjalanan Sedang Sulit Dibuka
          </h2>
          <p className="text-sm text-[#5A6A72]">{loadError}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => void loadSessionData(prioritizeIds, true)}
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

  // Ulangan Harian: pesan ramah jika belum ada kanji jatuh tempo
  if (session.mode === 'daily_review' && questions.length === 0) {
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-5 max-w-xl mx-auto text-center">
        <div className="flex justify-center">
          <Yura mood="senang" className="w-20 h-20" />
        </div>
        <div className="space-y-2">
          <h2 className="text-xl font-semibold text-[#2E3A40]">
            Belum Ada Kanji yang Jatuh Tempo Hari Ini
          </h2>
          <p className="text-sm text-[#5A6A72] leading-relaxed">
            {allItems.length > 0 && dueIds.length === 0
              ? 'Semua kata yang sudah kamu kumpulkan di STEP ini masih terjaga baik. Kumpulkan kata lewat mode lain dulu, atau kembali besok untuk ulangan harian!'
              : 'Belum ada jadwal ulangan untuk STEP ini.'}
          </p>
        </div>
        {onExit ? (
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold cursor-pointer"
          >
            Pilih Mode Latihan Lain
          </button>
        ) : null}
      </section>
    );
  }

  // Layar Hasil Sesi
  if (isFinished) {
    return (
      <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6 max-w-2xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#43684B]">
              {MODE_LABELS[session.mode]} · STEP {session.stepId}
            </p>
            <h2 className="text-2xl font-semibold text-[#2E3A40]">
              {savedStars >= 2
                ? 'Kata-Kata Kembali Bersinar!'
                : 'Langkah yang Baik di Perjalanan'}
            </h2>
          </div>
          <Yura mood={resultMood} className="w-16 h-16 shrink-0" />
        </div>

        {/* Bintang & Statistik */}
        <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-5 space-y-4">
          <div
            className="flex items-center justify-center gap-3"
            aria-label={`Perolehan ${savedStars} dari 3 bintang`}
          >
            {[1, 2, 3].map((idx) => (
              <Star
                key={idx}
                className={`w-9 h-9 transition-transform ${
                  idx <= savedStars
                    ? 'text-[#D4942A] fill-[#E7B65A] scale-105'
                    : 'text-[#2E3A40]/20'
                }`}
              />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3 text-center pt-1">
            <div className="rounded-xl bg-[#FBF7EE] p-3 border border-[#2E3A40]/10">
              <p className="text-[11px] text-[#5A6A72]">Benar</p>
              <p className="text-lg font-semibold text-[#2E3A40] tabular-nums">
                {correctCount}/{questions.length}
              </p>
            </div>
            <div className="rounded-xl bg-[#FBF7EE] p-3 border border-[#2E3A40]/10">
              <p className="text-[11px] text-[#5A6A72]">Skor</p>
              <p className="text-lg font-semibold text-[#2E3A40] tabular-nums">
                {score}
              </p>
            </div>
            <div className="rounded-xl bg-[#FBF7EE] p-3 border border-[#2E3A40]/10">
              <p className="text-[11px] text-[#5A6A72]">XP Latihan</p>
              <p className="text-lg font-semibold text-[#43684B] tabular-nums">
                +{savedXp}
              </p>
            </div>
          </div>

          {session.mode === 'dash' ? (
            <p className="text-xs text-center text-[#5A6A72] tabular-nums">
              Combo tertinggi sesi ini: {maxCombo} beruntun
            </p>
          ) : null}
        </div>

        {savingResult ? (
          <p className="text-xs text-[#5A6A72] flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#43684B]" />
            <span>Menyimpan kata ke Buku Perjalanan...</span>
          </p>
        ) : null}

        {saveError ? (
          <div className="rounded-2xl bg-[#B85D43]/10 border border-[#B85D43]/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#8D3E29]">{saveError}</p>
            <button
              type="button"
              onClick={() =>
                void persistCompletedSession(
                  correctCount,
                  questions.length,
                  score,
                )
              }
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#B85D43] text-[#FBF7EE] text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              Simpan Ulang
            </button>
          </div>
        ) : null}

        {srsWarning ? (
          <p className="text-xs text-[#8D6526] flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{srsWarning}</span>
          </p>
        ) : null}

        {/* Daftar Kanji yang Perlu Diulang */}
        {missedItems.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-[#2E3A40]">
                Kanji yang Masih Perlu Ditenangkan ({missedItems.length})
              </h3>
              <button
                type="button"
                onClick={handleRetry}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Latih lagi</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {missedItems.map((item) => {
                const readings = [...item.onyomi, ...item.kunyomi].join(' · ');
                const speakSample =
                  item.examples[0]?.furigana ||
                  item.onyomi[0] ||
                  item.kunyomi[0] ||
                  item.kanji;
                return (
                  <div
                    key={item.id}
                    className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-xl bg-[#FBF7EE] border border-[#2E3A40]/12 flex items-center justify-center text-2xl font-serif text-[#2E3A40] shrink-0">
                        {item.kanji}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#2E3A40] truncate">
                          {item.meaning_id}
                        </p>
                        <p className="text-xs text-[#5A6A72] truncate">
                          {readings}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Putar pelafalan ${item.kanji}`}
                      onClick={() => handleSpeak(speakSample)}
                      className="min-h-[44px] min-w-[44px] rounded-xl hover:bg-[#2E3A40]/8 text-[#43684B] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Volume2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#8FB996]/15 border border-[#43684B]/20 p-4 text-sm text-[#35563C]">
            Semua kanji pada sesi ini terjawab tepat. Setiap kata telah dicatat
            ke Buku Perjalananmu.
          </div>
        )}

        <div className="pt-2 flex flex-wrap gap-3 justify-end">
          <button
            type="button"
            onClick={handleFreshReplay}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl border border-[#2E3A40]/20 hover:bg-[#2E3A40]/5 text-[#2E3A40] text-sm font-medium inline-flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Latih lagi</span>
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

  if (!currentQuestion) {
    return null;
  }

  const comboActive =
    session.mode === 'dash' &&
    consecutiveCorrect >= KANJI_DASH_COMBO_THRESHOLD;

  return (
    <section className="paper-card rounded-3xl p-5 sm:p-7 space-y-6 max-w-2xl mx-auto relative overflow-hidden">
      {/* Header status sesi */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#2E3A40]/10">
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
              {MODE_LABELS[session.mode]} · STEP {session.stepId}
            </p>
            <p className="text-xs text-[#5A6A72] tabular-nums">
              Soal {currentIndex + 1} dari {questions.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {session.mode === 'dash' ? (
            <div
              className={`min-h-[36px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 tabular-nums ${
                secondsLeft <= 15
                  ? 'bg-[#B85D43]/15 border-[#B85D43]/40 text-[#8D3E29]'
                  : 'bg-[#F6EFE0] border-[#2E3A40]/15 text-[#2E3A40]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{secondsLeft}d</span>
            </div>
          ) : null}

          {comboActive ? (
            <div className="min-h-[36px] px-3 rounded-xl bg-[#E7B65A]/25 border border-[#D4942A]/50 text-[#7A5212] text-xs font-semibold inline-flex items-center gap-1 tabular-nums">
              <Flame className="w-3.5 h-3.5" />
              <span>Combo ×2</span>
            </div>
          ) : null}

          <div className="min-h-[36px] px-3 rounded-xl bg-[#F6EFE0] border border-[#2E3A40]/12 text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 tabular-nums">
            <span>Skor {score}</span>
          </div>

          <div
            title="Buku Perjalanan"
            className="relative min-h-[36px] min-w-[36px] px-2.5 rounded-xl bg-[#8FB996]/25 border border-[#43684B]/25 text-[#43684B] inline-flex items-center justify-center"
          >
            <BookOpen className="w-4 h-4" />
            {flyingKanji ? (
              <span
                key={flyingKanji.id}
                aria-hidden="true"
                className="animate-fly-book pointer-events-none absolute -bottom-12 -left-16 text-2xl font-serif font-bold text-[#D4942A] drop-shadow"
              >
                {flyingKanji.kanji}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* Bar Progres */}
      <div className="w-full h-2 rounded-full bg-[#2E3A40]/10 overflow-hidden">
        <div
          className="h-full rounded-full bg-[#43684B] transition-all duration-300"
          style={{
            width: `${Math.round(((currentIndex + (selectedOption ? 1 : 0)) / questions.length) * 100)}%`,
          }}
        />
      </div>

      {/* Kartu Soal Utama */}
      <div className="rounded-3xl bg-[#F6EFE0]/85 border border-[#2E3A40]/12 p-6 sm:p-8 text-center space-y-4">
        <p className="text-xs font-medium tracking-wide uppercase text-[#5A6A72]">
          {currentQuestion.promptLabel}
        </p>

        {currentQuestion.mode === 'reading' ? (
          <div className="space-y-2">
            <div className="text-6xl sm:text-7xl font-serif text-[#2E3A40] leading-none py-2">
              {currentQuestion.promptPrimary}
            </div>
            {currentQuestion.promptSecondary ? (
              <p className="text-sm text-[#5A6A72]">
                {currentQuestion.promptSecondary}
              </p>
            ) : null}
          </div>
        ) : null}

        {currentQuestion.mode === 'meaning' ? (
          <div className="space-y-2">
            <div className="text-4xl sm:text-5xl font-serif text-[#2E3A40] leading-snug py-1">
              {renderHighlightedKanji(
                currentQuestion.promptPrimary,
                currentQuestion.item.kanji,
              )}
            </div>
            {furiganaEnabled && currentQuestion.promptSecondary ? (
              <p className="text-sm text-[#5A6A72]">
                ({currentQuestion.promptSecondary})
              </p>
            ) : null}
            <p className="text-xs text-[#5A6A72]">
              Pilih arti yang tepat untuk kanji yang disorot.
            </p>
          </div>
        ) : null}

        {currentQuestion.mode === 'compose' ? (
          <div className="space-y-2">
            <div className="text-4xl sm:text-5xl font-serif text-[#2E3A40] leading-snug py-1">
              {currentQuestion.promptPrimary}
            </div>
            {currentQuestion.promptExample ? (
              <p className="text-sm text-[#5A6A72]">
                {furiganaEnabled
                  ? `${currentQuestion.promptExample.furigana} · `
                  : ''}
                {currentQuestion.promptExample.meaning_id}
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-col items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => handleSpeak(currentQuestion.speakText)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#FBF7EE] hover:bg-[#FBF7EE]/80 border border-[#2E3A40]/15 text-xs font-medium text-[#43684B] inline-flex items-center gap-2 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>Dengar Pelafalan</span>
          </button>
          {speechNotice ? (
            <p className="text-[11px] text-[#5A6A72]">{speechNotice}</p>
          ) : null}
        </div>
      </div>

      {/* Pilihan Jawaban (4 opsi acak) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {currentQuestion.options.map((option) => {
          const isAnswered = selectedOption !== null;
          const isSelected = selectedOption === option;
          const isThisCorrect = option === currentQuestion.correctOption;

          let cardClass =
            'bg-[#FBF7EE] hover:bg-[#F6EFE0] border-[#2E3A40]/18 text-[#2E3A40]';
          if (isAnswered) {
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

          return (
            <button
              key={option}
              type="button"
              disabled={isAnswered}
              onClick={() => handleSelectOption(option)}
              className={`min-h-[56px] px-4 py-3 rounded-2xl border text-base transition-colors flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${cardClass}`}
            >
              <span
                className={
                  currentQuestion.mode === 'compose'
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

      {/* Umpan Balik Instan */}
      {selectedOption !== null ? (
        <div
          className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            isCorrectAnswer
              ? 'bg-[#8FB996]/18 border-[#43684B]/35 text-[#28442E]'
              : 'bg-[#B85D43]/10 border-[#B85D43]/35 text-[#6D2A18]'
          }`}
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold">
              {isCorrectAnswer
                ? 'Tepat! Kata ini kembali bercahaya dan tercatat di Bukumu.'
                : `Belum tepat — jawaban yang benar: ${currentQuestion.correctOption}`}
            </p>
            <p className="text-xs opacity-90">
              {currentQuestion.item.kanji} ({currentQuestion.item.meaning_id}) ·{' '}
              {[
                ...currentQuestion.item.onyomi,
                ...currentQuestion.item.kunyomi,
              ].join(', ')}
              {currentQuestion.item.examples[0]
                ? ` · Contoh: ${currentQuestion.item.examples[0].jp} (${currentQuestion.item.examples[0].furigana}) = ${currentQuestion.item.examples[0].meaning_id}`
                : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={handleAdvance}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span>
              {currentIndex + 1 >= questions.length ? 'Lihat Hasil' : 'Lanjut'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      ) : null}
    </section>
  );
}
