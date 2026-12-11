import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  History,
  Loader2,
  RefreshCw,
  Shield,
  ShieldPlus,
  Trash2,
} from 'lucide-react';
import {
  addTeacherAdmin,
  fetchAdminLogs,
  fetchAdminsList,
  fetchAllStudents,
  revokeAdminRole,
} from '../../lib/adminService';
import type { AdminDoc, AdminLogEntry, AdminStudentRow } from '../../types/app';
import { AdminConfirmModal } from './AdminConfirmModal';

interface AdminLogsAndTeamTabProps {
  currentUid: string;
  isOwner: boolean;
  classStep: number;
}

function formatLogTime(date?: Date | null): string {
  if (!date) return 'Baru saja';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function AdminLogsAndTeamTab({
  currentUid,
  isOwner,
  classStep,
}: AdminLogsAndTeamTabProps) {
  const [admins, setAdmins] = useState<AdminDoc[]>([]);
  const [users, setUsers] = useState<AdminStudentRow[]>([]);
  const [logs, setLogs] = useState<AdminLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedCandidateUid, setSelectedCandidateUid] = useState('');
  const [addConfirmOpen, setAddConfirmOpen] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AdminDoc | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [adminsData, logsData, usersData] = await Promise.all([
        fetchAdminsList(),
        fetchAdminLogs(50),
        isOwner ? fetchAllStudents(classStep) : Promise.resolve([]),
      ]);
      setAdmins(adminsData);
      setLogs(logsData);
      setUsers(usersData);
    } catch (err) {
      console.error('Gagal memuat log/tim admin:', err);
      setError('Data log aktivitas atau daftar admin belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, [isOwner, classStep]);

  useEffect(() => {
    void load();
  }, [load]);

  const ownerCount = useMemo(
    () => admins.filter((a) => a.role === 'owner').length,
    [admins],
  );

  const adminUidMap = useMemo(() => {
    const map = new Map<string, string>();
    admins.forEach((a) => {
      map.set(a.uid, a.email || a.uid);
    });
    return map;
  }, [admins]);

  const nonAdminCandidates = useMemo(() => {
    const existingIds = new Set(admins.map((a) => a.uid));
    return users
      .filter((u) => !existingIds.has(u.uid))
      .sort((a, b) =>
        (a.profile.email || a.profile.username || '').localeCompare(
          b.profile.email || b.profile.username || '',
        ),
      );
  }, [admins, users]);

  const selectedCandidate = nonAdminCandidates.find(
    (c) => c.uid === selectedCandidateUid,
  );

  const handleConfirmAddTeacher = async () => {
    if (!selectedCandidate) return;
    setBusy(true);
    setError(null);
    try {
      await addTeacherAdmin({
        targetUid: selectedCandidate.uid,
        email: selectedCandidate.profile.email || '',
      });
      setSelectedCandidateUid('');
      setAddConfirmOpen(false);
      await load();
    } catch (err) {
      console.error('Gagal menambahkan pengajar:', err);
      setError('Gagal menambahkan admin pengajar.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRevoke = async () => {
    if (!revokeTarget) return;
    setBusy(true);
    setError(null);
    try {
      await revokeAdminRole({
        targetUid: revokeTarget.uid,
        adminsList: admins,
      });
      setRevokeTarget(null);
      await load();
    } catch (err) {
      console.error('Gagal mencabut hak admin:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Gagal mencabut hak akses admin.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2.5">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#2E3A40]">
            {isOwner ? 'Tim Admin & Log Aktivitas' : 'Log Aktivitas Admin'}
          </h2>
          <p className="text-xs text-[#5A6A72]">
            {isOwner
              ? 'Kelola pengajar dan tinjau 50 catatan aksi admin terbaru.'
              : '50 catatan aksi admin terbaru.'}
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          className="min-h-[44px] px-3 rounded-2xl border border-[#2E3A40]/15 bg-[#FBF7EE] text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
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

      {/* B7: Manajemen Tim Admin (khusus Owner) */}
      {isOwner && (
        <section className="paper-card rounded-3xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#43684B]" />
            <h3 className="text-base font-semibold text-[#2E3A40]">
              Daftar Admin (Khusus Owner)
            </h3>
          </div>

          <div className="divide-y divide-[#2E3A40]/10">
            {admins.map((adm) => {
              const isSelf = adm.uid === currentUid;
              const isLastOwner = adm.role === 'owner' && ownerCount <= 1;
              const blockedReason = isSelf
                ? 'Akun sendiri'
                : isLastOwner
                  ? 'Owner terakhir'
                  : null;

              return (
                <div
                  key={adm.uid}
                  className="py-3 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#2E3A40] truncate">
                      {adm.email || adm.uid}
                      {isSelf && (
                        <span className="ml-2 text-[11px] font-medium text-[#43684B]">
                          · Anda
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[#5A6A72] tabular-nums">
                      Peran: <span className="font-semibold">{adm.role}</span> ·
                      Ditambahkan {formatLogTime(adm.addedAt)}
                    </p>
                  </div>

                  {blockedReason ? (
                    <span className="text-xs text-[#5A6A72] shrink-0">
                      Dilindungi ({blockedReason})
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setRevokeTarget(adm)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[#B45D5D]/35 bg-[#E9B7B7]/20 hover:bg-[#E9B7B7]/40 text-xs font-semibold text-[#9B3B3B] inline-flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Cabut</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-3 border-t border-[#2E3A40]/10 space-y-2.5">
            <p className="text-xs font-semibold text-[#2E3A40]">
              Tambah Pengajar (role: teacher)
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                value={selectedCandidateUid}
                onChange={(e) => setSelectedCandidateUid(e.target.value)}
                aria-label="Pilih pengguna untuk dijadikan admin pengajar"
                className="flex-1 min-h-[44px] px-3.5 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-sm text-[#2E3A40]"
              >
                <option value="">Pilih pengguna terdaftar...</option>
                {nonAdminCandidates.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.profile.email}
                    {u.profile.username ? ` (${u.profile.username})` : ''}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={!selectedCandidate || busy}
                onClick={() => setAddConfirmOpen(true)}
                className="min-h-[44px] px-4 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-50 text-[#FBF7EE] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldPlus className="w-4 h-4" />
                <span>Tambah Pengajar</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* B9: Log Aktivitas 50 Terbaru */}
      <section className="paper-card rounded-3xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-[#B88C28]" />
          <h3 className="text-base font-semibold text-[#2E3A40]">
            Log Aktivitas (50 Terbaru)
          </h3>
        </div>

        {loading && logs.length === 0 ? (
          <div className="py-6 flex items-center justify-center gap-2 text-sm text-[#5A6A72]">
            <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
            <span>Memuat catatan log...</span>
          </div>
        ) : logs.length === 0 ? (
          <p className="text-sm text-[#5A6A72]">
            Belum ada catatan aksi admin.
          </p>
        ) : (
          <div className="divide-y divide-[#2E3A40]/10">
            {logs.map((log) => (
              <div
                key={log.id}
                className="py-2.5 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-[#43684B]">
                    {log.action}
                  </span>{' '}
                  <span className="text-[#2E3A40] break-words">
                    — {log.target}
                  </span>
                </div>
                <div className="text-[#5A6A72] tabular-nums shrink-0 sm:text-right">
                  <span>{adminUidMap.get(log.adminUid) || log.adminUid}</span>
                  {' · '}
                  <span>{formatLogTime(log.at)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <AdminConfirmModal
        open={addConfirmOpen}
        title="Tambah Pengajar sebagai Admin?"
        description={`Pengguna ${selectedCandidate?.profile.email || ''} akan diberi peran teacher pada koleksi admins/ dan dapat mengakses halaman /admin serta melihat progres siswa.`}
        confirmLabel="Tambah Pengajar"
        busy={busy}
        onConfirm={() => void handleConfirmAddTeacher()}
        onCancel={() => setAddConfirmOpen(false)}
      />

      <AdminConfirmModal
        open={revokeTarget !== null}
        title="Cabut Hak Akses Admin?"
        description={`Hak akses admin (${revokeTarget?.role || 'teacher'}) milik ${revokeTarget?.email || revokeTarget?.uid || ''} akan dihapus.`}
        confirmLabel="Cabut Akses"
        danger
        busy={busy}
        onConfirm={() => void handleConfirmRevoke()}
        onCancel={() => setRevokeTarget(null)}
      />
    </div>
  );
}
