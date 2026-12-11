import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  CheckCircle2,
  ClipboardList,
  FileText,
  HelpCircle,
  Languages,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { getRegionById, getStepCurriculum } from '../data/curriculum';
import { loadContentMeta } from '../lib/contentService';
import {
  DOKKAI_MAX_LENSES,
  DokkaiContentUnavailableError,
  calculateDokkaiOutcome,
  finalizeDokkaiCase,
  findDokkaiCaseById,
  getDokkaiDocumentTypeLabel,
  getDokkaiSettingLabel,
  splitDokkaiSentences,
} from '../lib/dokkaiService';
import { isSpeechSupported, speakJapanese } from '../lib/speech';
import type {
  DokkaiCase,
  DokkaiCaseConfig,
  DokkaiClue,
  DokkaiDocument,
  DokkaiDocumentType,
} from '../types/app';
import { DokkaiInvestigatorSvg } from './DokkaiInvestigatorSvg';
import { KaiwaCharacterSvg } from './KaiwaCharacterSvg';

interface DokkaiCasePlayerProps {
  session: DokkaiCaseConfig;
  onExit: () => void;
  onProgressSaved?: () => void;
}

type DokkaiPhase = 'intro' | 'investigate' | 'questions' | 'deduce' | 'solved';

const DOC_STYLE: Record<DokkaiDocumentType, string> = {
  notice: 'bg-[#FBF7EE] border-[#B88C28]/35',
  email: 'bg-[#F6EFE0] border-[#43684B]/30',
  schedule: 'bg-[#F4F7F8] border-[#6F8F9C]/35',
  sign: 'bg-[#F5EFE2] border-[#8D6E53]/35',
  story: 'bg-[#FBF7EE] border-[#2E3A40]/18',
};

function makeSentenceKey(docId: string, sentenceIndex: number): string {
  return `${docId}::${sentenceIndex}`;
}

