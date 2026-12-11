import { useCallback, useEffect, useState } from 'react';
import { Eye, EyeOff, Loader2, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import {
  deleteBoardEntry,
  fetchAllBattleBoardEntries,
  fetchAllLeaderboardEntries,
  resetWeeklyLeaderboard,
  toggleBoardHidden,
} from '../../lib/adminService';
import { weekKey } from '../../lib/date';
import type { BattleBoardEntry, LeaderboardEntry } from '../../types/app';
import { TravelerAvatarSvg } from '../TravelerAvatarSvg';
import { AdminConfirmModal } from './AdminConfirmModal';

type BoardKind = 'leaderboard' | 'battleBoard';

export function AdminBoardModerationTab() {
  const [activeBoard, setActiveBoard] = useState<BoardKind>('leaderboard');
  const [lbRows, setLbRows] = useState<LeaderboardEntry[]>([]);
  const [battleRows, setBattleRows] = useState<BattleBoardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [resetWeeklyOpen, setResetWeeklyOpen] = useState(false);
  const [resettingWeekly, setResettingWeekly] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    board: BoardKind;
    uid: string;
    username: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [lb, battle] = await Promise.all([
        fetchAllLeaderboardEntries(),
        fetchAllBattleBoardEntries(),
      ]);
      setLbRows(lb);
      setBattleRows(battle);
    } catch (err) {
      console.error('Gagal memuat papan peringkat:', err);
      setError('Data papan belum dapat dimuat.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleToggleHidden = async (
    board: BoardKind,
    uid: string,
    currentHidden: boolean,
    username: string,
  ) => {
    setBusyUid(uid);
    setError(null);
    try {
      await toggleBoardHidden(board, uid, !currentHidden, username);
      await load();
    } catch (err) {
      console.error('Gagal mengubah visibilitas entri:', err);
      setError('Gagal memperbarui status sembunyi entri.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await deleteBoardEntry(
        deleteTarget.board,
        deleteTarget.uid,
        deleteTarget.username,
      );
      setDeleteTarget(null);
      await load();
    } catch (err) {
      console.error('Gagal menghapus entri papan:', err);
      setError('Gagal menghapus entri papan.');
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmResetWeekly = async () => {
    setResettingWeekly(true);
    setError(null);
    try {
      await resetWeeklyLeaderboard();
      setResetWeeklyOpen(false);
      await load();
    } catch (err) {
      console.error('Gagal mereset XP mingguan:', err);
      setError('Gagal mereset papan mingguan.');
    } finally {
      setResettingWeekly(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <h2 className="text-lg sm:text-xl font-semibold text-[#2E3A40]">
            Moderasi Papan
          </h2>
          <p className="text-xs text-[#5A6A72]">
            Sembunyikan, tampilkan, atau hapus entri pada Daftar Pengelana &amp;
            Papan Adu Kata.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => void load()}
          className="min-h-[44px] px-3 rounded-2xl border border-[#2E3A40]/15 bg-[#FBF7EE] text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat ulang</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="inline-flex rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/15 p-1">
          <button
            type="button"
            onClick={() => setActiveBoard('leaderboard')}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeBoard === 'leaderboard'
                ? 'bg-[#43684B] text-[#FBF7EE]'
                : 'text-[#5A6A72] hover:text-[#2E3A40]'
            }`}
          >
            Daftar Pengelana ({lbRows.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveBoard('battleBoard')}
            className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              activeBoard === 'battleBoard'
                ? 'bg-[#43684B] text-[#FBF7EE]'
                : 'text-[#5A6A72] hover:text-[#2E3A40]'
            }`}
          >
            Papan Adu Kata ({battleRows.length})
          </button>
        </div>

        {activeBoard === 'leaderboard' && (
          <button
            type="button"
            disabled={loading || lbRows.length === 0}
            onClick={() => setResetWeeklyOpen(true)}
            className="min-h-[42px] px-4 rounded-2xl border border-[#B88C28]/45 bg-[#E8C872]/25 hover:bg-[#E8C872]/40 disabled:opacity-50 text-xs font-semibold text-[#8A6512] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset mingguan</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/35 text-xs text-[#2E3A40]"
        >
          {error}
        </div>
      )}

      {loading && lbRows.length === 0 && battleRows.length === 0 ? (
        <div className="paper-card rounded-3xl p-8 flex items-center justify-center gap-2 text-sm text-[#5A6A72]">
          <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
          <span>Memuat papan peringkat...</span>
        </div>
      ) : activeBoard === 'leaderboard' ? (
        lbRows.length === 0 ? (
          <div className="paper-card rounded-3xl p-8 text-center text-sm text-[#5A6A72]">
            Belum ada entri di Daftar Pengelana.
          </div>
        ) : (
          <div className="space-y-2.5">
            {lbRows.map((entry) => (
              <div
                key={entry.uid}
                className={`paper-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  entry.hiddenByAdmin ? 'opacity-75 border-[#B45D5D]/35' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <TravelerAvatarSvg
                    avatarId={entry.avatarId}
                    className="w-10 h-10 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#2E3A40] truncate">
                      {entry.username}
                      {entry.hiddenByAdmin && (
                        <span className="ml-2 text-[11px] font-medium text-[#9B3B3B]">
                          · Disembunyikan admin
                        </span>
                      )}
                      {!entry.showOnBoard && (
                        <span className="ml-2 text-[11px] font-medium text-[#5A6A72]">
                          · Privat
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-[#5A6A72] tabular-nums">
                      Minggu ini {entry.weeklyXp} XP ({entry.weekKey}) · Total{' '}
                      {entry.totalXp} XP · Streak {entry.streak} hr
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                  <button
                    type="button"
                    disabled={busyUid === entry.uid}
                    onClick={() =>
                      void handleToggleHidden(
                        'leaderboard',
                        entry.uid,
                        entry.hiddenByAdmin,
                        entry.username,
                      )
                    }
                    className="min-h-[40px] px-3 rounded-xl border border-[#2E3A40]/16 bg-[#F6EFE0] hover:border-[#43684B]/50 text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {entry.hiddenByAdmin ? (
                      <>
                        <Eye className="w-3.5 h-3.5 text-[#43684B]" />
                        <span>Tampilkan</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5 text-[#5A6A72]" />
                        <span>Sembunyikan</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDeleteTarget({
                        board: 'leaderboard',
                        uid: entry.uid,
                        username: entry.username,
                      })
                    }
                    aria-label={`Hapus entri ${entry.username}`}
                    className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-[#B45D5D]/35 bg-[#E9B7B7]/20 hover:bg-[#E9B7B7]/40 text-[#9B3B3B] inline-flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : battleRows.length === 0 ? (
        <div className="paper-card rounded-3xl p-8 text-center text-sm text-[#5A6A72]">
          Belum ada entri di Papan Adu Kata.
        </div>
      ) : (
        <div className="space-y-2.5">
          {battleRows.map((entry) => (
            <div
              key={entry.uid}
              className={`paper-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                entry.hiddenByAdmin ? 'opacity-75 border-[#B45D5D]/35' : ''
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <TravelerAvatarSvg
                  avatarId={entry.avatarId}
                  className="w-10 h-10 shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#2E3A40] truncate">
                    {entry.username}
                    {entry.hiddenByAdmin && (
                      <span className="ml-2 text-[11px] font-medium text-[#9B3B3B]">
                        · Disembunyikan admin
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-[#5A6A72] tabular-nums">
                    Rating {entry.rating} Elo · {entry.wins}M / {entry.losses}K
                    / {entry.draws}S
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <button
                  type="button"
                  disabled={busyUid === entry.uid}
                  onClick={() =>
                    void handleToggleHidden(
                      'battleBoard',
                      entry.uid,
                      entry.hiddenByAdmin,
                      entry.username,
                    )
                  }
                  className="min-h-[40px] px-3 rounded-xl border border-[#2E3A40]/16 bg-[#F6EFE0] hover:border-[#43684B]/50 text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {entry.hiddenByAdmin ? (
                    <>
                      <Eye className="w-3.5 h-3.5 text-[#43684B]" />
                      <span>Tampilkan</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5 text-[#5A6A72]" />
                      <span>Sembunyikan</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDeleteTarget({
                      board: 'battleBoard',
                      uid: entry.uid,
                      username: entry.username,
                    })
                  }
                  aria-label={`Hapus entri ${entry.username}`}
                  className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl border border-[#B45D5D]/35 bg-[#E9B7B7]/20 hover:bg-[#E9B7B7]/40 text-[#9B3B3B] inline-flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <AdminConfirmModal
        open={resetWeeklyOpen}
        title="Reset XP Mingguan?"
        description={`Seluruh entri di Daftar Pengelana (${lbRows.length} siswa) akan direset field weeklyXp menjadi 0 dan weekKey diperbarui ke ${weekKey()}.\n\nTotal XP, streak, dan jumlah hari selesai tidak dihapus.`}
        confirmLabel="Reset Mingguan"
        busy={resettingWeekly}
        onConfirm={() => void handleConfirmResetWeekly()}
        onCancel={() => setResetWeeklyOpen(false)}
      />

      <AdminConfirmModal
        open={deleteTarget !== null}
        title="Hapus Entri Papan?"
        description={`Entri milik "${deleteTarget?.username || ''}" akan dihapus dari ${
          deleteTarget?.board === 'leaderboard'
            ? 'Daftar Pengelana'
            : 'Papan Adu Kata'
        }. Data profil utama siswa di users/ tetap aman.`}
        confirmLabel="Hapus Entri"
        danger
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
