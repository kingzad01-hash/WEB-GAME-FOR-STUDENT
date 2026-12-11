import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Calendar,
  Check,
  Loader2,
  RotateCcw,
  Swords,
  X,
} from 'lucide-react';
import { CURRICULUM_STEPS } from '../../data/curriculum';
import { SURVEY_QUESTIONS } from '../../data/surveyQuestions';
import {
  fetchStudentDetail,
  resetStudentUsername,
  updateStudentUnlockOverride,
} from '../../lib/adminService';
import { dayKey, previousDayKeyFor } from '../../lib/date';
import type { AdminStudentDetail } from '../../types/app';
import { TravelerAvatarSvg } from '../TravelerAvatarSvg';
import { AdminConfirmModal } from './AdminConfirmModal';

interface AdminStudentDetailModalProps {
  uid: string | null;
  classStep: number;
  onClose: () => void;
  onUpdated: () => void;
}

function getLast30DayKeys(): string[] {
  const keys: string[] = [];
  let cursor = dayKey();
  for (let i = 0; i < 30; i += 1) {
    keys.push(cursor);
    cursor = previousDayKeyFor(cursor);
  }
  return keys.reverse();
}

export function AdminStudentDetailModal({
  uid,
  classStep,
  onClose,
  onUpdated,
}: AdminStudentDetailModalProps) {
  const [detail, setDetail] = useState<AdminStudentDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [overrideInput, setOverrideInput] = useState<string>('');
  const [savingOverride, setSavingOverride] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [resettingName, setResettingName] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    setError(null);
    setActionFeedback(null);
    try {
      const res = await fetchStudentDetail(uid, classStep);
      setDetail(res);
      setOverrideInput(
        typeof res.profile.unlockOverride === 'number'
          ? String(res.profile.unlockOverride)
          : '',
      );
    } catch (err) {
      console.error('Gagal memuat detail siswa:', err);
      setError('Detail siswa belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, [uid, classStep]);

  useEffect(() => {
    if (uid) {
      void loadDetail();
    } else {
      setDetail(null);
    }
  }, [uid, loadDetail]);

  const calendarDays = useMemo(() => getLast30DayKeys(), []);
  const dailyMap = useMemo(() => {
    const map = new Map<string, AdminStudentDetail['dailyRecords'][number]>();
    detail?.dailyRecords.forEach((rec) => map.set(rec.dayKey, rec));
    return map;
  }, [detail]);

  if (!uid) return null;

  const handleSaveOverride = async () => {
    if (!detail) return;
    setSavingOverride(true);
    setError(null);
    setActionFeedback(null);
    try {
      const nextVal = overrideInput === '' ? null : Number(overrideInput);
      await updateStudentUnlockOverride(
        detail.uid,
        nextVal,
        detail.profile.username || detail.profile.email,
      );
      setActionFeedback(
        nextVal === null
          ? 'Override STEP dikosongkan (mengikuti STEP kelas).'
          : `Override STEP siswa disimpan ke STEP ${nextVal}.`,
      );
      await loadDetail();
      onUpdated();
    } catch (err) {
      console.error('Gagal mengubah unlockOverride:', err);
      setError('Gagal memperbarui unlockOverride siswa.');
    } finally {
      setSavingOverride(false);
    }
  };

  const handleConfirmResetUsername = async () => {
    if (!detail) return;
    setResettingName(true);
    setError(null);
    setActionFeedback(null);
    try {
      await resetStudentUsername(detail.uid, detail.profile.usernameLower);
      setResetConfirmOpen(false);
      setActionFeedback(
        'Username dikosongkan. Siswa akan diminta memilih nama baru saat membuka aplikasi.',
      );
      await loadDetail();
      onUpdated();
    } catch (err) {
      console.error('Gagal mereset username:', err);
      setError('Gagal mereset username siswa.');
    } finally {
      setResettingName(false);
    }
  };

  const resolveSurveyLabel = (key: keyof NonNullable<AdminStudentDetail['surveyAnswers']>, val: string) => {
    const q = SURVEY_QUESTIONS.find((item) => item.key === key);
    if (!q) return { question: key, label: val };
    const opt = q.options.find((o) => o.value === val);
    return {
      question: q.question,
      label: opt?.label || val,
    };
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-[#2E3A40]/55 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Detail Siswa"
    >
      <div className="paper-card rounded-t-3xl sm:rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#2E3A40]/10 flex items-center justify-between gap-3 bg-[#F6EFE0]/85">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#43684B]">Detail Pengelana</p>
            <h2 className="text-lg font-semibold text-[#2E3A40] truncate">
              {detail?.profile.username || detail?.profile.email || 'Memuat...'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup detail siswa"
            className="min-w-[44px] min-h-[44px] rounded-2xl hover:bg-[#2E3A40]/8 flex items-center justify-center text-[#2E3A40] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {loading && !detail ? (
            <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#5A6A72]">
              <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
              <span>Membaca catatan perjalanan siswa...</span>
            </div>
          ) : error && !detail ? (
            <p className="text-sm text-[#B45D5D]">{error}</p>
          ) : detail ? (
            <>
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/35 text-xs text-[#2E3A40]"
                >
                  {error}
                </div>
              )}

              {actionFeedback && (
                <div
                  role="status"
                  className="p-3 rounded-2xl bg-[#8FB996]/25 border border-[#43684B]/30 text-xs font-medium text-[#2E3A40] flex items-center gap-2"
                >
                  <Check className="w-4 h-4 text-[#43684B] shrink-0" />
                  <span>{actionFeedback}</span>
                </div>
              )}

              {/* Identitas & Ringkasan */}
              <div className="p-4 rounded-2xl bg-[#F6EFE0]/80 border border-[#2E3A40]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <TravelerAvatarSvg
                    avatarId={detail.profile.avatarId}
                    className="w-12 h-12 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-base font-semibold text-[#2E3A40] truncate">
                      {detail.profile.username || '(belum memilih nama)'}
                    </p>
                    <p className="text-xs text-[#5A6A72] truncate">
                      {detail.profile.email}
                    </p>
                    <p className="text-xs text-[#43684B] font-medium tabular-nums mt-0.5">
                      Level {detail.profile.level} · {detail.profile.xp} XP ·
                      Streak {detail.profile.streak?.count ?? 0} hari
                    </p>
                  </div>
                </div>

                <div className="text-left sm:text-right text-xs text-[#5A6A72] tabular-nums shrink-0 space-y-0.5">
                  <p className="font-semibold text-[#2E3A40]">
                    STEP terbuka: 2–{detail.unlockedMax}
                  </p>
                  <p>
                    Override:{' '}
                    {detail.profile.unlockOverride
                      ? `STEP ${detail.profile.unlockOverride}`
                      : 'Tidak ada'}
                  </p>
                </div>
              </div>

              {/* Aksi Admin: Unlock Override & Reset Username */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl border border-[#2E3A40]/12 bg-[#FBF7EE] space-y-2.5">
                  <p className="text-xs font-semibold text-[#2E3A40]">
                    Buka STEP Khusus (unlockOverride)
                  </p>
                  <div className="flex gap-2">
                    <select
                      value={overrideInput}
                      onChange={(e) => setOverrideInput(e.target.value)}
                      className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-xs font-medium text-[#2E3A40] tabular-nums"
                    >
                      <option value="">Kosong (ikuti kelas)</option>
                      {CURRICULUM_STEPS.map((s) => (
                        <option key={s.step} value={String(s.step)}>
                          STEP {s.step}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={savingOverride}
                      onClick={() => void handleSaveOverride()}
                      className="min-h-[42px] px-3.5 rounded-xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-50 text-[#FBF7EE] text-xs font-semibold cursor-pointer"
                    >
                      {savingOverride ? 'Menyimpan...' : 'Simpan'}
                    </button>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-[#2E3A40]/12 bg-[#FBF7EE] flex flex-col justify-between gap-2.5">
                  <div>
                    <p className="text-xs font-semibold text-[#2E3A40]">
                      Moderasi Nama Panggilan
                    </p>
                    <p className="text-[11px] text-[#5A6A72]">
                      Menghapus username agar siswa memilih ulang nama baru.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!detail.profile.username || resettingName}
                    onClick={() => setResetConfirmOpen(true)}
                    className="min-h-[42px] px-3.5 rounded-xl border border-[#B45D5D]/40 bg-[#E9B7B7]/25 hover:bg-[#E9B7B7]/40 disabled:opacity-45 text-xs font-semibold text-[#9B3B3B] inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset username</span>
                  </button>
                </div>
              </div>

              {/* Kalender 30 Hari Langkah Harian */}
              <div className="p-4 rounded-2xl border border-[#2E3A40]/12 bg-[#FBF7EE] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#43684B]" />
                    <h3 className="text-sm font-semibold text-[#2E3A40]">
                      Kalender 30 Hari Langkah Harian
                    </h3>
                  </div>
                  <span className="text-[11px] text-[#5A6A72] tabular-nums">
                    {detail.dailyRecords.filter((d) => d.allDone).length} hari
                    tuntas
                  </span>
                </div>

                <div className="grid grid-cols-10 gap-1.5">
                  {calendarDays.map((dk) => {
                    const rec = dailyMap.get(dk);
                    const doneCount = rec
                      ? ['kanji', 'kaiwa', 'dokkai'].filter(
                          (k) => rec.tasks[k as 'kanji' | 'kaiwa' | 'dokkai']?.done,
                        ).length
                      : 0;
                    const isAll = rec?.allDone === true;
                    const statusClass = isAll
                      ? 'bg-[#43684B] text-[#FBF7EE] border-[#43684B]'
                      : doneCount > 0
                        ? 'bg-[#E8C872]/55 text-[#2E3A40] border-[#B88C28]/45'
                        : 'bg-[#F6EFE0] text-[#5A6A72] border-[#2E3A40]/12';

                    return (
                      <div
                        key={dk}
                        title={`${dk}: ${isAll ? 'Tuntas (3/3)' : `${doneCount}/3 langkah`}`}
                        className={`h-8 rounded-lg border text-[11px] font-medium tabular-nums flex items-center justify-center ${statusClass}`}
                      >
                        {dk.slice(-2)}
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-[#5A6A72]">
                  Hijau: tuntas 3/3 · Kuning: sebagian · Krem: belum mengerjakan
                </p>
              </div>

              {/* Halaman Buku & Rating Adu Kata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl border border-[#2E3A40]/12 bg-[#FBF7EE] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#2E3A40]">
                    <BookMarked className="w-4 h-4 text-[#B88C28]" />
                    <span>Halaman Buku &amp; Koleksi</span>
                  </div>
                  <p className="text-xs text-[#5A6A72] tabular-nums">
                    Halaman Buku:{' '}
                    <span className="font-semibold text-[#2E3A40]">
                      {detail.badgeIds.length} lencana
                    </span>
                  </p>
                  <p className="text-xs text-[#5A6A72] tabular-nums">
                    Prolog dibaca:{' '}
                    <span className="font-semibold text-[#2E3A40]">
                      {detail.profile.seenPrologue ? 'Sudah' : 'Belum'}
                    </span>
                  </p>
                  <p className="text-xs text-[#5A6A72] tabular-nums">
                    Buku Ungkapan:{' '}
                    <span className="font-semibold text-[#2E3A40]">
                      {detail.hyogenCount} frasa
                    </span>
                  </p>
                  <p className="text-xs text-[#5A6A72] tabular-nums">
                    Kanji SRS:{' '}
                    <span className="font-semibold text-[#2E3A40]">
                      {detail.kanjiMasteredCount} mantap / {detail.kanjiTotalCount}{' '}
                      tercatat
                    </span>
                  </p>
                </div>

                <div className="p-4 rounded-2xl border border-[#2E3A40]/12 bg-[#FBF7EE] space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#2E3A40]">
                    <Swords className="w-4 h-4 text-[#43684B]" />
                    <span>Rating Adu Kata</span>
                  </div>
                  {detail.battleBoard ? (
                    <>
                      <p className="text-lg font-semibold text-[#2E3A40] tabular-nums">
                        {detail.battleBoard.rating} Elo
                      </p>
                      <p className="text-xs text-[#5A6A72] tabular-nums">
                        Menang {detail.battleBoard.wins} · Kalah{' '}
                        {detail.battleBoard.losses} · Seri{' '}
                        {detail.battleBoard.draws}
                      </p>
                    </>
                  ) : (
                    <p className="text-xs text-[#5A6A72]">
                      Belum pernah menyelesaikan duel Adu Kata.
                    </p>
                  )}
                </div>
              </div>

              {/* Progres per Game */}
              <div className="p-4 rounded-2xl border border-[#2E3A40]/12 bg-[#FBF7EE] space-y-2.5">
                <h3 className="text-sm font-semibold text-[#2E3A40] tabular-nums">
                  Progres per Game ({detail.progressItems.length} entri)
                </h3>
                {detail.progressItems.length === 0 ? (
                  <p className="text-xs text-[#5A6A72]">
                    Belum ada progres permainan yang tersimpan.
                  </p>
                ) : (
                  <div className="max-h-48 overflow-y-auto divide-y divide-[#2E3A40]/10">
                    {detail.progressItems.map((item) => (
                      <div
                        key={item.id}
                        className="py-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[#2E3A40] uppercase">
                            {item.game}
                          </span>{' '}
                          <span className="text-[#5A6A72]">
                            · {item.contentId} (STEP {item.stepId})
                          </span>
                        </div>
                        <span className="font-medium text-[#43684B] tabular-nums shrink-0">
                          {item.stars}★ · Skor {item.score}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Hasil Survey Awal */}
              <div className="p-4 rounded-2xl border border-[#2E3A40]/12 bg-[#FBF7EE] space-y-2">
                <h3 className="text-sm font-semibold text-[#2E3A40]">
                  Hasil Survey Awal
                </h3>
                {detail.surveyAnswers ? (
                  <dl className="space-y-1.5 text-xs">
                    {(
                      Object.entries(detail.surveyAnswers) as Array<
                        [keyof typeof detail.surveyAnswers, string]
                      >
                    ).map(([key, val]) => {
                      const info = resolveSurveyLabel(key, val);
                      return (
                        <div key={key} className="pt-1 border-t border-[#2E3A40]/8 first:border-t-0 first:pt-0">
                          <dt className="text-[#5A6A72]">{info.question}</dt>
                          <dd className="font-medium text-[#2E3A40]">{info.label}</dd>
                        </div>
                      );
                    })}
                  </dl>
                ) : (
                  <p className="text-xs text-[#5A6A72]">
                    {detail.profile.onboarding?.surveySkipped
                      ? 'Siswa memilih melewati survey awal.'
                      : 'Belum mengisi survey awal.'}
                  </p>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>

      <AdminConfirmModal
        open={resetConfirmOpen}
        title="Reset Username Siswa?"
        description={`Username "${detail?.profile.username || ''}" akan dilepaskan dari koleksi usernames/ dan dikosongkan pada profil siswa. Saat membuka aplikasi lagi, siswa akan diarahkan ke halaman pemilihan nama baru.`}
        confirmLabel="Reset Username"
        danger
        busy={resettingName}
        onConfirm={() => void handleConfirmResetUsername()}
        onCancel={() => setResetConfirmOpen(false)}
      />
    </div>
  );
}
