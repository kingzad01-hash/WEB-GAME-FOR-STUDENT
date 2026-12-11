import { useCallback, useEffect, useState } from 'react';
import { Clock, Loader2, RefreshCw, Trash2 } from 'lucide-react';
import {
  type AdminDuelRoomRow,
  cleanupExpiredDuelRooms,
  deleteDuelRoom,
  fetchAllDuelRooms,
} from '../../lib/adminService';
import { AdminConfirmModal } from './AdminConfirmModal';

function formatCreatedAt(date: Date | null): string {
  if (!date) return 'Waktu tidak diketahui';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function AdminBattleRoomsTab() {
  const [rooms, setRooms] = useState<AdminDuelRoomRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deleteTargetCode, setDeleteTargetCode] = useState<string | null>(null);
  const [bulkCleanupOpen, setBulkCleanupOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAllDuelRooms();
      setRooms(list);
    } catch (err) {
      console.error('Gagal memuat daftar ruangan Adu Kata:', err);
      setError('Daftar ruangan Adu Kata belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const expiredCodes = rooms.filter((r) => r.isExpired).map((r) => r.code);

  const handleConfirmDeleteSingle = async () => {
    if (!deleteTargetCode) return;
    setBusy(true);
    setError(null);
    try {
      await deleteDuelRoom(deleteTargetCode);
      setDeleteTargetCode(null);
      await load();
    } catch (err) {
      console.error('Gagal menghapus ruangan:', err);
      setError('Gagal menghapus ruangan.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmBulkCleanup = async () => {
    setBusy(true);
    setError(null);
    try {
      await cleanupExpiredDuelRooms(expiredCodes);
      setBulkCleanupOpen(false);
      await load();
    } catch (err) {
      console.error('Gagal membersihkan ruangan kedaluwarsa:', err);
      setError('Gagal membersihkan ruangan kedaluwarsa.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#2E3A40]">
            Ruangan Adu Kata
          </h2>
          <p className="text-xs text-[#5A6A72] tabular-nums">
            {rooms.length} ruangan tercatat · {expiredCodes.length} kedaluwarsa
            (&gt; 1 jam)
          </p>
        </div>

        <div className="flex items-center gap-2">
          {expiredCodes.length > 0 && (
            <button
              type="button"
              onClick={() => setBulkCleanupOpen(true)}
              className="min-h-[44px] px-3.5 rounded-2xl bg-[#B45D5D] hover:bg-[#9B4949] text-[#FBF7EE] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Hapus {expiredCodes.length} Kedaluwarsa</span>
            </button>
          )}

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

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/35 text-xs text-[#2E3A40]"
        >
          {error}
        </div>
      )}

      {loading && rooms.length === 0 ? (
        <div className="paper-card rounded-3xl p-8 flex items-center justify-center gap-2 text-sm text-[#5A6A72]">
          <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
          <span>Memuat daftar ruangan...</span>
        </div>
      ) : rooms.length === 0 ? (
        <div className="paper-card rounded-3xl p-8 text-center text-sm text-[#5A6A72]">
          Belum ada ruangan Adu Kata di database.
        </div>
      ) : (
        <div className="space-y-2.5">
          {rooms.map(({ code, room, createdAtDate, isExpired }) => {
            const hostPlayer = room.players?.[room.hostUid];
            const guestPlayer = room.guestUid
              ? room.players?.[room.guestUid]
              : null;

            return (
              <div
                key={code}
                className="paper-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-[#2E3A40] tracking-wider">
                      {code}
                    </span>
                    <span className="text-xs text-[#5A6A72] tabular-nums">
                      · STEP {room.stepId} · {room.status}
                    </span>
                    {isExpired && (
                      <span className="text-xs font-semibold text-[#9B3B3B] inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        <span>&gt; 1 jam</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#5A6A72]">
                    Host: {hostPlayer?.username || room.hostUid}
                    {guestPlayer ? ` vs ${guestPlayer.username}` : ' (menunggu tamu)'}
                    {' · '}
                    <span className="tabular-nums">
                      {formatCreatedAt(createdAtDate)}
                    </span>
                  </p>
                </div>

                <div className="self-end sm:self-auto shrink-0">
                  {isExpired ? (
                    <button
                      type="button"
                      onClick={() => setDeleteTargetCode(code)}
                      className="min-h-[40px] px-3.5 rounded-xl border border-[#B45D5D]/35 bg-[#E9B7B7]/25 hover:bg-[#E9B7B7]/45 text-xs font-semibold text-[#9B3B3B] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  ) : (
                    <span className="text-xs text-[#5A6A72]">
                      Aktif (&lt; 1 jam)
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <AdminConfirmModal
        open={deleteTargetCode !== null}
        title={`Hapus Ruangan ${deleteTargetCode || ''}?`}
        description="Ruangan ini sudah berusia lebih dari 1 jam dan akan dihapus permanen dari koleksi rooms/."
        confirmLabel="Hapus Ruangan"
        danger
        busy={busy}
        onConfirm={() => void handleConfirmDeleteSingle()}
        onCancel={() => setDeleteTargetCode(null)}
      />

      <AdminConfirmModal
        open={bulkCleanupOpen}
        title={`Hapus ${expiredCodes.length} Ruangan Kedaluwarsa?`}
        description="Semua ruangan Adu Kata yang dibuat lebih dari 1 jam lalu akan dihapus permanen."
        confirmLabel="Hapus Semua"
        danger
        busy={busy}
        onConfirm={() => void handleConfirmBulkCleanup()}
        onCancel={() => setBulkCleanupOpen(false)}
      />
    </div>
  );
}