export function DokkaiCasePlayer({
  session,
  onExit,
  onProgressSaved,
}: DokkaiCasePlayerProps) {
  const { userProfile } = useAuth();
  const defaultFurigana = userProfile?.settings.furigana ?? true;
  const soundEnabled = userProfile?.settings.sound ?? true;

  const [caseData, setCaseData] = useState<DokkaiCase | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [phase, setPhase] = useState<DokkaiPhase>('intro');
  const [showFurigana, setShowFurigana] = useState<boolean>(defaultFurigana);
  const [showSuspectIdNote, setShowSuspectIdNote] = useState<boolean>(false);
  const [speechNotice, setSpeechNotice] = useState<string | null>(null);

  // Petunjuk yang sudah masuk ke Papan Bukti (baik ketuk langsung maupun via Lensa)
  const [foundClueIds, setFoundClueIds] = useState<string[]>([]);
  const [lensClueIds, setLensClueIds] = useState<string[]>([]);
  const [wrongTaps, setWrongTaps] = useState<Record<string, boolean>>({});
  const [tapFeedback, setTapFeedback] = useState<{
    type: 'clue' | 'info' | 'lens';
    text: string;
  } | null>(null);

  // Jawaban pertanyaan pemahaman (questionId -> pilihan terpilih)
  const [questionAnswers, setQuestionAnswers] = useState<
    Record<string, string>
  >({});

  // Penyimpulan akhir
  const [selectedSuspectId, setSelectedSuspectId] = useState<string>('');
  const [selectedSupportingClueIds, setSelectedSupportingClueIds] = useState<
    string[]
  >([]);
  const [wrongDeductions, setWrongDeductions] = useState<number>(0);
  const [deductionError, setDeductionError] = useState<string | null>(null);

  const [savingResult, setSavingResult] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savedOnceRef = useRef(false);

  useEffect(() => {
    setShowFurigana(defaultFurigana);
  }, [defaultFurigana]);

  const resetCaseState = useCallback(() => {
    setPhase('intro');
    setFoundClueIds([]);
    setLensClueIds([]);
    setWrongTaps({});
    setTapFeedback(null);
    setQuestionAnswers({});
    setSelectedSuspectId('');
    setSelectedSupportingClueIds([]);
    setWrongDeductions(0);
    setDeductionError(null);
    setSaveError(null);
    setSpeechNotice(null);
    savedOnceRef.current = false;
  }, []);

  const loadCase = useCallback(
    async (forceMetaRefresh = false) => {
      setLoading(true);
      setUnavailable(false);
      setLoadError(null);

      try {
        if (forceMetaRefresh) {
          await loadContentMeta({ forceRefresh: true });
        }
        const loaded = await findDokkaiCaseById(session.caseId, session.stepId);
        setCaseData(loaded);
        resetCaseState();
      } catch (err) {
        if (err instanceof DokkaiContentUnavailableError) {
          setUnavailable(true);
        } else {
          console.error('Gagal memuat kasus Naskah Kuno:', err);
          setLoadError(
            err instanceof Error
              ? err.message
              : 'Kasus Naskah Kuno belum dapat dibuka saat ini.',
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [session.caseId, session.stepId, resetCaseState],
  );

  useEffect(() => {
    void loadCase();
  }, [loadCase]);

  const clueLookupBySentence = useMemo(() => {
    const map = new Map<string, DokkaiClue>();
    if (!caseData) return map;
    for (const clue of caseData.clues) {
      map.set(makeSentenceKey(clue.docId, clue.sentenceIndex), clue);
    }
    return map;
  }, [caseData]);

  const clueLookupById = useMemo(() => {
    const map = new Map<string, DokkaiClue>();
    if (!caseData) return map;
    for (const clue of caseData.clues) {
      map.set(clue.id, clue);
    }
    return map;
  }, [caseData]);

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

  const handleTapSentence = (doc: DokkaiDocument, sentenceIndex: number) => {
    if (!caseData) return;
    const key = makeSentenceKey(doc.id, sentenceIndex);
    const matchedClue = clueLookupBySentence.get(key);

    if (matchedClue) {
      if (!foundClueIds.includes(matchedClue.id)) {
        setFoundClueIds((prev) => [...prev, matchedClue.id]);
      }
      setTapFeedback({
        type: 'clue',
        text: `Petunjuk ditemukan dan disimpan ke Papan Bukti: ${matchedClue.explanation_id}`,
      });
    } else {
      setWrongTaps((prev) => ({ ...prev, [key]: true }));
      setTapFeedback({
        type: 'info',
        text: 'Kalimat ini hanya informasi umum. Coba periksa kalimat lain yang memuat waktu, nama, atau ciri khusus.',
      });
    }
  };

  const lensesRemaining = Math.max(0, DOKKAI_MAX_LENSES - lensClueIds.length);

  const handleUseLens = (preferredClueIds?: string[]) => {
    if (!caseData || lensesRemaining <= 0) return;

    const unfoundPreferred = (preferredClueIds ?? []).find(
      (cid) => clueLookupById.has(cid) && !foundClueIds.includes(cid),
    );
    const nextClue =
      (unfoundPreferred ? clueLookupById.get(unfoundPreferred) : undefined) ??
      caseData.clues.find((c) => !foundClueIds.includes(c.id));

    if (!nextClue) {
      setTapFeedback({
        type: 'info',
        text: 'Semua petunjuk penting dalam kasus ini sudah ada di Papan Bukti.',
      });
      return;
    }

    setFoundClueIds((prev) =>
      prev.includes(nextClue.id) ? prev : [...prev, nextClue.id],
    );
    setLensClueIds((prev) =>
      prev.includes(nextClue.id) ? prev : [...prev, nextClue.id],
    );
    setTapFeedback({
      type: 'lens',
      text: `Lensa Sora menyorot 1 petunjuk: ${nextClue.explanation_id}`,
    });
  };

  const handleSelectQuestionAnswer = (questionId: string, option: string) => {
    setQuestionAnswers((prev) => ({
      ...prev,
      [questionId]: option,
    }));
  };

  const toggleSupportingClue = (clueId: string) => {
    setDeductionError(null);
    setSelectedSupportingClueIds((prev) =>
      prev.includes(clueId)
        ? prev.filter((id) => id !== clueId)
        : [...prev, clueId],
    );
  };

  const correctAnswerCount = useMemo(() => {
    if (!caseData) return 0;
    return caseData.questions.reduce((acc, q) => {
      return acc + (questionAnswers[q.id] === q.answer ? 1 : 0);
    }, 0);
  }, [caseData, questionAnswers]);

  const manualCluesCount = useMemo(() => {
    const lensSet = new Set(lensClueIds);
    return foundClueIds.filter((id) => !lensSet.has(id)).length;
  }, [foundClueIds, lensClueIds]);

  const outcome = useMemo(() => {
    if (!caseData) {
      return {
        answerPoints: 0,
        cluePoints: 0,
        lensPenalty: 0,
        score: 0,
        stars: 1,
      };
    }
    return calculateDokkaiOutcome({
      correctAnswers: correctAnswerCount,
      totalQuestions: caseData.questions.length,
      foundCluesManual: manualCluesCount,
      totalClues: caseData.clues.length,
      lensesUsed: lensClueIds.length,
      wrongDeductions,
    });
  }, [
    caseData,
    correctAnswerCount,
    manualCluesCount,
    lensClueIds.length,
    wrongDeductions,
  ]);

  const handleSubmitDeduction = async () => {
    if (!caseData) return;
    setDeductionError(null);

    if (!selectedSuspectId) {
      setDeductionError('Pilih salah satu tokoh terduga terlebih dahulu.');
      return;
    }

    if (selectedSupportingClueIds.length === 0) {
      setDeductionError(
        'Pilih minimal satu petunjuk pendukung dari Papan Bukti.',
      );
      return;
    }

    const expectedSuspect = caseData.solution.suspectId;
    const expectedClues =
      caseData.solution.supportingClueIds &&
      caseData.solution.supportingClueIds.length > 0
        ? caseData.solution.supportingClueIds
        : caseData.clues.map((c) => c.id);

    const isSuspectCorrect = selectedSuspectId === expectedSuspect;
    const hasSupportingClue = selectedSupportingClueIds.some((cid) =>
      expectedClues.includes(cid),
    );

    if (!isSuspectCorrect || !hasSupportingClue) {
      setWrongDeductions((prev) => prev + 1);
      if (!isSuspectCorrect) {
        setDeductionError(
          'Hmm, menurut catatan Pak Dedi pelaku yang kamu pilih belum cocok dengan bukti waktu dan ciri di naskah. Periksa lagi Papan Bukti!',
        );
      } else {
        setDeductionError(
          'Pelakunya sudah tepat, tetapi petunjuk pendukung yang dipilih belum langsung membuktikan perannya. Coba pilih petunjuk kunci lainnya.',
        );
      }
      return;
    }

    // Berhasil menyimpulkan kasus!
    setPhase('solved');
    if (savedOnceRef.current) return;
    savedOnceRef.current = true;

    const finalOutcome = calculateDokkaiOutcome({
      correctAnswers: correctAnswerCount,
      totalQuestions: caseData.questions.length,
      foundCluesManual: manualCluesCount,
      totalClues: caseData.clues.length,
      lensesUsed: lensClueIds.length,
      wrongDeductions,
    });

    setSavingResult(true);
    setSaveError(null);
    try {
      await finalizeDokkaiCase(
        caseData,
        finalOutcome.stars,
        finalOutcome.score,
      );
      session.onFinish?.({
        stars: finalOutcome.stars,
        score: finalOutcome.score,
      });
      onProgressSaved?.();
    } catch (err) {
      console.error('Gagal menyimpan hasil Naskah Kuno:', err);
      setSaveError(
        'Hasil penyelidikan belum tersimpan. Periksa koneksimu lalu coba ulangi.',
      );
    } finally {
      setSavingResult(false);
    }
  };

  if (loading) {
    return (
      <div className="paper-card rounded-3xl p-8 flex flex-col items-center justify-center gap-3 min-h-[260px]">
        <Loader2 className="w-6 h-6 animate-spin text-[#43684B]" />
        <p className="text-sm text-[#5A6A72]">
          Membuka arsip Naskah Kuno...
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
          Kasus membaca untuk STEP {session.stepId} belum tersedia.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold cursor-pointer whitespace-nowrap"
        >
          Kembali ke Daftar Kasus
        </button>
      </div>
    );
  }

  if (loadError || !caseData) {
    return (
      <div className="paper-card rounded-3xl p-6 sm:p-8 space-y-4 max-w-xl mx-auto">
        <h2 className="text-xl font-semibold text-[#2E3A40]">
          Kasus Belum Dapat Dibuka
        </h2>
        <p className="text-sm text-[#5A6A72] leading-relaxed">
          {loadError || 'Naskah untuk kasus ini belum ditemukan.'}
        </p>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void loadCase(true)}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold cursor-pointer whitespace-nowrap"
          >
            Coba Lagi
          </button>
          <button
            type="button"
            onClick={onExit}
            className="min-h-[44px] px-5 py-2.5 rounded-2xl border border-[#2E3A40]/20 hover:bg-[#2E3A40]/5 text-[#2E3A40] text-sm font-medium cursor-pointer whitespace-nowrap"
          >
            Kembali ke Daftar Kasus
          </button>
        </div>
      </div>
    );
  }

  const stepMeta = getStepCurriculum(caseData.stepId);
  const region = getRegionById(stepMeta?.regionId ?? 'desa_awal');
  const settingLabel = getDokkaiSettingLabel(caseData.setting);
  const answeredCount = Object.keys(questionAnswers).length;
  const culprit = caseData.suspects.find(
    (s) => s.id === caseData.solution.suspectId,
  );

  // Helper merender teks dokumen (JP + Furigana bila toggle aktif)
  const renderDocumentSentences = (doc: DokkaiDocument) => {
    const jpSentences = splitDokkaiSentences(doc.jp);
    const furiSentences = splitDokkaiSentences(doc.furigana);

    return (
      <div className="space-y-3">
        {jpSentences.map((sentence, idx) => {
          const key = makeSentenceKey(doc.id, idx);
          const clue = clueLookupBySentence.get(key);
          const isFound = clue ? foundClueIds.includes(clue.id) : false;
          const isWrongTapped = Boolean(wrongTaps[key]);
          const furi = furiSentences[idx];
          const hasDistinctFuri =
            Boolean(furi) &&
            furi.replace(/[\s\u3000]+/g, '') !==
              sentence.replace(/[\s\u3000]+/g, '');

          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleTapSentence(doc, idx)}
              className={`w-full min-h-[52px] text-left rounded-2xl p-3.5 sm:p-4 border transition-colors cursor-pointer space-y-1.5 ${
                isFound
                  ? 'bg-[#8FB996]/26 border-[#43684B] ring-1 ring-[#43684B]/40'
                  : isWrongTapped
                    ? 'bg-[#FBF7EE]/60 border-[#2E3A40]/12 opacity-80'
                    : 'bg-[#FBF7EE]/85 border-[#2E3A40]/12 hover:border-[#43684B]/55 hover:bg-[#8FB996]/12'
              }`}
            >
              {showFurigana && hasDistinctFuri && (
                <p className="font-jp text-xs sm:text-sm text-[#5A6A72] leading-relaxed">
                  {furi}
                </p>
              )}
              <p className="font-jp text-lg sm:text-xl font-medium text-[#2E3A40] leading-[2.05] tracking-[0.01em]">
                {sentence}
              </p>
              {isFound && clue && (
                <p className="text-xs font-medium text-[#43684B] inline-flex items-center gap-1.5 pt-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Tersimpan di Papan Bukti</span>
                </p>
              )}
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      {/* Bar atas: kembali, toggle furigana, dan jumlah lensa */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="min-h-[44px] px-3 rounded-xl text-sm font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 inline-flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Daftar Kasus</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFurigana((prev) => !prev)}
            aria-pressed={showFurigana}
            className={`min-h-[44px] px-3.5 py-2 rounded-2xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
              showFurigana
                ? 'bg-[#43684B] border-[#43684B] text-[#FBF7EE]'
                : 'bg-[#FBF7EE] border-[#2E3A40]/18 text-[#2E3A40]'
            }`}
          >
            <Languages className="w-4 h-4" />
            <span>Furigana: {showFurigana ? 'Aktif' : 'Mati'}</span>
          </button>

          <div className="min-h-[44px] px-3.5 py-2 rounded-2xl bg-[#FBF7EE] border border-[#2E3A40]/15 inline-flex items-center gap-1.5 text-xs font-semibold text-[#2E3A40] tabular-nums">
            <Search className="w-4 h-4 text-[#B88C28]" />
            <span>
              Lensa: {lensesRemaining}/{DOKKAI_MAX_LENSES}
            </span>
          </div>
        </div>
      </div>

      {/* Header Judul Kasus & Navigasi Fase */}
      <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#43684B] tabular-nums">
              {region.name} · {settingLabel} · STEP {caseData.stepId}
              {caseData.mini ? ' · Kasus Mini' : ''}
            </p>
            <h1 className="text-xl sm:text-2xl font-semibold text-[#2E3A40]">
              {caseData.title_id}
            </h1>
          </div>

          <div className="text-xs text-[#5A6A72] tabular-nums shrink-0">
            Papan Bukti: {foundClueIds.length}/{caseData.clues.length} · Soal:{' '}
            {answeredCount}/{caseData.questions.length}
          </div>
        </div>

        {phase !== 'intro' && phase !== 'solved' && (
          <div
            role="tablist"
            aria-label="Langkah penyelidikan Naskah Kuno"
            className="grid grid-cols-3 gap-2 pt-2 border-t border-[#2E3A40]/10"
          >
            <button
              type="button"
              role="tab"
              aria-selected={phase === 'investigate'}
              onClick={() => setPhase('investigate')}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                phase === 'investigate'
                  ? 'bg-[#43684B] border-[#43684B] text-[#FBF7EE]'
                  : 'bg-[#F6EFE0] border-[#2E3A40]/15 text-[#2E3A40]'
              }`}
            >
              <FileText className="w-4 h-4 shrink-0" />
              <span>Naskah &amp; Bukti</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={phase === 'questions'}
              onClick={() => setPhase('questions')}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                phase === 'questions'
                  ? 'bg-[#43684B] border-[#43684B] text-[#FBF7EE]'
                  : 'bg-[#F6EFE0] border-[#2E3A40]/15 text-[#2E3A40]'
              }`}
            >
              <HelpCircle className="w-4 h-4 shrink-0" />
              <span>Pertanyaan</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={phase === 'deduce'}
              onClick={() => setPhase('deduce')}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                phase === 'deduce'
                  ? 'bg-[#43684B] border-[#43684B] text-[#FBF7EE]'
                  : 'bg-[#F6EFE0] border-[#2E3A40]/15 text-[#2E3A40]'
              }`}
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>Simpulkan</span>
            </button>
          </div>
        )}
      </section>

      {/* FASE 1: PENGANTAR SINGKAT */}
      {phase === 'intro' && (
        <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row items-center gap-5 bg-[#F6EFE0]/85 rounded-2xl border border-[#2E3A40]/12 p-5">
            <div className="flex items-center gap-2 shrink-0">
              <DokkaiInvestigatorSvg
                character="sora"
                mood="idle"
                className="w-20 h-20"
              />
              <DokkaiInvestigatorSvg
                character="dedi"
                mood="idle"
                className="w-20 h-20"
              />
            </div>
            <div className="space-y-1.5 text-center sm:text-left">
              <p className="text-xs font-semibold text-[#43684B]">
                Sora Minato &amp; Pak Dedi · Pengantar Kasus
              </p>
              <p className="text-sm sm:text-base text-[#2E3A40] leading-relaxed">
                {caseData.intro_id ||
                  `Sebuah naskah penting ditemukan di ${settingLabel}. Mari kita baca catatannya bersama untuk mengungkap apa yang sebenarnya terjadi!`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-4 space-y-1">
              <p className="text-xs text-[#5A6A72]">1. Periksa Naskah</p>
              <p className="font-semibold text-[#2E3A40] tabular-nums">
                {caseData.documents.length} Dokumen
              </p>
              <p className="text-xs text-[#5A6A72]">
                Ketuk kalimat penting untuk menyimpannya ke Papan Bukti.
              </p>
            </div>
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-4 space-y-1">
              <p className="text-xs text-[#5A6A72]">2. Jawab Pemahaman</p>
              <p className="font-semibold text-[#2E3A40] tabular-nums">
                {caseData.questions.length} Soal Bacaan
              </p>
              <p className="text-xs text-[#5A6A72]">
                Pakai hingga {DOKKAI_MAX_LENSES} Lensa bila butuh bantuan
                menemukan petunjuk.
              </p>
            </div>
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-4 space-y-1">
              <p className="text-xs text-[#5A6A72]">3. Tentukan Pelaku</p>
              <p className="font-semibold text-[#2E3A40] tabular-nums">
                {caseData.suspects.length} Terduga
              </p>
              <p className="text-xs text-[#5A6A72]">
                Cocokkan pelaku dengan petunjuk di Papan Bukti.
              </p>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setPhase('investigate')}
              className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm sm:text-base font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>Mulai Penyelidikan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </section>
      )}

      {/* FASE 2: NASKAH & PAPAN BUKTI */}
      {phase === 'investigate' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Kolom Dokumen Jepang */}
          <div className="lg:col-span-7 space-y-4">
            {tapFeedback && (
              <div
                role="status"
                className={`rounded-2xl border p-4 text-sm leading-relaxed flex items-start gap-3 ${
                  tapFeedback.type === 'clue'
                    ? 'bg-[#8FB996]/22 border-[#43684B]/40 text-[#2E3A40]'
                    : tapFeedback.type === 'lens'
                      ? 'bg-[#E8C872]/25 border-[#B88C28]/40 text-[#2E3A40]'
                      : 'bg-[#F6EFE0] border-[#2E3A40]/15 text-[#5A6A72]'
                }`}
              >
                <DokkaiInvestigatorSvg
                  character={tapFeedback.type === 'clue' ? 'sora' : 'dedi'}
                  mood={tapFeedback.type === 'clue' ? 'terungkap' : 'berpikir'}
                  className="w-12 h-12 shrink-0"
                />
                <p>{tapFeedback.text}</p>
              </div>
            )}

            {caseData.documents.map((doc) => {
              const allText = splitDokkaiSentences(doc.jp).join(' ');
              return (
                <article
                  key={doc.id}
                  className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${DOC_STYLE[doc.type]}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#2E3A40]/12">
                    <div>
                      <p className="text-xs font-medium text-[#43684B]">
                        {getDokkaiDocumentTypeLabel(doc.type)}
                      </p>
                      <h2 className="text-base sm:text-lg font-semibold text-[#2E3A40]">
                        {doc.title_id || getDokkaiDocumentTypeLabel(doc.type)}
                      </h2>
                    </div>

                    {isSpeechSupported() && (
                      <button
                        type="button"
                        onClick={() => handleSpeak(allText)}
                        aria-label={`Dengarkan bacaan ${doc.title_id ?? doc.type}`}
                        className="min-h-[42px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#FBF7EE] hover:border-[#43684B]/50 text-xs font-medium text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <Volume2 className="w-4 h-4 text-[#43684B]" />
                        <span>Baca Audio</span>
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-[#5A6A72]">
                    Ketuk kalimat yang memuat petunjuk penting:
                  </p>

                  {renderDocumentSentences(doc)}
                </article>
              );
            })}

            {speechNotice && (
              <p className="text-xs text-[#8D6526]" role="status">
                {speechNotice}
              </p>
            )}
          </div>

          {/* Kolom Papan Bukti & Lensa */}
          <aside className="lg:col-span-5 space-y-4">
            <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-5 h-5 text-[#43684B]" />
                  <h2 className="text-lg font-semibold text-[#2E3A40]">
                    Papan Bukti
                  </h2>
                </div>
                <span className="text-xs font-semibold text-[#43684B] tabular-nums">
                  {foundClueIds.length}/{caseData.clues.length}
                </span>
              </div>

              {foundClueIds.length === 0 ? (
                <p className="text-xs sm:text-sm text-[#5A6A72] leading-relaxed rounded-2xl bg-[#F6EFE0]/80 border border-dashed border-[#2E3A40]/20 p-4">
                  Belum ada bukti terkumpul. Ketuk kalimat mencurigakan pada
                  naskah di samping untuk mencatatnya di sini.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {foundClueIds.map((cid, idx) => {
                    const clue = clueLookupById.get(cid);
                    if (!clue) return null;
                    const doc = caseData.documents.find(
                      (d) => d.id === clue.docId,
                    );
                    const sentenceText = doc
                      ? splitDokkaiSentences(doc.jp)[clue.sentenceIndex]
                      : '';

                    return (
                      <li
                        key={cid}
                        className="rounded-2xl bg-[#F6EFE0] border border-[#43684B]/30 p-3.5 space-y-1"
                      >
                        <p className="text-[11px] font-semibold text-[#43684B] tabular-nums">
                          Bukti #{idx + 1} ·{' '}
                          {doc?.title_id || 'Naskah'}
                        </p>
                        {sentenceText && (
                          <p className="font-jp text-sm font-medium text-[#2E3A40]">
                            {sentenceText}
                          </p>
                        )}
                        <p className="text-xs text-[#5A6A72] leading-relaxed">
                          {clue.explanation_id}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}

              <div className="pt-2 border-t border-[#2E3A40]/10 space-y-2.5">
                <button
                  type="button"
                  disabled={
                    lensesRemaining <= 0 ||
                    foundClueIds.length >= caseData.clues.length
                  }
                  onClick={() => handleUseLens()}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl border border-[#B88C28]/45 bg-[#E8C872]/22 hover:bg-[#E8C872]/38 disabled:opacity-45 text-xs sm:text-sm font-semibold text-[#2E3A40] inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Search className="w-4 h-4 text-[#8D6526]" />
                  <span>
                    Pakai 1 Lensa ({lensesRemaining} tersisa)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPhase('questions')}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Lanjut ke Pertanyaan</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </section>
          </aside>
        </div>
      )}

      {/* FASE 3: PERTANYAAN PEMAHAMAN (GAYA JFT) */}
      {phase === 'questions' && (
        <div className="space-y-4">
          {tapFeedback && tapFeedback.type === 'lens' && (
            <div
              role="status"
              className="rounded-2xl border border-[#B88C28]/40 bg-[#E8C872]/22 p-4 text-sm text-[#2E3A40]"
            >
              {tapFeedback.text}
            </div>
          )}

          {caseData.questions.map((q, qIdx) => {
            const picked = questionAnswers[q.id];
            const isAnswered = Boolean(picked);
            const isCorrect = picked === q.answer;
            const relatedFound = q.clueIds.filter((cid) =>
              foundClueIds.includes(cid),
            );
            const hasUnfoundRelated = q.clueIds.some(
              (cid) => !foundClueIds.includes(cid),
            );

            return (
              <section
                key={q.id}
                className="paper-card rounded-3xl p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#43684B] tabular-nums">
                      Pertanyaan {qIdx + 1} dari {caseData.questions.length}
                    </p>
                    <h2 className="text-base sm:text-lg font-semibold text-[#2E3A40]">
                      {q.prompt_id}
                    </h2>
                  </div>

                  {hasUnfoundRelated && lensesRemaining > 0 && !isAnswered && (
                    <button
                      type="button"
                      onClick={() => handleUseLens(q.clueIds)}
                      className="min-h-[40px] px-3 rounded-xl border border-[#B88C28]/45 bg-[#E8C872]/20 hover:bg-[#E8C872]/35 text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <Search className="w-3.5 h-3.5 text-[#8D6526]" />
                      <span>Lensa Petunjuk</span>
                    </button>
                  )}
                </div>

                {relatedFound.length > 0 && (
                  <div className="rounded-2xl bg-[#F6EFE0] border border-[#43684B]/25 p-3 space-y-1">
                    <p className="text-[11px] font-semibold text-[#43684B]">
                      Catatan dari Papan Bukti:
                    </p>
                    {relatedFound.map((cid) => {
                      const c = clueLookupById.get(cid);
                      return c ? (
                        <p key={cid} className="text-xs text-[#2E3A40]">
                          • {c.explanation_id}
                        </p>
                      ) : null;
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt) => {
                    const selected = picked === opt;
                    const optIsRight = opt === q.answer;
                    let cls =
                      'bg-[#F6EFE0]/70 border-[#2E3A40]/16 hover:border-[#43684B]/55 text-[#2E3A40]';
                    if (isAnswered) {
                      if (optIsRight) {
                        cls =
                          'bg-[#8FB996]/28 border-[#43684B] text-[#2E3A40] font-semibold';
                      } else if (selected) {
                        cls =
                          'bg-[#E9B7B7]/35 border-[#B45D5D] text-[#2E3A40]';
                      } else {
                        cls =
                          'bg-[#F6EFE0]/45 border-[#2E3A40]/10 text-[#5A6A72]';
                      }
                    }

                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={isAnswered}
                        onClick={() => handleSelectQuestionAnswer(q.id, opt)}
                        className={`min-h-[50px] p-3.5 rounded-2xl border text-left text-sm transition-colors ${
                          isAnswered ? 'cursor-default' : 'cursor-pointer'
                        } ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>

                {isAnswered && (
                  <div
                    className={`rounded-2xl border p-3.5 text-xs sm:text-sm leading-relaxed ${
                      isCorrect
                        ? 'bg-[#8FB996]/18 border-[#43684B]/35 text-[#2E3A40]'
                        : 'bg-[#E9B7B7]/22 border-[#B45D5D]/35 text-[#2E3A40]'
                    }`}
                  >
                    <p className="font-semibold">
                      {isCorrect
                        ? 'Benar!'
                        : `Belum tepat — jawaban yang benar: ${q.answer}`}
                    </p>
                    <p className="mt-1 text-[#2E3A40]/90">{q.explanation_id}</p>
                  </div>
                )}
              </section>
            );
          })}

          <div className="paper-card rounded-3xl p-5 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setPhase('investigate')}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl border border-[#2E3A40]/18 hover:bg-[#2E3A40]/5 text-sm font-medium text-[#2E3A40] inline-flex items-center gap-2 cursor-pointer"
            >
              <BookOpenText className="w-4 h-4" />
              <span>Lihat Naskah Lagi</span>
            </button>

            <button
              type="button"
              onClick={() => setPhase('deduce')}
              className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <span>Lanjut ke Penyimpulan</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* FASE 4: PENYIMPULAN (PILIH PELAKU + BUKTI PENDUKUNG) */}
      {phase === 'deduce' && (
        <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <DokkaiInvestigatorSvg
                character="sora"
                mood="berpikir"
                className="w-16 h-16 shrink-0"
              />
              <div>
                <p className="text-xs font-medium text-[#43684B]">
                  Langkah Akhir · Penyimpulan Kasus
                </p>
                <h2 className="text-xl font-semibold text-[#2E3A40]">
                  Siapa pelakunya dan bukti apa yang mendukung?
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSuspectIdNote((prev) => !prev)}
              className="min-h-[40px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#F6EFE0] text-xs font-medium text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto whitespace-nowrap"
            >
              <Languages className="w-3.5 h-3.5 text-[#43684B]" />
              <span>
                {showSuspectIdNote ? 'Tutup arti profil' : 'Lihat arti profil'}
              </span>
            </button>
          </div>

          {/* 1. Pilih Pelaku */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-[#2E3A40]">
              1. Pilih Terduga Pelaku:
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {caseData.suspects.map((suspect) => {
                const selected = selectedSuspectId === suspect.id;
                const hasFuri =
                  Boolean(suspect.profile_furigana) &&
                  suspect.profile_furigana!.replace(/[\s\u3000]+/g, '') !==
                    suspect.profile_jp.replace(/[\s\u3000]+/g, '');

                return (
                  <button
                    key={suspect.id}
                    type="button"
                    onClick={() => {
                      setSelectedSuspectId(suspect.id);
                      setDeductionError(null);
                    }}
                    aria-pressed={selected}
                    className={`rounded-2xl border p-4 text-left transition-colors flex flex-col gap-3 cursor-pointer ${
                      selected
                        ? 'bg-[#8FB996]/26 border-[#43684B] ring-1 ring-[#43684B]'
                        : 'bg-[#F6EFE0]/80 border-[#2E3A40]/15 hover:border-[#43684B]/50'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <KaiwaCharacterSvg
                        character={{
                          name: suspect.name,
                          look: suspect.look ?? 'villager',
                          cloakColor: suspect.cloakColor,
                          hairColor: suspect.hairColor,
                          accentColor: suspect.accentColor,
                        }}
                        expression={selected ? 'senang' : 'netral'}
                        className="w-16 h-16 shrink-0"
                      />
                      <span className="text-base font-semibold text-[#2E3A40]">
                        {suspect.name}
                      </span>
                    </div>

                    <div className="space-y-1">
                      {showFurigana && hasFuri && (
                        <p className="font-jp text-xs text-[#5A6A72]">
                          {suspect.profile_furigana}
                        </p>
                      )}
                      <p className="font-jp text-sm text-[#2E3A40] leading-relaxed">
                        {suspect.profile_jp}
                      </p>
                      {showSuspectIdNote && suspect.profile_id && (
                        <p className="text-xs text-[#43684B] pt-1">
                          {suspect.profile_id}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Pilih Petunjuk Pendukung */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#2E3A40]">
                2. Pilih Petunjuk Pendukung dari Papan Bukti:
              </h3>
              {foundClueIds.length === 0 && lensesRemaining > 0 && (
                <button
                  type="button"
                  onClick={() => handleUseLens()}
                  className="text-xs font-semibold text-[#8D6526] underline cursor-pointer"
                >
                  Pakai Lensa untuk membuka 1 bukti
                </button>
              )}
            </div>

            {foundClueIds.length === 0 ? (
              <div className="rounded-2xl bg-[#F6EFE0] border border-dashed border-[#2E3A40]/20 p-4 space-y-2">
                <p className="text-sm text-[#5A6A72]">
                  Papan Buktimu masih kosong. Kembali ke naskah untuk mengetuk
                  kalimat petunjuk agar dapat memilih bukti pendukung.
                </p>
                <button
                  type="button"
                  onClick={() => setPhase('investigate')}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-[#43684B]/40 text-xs font-semibold text-[#43684B] cursor-pointer"
                >
                  Kembali ke Naskah
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2.5">
                {foundClueIds.map((cid) => {
                  const clue = clueLookupById.get(cid);
                  if (!clue) return null;
                  const doc = caseData.documents.find(
                    (d) => d.id === clue.docId,
                  );
                  const sentenceText = doc
                    ? splitDokkaiSentences(doc.jp)[clue.sentenceIndex]
                    : '';
                  const checked = selectedSupportingClueIds.includes(cid);

                  return (
                    <button
                      key={cid}
                      type="button"
                      aria-pressed={checked}
                      onClick={() => toggleSupportingClue(cid)}
                      className={`w-full min-h-[52px] rounded-2xl border p-4 text-left transition-colors cursor-pointer space-y-1 ${
                        checked
                          ? 'bg-[#8FB996]/26 border-[#43684B] ring-1 ring-[#43684B]'
                          : 'bg-[#F6EFE0]/80 border-[#2E3A40]/15 hover:border-[#43684B]/50'
                      }`}
                    >
                      {sentenceText && (
                        <p className="font-jp text-sm sm:text-base font-medium text-[#2E3A40]">
                          {sentenceText}
                        </p>
                      )}
                      <p className="text-xs text-[#5A6A72]">
                        {clue.explanation_id}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {deductionError && (
            <p
              role="alert"
              className="rounded-2xl bg-[#E9B7B7]/28 border border-[#B45D5D]/40 p-4 text-sm text-[#2E3A40]"
            >
              {deductionError}
            </p>
          )}

          <div className="pt-2 border-t border-[#2E3A40]/10 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setPhase('questions')}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl border border-[#2E3A40]/18 hover:bg-[#2E3A40]/5 text-sm font-medium text-[#2E3A40] cursor-pointer"
            >
              Kembali ke Pertanyaan
            </button>

            <button
              type="button"
              disabled={foundClueIds.length === 0}
              onClick={() => void handleSubmitDeduction()}
              className="min-h-[48px] px-6 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-50 text-[#FBF7EE] text-sm sm:text-base font-semibold inline-flex items-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>Ungkap Pelaku</span>
            </button>
          </div>
        </section>
      )}

      {/* FASE 5: PENGUNGKAPAN & PENJELASAN + SKOR BINTANG */}
      {phase === 'solved' && (
        <section className="paper-card rounded-3xl p-6 sm:p-8 space-y-6 animate-dokkai-reveal">
          <div className="rounded-3xl bg-[#E8C872]/20 border border-[#D4942A]/35 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="flex items-center -space-x-3 shrink-0">
                <DokkaiInvestigatorSvg
                  character="sora"
                  mood="terungkap"
                  className="w-18 h-18"
                />
                <DokkaiInvestigatorSvg
                  character="dedi"
                  mood="terungkap"
                  className="w-18 h-18"
                />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[#8D6526]">
                  Misteri Terungkap!
                </p>
                <h2 className="text-xl sm:text-2xl font-semibold text-[#2E3A40]">
                  Pelakunya adalah {culprit?.name ?? caseData.solution.suspectId}
                </h2>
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

          <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/14 p-5 space-y-2">
            <h3 className="text-sm font-semibold text-[#43684B]">
              Penjelasan Penyelesaian Kasus
            </h3>
            <p className="text-sm sm:text-base text-[#2E3A40] leading-relaxed">
              {caseData.solution.reasoning_id}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-3.5 text-center">
              <p className="text-xs text-[#5A6A72]">Skor Akhir</p>
              <p className="text-xl font-semibold text-[#2E3A40] tabular-nums mt-0.5">
                {outcome.score}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-3.5 text-center">
              <p className="text-xs text-[#5A6A72]">Jawaban Benar</p>
              <p className="text-xl font-semibold text-[#43684B] tabular-nums mt-0.5">
                {correctAnswerCount}/{caseData.questions.length}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-3.5 text-center">
              <p className="text-xs text-[#5A6A72]">Bukti Mandiri</p>
              <p className="text-xl font-semibold text-[#2E3A40] tabular-nums mt-0.5">
                {manualCluesCount}/{caseData.clues.length}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 p-3.5 text-center">
              <p className="text-xs text-[#5A6A72]">Lensa Terpakai</p>
              <p className="text-xl font-semibold text-[#8D6526] tabular-nums mt-0.5">
                {lensClueIds.length}
              </p>
            </div>
          </div>

          {savingResult && (
            <p className="text-xs text-[#5A6A72] inline-flex items-center gap-1.5">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Menyimpan hasil penyelidikan...
            </p>
          )}
          {saveError && (
            <p className="text-xs text-[#B45D5D]" role="alert">
              {saveError}
            </p>
          )}

          <div className="pt-2 border-t border-[#2E3A40]/10 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={resetCaseState}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl border border-[#2E3A40]/18 hover:bg-[#2E3A40]/5 text-[#2E3A40] text-sm font-medium inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Ulangi Kasus</span>
            </button>

            <button
              type="button"
              onClick={onExit}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] text-[#FBF7EE] text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              Kembali ke Daftar Kasus
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
