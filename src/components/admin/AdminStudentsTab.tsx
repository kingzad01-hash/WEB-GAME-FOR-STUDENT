import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Loader2, RefreshCw, Search } from 'lucide-react';
import {
  downloadStudentsCsv,
  fetchAllStudents,
} from '../../lib/adminService';
import type { AdminStudentRow } from '../../types/app';
import { TravelerAvatarSvg } from '../TravelerAvatarSvg';
import { AdminStudentDetailModal } from './AdminStudentDetailModal';

type SortOption = 'xp_desc' | 'active_desc' | 'streak_desc' | 'step_desc' | 'name_asc';

function formatShortDate(date: Date | null): string {
  if (!date) return 'Belum ada';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function AdminStudentsTab({ classStep }: { classStep: number }) {
  const [students, setStudents] = useState<AdminStudentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [queryText, setQueryText] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('xp_desc');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllStudents(classStep);
      setStudents(list);
    } catch (err) {
      console.error('Gagal memuat daftar siswa:', err);
      setError('Daftar siswa belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, [classStep]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    const list = q
      ? students.filter((s) => {
          const uname = (s.profile.username || '').toLowerCase();
          const email = (s.profile.email || '').toLowerCase();
          return uname.includes(q) || email.includes(q) || s.uid.toLowerCase().includes(q);
        })
      : [...students];

    list.sort((a, b) => {
      if (sortBy === 'xp_desc') return (b.profile.xp ?? 0) - (a.profile.xp ?? 0);
      if (sortBy === 'streak_desc') {
        return (b.profile.streak?.count ?? 0) - (a.profile.streak?.count ?? 0);
      }
      if (sortBy === 'step_desc') return b.unlockedMax - a.unlockedMax;
      if (sortBy === 'active_desc') {
        return (b.lastActiveAt?.getTime() ?? 0) - (a.lastActiveAt?.getTime() ?? 0);
      }
      const na = a.profile.username || a.profile.email || '';
      const nb = b.profile.username || b.profile.email || '';
      return na.localeCompare(nb);
    });

    return list;
  }, [students, queryText, sortBy]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await downloadStudentsCsv(filtered);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#2E3A40]">
            Daftar Siswa
          </h2>
          <p className="text-xs text-[#5A6A72] tabular-nums">
            {filtered.length} dari {students.length} siswa ditampilkan
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading || filtered.length === 0 || exporting}
            onClick={() => void handleExportCsv()}
            className="min-h-[44px] px-3.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-50 text-[#FBF7EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </button>

          <button
            type="button"
            disabled={loading}
            onClick={() => void load()}
            className="min-h-[44px] px-3 rounded-2xl border border-[#2E3A40]/15 bg-[#FBF7EE] text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Pencarian & Urutan */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-7 relative">
          <Search className="w-4 h-4 text-[#5A6A72] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Cari username atau email siswa..."
            aria-label="Cari siswa"
            className="w-full min-h-[46px] pl-10 pr-4 rounded-2xl bg-[#FBF7EE] border border-[#2E3A40]/16 text-sm text-[#2E3A40] focus:outline-none focus:border-[#43684B]"
          />
        </div>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortOption)}
          aria-label="Urutkan daftar siswa"
          className="sm:col-span-5 min-h-[46px] px-3.5 rounded-2xl bg-[#FBF7EE] border border-[#2E3A40]/16 text-sm font-medium text-[#2E3A40]"
        >
          <option value="xp_desc">Urutkan: XP Tertinggi</option>
          <option value="active_desc">Urutkan: Terakhir Aktif</option>
          <option value="streak_desc">Urutkan: Streak Tertinggi</option>
          <option value="step_desc">Urutkan: STEP Terbuka</option>
          <option value="name_asc">Urutkan: Nama (A–Z)</option>
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/35 text-xs text-[#2E3A40]"
        >
          {error}
        </div>
      )}

      {loading && students.length === 0 ? (
        <div className="paper-card rounded-3xl p-8 flex items-center justify-center gap-2 text-sm text-[#5A6A72]">
          <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
          <span>Memuat data siswa...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="paper-card rounded-3xl p-8 text-center text-sm text-[#5A6A72]">
          Tidak ada siswa yang cocok dengan pencarianmu.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((row) => (
            <button
              key={row.uid}
              type="button"
              onClick={() => setSelectedUid(row.uid)}
              className="w-full paper-card rounded-2xl p-4 text-left hover:border-[#43684B]/50 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <TravelerAvatarSvg
                  avatarId={row.profile.avatarId}
                  className="w-10 h-10 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#2E3A40] truncate">
                    {row.profile.username || '(belum memilih nama)'}
                    {row.profile.unlockOverride && (
                      <span className="ml-2 text-[11px] font-medium text-[#8A6512] tabular-nums">
                        · Override STEP {row.profile.unlockOverride}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#5A6A72] truncate">
                    {row.profile.email}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 text-xs tabular-nums shrink-0 border-t sm:border-t-0 border-[#2E3A40]/8 pt-2 sm:pt-0">
                <span className="font-medium text-[#43684B]">
                  STEP 2–{row.unlockedMax}
                </span>
                <span className="font-semibold text-[#2E3A40]">
                  {row.profile.xp ?? 0} XP
                </span>
                <span className="text-[#5A6A72]">
                  {row.profile.streak?.count ?? 0} hr
                </span>
                <span className="text-[#5A6A72] hidden md:inline">
                  {formatShortDate(row.lastActiveAt)}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      <AdminStudentDetailModal
        uid={selectedUid}
        classStep={classStep}
        onClose={() => setSelectedUid(null)}
        onUpdated={() => void load()}
      />
    </div>
  );
}
