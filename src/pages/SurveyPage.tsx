import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { Yura } from '../components/Yura';
import { SURVEY_QUESTIONS } from '../data/surveyQuestions';
import {
  skipSurveyOnboarding,
  submitSurveyAnswers,
} from '../lib/onboarding';
import type { SurveyAnswers } from '../types/app';

export function SurveyPage() {
  const [stepIndex, setStepIndex] = useState(0); // 0..5 = pertanyaan, 6 = kartu penutup Yura
  const [answers, setAnswers] = useState<Partial<SurveyAnswers>>({});
  const [savingAction, setSavingAction] = useState<'submit' | 'skip' | null>(
    null,
  );
  const [lastFailedAction, setLastFailedAction] = useState<
    'submit' | 'skip' | null
  >(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const totalQuestions = SURVEY_QUESTIONS.length;
  const isClosingCard = stepIndex >= totalQuestions;
  const currentQuestion = !isClosingCard
    ? SURVEY_QUESTIONS[stepIndex]
    : null;
  const selectedValue = currentQuestion
    ? answers[currentQuestion.key]
    : undefined;
  const isSaving = savingAction !== null;

  const handleSelectOption = (value: string) => {
    if (!currentQuestion || isSaving) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.key]: value,
    }));
  };

  const handleNext = () => {
    if (!currentQuestion || !selectedValue || isSaving) return;
    setErrorMessage(null);
    setLastFailedAction(null);
    setStepIndex((prev) => Math.min(totalQuestions, prev + 1));
  };

  const handleBack = () => {
    if (stepIndex === 0 || isSaving) return;
    setErrorMessage(null);
    setLastFailedAction(null);
    setStepIndex((prev) => Math.max(0, prev - 1));
  };

  const handleSubmit = async () => {
    if (isSaving) return;
    const completeAnswers: SurveyAnswers = {
      experience: answers.experience || '',
      kana: answers.kana || '',
      kanji: answers.kanji || '',
      goal: answers.goal || '',
      dailyTime: answers.dailyTime || '',
      challenge: answers.challenge || '',
    };

    setSavingAction('submit');
    setErrorMessage(null);
    setLastFailedAction(null);

    try {
      // Navigasi setelah sukses dipicu otomatis oleh onSnapshot pada users/{uid}
      await submitSurveyAnswers(completeAnswers);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Gagal menyimpan jawaban survey. Silakan coba lagi.',
      );
      setLastFailedAction('submit');
      setSavingAction(null);
    }
  };

  const handleSkip = async () => {
    if (isSaving) return;
    setSavingAction('skip');
    setErrorMessage(null);
    setLastFailedAction(null);

    try {
      // Navigasi setelah sukses dipicu otomatis oleh onSnapshot pada users/{uid}
      await skipSurveyOnboarding();
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Gagal melewati survey. Silakan coba lagi.',
      );
      setLastFailedAction('skip');
      setSavingAction(null);
    }
  };

  const handleRetry = () => {
    if (lastFailedAction === 'skip') {
      void handleSkip();
    } else {
      void handleSubmit();
    }
  };

  const progressPercent = isClosingCard
    ? 100
    : Math.round(((stepIndex + 1) / totalQuestions) * 100);

  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-xl paper-card rounded-3xl p-6 sm:p-8 space-y-6">
        {/* Bilah atas: indikator progres + tombol Lewati survey yang selalu terlihat */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-medium text-[#43684B] tabular-nums">
              {isClosingCard
                ? 'Catatan Selesai'
                : `Pertanyaan ${stepIndex + 1} dari ${totalQuestions}`}
            </span>

            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSkip()}
              className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 disabled:opacity-50 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              {savingAction === 'skip' ? 'Melewati...' : 'Lewati survey'}
            </button>
          </div>

          <div
            className="h-2 rounded-full bg-[#2E3A40]/10 overflow-hidden"
            aria-label={`Progres survey ${progressPercent}%`}
          >
            <div
              className="h-full rounded-full bg-[#43684B] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Isi layar: 1 pertanyaan per layar atau kartu penutup Yura */}
        {!isClosingCard && currentQuestion ? (
          <div className="space-y-5">
            <div className="space-y-1.5">
              <h1 className="text-xl sm:text-2xl font-semibold text-[#2E3A40]">
                {currentQuestion.question}
              </h1>
              <p className="text-xs sm:text-sm text-[#5A6A72]">
                {currentQuestion.helper}
              </p>
            </div>

            <div className="space-y-2.5" role="radiogroup" aria-label={currentQuestion.question}>
              {currentQuestion.options.map((opt) => {
                const chosen = selectedValue === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="radio"
                    aria-checked={chosen}
                    disabled={isSaving}
                    onClick={() => handleSelectOption(opt.value)}
                    className={`w-full min-h-[52px] px-4 py-3 rounded-2xl border text-left flex items-center justify-between gap-3 transition-all cursor-pointer disabled:cursor-not-allowed ${
                      chosen
                        ? 'bg-[#8FB996]/22 border-[#43684B] ring-1 ring-[#43684B] text-[#2E3A40] font-semibold'
                        : 'bg-[#F6EFE0]/70 border-[#2E3A40]/14 hover:border-[#2E3A40]/30 text-[#2E3A40]'
                    }`}
                  >
                    <span className="text-sm sm:text-[15px]">{opt.label}</span>
                    {chosen && (
                      <Check className="w-4 h-4 text-[#43684B] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="py-2 space-y-5 text-center sm:text-left">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="w-18 h-18 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 flex items-center justify-center shrink-0">
                <Yura mood={errorMessage ? 'sedih' : 'senang'} className="w-16 h-16" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#43684B]">
                  Yura · Roh Semanggi Pemandu
                </p>
                <h1 className="text-2xl font-semibold text-[#2E3A40]">
                  Terima kasih sudah berbagi cerita
                </h1>
              </div>
            </div>

            <p className="text-sm sm:text-[15px] text-[#2E3A40]/85 leading-relaxed">
              Semua catatanmu sudah kusimpan di halaman pertama Buku Perjalanan.
              Apa pun titik awalmu hari ini, kita akan berjalan perlahan bersama—satu
              persinggahan hangat dalam satu waktu.
            </p>
          </div>
        )}

        {/* Pesan galat & tombol Coba lagi */}
        {errorMessage && (
          <div
            role="alert"
            className="p-4 rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <span className="text-xs sm:text-sm text-[#2E3A40]">
              {errorMessage}
            </span>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleRetry}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2E3A40] text-[#FBF7EE] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Coba lagi</span>
            </button>
          </div>
        )}

        {/* Kontrol bawah: Kembali & Lanjut / Kirim */}
        <div className="pt-2 border-t border-[#2E3A40]/10 flex items-center justify-between gap-3">
          {stepIndex > 0 ? (
            <button
              type="button"
              disabled={isSaving}
              onClick={handleBack}
              className="min-h-[46px] px-4 py-2.5 rounded-2xl border border-[#2E3A40]/18 hover:bg-[#2E3A40]/5 disabled:opacity-50 text-sm font-medium text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali</span>
            </button>
          ) : (
            <span />
          )}

          {!isClosingCard ? (
            <button
              type="button"
              disabled={!selectedValue || isSaving}
              onClick={handleNext}
              className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-50 text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <span>Lanjut</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSubmit()}
              className="min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-55 text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              {savingAction === 'submit' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <span>Kirim</span>
              )}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
