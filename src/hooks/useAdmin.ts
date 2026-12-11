import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { OperationType, buildFirestoreErrorInfo, db } from '../lib/firebase';
import type { AdminRole } from '../types/app';

export interface UseAdminResult {
  isAdmin: boolean;
  isOwner: boolean;
  role: AdminRole | null;
  loading: boolean;
}

/**
 * Hook useAdmin(): membaca dokumen admins/{uid} milik pengguna yang sedang login saja.
 * Tidak menggunakan pemeriksaan email atau environment variable.
 */
export function useAdmin(): UseAdminResult {
  const { authReady, firebaseUser } = useAuth();
  const [role, setRole] = useState<AdminRole | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (!authReady) {
      setLoading(true);
      return;
    }

    if (!firebaseUser) {
      setRole(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    const adminPath = `admins/${firebaseUser.uid}`;

    const unsubscribe = onSnapshot(
      doc(db, 'admins', firebaseUser.uid),
      (snapshot) => {
        if (cancelled) return;
        if (!snapshot.exists()) {
          setRole(null);
          setLoading(false);
          return;
        }
        const data = snapshot.data() as { role?: unknown };
        const parsedRole: AdminRole | null =
          data.role === 'owner'
            ? 'owner'
            : data.role === 'teacher'
              ? 'teacher'
              : null;
        setRole(parsedRole);
        setLoading(false);
      },
      (error) => {
        const info = buildFirestoreErrorInfo(
          error,
          OperationType.GET,
          adminPath,
        );
        console.error('Firestore useAdmin error:', JSON.stringify(info));
        if (!cancelled) {
          setRole(null);
          setLoading(false);
        }
      },
    );

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, firebaseUser]);

  return {
    isAdmin: role === 'owner' || role === 'teacher',
    isOwner: role === 'owner',
    role,
    loading,
  };
}
