import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { evaluateAndAwardBadges } from '../lib/badgeService';
import {
  type ContentMetaState,
  invalidateContentMetaMemoryCache,
  loadContentMeta,
  readCachedContentMetaOnly,
} from '../lib/contentService';
import {
  OperationType,
  auth,
  buildFirestoreErrorInfo,
  db,
  googleProvider,
  testFirestoreConnection,
} from '../lib/firebase';
import { clampStep } from '../lib/progression';
import { ensureInitialUserProfile } from '../lib/userService';
import type { AnnouncementConfig, ClassConfig, UserProfile } from '../types/app';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  authError: string | null;
  signingIn: boolean;
  isOffline: boolean;
  classConfig: ClassConfig;
  announcementConfig: AnnouncementConfig | null;
  earnedBadges: Record<string, Date | null>;
  earnedBadgeIds: string[];
  contentMeta: ContentMetaState | null;
  contentMetaLoading: boolean;
  contentMetaError: string | null;
  refreshContentMeta: () => Promise<ContentMetaState | null>;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toNullableDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (
    typeof value === 'object' &&
    value !== null &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate();
  }
  return null;
}

function mapAuthErrorToIndonesian(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code)
      : '';

  if (code === 'auth/popup-closed-by-user') {
    return 'Jendela masuk Google ditutup sebelum selesai.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Peramban menahan jendela masuk Google. Izinkan popup lalu coba lagi.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Koneksi internet sedang terputus. Periksa jaringanmu dan coba lagi.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Domain ini belum didaftarkan di Authorized domains Firebase Authentication.';
  }
  return 'Tidak dapat masuk dengan akun Google saat ini. Coba beberapa saat lagi.';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false,
  );
  const [classConfig, setClassConfig] = useState<ClassConfig>({
    currentStep: 2,
  });
  const [announcementConfig, setAnnouncementConfig] =
    useState<AnnouncementConfig | null>(null);
  const [earnedBadges, setEarnedBadges] = useState<Record<string, Date | null>>(
    {},
  );
  const [contentMeta, setContentMeta] = useState<ContentMetaState | null>(null);
  const [contentMetaLoading, setContentMetaLoading] = useState(false);
  const [contentMetaError, setContentMetaError] = useState<string | null>(null);

  const refreshContentMeta = useCallback(async (): Promise<ContentMetaState | null> => {
    setContentMetaLoading(true);
    setContentMetaError(null);
    try {
      const meta = await loadContentMeta({ forceRefresh: true });
      setContentMeta(meta);
      return meta;
    } catch (error) {
      console.error('Gagal memuat content/meta:', error);
      const cached = await readCachedContentMetaOnly().catch(() => null);
      if (cached) {
        setContentMeta(cached);
        return cached;
      }
      setContentMetaError(
        error instanceof Error
          ? error.message
          : 'Daftar materi belum dapat dimuat saat ini. Periksa koneksi lalu coba lagi.',
      );
      return null;
    } finally {
      setContentMetaLoading(false);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    void readCachedContentMetaOnly().then((cached) => {
      if (cached) {
        setContentMeta((prev) => prev ?? cached);
      }
    });

    void testFirestoreConnection().then((online) => {
      if (!online) setIsOffline(true);
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(
      auth,
      (user) => {
        setFirebaseUser(user);
        setAuthReady(true);
        if (!user) {
          setUserProfile(null);
          setProfileLoading(false);
          setProfileError(null);
          setClassConfig({ currentStep: 2 });
          setAnnouncementConfig(null);
          setEarnedBadges({});
          setContentMetaError(null);
        }
      },
      (error) => {
        console.error('Auth state listener error:', error);
        setAuthError('Gagal memeriksa status masuk akun.');
        setAuthReady(true);
      },
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    let cancelled = false;
    setProfileLoading(true);
    setProfileError(null);

    void ensureInitialUserProfile(firebaseUser).catch((err) => {
      console.error('Gagal membuat profil awal:', err);
      if (!cancelled) {
        setProfileError(
          'Profil awal belum dapat dibuat. Periksa koneksi lalu coba lagi.',
        );
        setProfileLoading(false);
      }
    });

    const userPath = `users/${firebaseUser.uid}`;
    const unsubscribeUser = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snapshot) => {
        if (snapshot.exists()) {
          setUserProfile(snapshot.data() as UserProfile);
          setProfileLoading(false);
          setProfileError(null);
        }
      },
      (error) => {
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.GET,
          userPath,
        );
        console.error('Firestore Error: ', JSON.stringify(info));
        if (!cancelled) {
          setProfileLoading(false);
          setProfileError(
            'Buku Perjalanan tidak dapat dibaca saat ini. Coba muat ulang halaman.',
          );
        }
      },
    );

    const unsubscribeClass = onSnapshot(
      doc(db, 'config', 'class'),
      (snapshot) => {
        if (cancelled) return;
        if (!snapshot.exists()) {
          setClassConfig({ currentStep: 2 });
          return;
        }
        const data = snapshot.data() as Partial<ClassConfig>;
        setClassConfig({
          currentStep: clampStep(data.currentStep, 2),
          updatedAt: data.updatedAt,
        });
      },
      (error) => {
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.GET,
          'config/class',
        );
        console.error('Firestore config/class error:', JSON.stringify(info));
        if (!cancelled) {
          setClassConfig({ currentStep: 2 });
        }
      },
    );

    const unsubscribeAnnouncement = onSnapshot(
      doc(db, 'config', 'announcement'),
      (snapshot) => {
        if (cancelled) return;
        if (!snapshot.exists()) {
          setAnnouncementConfig(null);
          return;
        }
        const data = snapshot.data() as Record<string, unknown>;
        setAnnouncementConfig({
          text: typeof data.text === 'string' ? data.text : '',
          active: data.active === true,
          until: toNullableDate(data.until),
          updatedAt: toNullableDate(data.updatedAt),
        });
      },
      (error) => {
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.GET,
          'config/announcement',
        );
        console.error('Firestore config/announcement error:', JSON.stringify(info));
        if (!cancelled) {
          setAnnouncementConfig(null);
        }
      },
    );

    const badgesPath = `users/${firebaseUser.uid}/badges`;
    const unsubscribeBadges = onSnapshot(
      collection(db, 'users', firebaseUser.uid, 'badges'),
      (snapshot) => {
        if (cancelled) return;
        const nextMap: Record<string, Date | null> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as Record<string, unknown>;
          nextMap[docSnap.id] = toNullableDate(data.earnedAt);
        });
        setEarnedBadges(nextMap);
      },
      (error) => {
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.LIST,
          badgesPath,
        );
        console.error('Firestore badges error:', JSON.stringify(info));
      },
    );

    void evaluateAndAwardBadges().catch((err) => {
      console.error('Sinkronisasi awal Halaman Buku gagal:', err);
    });

    void refreshContentMeta();

    return () => {
      cancelled = true;
      unsubscribeUser();
      unsubscribeClass();
      unsubscribeAnnouncement();
      unsubscribeBadges();
    };
  }, [authReady, firebaseUser]);

  const signInWithGoogle = useCallback(async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      console.error('Google sign-in gagal:', error);
      setAuthError(mapAuthErrorToIndonesian(error));
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    try {
      await signOut(auth);
      setUserProfile(null);
      setProfileError(null);
      setAnnouncementConfig(null);
      setEarnedBadges({});
      invalidateContentMetaMemoryCache();
      setContentMeta(null);
      setContentMetaError(null);
    } catch (error) {
      console.error('Sign-out gagal:', error);
      setAuthError('Gagal keluar dari akun. Coba lagi.');
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const earnedBadgeIds = useMemo(
    () => Object.keys(earnedBadges),
    [earnedBadges],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      authReady,
      firebaseUser,
      userProfile,
      profileLoading,
      profileError,
      authError,
      signingIn,
      isOffline,
      classConfig,
      announcementConfig,
      earnedBadges,
      earnedBadgeIds,
      contentMeta,
      contentMetaLoading,
      contentMetaError,
      refreshContentMeta,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
    }),
    [
      authReady,
      firebaseUser,
      userProfile,
      profileLoading,
      profileError,
      authError,
      signingIn,
      isOffline,
      classConfig,
      announcementConfig,
      earnedBadges,
      earnedBadgeIds,
      contentMeta,
      contentMetaLoading,
      contentMetaError,
      refreshContentMeta,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
