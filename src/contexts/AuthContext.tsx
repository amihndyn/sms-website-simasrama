import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  getFriendlyAuthError,
  testConnection,
} from '../lib/firebase';
import type { UserAccount, UserRole } from '../types/simas';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserAccount | null;
  authReady: boolean;
  firestoreOffline: boolean;
  loginError: string | null;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  registerAccount: (fullName: string, email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  changeOwnPassword: (newPassword: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const BOOTSTRAP_EMAIL = 'amihndyn@gmail.com';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserAccount | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [firestoreOffline, setFirestoreOffline] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const loadOrCreateProfile = useCallback(async (user: User): Promise<UserAccount | null> => {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);

    if (snap.exists()) {
      const data = snap.data() as Omit<UserAccount, 'id'>;
      if (!data.isActive) {
        await signOut(auth);
        setLoginError('Akun Anda sedang dinonaktifkan. Hubungi Super Admin pesantren.');
        return null;
      }
      // Update lastLoginAt quietly
      updateDoc(userRef, { lastLoginAt: serverTimestamp() }).catch(() => {});
      return { id: snap.id, ...data };
    }

    // Verified bootstrap admin receives super_admin role automatically on first login
    const isVerifiedBootstrap =
      user.emailVerified && user.email?.toLowerCase() === BOOTSTRAP_EMAIL;

    const newRole: UserRole = isVerifiedBootstrap ? 'super_admin' : 'santri';
    const newProfile = {
      uid: user.uid,
      email: user.email || '',
      fullName: (user.displayName || user.email?.split('@')[0] || 'Pengguna SIMAS').slice(0, 120),
      role: newRole,
      isActive: true,
      mustChangePassword: false,
      phone: '',
      assignedDormId: '',
      assignedRoomId: '',
      linkedStudentIds: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    };

    await setDoc(userRef, newProfile);
    return {
      id: user.uid,
      ...newProfile,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      lastLoginAt: new Date().toISOString(),
    };
  }, []);

  useEffect(() => {
    testConnection().then((res) => {
      setFirestoreOffline(res.offline);
    });

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setProfile(null);
        setAuthReady(true);
        return;
      }
      try {
        const loaded = await loadOrCreateProfile(user);
        setProfile(loaded);
      } catch (err) {
        console.error('Gagal memuat profil pengguna:', err);
        setProfile(null);
        setLoginError(
          'Profil pengguna belum dapat dimuat dari Firestore. Pastikan Security Rules sudah diterapkan.'
        );
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsub();
  }, [loadOrCreateProfile]);

  const login = async (email: string, password: string, remember: boolean) => {
    setLoginError(null);
    try {
      await setPersistence(
        auth,
        remember ? browserLocalPersistence : browserSessionPersistence
      );
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const loaded = await loadOrCreateProfile(cred.user);
      setProfile(loaded);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = getFriendlyAuthError(code);
      setLoginError(msg);
      throw new Error(msg);
    }
  };

  const registerAccount = async (fullName: string, email: string, password: string) => {
    setLoginError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      const isVerifiedBootstrap =
        cred.user.emailVerified && cred.user.email?.toLowerCase() === BOOTSTRAP_EMAIL;
      const newProfile = {
        uid: cred.user.uid,
        email: cred.user.email || email.trim(),
        fullName: fullName.trim().slice(0, 120),
        role: (isVerifiedBootstrap ? 'super_admin' : 'santri') as UserRole,
        isActive: true,
        mustChangePassword: false,
        phone: '',
        assignedDormId: '',
        assignedRoomId: '',
        linkedStudentIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'users', cred.user.uid), newProfile);
      setProfile({ id: cred.user.uid, ...newProfile });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = getFriendlyAuthError(code);
      setLoginError(msg);
      throw new Error(msg);
    }
  };

  const resetPassword = async (email: string) => {
    setLoginError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const msg = getFriendlyAuthError(code);
      throw new Error(msg);
    }
  };

  const changeOwnPassword = async (newPassword: string) => {
    if (!auth.currentUser) throw new Error('Sesi pengguna tidak ditemukan.');
    try {
      await updatePassword(auth.currentUser, newPassword);
      await updateDoc(doc(db, 'users', auth.currentUser.uid), {
        mustChangePassword: false,
        updatedAt: serverTimestamp(),
      });
      setProfile((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      throw new Error(getFriendlyAuthError(code));
    }
  };

  const refreshProfile = async () => {
    if (!auth.currentUser) return;
    const loaded = await loadOrCreateProfile(auth.currentUser);
    setProfile(loaded);
  };

  const logout = async () => {
    await signOut(auth);
    setProfile(null);
    setFirebaseUser(null);
  };

  const clearError = () => setLoginError(null);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        profile,
        authReady,
        firestoreOffline,
        loginError,
        login,
        registerAccount,
        resetPassword,
        changeOwnPassword,
        refreshProfile,
        logout,
        clearError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus digunakan di dalam AuthProvider');
  return ctx;
}
