import {
  AlertCircle,
  Bot,
  Loader2,
  LogIn,
  PlusCircle,
  RefreshCw,
  Swords,
  Trophy,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { CURRICULUM_STEPS } from '../data/curriculum';
import {
  createDuelRoom,
  fetchBattleBoardTop50,
  joinDuelRoom,
} from '../lib/adukataService';
import {
  DUEL_DAILY_MAX_COUNT,
  DUEL_ROUNDS,
  DUEL_ROUND_SECONDS,
  ROOM_CODE_REGEX,
} from '../lib/adukataSession';
import { BATTLE_DAILY_XP_CAP } from '../lib/kanjiBattleSession';
import {
  KanjiContentUnavailableError,
  loadKanjiStepData,
} from '../lib/kanjiService';
import type {
  BattleBoardEntry,
  KanjiBattleDailyDoc,
  UserProfile,
} from '../types/app';
import { TravelerAvatarSvg } from './TravelerAvatarSvg';
import { Yura } from './Yura';

export type AduKataRoomLaunch =
  | {
      mode: 'realtime';
      code: string;
      stepLockedWarning: boolean;
    }
  | {
      mode: 'dev_bot';
      stepId: number;
    };

interface AduKataLobbyProps {
  activeStep: number;
  unlockedMax: number;
  userProfile: UserProfile | null;
  currentUid: string | null;
  battleDaily: KanjiBattleDailyDoc;
  onEnterRoom: (launch: AduKataRoomLaunch) => void;
}

type AduKataSubTab = 'lobby' | 'board';

export function AduKataLobby({
  activeStep,
  unlockedMax,
  userProfile,
  currentUid,
  battleDaily,
  onEnterRoom,
}: AduKataLobbyProps) {
  const { contentMeta } = useAuth();
  const [subTab, setSubTab] = useState<AduKataSubTab>('lobby');
  const [selectedStep, setSelectedStep] = useState<number>(activeStep);
  const [codeInput, setCodeInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [boardEntries, setBoardEntries] = useState<BattleBoardEntry[]>([]);
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardError, setBoardError] = useState<string | null>(null);

  useEffect(() => {
    setSelectedStep(activeStep);
  }, [activeStep]);

  const loadLeaderboard = useCallback(async () => {
    setBoardLoading(true);
    setBoardError(null);
    try {
      const entries = await fetchBattleBoardTop50();
      setBoardEntries(entries);
    } catch (err) {
      console.error('Gagal memuat Papan Adu Kata:', err);
      setBoardError('Papan Adu Kata belum dapat dimuat saat ini. Coba lagi.');
    } finally {
      setBoardLoading(false);
    }
  }, []);

  useEffect(() => {
    if (subTab === 'board') {
      void loadLeaderboard();
    }
  }, [subTab, loadLeaderboard]);

  const handleCreateRoom = async () => {
    setActionError(null);
    setCreating(true);
    try {
      const code = await createDuelRoom({
        stepId: selectedStep,
        userProfile,
      });
      onEnterRoom({
        mode: 'realtime',
        code,
        stepLockedWarning: false,
      });
    } catch (err) {
      if (err instanceof KanjiContentUnavailableError) {
        setActionError(
          `Daftar kanji untuk STEP ${selectedStep} belum tersedia. Pilih STEP lain yang sudah memiliki kanji.`,
        );
      } else if (err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError('Gagal membuat ruangan Adu Kata. Periksa koneksimu.');
      }
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);

    const cleaned = codeInput.trim().toUpperCase().replace(/\s+/g, '');
    if (cleaned.length !== 6) {
      setActionError('Masukkan kode ruangan 6 karakter.');
      return;
    }
    if (/[0O1I]/.test(cleaned)) {
      setActionError(
        'Kode ruangan tidak pernah memakai angka 0, 1 atau huruf O, I.',
      );
      return;
    }
    if (!ROOM_CODE_REGEX.test(cleaned)) {
      setActionError('Kode ruangan hanya berisi huruf besar dan angka.');
      return;
    }

    setJoining(true);
    try {
      const outcome = await joinDuelRoom({
        rawCode: cleaned,
        unlockedMax,
        userProfile,
      });
      onEnterRoom({
        mode: 'realtime',
        code: outcome.code,
        stepLockedWarning: outcome.stepLockedWarning,
      });
    } catch (err) {
      if (err instanceof KanjiContentUnavailableError) {
        setActionError(
          'Daftar kanji untuk STEP pada ruangan tersebut belum tersedia.',
        );
      } else if (err instanceof Error) {
        setActionError(err.message);
      } else {
        setActionError('Tidak dapat bergabung ke ruangan. Periksa koneksimu.');
      }
    } finally {
      setJoining(false);
    }
  };

  const handleStartDevBot = async () => {
    setActionError(null);
    try {
      await loadKanjiStepData(selectedStep);
      onEnterRoom({ mode: 'dev_bot', stepId: selectedStep });
    } catch (err) {
      if (err instanceof KanjiContentUnavailableError) {
        setActionError(
          `Daftar kanji untuk STEP ${selectedStep} belum tersedia untuk mode bot.`,
        );
      } else {
        setActionError('Gagal memuat kanji untuk duel bot uji.');
      }
    }
  };

  const duelCountToday = Math.min(
    DUEL_DAILY_MAX_COUNT,
    battleDaily.duelCount ?? 0,
  );
  const unlockedSteps = CURRICULUM_STEPS.filter((s) => s.step <= unlockedMax);
  const selectedStepAvailable = contentMeta
    ? contentMeta.stepsAvailable.includes(selectedStep)
    : true;

  return (
    <div className="space-y-5">
      {/* Sub-tab navigasi Adu Kata + ringkasan kuota XP harian */}
      <div className="paper-card rounded-2xl p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Sub-menu Adu Kata"
          className="inline-flex rounded-xl bg-[#F6EFE0] p-1 border border-[#2E3A40]/12 self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'lobby'}
            onClick={() => setSubTab('lobby')}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
              subTab === 'lobby'
                ? 'bg-[#43684B] text-[#FBF7EE]'
                : 'text-[#2E3A40] hover:bg-[#2E3A40]/5'
            }`}
          >
            <Swords className="w-4 h-4" />
            <span>Lobi Duel</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subTab === 'board'}
            onClick={() => setSubTab('board')}
            className={`min-h-[40px] px-4 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap ${
              subTab === 'board'
                ? 'bg-[#43684B] text-[#FBF7EE]'
                : 'text-[#2E3A40] hover:bg-[#2E3A40]/5'
            }`}
          >
            <Trophy className="w-4 h-4" />
            <span>Papan Adu Kata</span>
          </button>
        </div>

        <div className="text-xs font-medium text-[#43684B] tabular-nums flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            Duel ber-XP hari ini: {duelCountToday}/{DUEL_DAILY_MAX_COUNT}
          </span>
          <span className="text-[#2E3A40]/25">·</span>
          <span>
            XP Battle Hari Ini: {battleDaily.xp}/{BATTLE_DAILY_XP_CAP}
          </span>
        </div>
      </div>

      {subTab === 'lobby' ? (
        <div className="space-y-4">
          {actionError ? (
            <div
              role="alert"
              className="rounded-2xl border border-[#C66B6B]/40 bg-[#E9B7B7]/25 px-4 py-3 text-sm text-[#7A2E2E] flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{actionError}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Buat Ruangan */}
            <section className="paper-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#8FB996]/25 text-[#43684B] flex items-center justify-center shrink-0">
                    <PlusCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-[#2E3A40]">
                      Buat Ruangan
                    </h3>
                    <p className="text-xs text-[#5A6A72] tabular-nums">
                      {DUEL_ROUNDS} ronde · {DUEL_ROUND_SECONDS} detik/ronde
                    </p>
                  </div>
                </div>

                <p className="text-sm text-[#5A6A72] leading-relaxed">
                  Pilih persinggahan yang sudah terbuka dan bagikan kode 6
                  karakter kepada temanmu untuk bertanding langsung.
                </p>

                <label className="block space-y-1.5">
                  <span className="text-xs font-medium text-[#2E3A40]">
                    STEP Kanji Duel
                  </span>
                  <select
                    value={selectedStep}
                    onChange={(e) => setSelectedStep(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-sm font-medium text-[#2E3A40] tabular-nums cursor-pointer"
                  >
                    {unlockedSteps.map((s) => {
                      const isReady = contentMeta
                        ? contentMeta.stepsAvailable.includes(s.step)
                        : true;
                      return (
                        <option key={s.step} value={s.step}>
                          STEP {s.step} · {s.title}
                          {!isReady ? ' · Konten segera hadir' : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>

                {!selectedStepAvailable && (
                  <p className="text-xs font-semibold text-[#8D6526]">
                    Konten segera hadir untuk STEP {selectedStep}.
                  </p>
                )}
              </div>

              <button
                type="button"
                disabled={creating || joining || !selectedStepAvailable}
                onClick={handleCreateRoom}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-60 disabled:cursor-not-allowed text-[#FBF7EE] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {creating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Menyiapkan Ruangan...</span>
                  </>
                ) : (
                  <>
                    <PlusCircle className="w-4 h-4" />
                    <span>
                      {selectedStepAvailable
                        ? 'Buat Ruangan'
                        : 'Konten segera hadir'}
                    </span>
                  </>
                )}
              </button>
            </section>

            {/* Gabung Ruangan */}
            <section className="paper-card rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#E8C872]/30 text-[#8D6526] flex items-center justify-center shrink-0">
                    <LogIn className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-[#2E3A40]">
                      Gabung Ruangan
                    </h3>
                    <p className="text-xs text-[#5A6A72]">
                      Berlaku 1 jam sejak dibuat
                    </p>
                  </div>
                </div>

                <p className="text-sm text-[#5A6A72] leading-relaxed">
                  Masukkan kode 6 karakter dari host. Duel otomatis dimulai
                  dengan hitungan mundur begitu kamu masuk.
                </p>

                <form
                  id="join-duel-form"
                  onSubmit={handleJoinRoom}
                  className="space-y-1.5"
                >
                  <label
                    htmlFor="duel-room-code"
                    className="block text-xs font-medium text-[#2E3A40]"
                  >
                    Kode Ruangan (6 Karakter)
                  </label>
                  <input
                    id="duel-room-code"
                    type="text"
                    maxLength={6}
                    autoComplete="off"
                    spellCheck={false}
                    placeholder="Contoh: K7M3P9"
                    value={codeInput}
                    onChange={(e) =>
                      setCodeInput(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                      )
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F6EFE0] border border-[#2E3A40]/18 text-base font-semibold tracking-[0.22em] text-center uppercase text-[#2E3A40] placeholder:tracking-normal placeholder:font-normal placeholder:text-[#5A6A72]/70"
                  />
                </form>
              </div>

              <button
                type="submit"
                form="join-duel-form"
                disabled={joining || creating}
                className="w-full min-h-[48px] px-5 py-2.5 rounded-2xl border border-[#43684B] bg-[#FBF7EE] hover:bg-[#8FB996]/18 disabled:opacity-60 text-[#2E3A40] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {joining ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Memasuki Ruangan...</span>
                  </>
                ) : (
                  <>
                    <LogIn className="w-4 h-4" />
                    <span>Gabung</span>
                  </>
                )}
              </button>
            </section>
          </div>

          {/* Info aturan XP & Elo */}
          <div className="paper-card rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#5A6A72] leading-relaxed">
            <span>
              Menang: <strong className="text-[#2E3A40]">+15 XP</strong> · Seri:{' '}
              <strong className="text-[#2E3A40]">+8 XP</strong> · Kalah:{' '}
              <strong className="text-[#2E3A40]">+5 XP</strong> (untuk 3 duel
              pertama/hari, berbagi batas 30 XP/hari dengan Menenangkan
              Bayangan).
            </span>
            <span className="shrink-0 tabular-nums">
              Rating awal Elo: <strong className="text-[#2E3A40]">1000</strong>
            </span>
          </div>

          {/* Mode Uji Bot Lokal: hanya muncul di DEV */}
          {import.meta.env.DEV ? (
            <section className="rounded-2xl border border-dashed border-[#43684B]/35 bg-[#F6EFE0]/70 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Bot className="w-5 h-5 text-[#43684B] mt-0.5 shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-[#2E3A40]">
                    Mode Uji Bot Lokal (Dev)
                  </p>
                  <p className="text-xs text-[#5A6A72]">
                    Simulasi duel 10 ronde secara lokal pada STEP {selectedStep}{' '}
                    tanpa mengubah Elo atau papan peringkat.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={!selectedStepAvailable}
                onClick={handleStartDevBot}
                className="min-h-[44px] px-4 rounded-xl bg-[#2E3A40] hover:bg-[#1F292E] disabled:opacity-55 disabled:cursor-not-allowed text-[#FBF7EE] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0 whitespace-nowrap"
              >
                <Bot className="w-4 h-4" />
                <span>
                  {selectedStepAvailable
                    ? 'Lawan Bot Uji'
                    : 'Konten segera hadir'}
                </span>
              </button>
            </section>
          ) : null}
        </div>
      ) : (
        /* Sub-tab Papan Adu Kata */
        <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold text-[#2E3A40]">
                Papan Adu Kata (50 Besar)
              </h3>
              <p className="text-xs text-[#5A6A72]">
                Diurutkan berdasarkan rating Elo tertinggi. Hanya menampilkan
                username dan avatar pengelana.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadLeaderboard()}
              disabled={boardLoading}
              className="min-h-[40px] px-3.5 rounded-xl border border-[#2E3A40]/18 hover:bg-[#2E3A40]/5 text-xs font-semibold text-[#2E3A40] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${boardLoading ? 'animate-spin' : ''}`}
              />
              <span>Muat Ulang</span>
            </button>
          </div>

          {userProfile?.settings?.showOnBoard === false ? (
            <div className="rounded-xl bg-[#E8C872]/22 border border-[#D4942A]/35 px-4 py-2.5 text-xs text-[#735116]">
              Namamu saat ini disembunyikan dari papan peringkat publik. Kamu
              dapat mengaktifkannya lagi di menu Profil.
            </div>
          ) : null}

          {boardError ? (
            <div className="rounded-2xl bg-[#E9B7B7]/25 border border-[#C66B6B]/35 px-4 py-3 text-sm text-[#7A2E2E]">
              {boardError}
            </div>
          ) : boardLoading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-[#5A6A72]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Membaca peringkat Adu Kata...</span>
            </div>
          ) : boardEntries.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-center gap-3">
              <Yura mood="penasaran" className="w-16 h-16" />
              <div className="space-y-1 max-w-sm">
                <p className="text-sm font-semibold text-[#2E3A40]">
                  Papan Adu Kata Masih Kosong
                </p>
                <p className="text-xs text-[#5A6A72] leading-relaxed">
                  Jadilah pengelana pertama yang menuntaskan duel di lobi untuk
                  mencatatkan rating Elo di sini!
                </p>
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[#2E3A40]/10">
              {boardEntries.map((entry, idx) => {
                const rank = idx + 1;
                const isMe = currentUid === entry.uid;
                return (
                  <div
                    key={entry.uid}
                    className={`py-3 px-3 rounded-xl flex items-center justify-between gap-3 ${
                      isMe ? 'bg-[#8FB996]/18' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 text-center font-bold tabular-nums text-sm shrink-0 ${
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
                        <p className="text-xs text-[#5A6A72] tabular-nums">
                          {entry.wins}M · {entry.losses}K · {entry.draws}S
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-base font-bold text-[#2E3A40] tabular-nums">
                        {entry.rating}
                      </p>
                      <p className="text-[11px] text-[#5A6A72]">Elo</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
