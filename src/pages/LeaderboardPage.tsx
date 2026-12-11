import {
  Calendar,
  Clock,
  Flame,
  Loader2,
  RefreshCw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { TravelerAvatarSvg } from '../components/TravelerAvatarSvg';
import { Yura } from '../components/Yura';
import { useAuth } from '../context/AuthContext';
import { dayKey, formatJakartaDateLabel, weekKey } from '../lib/date';
import {
  fetchOwnDailyBoardEntry,
  fetchOwnLeaderboardEntry,
  fetchTodayBoard,
  fetchTotalLeaderboard,
  fetchWeeklyLeaderboard,
} from '../lib/leaderboardService';
import { calculateLevel, getTravelerRank } from '../lib/progression';
import type { DailyBoardStudent, LeaderboardEntry } from '../types/app';

type LeaderboardTab = 'minggu' | 'total' | 'hari_ini';

function formatWibTime(date?: Date): string {
  if (!date) return 'Hari ini';
  try {
    return (
      new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date) + ' WIB'
    );
  } catch {
    return 'Hari ini';
  }
}

export function LeaderboardPage() {
  const { firebaseUser, userProfile } = useAuth();
  const currentUid = firebaseUser?.uid ?? null;

  const currentDayKey = useMemo(() => dayKey(), []);
  const currentWeekKey = useMemo(() => weekKey(), []);
  const todayLabel = useMemo(() => formatJakartaDateLabel(), []);

  const [activeTab, setActiveTab] = useState<LeaderboardTab>('minggu');
  const [weeklyEntries, setWeeklyEntries] = useState<LeaderboardEntry[]>([]);
  const [totalEntries, setTotalEntries] = useState<LeaderboardEntry[]>([]);
  const [todayEntries, setTodayEntries] = useState<DailyBoardStudent[]>([]);

  const [ownLeaderboard, setOwnLeaderboard] =
    useState<LeaderboardEntry | null>(null);
  const [ownToday, setOwnToday] = useState<DailyBoardStudent | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadTab = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (activeTab === 'minggu') {
        const [rows, own] = await Promise.all([
          fetchWeeklyLeaderboard(currentWeekKey),
          fetchOwnLeaderboardEntry(),
        ]);
        setWeeklyEntries(rows);
        setOwnLeaderboard(own);
      } else if (activeTab === 'total') {
        const [rows, own] = await Promise.all([
          fetchTotalLeaderboard(),
          fetchOwnLeaderboardEntry(),
        ]);
        setTotalEntries(rows);
        setOwnLeaderboard(own);
      } else {
        const [rows, own] = await Promise.all([
          fetchTodayBoard(currentDayKey),
          fetchOwnDailyBoardEntry(currentDayKey),
        ]);
        setTodayEntries(rows);
        setOwnToday(own);
      }
    } catch (err) {
      console.error('Gagal memuat Daftar Pengelana:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Daftar Pengelana belum dapat dimuat saat ini. Coba lagi.',
      );
    } finally {
      setLoading(false);
    }
  }, [activeTab, currentDayKey, currentWeekKey]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const myIndexInWeekly = useMemo(
    () => weeklyEntries.findIndex((e) => e.uid === currentUid),
    [weeklyEntries, currentUid],
  );
  const myIndexInTotal = useMemo(
    () => totalEntries.findIndex((e) => e.uid === currentUid),
    [totalEntries, currentUid],
  );
  const myIndexInToday = useMemo(
    () => todayEntries.findIndex((e) => e.uid === currentUid),
    [todayEntries, currentUid],
  );

  const showHiddenNotice = userProfile?.settings?.showOnBoard === false;

  const showOwnOutsideWeekly =
    activeTab === 'minggu' &&
    ownLeaderboard !== null &&
    myIndexInWeekly === -1;
  const showOwnOutsideTotal =
    activeTab === 'total' && ownLeaderboard !== null && myIndexInTotal === -1;
  const showOwnOutsideToday =
    activeTab === 'hari_ini' && ownToday !== null && myIndexInToday === -1;

  return (
    <div className="space-y-6">
      {/* Header Halaman */}
      <section className="paper-card rounded-3xl p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-16 h-16 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 flex items-center justify-center shrink-0">
            <Yura mood="senang" className="w-14 h-14" />
          </div>
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#43684B] flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              <span>Catatan Langkah Pengelana</span>
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#2E3A40]">
              Daftar Pengelana
            </h1>
            <p className="text-xs sm:text-sm text-[#5A6A72] max-w-xl leading-relaxed">
              Peringkat otomatis dari penyelesaian ketiga{' '}
              <strong className="text-[#2E3A40]">Langkah Hari Ini</strong>.
              Hanya menampilkan username dan avatar pengelana.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadTab()}
          disabled={loading}
          className="min-h-[42px] px-4 rounded-xl border border-[#2E3A40]/18 bg-[#F6EFE0] hover:border-[#43684B]/45 text-xs font-semibold text-[#2E3A40] inline-flex items-center justify-center gap-1.5 cursor-pointer self-start sm:self-center shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Muat Ulang</span>
        </button>
      </section>

      {/* Pemberitahuan privasi bila user menonaktifkan tampil di papan */}
      {showHiddenNotice ? (
        <div className="rounded-2xl bg-[#E8C872]/24 border border-[#B88C28]/35 px-4 py-3 text-xs sm:text-sm text-[#735116] flex flex-wrap items-center justify-between gap-2">
          <span>
            Namamu sedang disembunyikan dari Daftar Pengelana publik. Kamu tetap
            bisa melihat catatan pribadimu di bawah.
          </span>
          <Link
            to="/profil"
            className="font-semibold text-[#43684B] underline whitespace-nowrap"
          >
            Ubah di Profil
          </Link>
        </div>
      ) : null}

      {/* Navigasi 3 Tab */}
      <div className="paper-card rounded-3xl p-4 sm:p-6 space-y-5">
        <div
          role="tablist"
          aria-label="Kategori Daftar Pengelana"
          className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/10"
        >
          <TabButton
            active={activeTab === 'minggu'}
            onClick={() => setActiveTab('minggu')}
            icon={Calendar}
            label="Minggu Ini"
          />
          <TabButton
            active={activeTab === 'total'}
            onClick={() => setActiveTab('total')}
            icon={Trophy}
            label="Total"
          />
          <TabButton
            active={activeTab === 'hari_ini'}
            onClick={() => setActiveTab('hari_ini')}
            icon={Sparkles}
            label="Hari Ini"
          />
        </div>

        {/* Sub-info periode aktif */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6A72] tabular-nums">
          <span>
            {activeTab === 'minggu'
              ? `Pekan berjalan: ${currentWeekKey} (50 besar)`
              : activeTab === 'total'
                ? 'Akumulasi seluruh XP Langkah Hari Ini (50 besar)'
                : `Penyelesai Langkah Hari Ini · ${todayLabel} WIB`}
          </span>
          <Link
            to="/"
            className="font-semibold text-[#43684B] hover:underline whitespace-nowrap"
          >
            Buka Langkah Hari Ini
          </Link>
        </div>

        {error ? (
          <div className="rounded-2xl bg-[#E9B7B7]/25 border border-[#C66B6B]/35 px-4 py-3 text-sm text-[#7A2E2E]">
            {error}
          </div>
        ) : loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-sm text-[#5A6A72]">
            <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
            <span>Membuka catatan Daftar Pengelana...</span>
          </div>
        ) : activeTab === 'hari_ini' ? (
          <>
            {todayEntries.length === 0 ? (
              <EmptyBoardState
                title="Belum Ada Pengelana yang Selesai Hari Ini"
                description="Tuntaskan 3 Langkah Hari Ini di Api Unggun untuk menjadi pengelana pertama di papan hari ini!"
              />
            ) : (
              <div className="divide-y divide-[#2E3A40]/10">
                {todayEntries.map((entry, idx) => {
                  const rank = idx + 1;
                  const isMe = currentUid === entry.uid;
                  const level =
                    entry.level ?? calculateLevel(entry.xpEarned);
                  const travelerRank = getTravelerRank(level);
                  return (
                    <div
                      key={entry.uid}
                      className={`py-3 px-3 rounded-xl flex items-center justify-between gap-3 ${
                        isMe
                          ? 'bg-[#8FB996]/20 border border-[#43684B]/30'
                          : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <RankBadge rank={rank} />
                        <TravelerAvatarSvg
                          avatarId={entry.avatarId}
                          className="w-10 h-10 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#2E3A40] truncate">
                            @{entry.username}
                            {isMe ? (
                              <span className="ml-2 text-xs font-medium text-[#43684B]">
                                (Kamu)
                              </span>
                            ) : null}
                          </p>
                          <p className="text-xs text-[#5A6A72] truncate">
                            {travelerRank.title} ·{' '}
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3 h-3 inline" />
                              {formatWibTime(entry.completedAt)}
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <p className="text-base font-bold text-[#43684B] tabular-nums">
                          +{entry.xpEarned} XP
                        </p>
                        <p className="text-[11px] text-[#5A6A72]">Hari Ini</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {showOwnOutsideToday && ownToday ? (
              <div className="pt-3 border-t border-[#2E3A40]/12">
                <p className="text-xs font-semibold text-[#43684B] mb-2">
                  Catatanmu Hari Ini
                </p>
                <div className="py-3 px-3 rounded-xl bg-[#8FB996]/20 border border-[#43684B]/30 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 text-center text-xs font-semibold text-[#43684B] shrink-0">
                      Kamu
                    </span>
                    <TravelerAvatarSvg
                      avatarId={ownToday.avatarId}
                      className="w-10 h-10 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#2E3A40] truncate">
                        @{ownToday.username}
                      </p>
                      <p className="text-xs text-[#5A6A72] tabular-nums">
                        {ownToday.showOnBoard
                          ? `Selesai ${formatWibTime(ownToday.completedAt)}`
                          : 'Tersembunyi dari daftar publik'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-bold text-[#43684B] tabular-nums">
                      +{ownToday.xpEarned} XP
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </>
        ) : (
          /* Tab 'Minggu Ini' & 'Total' */
          <>
            {(activeTab === 'minggu' ? weeklyEntries : totalEntries).length ===
            0 ? (
              <EmptyBoardState
                title={
                  activeTab === 'minggu'
                    ? 'Belum Ada Catatan Pekan Ini'
                    : 'Daftar Pengelana Masih Kosong'
                }
                description="Selesaikan ketiga Langkah Hari Ini di Api Unggun untuk mencatatkan namamu di Daftar Pengelana."
              />
            ) : (
              <div className="divide-y divide-[#2E3A40]/10">
                {(activeTab === 'minggu' ? weeklyEntries : totalEntries).map(
                  (entry, idx) => {
                    const rank = idx + 1;
                    const isMe = currentUid === entry.uid;
                    const level = calculateLevel(entry.totalXp);
                    const travelerRank = getTravelerRank(level);
                    const xpValue =
                      activeTab === 'minggu' ? entry.weeklyXp : entry.totalXp;

                    return (
                      <div
                        key={entry.uid}
                        className={`py-3 px-3 rounded-xl flex items-center justify-between gap-3 ${
                          isMe
                            ? 'bg-[#8FB996]/20 border border-[#43684B]/30'
                            : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <RankBadge rank={rank} />
                          <TravelerAvatarSvg
                            avatarId={entry.avatarId}
                            className="w-10 h-10 shrink-0"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#2E3A40] truncate">
                              @{entry.username}
                              {isMe ? (
                                <span className="ml-2 text-xs font-medium text-[#43684B]">
                                  (Kamu)
                                </span>
                              ) : null}
                            </p>
                            <p className="text-xs text-[#5A6A72] truncate">
                              {travelerRank.title} ·{' '}
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Flame className="w-3 h-3 text-[#B88C28] inline" />
                                {entry.streak} hari
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-base font-bold text-[#2E3A40] tabular-nums">
                            {xpValue} XP
                          </p>
                          <p className="text-[11px] text-[#5A6A72] tabular-nums">
                            {entry.daysCompleted} hari tuntas
                          </p>
                        </div>
                      </div>
                    );
                  },
                )}
              </div>
            )}

            {(showOwnOutsideWeekly || showOwnOutsideTotal) && ownLeaderboard ? (
              <div className="pt-3 border-t border-[#2E3A40]/12">
                <p className="text-xs font-semibold text-[#43684B] mb-2">
                  Posisimu Saat Ini
                </p>
                <div className="py-3 px-3 rounded-xl bg-[#8FB996]/20 border border-[#43684B]/30 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 text-center text-xs font-semibold text-[#43684B] shrink-0">
                      Kamu
                    </span>
                    <TravelerAvatarSvg
                      avatarId={ownLeaderboard.avatarId}
                      className="w-10 h-10 shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#2E3A40] truncate">
                        @{ownLeaderboard.username}
                      </p>
                      <p className="text-xs text-[#5A6A72] truncate tabular-nums">
                        {
                          getTravelerRank(
                            calculateLevel(ownLeaderboard.totalXp),
                          ).title
                        }{' '}
                        · Streak {ownLeaderboard.streak} hari
                        {!ownLeaderboard.showOnBoard
                          ? ' · Disembunyikan dari papan publik'
                          : ownLeaderboard.hiddenByAdmin
                            ? ' · Disembunyikan admin'
                            : activeTab === 'minggu' &&
                                ownLeaderboard.weekKey !== currentWeekKey
                              ? ' · Belum tuntas di pekan ini'
                              : ' · Di luar 50 besar'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-base font-bold text-[#2E3A40] tabular-nums">
                      {activeTab === 'minggu'
                        ? ownLeaderboard.weekKey === currentWeekKey
                          ? ownLeaderboard.weeklyXp
                          : 0
                        : ownLeaderboard.totalXp}{' '}
                      XP
                    </p>
                    <p className="text-[11px] text-[#5A6A72] tabular-nums">
                      {ownLeaderboard.daysCompleted} hari tuntas
                    </p>
                  </div>
                </div>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Trophy;
  label: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`min-h-[42px] px-3 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
        active
          ? 'bg-[#43684B] text-[#FBF7EE] shadow-xs'
          : 'text-[#5A6A72] hover:text-[#2E3A40]'
      }`}
    >
      <Icon className="w-4 h-4 shrink-0" />
      <span>{label}</span>
    </button>
  );
}

function RankBadge({ rank }: { rank: number }) {
  return (
    <span
      className={`w-8 text-center font-bold tabular-nums text-sm shrink-0 ${
        rank === 1
          ? 'text-[#B57B1B]'
          : rank === 2
            ? 'text-[#5A6A72]'
            : rank === 3
              ? 'text-[#8D5836]'
              : 'text-[#5A6A72]'
      }`}
    >
      #{rank}
    </span>
  );
}

function EmptyBoardState({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="py-10 flex flex-col items-center text-center gap-3">
      <Yura mood="penasaran" className="w-16 h-16" />
      <div className="space-y-1 max-w-sm">
        <p className="text-sm font-semibold text-[#2E3A40]">{title}</p>
        <p className="text-xs text-[#5A6A72] leading-relaxed">{description}</p>
      </div>
    </div>
  );
}
