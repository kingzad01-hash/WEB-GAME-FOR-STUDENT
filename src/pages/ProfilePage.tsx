import React, { useEffect, useState } from 'react';
import { Check, Clock, Flame, Loader2, LogOut } from 'lucide-react';
import { BukuUngkapanPanel } from '../components/BukuUngkapanPanel';
import { HalamanBukuPanel } from '../components/HalamanBukuPanel';
import { TravelerAvatarSvg } from '../components/TravelerAvatarSvg';
import { useAuth } from '../context/AuthContext';
import {
  TRAVELER_AVATARS,
  getAvatarMeta,
  type TravelerAvatarId,
} from '../data/avatars';
import { fetchUserHyogen } from '../lib/kaiwaService';
import { getTravelerRank, getUnlockedMax } from '../lib/progression';
import {
  changeTravelerUsername,
  checkUsernameWithSuggestions,
  getRenameCooldownStatus,
  updateTravelerAvatar,
  validateUsernameInput,
} from '../lib/usernameService';
import { updateUserSettings } from '../lib/userService';
import type { UserHyogenDoc, UserSettings } from '../types/app';

export function ProfilePage() {
  const {
    firebaseUser,
    userProfile,
    classConfig,
    earnedBadges,
    earnedBadgeIds,
    signOutUser,
  } = useAuth();
  const [savingKey, setSavingKey] = useState<keyof UserSettings | null>(null);
  const [settingError, setSettingError] = useState<string | null>(null);

  // Avatar state (bebas diganti kapan pun)
  const [savingAvatarId, setSavingAvatarId] = useState<TravelerAvatarId | null>(
    null,
  );
  const [avatarFeedback, setAvatarFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Ganti username state (maks 1x per 30 hari)
  const [newUsername, setNewUsername] = useState(userProfile?.username ?? '');
  const [checkingName, setCheckingName] = useState(false);
  const [nameAvailable, setNameAvailable] = useState(false);
  const [nameStatus, setNameStatus] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [renaming, setRenaming] = useState(false);
  const [renameFeedback, setRenameFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [hyogenItems, setHyogenItems] = useState<UserHyogenDoc[]>([]);
  const [hyogenLoading, setHyogenLoading] = useState(true);

  useEffect(() => {
    if (userProfile?.username) {
      setNewUsername(userProfile.username);
    }
  }, [userProfile?.username]);

  useEffect(() => {
    let active = true;
    setHyogenLoading(true);
    fetchUserHyogen()
      .then((items) => {
        if (active) setHyogenItems(items);
      })
      .catch((err) => {
        console.error('Gagal memuat Buku Ungkapan di Profil:', err);
      })
      .finally(() => {
        if (active) setHyogenLoading(false);
      });
    return () => {
      active = false;
    };
  }, [firebaseUser?.uid]);

  const cooldown = getRenameCooldownStatus(userProfile?.usernameChangedAt);

  useEffect(() => {
    if (!userProfile || !cooldown.canRename) {
      setCheckingName(false);
      setNameAvailable(false);
      setNameStatus(null);
      setSuggestions([]);
      return;
    }

    const trimmed = newUsername.trim().toLowerCase();
    const currentLower = (
      userProfile.usernameLower ||
      userProfile.username ||
      ''
    ).toLowerCase();
    if (!trimmed || trimmed === currentLower) {
      setCheckingName(false);
      setNameAvailable(false);
      setNameStatus(null);
      setSuggestions([]);
      return;
    }

    const validationErr = validateUsernameInput(trimmed);
    if (validationErr) {
      setCheckingName(false);
      setNameAvailable(false);
      setNameStatus(validationErr);
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    setCheckingName(true);

    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameWithSuggestions(
          trimmed,
          firebaseUser?.uid,
        );
        if (!cancelled) {
          setNameAvailable(res.available);
          setNameStatus(
            res.available
              ? 'Nama tersedia.'
              : res.reason || 'Nama sudah dipakai pengelana lain.',
          );
          setSuggestions(res.suggestions);
        }
      } catch (error) {
        console.error('Gagal memeriksa ketersediaan username:', error);
        if (!cancelled) {
          setNameAvailable(false);
          setNameStatus('Tidak dapat memeriksa nama saat ini.');
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) setCheckingName(false);
      }
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [newUsername, userProfile, firebaseUser?.uid, cooldown.canRename]);

  if (!userProfile) return null;

  const travelerName = userProfile.username || 'Pengelana';
  const avatarMeta = getAvatarMeta(userProfile.avatarId);
  const rank = getTravelerRank(userProfile.level);
  const unlockedMax = getUnlockedMax(
    userProfile,
    classConfig.currentStep,
    earnedBadgeIds,
  );

  const handleToggle = async (key: 'furigana' | 'romaji' | 'sound') => {
    setSavingKey(key);
    setSettingError(null);
    try {
      await updateUserSettings({
        ...userProfile.settings,
        [key]: !userProfile.settings[key],
      });
    } catch (error) {
      console.error('Gagal mengubah pengaturan Profil:', error);
      setSettingError(
        'Pengaturan belum tersimpan. Periksa koneksimu lalu coba lagi.',
      );
    } finally {
      setSavingKey(null);
    }
  };

  const handleSelectAvatar = async (nextId: TravelerAvatarId) => {
    if (nextId === userProfile.avatarId) return;
    setSavingAvatarId(nextId);
    setAvatarFeedback(null);
    try {
      await updateTravelerAvatar(nextId);
      setAvatarFeedback({
        type: 'success',
        text: 'Avatar Pengelana berhasil diperbarui.',
      });
    } catch (error) {
      console.error('Gagal mengganti avatar:', error);
      setAvatarFeedback({
        type: 'error',
        text: 'Avatar belum tersimpan. Coba lagi.',
      });
    } finally {
      setSavingAvatarId(null);
    }
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRenameFeedback(null);
    setRenaming(true);
    try {
      await changeTravelerUsername({
        oldUsernameLower: userProfile.usernameLower,
        newUsername,
        usernameChangedAt: userProfile.usernameChangedAt,
      });
      setRenameFeedback({
        type: 'success',
        text: 'Nama panggilan berhasil diganti.',
      });
      setSuggestions([]);
    } catch (error) {
      console.error('Gagal mengganti nama:', error);
      setRenameFeedback({
        type: 'error',
        text:
          error instanceof Error
            ? error.message
            : 'Gagal mengganti nama panggilan. Coba lagi.',
      });
    } finally {
      setRenaming(false);
    }
  };

  const nextDateLabel = cooldown.nextAllowedDate
    ? new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(cooldown.nextAllowedDate)
    : null;

  return (
    <div className="space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#43684B]">
            Kartu Pengelana Publik
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#2E3A40]">
            Profil
          </h1>
        </div>

        <button
          type="button"
          onClick={() => void signOutUser()}
          className="min-h-[44px] px-4 py-2 rounded-2xl border border-[#2E3A40]/20 hover:bg-[#2E3A40]/5 text-sm font-medium text-[#2E3A40] flex items-center justify-center gap-2 self-start sm:self-auto cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-4 h-4" />
          <span>Keluar</span>
        </button>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Statistik Dasar & Identitas Publik */}
        <section className="lg:col-span-5 paper-card rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-4">
            <TravelerAvatarSvg
              avatarId={userProfile.avatarId}
              className="w-16 h-16 shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-xl font-semibold text-[#2E3A40] truncate">
                {travelerName}
              </h2>
              <p className="text-xs text-[#5A6A72] mt-0.5">
                {rank.title} · Level{' '}
                <span className="tabular-nums">{userProfile.level}</span> ·{' '}
                {avatarMeta.name}
              </p>
            </div>
          </div>

          <dl className="pt-4 border-t border-[#2E3A40]/10 space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-[#5A6A72]">Total XP</dt>
              <dd className="font-semibold text-[#2E3A40] tabular-nums">
                {userProfile.xp} XP
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#5A6A72]">Api Unggun Menyala</dt>
              <dd className="font-semibold text-[#2E3A40] tabular-nums inline-flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#B88C28]" />
                <span>{userProfile.streak?.count ?? 0} hari</span>
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-[#5A6A72]">Jadwal Kelas</dt>
              <dd className="font-medium text-[#2E3A40] tabular-nums">
                STEP {classConfig.currentStep}
              </dd>
            </div>
          </dl>

          <p className="text-xs text-[#5A6A72] tabular-nums pt-3 border-t border-[#2E3A40]/10">
            STEP terbuka: 2 sampai {unlockedMax}
          </p>

          <p className="text-xs text-[#5A6A72] leading-relaxed pt-2 border-t border-[#2E3A40]/10">
            Nama dan foto Google-mu tidak pernah ditampilkan kepada pengguna
            lain. Pengajar dapat melihat progres belajarmu.
          </p>
        </section>

        {/* Avatar, Ganti Nama (30 hari), Pengaturan, & Halaman Buku */}
        <div className="lg:col-span-7 space-y-6">
          {/* Ganti Avatar (Bebas Kapan Pun) */}
          <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[#2E3A40]">
                  Avatar Pengelana
                </h2>
                <p className="text-xs text-[#5A6A72]">
                  Dapat diganti kapan pun tanpa masa tunggu.
                </p>
              </div>
              {savingAvatarId !== null && (
                <Loader2 className="w-4 h-4 animate-spin text-[#43684B]" />
              )}
            </div>

            <div className="grid grid-cols-4 gap-2.5">
              {TRAVELER_AVATARS.map((item) => {
                const selected = userProfile.avatarId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={savingAvatarId !== null}
                    onClick={() => void handleSelectAvatar(item.id)}
                    aria-pressed={selected}
                    title={item.name}
                    className={`min-h-[76px] p-2 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#8FB996]/22 border-[#43684B] ring-1 ring-[#43684B]'
                        : 'bg-[#F6EFE0]/70 border-[#2E3A40]/12 hover:border-[#2E3A40]/30'
                    }`}
                  >
                    <div className="relative">
                      <TravelerAvatarSvg
                        avatarId={item.id}
                        className="w-11 h-11"
                      />
                      {selected && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#43684B] text-[#FBF7EE] flex items-center justify-center">
                          <Check className="w-2.5 h-2.5" />
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] font-medium text-[#2E3A40] truncate w-full text-center">
                      {item.name}
                    </span>
                  </button>
                );
              })}
            </div>

            {avatarFeedback && (
              <p
                role="status"
                className={`text-xs ${
                  avatarFeedback.type === 'success'
                    ? 'text-[#43684B]'
                    : 'text-[#B45D5D]'
                }`}
              >
                {avatarFeedback.text}
              </p>
            )}
          </section>

          {/* Ganti Nama (Maks 1x per 30 hari) */}
          <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-[#2E3A40]">
                Ganti Nama Panggilan
              </h2>
              <p className="text-xs text-[#5A6A72]">
                Maksimal sekali setiap 30 hari.
              </p>
            </div>

            {!cooldown.canRename && nextDateLabel ? (
              <div className="p-4 rounded-2xl bg-[#9DB4C0]/20 border border-[#2E3A40]/12 flex items-start gap-3">
                <Clock className="w-4 h-4 text-[#2E3A40] shrink-0 mt-0.5" />
                <div className="text-xs sm:text-sm text-[#2E3A40] space-y-0.5">
                  <p className="font-medium">
                    Nama panggilan baru saja diganti.
                  </p>
                  <p className="text-[#5A6A72]">
                    Kamu dapat mengganti nama lagi pada{' '}
                    <span className="font-semibold text-[#2E3A40]">
                      {nextDateLabel}
                    </span>{' '}
                    ({cooldown.remainingDays} hari lagi).
                  </p>
                </div>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleRenameSubmit(e)}
                className="space-y-3"
              >
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value.toLowerCase())}
                    maxLength={16}
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-label="Nama panggilan baru"
                    className="flex-1 min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/20 text-sm text-[#2E3A40] focus:outline-none focus:border-[#43684B]"
                  />
                  <button
                    type="submit"
                    disabled={
                      renaming ||
                      checkingName ||
                      !nameAvailable ||
                      newUsername.trim().toLowerCase() ===
                        (userProfile.usernameLower || userProfile.username || '').toLowerCase()
                    }
                    className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-50 text-[#FBF7EE] text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                  >
                    {renaming ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Menyimpan...</span>
                      </>
                    ) : (
                      <span>Ganti Nama</span>
                    )}
                  </button>
                </div>

                <div className="min-h-[18px] text-xs">
                  {checkingName ? (
                    <span className="text-[#5A6A72] inline-flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Memeriksa nama...
                    </span>
                  ) : nameStatus ? (
                    <span
                      className={
                        nameAvailable
                          ? 'text-[#43684B] font-medium'
                          : 'text-[#B45D5D]'
                      }
                    >
                      {nameStatus}
                    </span>
                  ) : null}
                </div>

                {suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {suggestions.map((alt) => (
                      <button
                        key={alt}
                        type="button"
                        onClick={() => setNewUsername(alt)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#43684B]/35 bg-[#8FB996]/18 hover:bg-[#8FB996]/30 text-xs font-semibold text-[#2E3A40] cursor-pointer whitespace-nowrap"
                      >
                        {alt}
                      </button>
                    ))}
                  </div>
                )}

                {renameFeedback && (
                  <p
                    role="status"
                    className={`text-xs ${
                      renameFeedback.type === 'success'
                        ? 'text-[#43684B]'
                        : 'text-[#B45D5D]'
                    }`}
                  >
                    {renameFeedback.text}
                  </p>
                )}
              </form>
            )}
          </section>

          {/* Pengaturan Bahasa & Suara */}
          <section className="paper-card rounded-3xl p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-[#2E3A40]">
                Pengaturan Teks &amp; Suara
              </h2>
              {savingKey && (
                <span className="text-xs text-[#5A6A72] flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Menyimpan...
                </span>
              )}
            </div>

            <div className="space-y-3">
              {(
                [
                  {
                    key: 'furigana',
                    label: 'Furigana',
                    desc: 'Tampilkan bacaan kana di atas kanji (<ruby>).',
                  },
                  {
                    key: 'romaji',
                    label: 'Romaji',
                    desc: 'Tampilkan ejaan huruf Latin di bawah kalimat Jepang.',
                  },
                  {
                    key: 'sound',
                    label: 'Suara Jepang (ja-JP)',
                    desc: 'Aktifkan tombol pelafalan suara saat belajar.',
                  },
                ] as const
              ).map((item) => {
                const enabled = userProfile.settings[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    disabled={savingKey !== null}
                    onClick={() => void handleToggle(item.key)}
                    className="w-full min-h-[60px] p-4 rounded-2xl border border-[#2E3A40]/15 bg-[#F6EFE0]/70 hover:border-[#43684B]/50 flex items-center justify-between gap-4 text-left transition-colors cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-semibold text-[#2E3A40]">
                        {item.label}
                      </p>
                      <p className="text-xs text-[#5A6A72] mt-0.5">
                        {item.desc}
                      </p>
                    </div>
                    <span
                      className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                        enabled ? 'bg-[#43684B]' : 'bg-[#9DB4C0]/55'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-[#FBF7EE] transition-transform ${
                          enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>

            {settingError && (
              <p className="text-xs text-[#B45D5D]" role="alert">
                {settingError}
              </p>
            )}
          </section>

          {/* Buku Ungkapan & Kartu Belajar */}
          <BukuUngkapanPanel
            items={hyogenItems}
            loading={hyogenLoading}
            showFurigana={userProfile.settings.furigana}
            showRomaji={userProfile.settings.romaji}
            soundEnabled={userProfile.settings.sound}
          />

          {/* Halaman Buku (Koleksi Lencana & Stempel Wilayah) */}
          <HalamanBukuPanel earnedBadges={earnedBadges} />
        </div>
      </div>
    </div>
  );
}
