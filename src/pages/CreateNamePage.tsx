import React, { useEffect, useState } from 'react';
import { Check, Loader2, LogOut, RefreshCw } from 'lucide-react';
import { TravelerAvatarSvg } from '../components/TravelerAvatarSvg';
import { Yura } from '../components/Yura';
import { useAuth } from '../context/AuthContext';
import { TRAVELER_AVATARS, type TravelerAvatarId } from '../data/avatars';
import {
  checkUsernameWithSuggestions,
  claimInitialUsernameAndAvatar,
  validateUsernameInput,
} from '../lib/usernameService';

export function CreateNamePage() {
  const { signOutUser } = useAuth();

  const [username, setUsername] = useState('');
  const [avatarId, setAvatarId] = useState<TravelerAvatarId>(1);
  const [checking, setChecking] = useState(false);
  const [available, setAvailable] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    const trimmed = username.trim();
    setSubmitError(null);

    if (!trimmed) {
      setChecking(false);
      setAvailable(false);
      setStatusMessage(null);
      setSuggestions([]);
      return;
    }

    const validationErr = validateUsernameInput(trimmed);
    if (validationErr) {
      setChecking(false);
      setAvailable(false);
      setStatusMessage(validationErr);
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    setChecking(true);

    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameWithSuggestions(trimmed);
        if (!cancelled) {
          setAvailable(res.available);
          setStatusMessage(
            res.available
              ? 'Nama tersedia dan siap ditulis di Buku Perjalanan.'
              : res.reason || 'Nama sudah dipakai pengelana lain.',
          );
          setSuggestions(res.suggestions);
        }
      } catch (error) {
        console.error('Gagal memeriksa username:', error);
        if (!cancelled) {
          setAvailable(false);
          setStatusMessage(
            'Tidak dapat memeriksa nama saat ini. Periksa koneksimu.',
          );
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) {
          setChecking(false);
        }
      }
    }, 400);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  const executeClaim = async () => {
    const clean = username.trim();
    const validationErr = validateUsernameInput(clean);
    if (validationErr) {
      setSubmitError(validationErr);
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      // Perpindahan ke tahap berikutnya dipicu otomatis oleh onSnapshot pada users/{uid}
      await claimInitialUsernameAndAvatar({
        username: clean,
        avatarId,
      });
    } catch (error) {
      console.error('Gagal menyimpan nama awal:', error);
      const msg =
        error instanceof Error && error.message === 'nama sudah dipakai'
          ? 'Nama sudah dipakai pengelana lain. Pilih nama lain atau salah satu saran di bawah.'
          : 'Gagal menyimpan nama ke Buku Perjalanan. Periksa koneksi lalu tekan Coba lagi.';
      setSubmitError(msg);
      setAvailable(false);
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void executeClaim();
  };

  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center px-4 py-8 sm:px-6">
      <div className="w-full max-w-3xl paper-card rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 flex items-center justify-center shrink-0">
              <Yura
                mood={submitError ? 'sedih' : available ? 'senang' : 'penasaran'}
                className="w-13 h-13"
              />
            </div>
            <div>
              <p className="text-xs font-medium text-[#43684B]">
                Langkah Awal Pengelana
              </p>
              <h1 className="text-2xl sm:text-3xl font-semibold text-[#2E3A40]">
                Buat Namamu
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#5A6A72] hover:text-[#2E3A40] hover:bg-[#2E3A40]/5 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Ganti Akun</span>
          </button>
        </div>

        <p className="text-sm text-[#5A6A72] leading-relaxed">
          Pilih nama panggilan dan sosok pengelana kecilmu di Buku Perjalanan.
          Nama dan foto akun Google-mu dijaga pribadi dan tidak ditampilkan ke
          pengguna lain.
        </p>

        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Input Username */}
          <div className="space-y-2">
            <label
              htmlFor="create-username"
              className="block text-sm font-medium text-[#2E3A40]"
            >
              Nama Pengelana
            </label>
            <input
              id="create-username"
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase())}
              placeholder="contoh: pengelana_01"
              maxLength={16}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/20 text-sm text-[#2E3A40] placeholder:text-[#5A6A72]/60 focus:outline-none focus:border-[#43684B]"
            />

            <div className="min-h-[22px] text-xs">
              {checking ? (
                <span className="text-[#5A6A72] inline-flex items-center gap-1.5">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Memeriksa ketersediaan nama...
                </span>
              ) : statusMessage ? (
                <span
                  className={
                    available ? 'text-[#43684B] font-medium' : 'text-[#B45D5D]'
                  }
                >
                  {statusMessage}
                </span>
              ) : (
                <span className="text-[#5A6A72]">
                  3–16 karakter, huruf kecil a–z, angka, atau garis bawah (_);
                  harus diawali huruf kecil.
                </span>
              )}
            </div>

            {suggestions.length > 0 && (
              <div className="pt-1 space-y-1.5">
                <p className="text-xs text-[#5A6A72]">
                  Saran nama yang tersedia:
                </p>
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((alt) => (
                    <button
                      key={alt}
                      type="button"
                      onClick={() => setUsername(alt)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#43684B]/35 bg-[#8FB996]/18 hover:bg-[#8FB996]/30 text-xs font-semibold text-[#2E3A40] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {alt}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* 8 Avatar SVG Cat Air */}
          <div className="space-y-3">
            <p className="text-sm font-medium text-[#2E3A40]">
              Pilih Sosok Pengelana (1–8)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TRAVELER_AVATARS.map((item) => {
                const selected = avatarId === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAvatarId(item.id)}
                    aria-pressed={selected}
                    className={`min-h-[112px] p-3 rounded-2xl border flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#8FB996]/22 border-[#43684B] ring-1 ring-[#43684B]'
                        : 'bg-[#F6EFE0]/70 border-[#2E3A40]/12 hover:border-[#2E3A40]/30'
                    }`}
                  >
                    <div className="relative">
                      <TravelerAvatarSvg
                        avatarId={item.id}
                        className="w-14 h-14"
                      />
                      {selected && (
                        <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[#43684B] text-[#FBF7EE] flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#2E3A40]">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-[#5A6A72] line-clamp-1">
                        {item.motif}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {submitError && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <span className="text-xs sm:text-sm text-[#2E3A40]">
                {submitError}
              </span>
              <button
                type="button"
                onClick={() => void executeClaim()}
                disabled={submitting}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#2E3A40] text-[#FBF7EE] text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Coba lagi</span>
              </button>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || checking || !available}
            className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-55 text-[#FBF7EE] text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Menulis ke Buku Perjalanan...</span>
              </>
            ) : (
              <span>Simpan &amp; Masuk ke Api Unggun</span>
            )}
          </button>
        </form>
      </div>
    </main>
  );
}
