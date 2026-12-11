import { useEffect, useState } from 'react';
import { Check, Loader2, Megaphone } from 'lucide-react';
import {
  CURRICULUM_STEPS,
  formatMaterialLabel,
  getStepCurriculum,
} from '../../data/curriculum';
import { saveAnnouncement, updateClassStep } from '../../lib/adminService';
import type { AnnouncementConfig } from '../../types/app';
import { LanternSvg } from '../LanternSvg';
import { AdminConfirmModal } from './AdminConfirmModal';

interface AdminClassTabProps {
  classStep: number;
  announcementConfig: AnnouncementConfig | null;
}

function toDatetimeLocalValue(date: Date | null): string {
  if (!date) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  const y = date.getFullYear();
  const m = pad(date.getMonth() + 1);
  const d = pad(date.getDate());
  const h = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${y}-${m}-${d}T${h}:${min}`;
}

export function AdminClassTab({
  classStep,
  announcementConfig,
}: AdminClassTabProps) {
  const [selectedStep, setSelectedStep] = useState(classStep);
  const [confirmStepOpen, setConfirmStepOpen] = useState(false);
  const [savingStep, setSavingStep] = useState(false);
  const [stepFeedback, setStepFeedback] = useState<string | null>(null);

  const [text, setText] = useState(announcementConfig?.text ?? '');
  const [active, setActive] = useState(announcementConfig?.active ?? false);
  const [untilInput, setUntilInput] = useState(
    toDatetimeLocalValue(announcementConfig?.until ?? null),
  );
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const [announcementFeedback, setAnnouncementFeedback] = useState<string | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedStep(classStep);
  }, [classStep]);

  useEffect(() => {
    if (announcementConfig) {
      setText(announcementConfig.text);
      setActive(announcementConfig.active);
      setUntilInput(toDatetimeLocalValue(announcementConfig.until));
    }
  }, [announcementConfig]);

  const previewCurriculum = getStepCurriculum(selectedStep);

  const handleConfirmStepChange = async () => {
    setSavingStep(true);
    setError(null);
    setStepFeedback(null);
    try {
      await updateClassStep(selectedStep);
      setStepFeedback(`STEP kelas berhasil diperbarui ke STEP ${selectedStep}.`);
      setConfirmStepOpen(false);
    } catch (err) {
      console.error('Gagal menyimpan STEP kelas:', err);
      setError('Gagal memperbarui STEP kelas. Coba lagi.');
    } finally {
      setSavingStep(false);
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAnnouncement(true);
    setError(null);
    setAnnouncementFeedback(null);

    try {
      const parsedUntil = untilInput ? new Date(untilInput) : null;
      if (parsedUntil && Number.isNaN(parsedUntil.getTime())) {
        setError('Tanggal batas pengumuman tidak valid.');
        setSavingAnnouncement(false);
        return;
      }

      await saveAnnouncement({
        text,
        active,
        until: parsedUntil,
      });
      setAnnouncementFeedback('Pengumuman kelas berhasil disimpan.');
    } catch (err) {
      console.error('Gagal menyimpan pengumuman:', err);
      setError('Pengumuman belum tersimpan. Periksa koneksi lalu coba lagi.');
    } finally {
      setSavingAnnouncement(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/35 text-xs sm:text-sm text-[#2E3A40]"
        >
          {error}
        </div>
      )}

      {/* Pengaturan STEP Kelas */}
      <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#E8C872]/35 flex items-center justify-center shrink-0">
            <LanternSvg className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#2E3A40]">
              Lentera Kelas (STEP Aktif)
            </h2>
            <p className="text-xs sm:text-sm text-[#5A6A72] leading-relaxed">
              Mengubah <code className="font-mono">config/class.currentStep</code>{' '}
              langsung mengganti materi Langkah Hari Ini bagi seluruh siswa dan
              mengatur batas minimum STEP yang terbuka.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <label className="flex-1 space-y-1.5">
            <span className="text-xs font-medium text-[#5A6A72]">
              Pilih STEP kelas (2–15)
            </span>
            <select
              value={selectedStep}
              onChange={(e) => setSelectedStep(Number(e.target.value))}
              className="w-full min-h-[46px] px-3.5 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-sm font-medium text-[#2E3A40] tabular-nums cursor-pointer"
            >
              {CURRICULUM_STEPS.map((item) => (
                <option key={item.step} value={item.step}>
                  STEP {item.step} — {item.title}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            disabled={selectedStep === classStep || savingStep}
            onClick={() => setConfirmStepOpen(true)}
            className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-50 text-[#FBF7EE] text-sm font-semibold sm:self-end cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
          >
            Terapkan STEP {selectedStep}
          </button>
        </div>

        {previewCurriculum && (
          <div className="p-4 rounded-2xl bg-[#F6EFE0]/80 border border-[#2E3A40]/10 text-xs sm:text-sm space-y-1">
            <p className="font-semibold text-[#2E3A40]">
              {previewCurriculum.title} ·{' '}
              <span className="text-[#43684B]">
                {previewCurriculum.materials
                  .map((m) => formatMaterialLabel(m.book, m.lesson))
                  .join(' · ')}
              </span>
            </p>
            <p className="text-[#5A6A72]">{previewCurriculum.subtitle}</p>
          </div>
        )}

        {stepFeedback && (
          <p
            role="status"
            className="text-xs font-medium text-[#43684B] inline-flex items-center gap-1.5"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{stepFeedback}</span>
          </p>
        )}
      </section>

      {/* Pengumuman Banner Api Unggun */}
      <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#8FB996]/25 text-[#43684B] flex items-center justify-center shrink-0">
            <Megaphone className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-[#2E3A40]">
              Pengumuman Api Unggun
            </h2>
            <p className="text-xs sm:text-sm text-[#5A6A72]">
              Tampil sebagai banner di halaman utama Api Unggun saat aktif dan
              belum melewati batas waktu.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleSaveAnnouncement(e)} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-announcement-text"
              className="text-xs font-medium text-[#5A6A72]"
            >
              Isi pengumuman (maksimal 500 karakter)
            </label>
            <textarea
              id="admin-announcement-text"
              rows={3}
              maxLength={500}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Contoh: Pekan ini kita berfokus pada Kanji bab 3 sebelum kuis hari Jumat."
              className="w-full p-3.5 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-sm text-[#2E3A40] focus:outline-none focus:border-[#43684B]"
            />
            <p className="text-[11px] text-[#5A6A72] text-right tabular-nums">
              {text.length}/500
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
            <button
              type="button"
              role="switch"
              aria-checked={active}
              onClick={() => setActive((v) => !v)}
              className="min-h-[52px] px-4 py-2.5 rounded-2xl border border-[#2E3A40]/15 bg-[#F6EFE0]/70 flex items-center justify-between gap-3 cursor-pointer"
            >
              <span className="text-sm font-medium text-[#2E3A40]">
                Tampilkan Banner
              </span>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                  active ? 'bg-[#43684B]' : 'bg-[#9DB4C0]/55'
                }`}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-[#FBF7EE] transition-transform ${
                    active ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>

            <label className="space-y-1.5">
              <span className="text-xs font-medium text-[#5A6A72]">
                Berlaku hingga (opsional)
              </span>
              <input
                type="datetime-local"
                value={untilInput}
                onChange={(e) => setUntilInput(e.target.value)}
                className="w-full min-h-[52px] px-3.5 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-sm text-[#2E3A40] tabular-nums"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {untilInput ? (
              <button
                type="button"
                onClick={() => setUntilInput('')}
                className="text-xs text-[#5A6A72] hover:text-[#2E3A40] underline cursor-pointer"
              >
                Hapus batas tanggal
              </button>
            ) : (
              <span className="text-xs text-[#5A6A72]">
                Tanpa batas tanggal (tampil selama sakelar aktif).
              </span>
            )}

            <button
              type="submit"
              disabled={savingAnnouncement}
              className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-55 text-[#FBF7EE] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              {savingAnnouncement && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Simpan Pengumuman</span>
            </button>
          </div>

          {announcementFeedback && (
            <p
              role="status"
              className="text-xs font-medium text-[#43684B] inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{announcementFeedback}</span>
            </p>
          )}
        </form>
      </section>

      <AdminConfirmModal
        open={confirmStepOpen}
        title={`Ubah STEP Kelas ke STEP ${selectedStep}?`}
        description={`Mengubah config/class.currentStep dari STEP ${classStep} ke STEP ${selectedStep} akan langsung mengganti 3 Langkah Hari Ini untuk seluruh siswa, dan membuka minimal hingga STEP ${selectedStep} pada peta perjalanan mereka.\n\nSiswa yang sudah memiliki unlockOverride lebih tinggi tidak akan diturunkan.`}
        confirmLabel={`Ubah ke STEP ${selectedStep}`}
        busy={savingStep}
        onConfirm={() => void handleConfirmStepChange()}
        onCancel={() => setConfirmStepOpen(false)}
      />
    </div>
  );
}
