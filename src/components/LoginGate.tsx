import { Loader2, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  RegionPanoramaSvg,
  getTimeOfDayByDeviceClock,
} from './RegionPanoramaSvg';
import { Yura } from './Yura';

export function LoginGate() {
  const { signInWithGoogle, signingIn, authError, isOffline, clearAuthError } =
    useAuth();
  const timeOfDay = getTimeOfDayByDeviceClock();

  return (
    <main className="relative z-10 min-h-screen flex items-center justify-center px-4 py-8 sm:px-6 lg:px-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Sampul Buku Perjalanan cat air */}
        <section className="lg:col-span-7 paper-card rounded-3xl overflow-hidden flex flex-col justify-between">
          <div className="relative h-64 sm:h-80 lg:h-full min-h-[260px]">
            <RegionPanoramaSvg
              regionId="desa_awal"
              timeOfDay={timeOfDay}
              className="w-full h-full"
            />
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#2E3A40]/78 via-[#2E3A40]/18 to-transparent"
              aria-hidden="true"
            />
            <div className="absolute bottom-0 left-0 right-0 p-6 sm:p-8 text-[#FBF7EE] space-y-2">
              <p className="text-xs tracking-wide text-[#F6EFE0]/90">
                Yura no Mitsuba · ユラのみつば
              </p>
              <h1 className="text-2xl sm:text-4xl font-semibold leading-tight">
                Nyalakan kembali kata-kata yang memudar
              </h1>
            </div>
          </div>
        </section>

        {/* Halaman pembuka Buku Perjalanan & Tombol Masuk Google */}
        <section className="lg:col-span-5 paper-card rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-[#F6EFE0] border border-[#2E3A40]/12 flex items-center justify-center shrink-0">
                <Yura mood={authError || isOffline ? 'sedih' : 'tenang'} className="w-15 h-15" />
              </div>
              <div>
                <h2 className="text-xl font-semibold text-[#2E3A40]">
                  Buku Perjalanan Menantimu
                </h2>
                <p className="text-xs text-[#5A6A72] mt-0.5">
                  Persiapan JFT-Basic A2 · Ritme pelan
                </p>
              </div>
            </div>

            <p className="text-sm sm:text-[15px] leading-relaxed text-[#2E3A40]/85">
              Kata-kata bahasa Jepang di negeri ini mulai memudar. Bukalah Buku
              Perjalanan peninggalan gurumu bersama Yura si roh semanggi, dan
              susuri persinggahan dari Desa Awal hingga Menara Langit.
            </p>

            <div className="pt-2 border-t border-[#2E3A40]/10 text-xs sm:text-sm text-[#5A6A72] space-y-1">
              <p>Desa Awal · Hutan Embun · Kota Sungai</p>
              <p>Pegunungan Salju · Dataran Reruntuhan · Menara Langit</p>
            </div>
          </div>

          <div className="space-y-3">
            {isOffline && (
              <div
                role="status"
                className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#E8C872]/25 border border-[#B88C28]/30 text-xs text-[#2E3A40]"
              >
                <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-[#B88C28]" />
                <span>
                  Perangkat sedang luring. Sambungkan ke internet untuk membuka
                  Buku Perjalanan.
                </span>
              </div>
            )}

            {authError && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-[#E9B7B7]/35 border border-[#B45D5D]/30 text-xs text-[#2E3A40] flex items-start justify-between gap-2"
              >
                <span>{authError}</span>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-xs font-medium underline shrink-0 cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={signingIn || isOffline}
              className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#43684B] hover:bg-[#36553D] disabled:opacity-60 text-[#FBF7EE] text-sm font-semibold transition-colors flex items-center justify-center gap-2.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              {signingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Membuka Buku Perjalanan...</span>
                </>
              ) : (
                <span>Masuk dengan Google</span>
              )}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
