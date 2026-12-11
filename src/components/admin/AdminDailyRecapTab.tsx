import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import {
  downloadDailyRecapCsv,
  fetchDailyRecap,
} from '../../lib/adminService';
import { dayKey } from '../../lib/date';
import type { AdminDailyRecapData } from '../../types/app';
import { TravelerAvatarSvg } from '../TravelerAvatarSvg';

type RecapFilter = 'all' | 'missed3' | 'unfinished' | 'finished';

export function AdminDailyRecapTab({ classStep }: { classStep: number }) {
  const [selectedDay, setSelectedDay] = useState(() => dayKey());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recap, setRecap] = useState<AdminDailyRecapData | null>(null);
  const [filter, setFilter] = useState<RecapFilter>('all');
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDailyRecap(selectedDay, classStep);
      setRecap(res);
    } catch (err) {
      console.error('Gagal memuat rekap harian:', err);
      setError('Rekap harian belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, [selectedDay, classStep]);

  useEffect(() => {
    void load();
  }, [load]);

  const missedThreeCount =
    recap?.unfinished.filter((u) => u.missedThreeDays).length ?? 0;

  const handleExport = async () => {
    if (!recap) return;
    setExporting(true);
    try {
      await downloadDailyRecapCsv(recap);
    } finally {
      setExporting(false);
    }
  };

  const visibleUnfinished =
    recap?.unfinished.filter((u) =>
      filter === 'missed3' ? u.missedThreeDays : filter !== 'finished',
    ) ?? [];
  const visibleFinished =
    filter === 'unfinished' || filter === 'missed3' ? [] : recap?.finished ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#2E3A40]">
            Rekap Harian
          </h2>
          <p className="text-xs text-[#5A6A72] tabular-nums">
            Perbandingan seluruh siswa dengan catatan Langkah Hari Ini ({selectedDay} WIB)
          </p>
        </div>

        <button
          type="button"
          disabled={!recap || loading || exporting}
          onClick={() => void handleExport()}
          className="min-h-[44px] px-3.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-50 text-[#FBF7EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Ekspor CSV</span>
        </button>
      </div>

      {/* Pemilih Tanggal */}
      <div className="paper-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <label className="text-xs font-medium text-[#5A6A72]" htmlFor="recap-date">
            Tanggal (WIB):
          </label>
          <input
            id="recap-date"
            type="date"
            value={selectedDay}
            max={dayKey()}
            onChange={(e) => {
              if (e.target.value) setSelectedDay(e.target.value);
            }}
            className="min-h-[42px] px-3 rounded-xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-sm font-medium text-[#2E3A40] tabular-nums"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedDay(dayKey())}
            className="min-h-[40px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#F6EFE0] text-xs font-medium text-[#2E3A40] cursor-pointer"
          >
            Hari ini
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="min-h-[40px] px-3 rounded-xl border border-[#2E3A40]/15 bg-[#F6EFE0] text-xs font-medium text-[#2E3A40] cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/35 text-xs text-[#2E3A40]"
        >
          {error}
        </div>
      )}

      {loading && !recap ? (
        <div className="paper-card rounded-3xl p-8 flex items-center justify-center gap-2 text-sm text-[#5A6A72]">
          <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
          <span>Memeriksa rekap harian...</span>
        </div>
      ) : recap ? (
        <>
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <div className="paper-card rounded-2xl p-3.5">
              <p className="text-[11px] text-[#5A6A72]">Selesai</p>
              <p className="text-xl font-semibold text-[#43684B] tabular-nums">
                {recap.finished.length}
              </p>
            </div>
            <div className="paper-card rounded-2xl p-3.5">
              <p className="text-[11px] text-[#5A6A72]">Belum Selesai</p>
              <p className="text-xl font-semibold text-[#2E3A40] tabular-nums">
                {recap.unfinished.length}
              </p>
            </div>
            <div className="paper-card rounded-2xl p-3.5 border-[#B45D5D]/35 bg-[#E9B7B7]/18">
              <p className="text-[11px] text-[#9B3B3B]">Absen 3+ Hari</p>
              <p className="text-xl font-semibold text-[#9B3B3B] tabular-nums">
                {missedThreeCount}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: 'Semua' },
                { id: 'missed3', label: `Belum 3+ Hari (${missedThreeCount})` },
                { id: 'unfinished', label: `Belum Selesai (${recap.unfinished.length})` },
                { id: 'finished', label: `Selesai (${recap.finished.length})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  filter === opt.id
                    ? 'bg-[#43684B] border-[#43684B] text-[#FBF7EE]'
                    : 'bg-[#FBF7EE] border-[#2E3A40]/15 text-[#2E3A40]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Daftar Belum Selesai */}
          {visibleUnfinished.length > 0 && (
            <section className="paper-card rounded-3xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#2E3A40]">
                Belum Selesai ({visibleUnfinished.length})
              </h3>
              <div className="divide-y divide-[#2E3A40]/10">
                {visibleUnfinished.map((item) => (
                  <div
                    key={item.uid}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <TravelerAvatarSvg
                        avatarId={item.avatarId}
                        className="w-9 h-9 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#2E3A40] truncate">
                          {item.username}
                        </p>
                        <p className="text-xs text-[#5A6A72] truncate">
                          {item.email}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      {item.missedThreeDays ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#9B3B3B]">
                          <AlertCircle className="w-3.5 h-3.5" />
                          <span>3+ hari belum selesai</span>
                        </span>
                      ) : (
                        <span className="text-xs text-[#5A6A72] tabular-nums">
                          STEP 2–{item.unlockedMax}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Daftar Selesai */}
          {visibleFinished.length > 0 && (
            <section className="paper-card rounded-3xl p-4 sm:p-5 space-y-3">
              <h3 className="text-sm font-semibold text-[#43684B]">
                Sudah Selesai ({visibleFinished.length})
              </h3>
              <div className="divide-y divide-[#2E3A40]/10">
                {visibleFinished.map((item) => (
                  <div
                    key={item.uid}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <TravelerAvatarSvg
                        avatarId={item.avatarId}
                        className="w-9 h-9 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#2E3A40] truncate">
                          {item.username}
                        </p>
                        <p className="text-xs text-[#5A6A72] truncate">
                          {item.email}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 text-xs tabular-nums">
                      <p className="font-semibold text-[#43684B] inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>+{item.xpEarned} XP</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      ) : null}
    </div>
  );
}
