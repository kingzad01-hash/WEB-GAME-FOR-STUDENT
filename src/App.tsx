import { Loader2 } from 'lucide-react';
import {
  HashRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginGate } from './components/LoginGate';
import { WatercolorAtmosphere } from './components/WatercolorAtmosphere';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useAdmin } from './hooks/useAdmin';
import { nextOnboardingStep } from './lib/onboarding';
import { AdminPage } from './pages/AdminPage';
import { AdminStudioPage } from './pages/AdminStudioPage';
import { CampfireHomePage } from './pages/CampfireHomePage';
import { CreateNamePage } from './pages/CreateNamePage';
import { DokkaiPage } from './pages/DokkaiPage';
import { GamePlaceholderPage } from './pages/GamePlaceholderPage';
import { KaiwaPage } from './pages/KaiwaPage';
import { KotobaPage } from './pages/KotobaPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { SurveyPage } from './pages/SurveyPage';

function LoadingView({ label }: { label: string }) {
  return (
    <div className="relative z-10 min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center">
      <Loader2 className="w-6 h-6 animate-spin text-[#43684B]" />
      <p className="text-sm text-[#5A6A72]">{label}</p>
    </div>
  );
}

function ProfileErrorView({ message }: { message: string }) {
  return (
    <div className="relative z-10 min-h-screen flex items-center justify-center p-6">
      <div className="paper-card rounded-3xl max-w-md w-full p-6 text-center space-y-4">
        <h1 className="text-xl font-semibold text-[#2E3A40]">
          Koneksi Perkemahan Terganggu
        </h1>
        <p className="text-sm text-[#5A6A72] leading-relaxed">{message}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#43684B] text-[#FBF7EE] text-sm font-medium cursor-pointer"
        >
          Muat Ulang
        </button>
      </div>
    </div>
  );
}

const ONBOARDING_PATHS = ['/buat-nama', '/survey', '/penempatan'] as const;

function AdminRouteGuard({ children }: { children: React.ReactNode }) {
  const { isAdmin, loading } = useAdmin();
  if (loading) {
    return <LoadingView label="Memeriksa izin ruang pengajar..." />;
  }
  if (!isAdmin) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

/**
 * Penjaga rute pusat: menunggu (a) authReady DAN (b) users/{uid} selesai dimuat via onSnapshot
 * sebelum mengambil keputusan navigasi. Tidak ada redirect berulang.
 */
function CentralRouteGuard() {
  const { authReady, firebaseUser, userProfile, profileLoading, profileError } =
    useAuth();
  const location = useLocation();
  const pathname = location.pathname;

  if (!authReady || (firebaseUser && (profileLoading || (!userProfile && !profileError)))) {
    return <LoadingView label="Membuka Buku Perjalanan..." />;
  }

  if (!firebaseUser) {
    if (pathname === '/login') {
      return <LoginGate />;
    }
    return <Navigate to="/login" replace />;
  }

  if (profileError || !userProfile) {
    return (
      <ProfileErrorView
        message={
          profileError ||
          'Dokumen Buku Perjalanan belum dapat dimuat. Muat ulang halaman.'
        }
      />
    );
  }

  const nextStep = nextOnboardingStep(userProfile);

  // Tahap onboarding belum selesai -> arahkan tepat ke langkah aktif
  if (nextStep !== '/') {
    if (pathname !== nextStep) {
      return <Navigate to={nextStep} replace />;
    }

    if (nextStep === '/buat-nama') return <CreateNamePage />;
    return <SurveyPage />;
  }

  // Seluruh onboarding selesai -> cegah akses ke /login maupun halaman onboarding via URL
  if (
    pathname === '/login' ||
    ONBOARDING_PATHS.includes(pathname as (typeof ONBOARDING_PATHS)[number])
  ) {
    return <Navigate to="/" replace />;
  }

  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<CampfireHomePage />} />
        <Route path="/game/kotoba" element={<KotobaPage />} />
        <Route path="/game/kaiwa" element={<KaiwaPage />} />
        <Route path="/game/dokkai" element={<DokkaiPage />} />
        <Route path="/game/:gameId" element={<GamePlaceholderPage />} />
        <Route path="/daftar-pengelana" element={<LeaderboardPage />} />
        <Route path="/profil" element={<ProfilePage />} />
        <Route
          path="/admin"
          element={
            <AdminRouteGuard>
              <AdminPage />
            </AdminRouteGuard>
          }
        />
        <Route
          path="/admin/studio"
          element={
            <AdminRouteGuard>
              <AdminStudioPage />
            </AdminRouteGuard>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <HashRouter>
          <div className="min-h-screen watercolor-canvas text-[#2E3A40] relative">
            <WatercolorAtmosphere />
            <CentralRouteGuard />
          </div>
        </HashRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}
