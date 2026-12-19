import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Normalize 127.0.0.1 to localhost so Firebase Auth popup domain authorization works cleanly
if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
  const normalized = new URL(window.location.href);
  normalized.hostname = 'localhost';
  window.location.replace(normalized.toString());
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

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
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const u = auth.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: u?.uid ?? null,
      email: u?.email ?? null,
      emailVerified: u?.emailVerified ?? null,
      isAnonymous: u?.isAnonymous ?? null,
      tenantId: u?.tenantId ?? null,
      providerInfo:
        u?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function isEmbeddedPreview(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getStandaloneBrowserUrl(): string {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  if (url.hostname === '127.0.0.1') {
    url.hostname = 'localhost';
  }
  return url.toString();
}

export interface AuthAttemptResult {
  user: User | null;
  needsStandaloneTab?: boolean;
  errorMessage?: string;
}

export async function signInWithGooglePopup(): Promise<AuthAttemptResult> {
  if (typeof window !== 'undefined' && window.location.hostname === '127.0.0.1') {
    const standaloneUrl = new URL(window.location.href);
    standaloneUrl.hostname = 'localhost';
    window.location.replace(standaloneUrl.toString());
    return { user: null };
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const result = await signInWithPopup(auth, provider);
    return { user: result.user };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request' ||
      code === 'auth/unauthorized-domain'
    ) {
      return {
        user: null,
        needsStandaloneTab: true,
        errorMessage:
          code === 'auth/unauthorized-domain'
            ? 'Tên miền đăng nhập đang đồng bộ (tối đa ~60 giây). Vui lòng mở ứng dụng trong tab trình duyệt mới hoặc tải lại trang.'
            : 'Cửa sổ đăng nhập Google bị chặn hoặc đã đóng. Hãy bấm mở trong tab trình duyệt độc lập để đăng nhập.',
      };
    }
    return {
      user: null,
      needsStandaloneTab: isEmbeddedPreview(),
      errorMessage: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

// Verify server connectivity once authenticated
onAuthStateChanged(auth, async (user) => {
  if (!user) return;
  try {
    await getDocFromServer(doc(db, 'warehouseSettings', user.uid));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('the client is offline')) {
      console.warn('Kiểm tra kết nối dữ liệu: máy khách hiện đang ngoại tuyến.');
    }
  }
});
