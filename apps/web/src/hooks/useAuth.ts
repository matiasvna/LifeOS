import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseConfigured } from '../lib/firebase';

const DEMO_STORAGE_KEY = 'lifeos_demo_session';

export type AccessStatus = 'idle' | 'checking' | 'allowed' | 'denied';

export interface AuthState {
  user: User | null;
  demoMode: boolean;
  loading: boolean;
  accessStatus: AccessStatus;
  isAdmin: boolean;
  error: string | null;
  isFirebaseConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (email: string, password: string) => Promise<void>;
  enterDemoMode: () => void;
  signOut: () => Promise<void>;
  clearError: () => void;
}

export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null);
  const [demoMode, setDemoMode] = useState<boolean>(() => {
    return localStorage.getItem(DEMO_STORAGE_KEY) === '1';
  });
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [accessStatus, setAccessStatus] = useState<AccessStatus>('idle');
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        setDemoMode(false);
        localStorage.removeItem(DEMO_STORAGE_KEY);
      } else {
        setAccessStatus('idle');
        setIsAdmin(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Real-time check against Firestore `allowedUsers/{email}` allowlist
  useEffect(() => {
    if (demoMode) {
      setAccessStatus('allowed');
      setIsAdmin(false);
      return;
    }

    if (!user || !db) {
      setAccessStatus('idle');
      setIsAdmin(false);
      return;
    }

    const normalizedEmail = user.email?.trim().toLowerCase();
    if (!normalizedEmail) {
      setAccessStatus('denied');
      setIsAdmin(false);
      return;
    }

    setAccessStatus('checking');
    const allowDocRef = doc(db, 'allowedUsers', normalizedEmail);

    const unsubscribe = onSnapshot(
      allowDocRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setAccessStatus('allowed');
          setIsAdmin(data.role === 'admin');
        } else {
          setAccessStatus('denied');
          setIsAdmin(false);
        }
      },
      () => {
        setAccessStatus('denied');
        setIsAdmin(false);
      }
    );

    return () => unsubscribe();
  }, [user, demoMode]);

  const signInWithGoogle = async () => {
    if (!auth) {
      setError('Firebase no está configurado. Usá el Modo Demo o cargá tu .env.local.');
      return;
    }
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesión con Google.');
    }
  };

  const signInWithEmail = async (email: string, password: string) => {
    if (!auth) {
      setError('Firebase no está configurado. Usá el Modo Demo o cargá tu .env.local.');
      return;
    }
    setError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Credenciales inválidas.');
    }
  };

  const registerWithEmail = async (email: string, password: string) => {
    if (!auth) {
      setError('Firebase no está configurado. Usá el Modo Demo o cargá tu .env.local.');
      return;
    }
    setError(null);
    try {
      await createUserWithEmailAndPassword(auth, email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear la cuenta.');
    }
  };

  const enterDemoMode = () => {
    setError(null);
    setDemoMode(true);
    localStorage.setItem(DEMO_STORAGE_KEY, '1');
  };

  const signOut = async () => {
    setError(null);
    if (demoMode) {
      setDemoMode(false);
      localStorage.removeItem(DEMO_STORAGE_KEY);
      return;
    }
    if (auth) {
      await firebaseSignOut(auth);
    }
  };

  return {
    user,
    demoMode,
    loading,
    accessStatus,
    isAdmin,
    error,
    isFirebaseConfigured,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    enterDemoMode,
    signOut,
    clearError: () => setError(null),
  };
}
