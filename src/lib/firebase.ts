import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  type Firestore,
} from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

export const firebaseProjectConfig = firebaseConfig;

// Singleton initialization for main client Firebase app
const app: FirebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);

// CRITICAL: Pass explicit firestoreDatabaseId from firebase-applet-config.json
export const db: Firestore = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth: Auth = getAuth(app);
export const storage: FirebaseStorage = getStorage(app);

// Secondary app instance used strictly by Super Admin when provisioning new Email/Password accounts
// so the Super Admin's active session is never overwritten.
export function getSecondaryAuth(): Auth {
  const secondaryName = 'SimasAccountProvisioner';
  const existing = getApps().find((item) => item.name === secondaryName);
  const secondaryApp = existing || initializeApp(firebaseConfig, secondaryName);
  return getAuth(secondaryApp);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<{ ok: boolean; offline: boolean; message?: string }> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true, offline: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return { ok: false, offline: true, message: 'Koneksi ke Cloud Firestore sedang offline.' };
    }
    // Permission denied confirms the server responded properly
    return { ok: true, offline: false };
  }
}

export function getFriendlyAuthError(code: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/user-disabled':
      return 'Akun ini telah dinonaktifkan oleh administrator.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Email atau password tidak sesuai.';
    case 'auth/email-already-in-use':
      return 'Alamat email tersebut sudah terdaftar di sistem.';
    case 'auth/weak-password':
      return 'Password terlalu lemah. Gunakan minimal 6 karakter kombinasi huruf dan angka.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan login. Silakan tunggu beberapa saat sebelum mencoba lagi.';
    case 'auth/operation-not-allowed':
    case 'auth/configuration-not-found':
      return 'Metode login Email/Password belum diaktifkan pada Firebase Console. Aktifkan di Authentication → Sign-in method → Email/Password.';
    case 'auth/requires-recent-login':
      return 'Untuk keamanan, silakan logout lalu login kembali sebelum mengganti password.';
    case 'auth/network-request-failed':
      return 'Gagal terhubung ke server autentikasi. Periksa koneksi internet Anda.';
    default:
      return 'Terjadi kendala saat proses autentikasi. Silakan periksa kembali data Anda.';
  }
}

export async function recordAuditLog(params: {
  actorId: string;
  actorName: string;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string;
  summary: string;
}): Promise<void> {
  try {
    await addDoc(collection(db, 'audit_logs'), {
      actorId: params.actorId.slice(0, 128),
      actorName: params.actorName.slice(0, 120),
      actorRole: params.actorRole.slice(0, 40),
      action: params.action.slice(0, 80),
      targetType: params.targetType.slice(0, 80),
      targetId: (params.targetId || '').slice(0, 128),
      summary: params.summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Non-blocking audit write log
    console.warn('Audit log skipped:', err);
  }
}

export function formatFirestoreDate(val: unknown): string {
  if (!val) return '-';
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    const d = (val as { toDate: () => Date }).toDate();
    return d.toLocaleDateString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return '-';
}

export function generateQrToken(prefix = 'IZN'): string {
  const randomBytes = new Uint8Array(12);
  crypto.getRandomValues(randomBytes);
  const hex = Array.from(randomBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${hex.toUpperCase()}`;
}
