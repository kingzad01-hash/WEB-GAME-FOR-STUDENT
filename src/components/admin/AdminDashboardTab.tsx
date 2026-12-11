import { useCallback, useEffect, useState } from 'react';
import { Flame, Loader2, RefreshCw, Trophy, Users } from 'lucide-react';
import { fetchDashboardSummary } from '../../lib/adminService';
import { weekKey } from '../../lib/date';
import type { LeaderboardEntry } from '../../types/app';
import { LanternSvg } from '../LanternSvg';
import { TravelerAvatarSvg } from '../TravelerAvatarSvg';

export function AdminDashboardTab({ classStep }: { classStep: number }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    totalStudents: number;
    completedTodayCount: number;
    activeLast7DaysCount: number;
    currentStep: number;
    topWeeklyStudents: LeaderboardEntry[];
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardSummary(classStep);
      setData(res);
    } catch (err) {
      console.error('Gagal memuat dashboard admin:', err);
      setError('Data ringkasan belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, [classStep]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading && !data) {
    return (
      <div className="paper-card rounded-3xl p-8 flex items-center justify-center gap-2.5 text-sm text-[#5A6A72]">
        <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
        <span>Menghitung ringkasan kelas...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#2E3A40]">
            Ringkasan Kelas
          </h2>
          <p className="text-xs text-[#5A6A72] tabular-nums">
            Minggu aktif {weekKey()} (WIB)
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="min-h-[44px] px-3.5 rounded-2xl border border-[#2E3A40]/15 bg-[#FBF7EE] hover:border-[#43684B]/50 text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat ulang</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/35 text-xs text-[#2E3A40]"
        >
          {error}
        </div>
      )}

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="paper-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#5A6A72]">
                <span>Jumlah Siswa</span>
                <Users className="w-4 h-4 text-[#43684B]" />
              </div>
              <p className="text-2xl font-semibold text-[#2E3A40] tabular-nums">
                {data.totalStudents}
              </p>
              <p className="text-[11px] text-[#5A6A72]">Terdaftar</p>
            </div>

            <div className="paper-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#5A6A72]">
                <span>Selesai Hari Ini</span>
                <Flame className="w-4 h-4 text-[#B88C28]" />
              </div>
              <p className="text-2xl font-semibold text-[#2E3A40] tabular-nums">
                {data.completedTodayCount}
              </p>
              <p className="text-[11px] text-[#5A6A72] tabular-nums">
                Dari {data.totalStudents} siswa
              </p>
            </div>

            <div className="paper-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#5A6A72]">
                <span>Aktif 7 Hari</span>
                <Users className="w-4 h-4 text-[#43684B]" />
              </div>
              <p className="text-2xl font-semibold text-[#2E3A40] tabular-nums">
                {data.activeLast7DaysCount}
              </p>
              <p className="text-[11px] text-[#5A6A72]">7 hari terakhir</p>
            </div>

            <div className="paper-card rounded-2xl p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#5A6A72]">
                <span>STEP Kelas</span>
                <LanternSvg className="w-4 h-4" />
              </div>
              <p className="text-2xl font-semibold text-[#2E3A40] tabular-nums">
                STEP {data.currentStep}
              </p>
              <p className="text-[11px] text-[#5A6A72]">Lentera aktif</p>
            </div>
          </div>

          <section className="paper-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-[#B88C28]" />
              <h3 className="text-base font-semibold text-[#2E3A40]">
                5 Siswa Teratas Minggu Ini
              </h3>
            </div>

            {data.topWeeklyStudents.length === 0 ? (
              <p className="text-sm text-[#5A6A72]">
                Belum ada siswa yang menyelesaikan Langkah Hari Ini pada minggu
                ini.
              </p>
            ) : (
              <div className="divide-y divide-[#2E3A40]/10">
                {data.topWeeklyStudents.map((item, idx) => (
                  <div
                    key={item.uid}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 text-sm font-semibold text-[#5A6A72] tabular-nums text-center shrink-0">
                        #{idx + 1}
                      </span>
                      <TravelerAvatarSvg
                        avatarId={item.avatarId}
                        className="w-9 h-9 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#2E3A40] truncate">
                          {item.username}
                        </p>
                        <p className="text-xs text-[#5A6A72] tabular-nums">
                          Streak {item.streak} hari · Total {item.totalXp} XP
                        </p>
                      </div>
                    </div>

                    <span className="text-sm font-semibold text-[#43684B] tabular-nums shrink-0">
                      {item.weeklyXp} XP
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
