import { initializeApp } from 'firebase/app';
import { initializeAuth, browserLocalPersistence, browserPopupRedirectResolver, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { initializeFirestore, doc, getDocFromServer, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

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
  }
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  let errorMessage = "";
  
  if (error instanceof Error) {
    errorMessage = error.message;
  } else if (typeof error === 'object' && error !== null) {
    const err = error as any;
    errorMessage = err.message || err.details || (err.error && typeof err.error === 'string' ? err.error : JSON.stringify(err));
  } else {
    errorMessage = String(error);
  }
  
  // Quota sensing
  if (errorMessage.includes('resource-exhausted') || errorMessage.includes('limit exceeded') || errorMessage.includes('Quota exceeded')) {
    errorMessage = "CUOTA EXCEDIDA: Se ha alcanzado el límite de escritura gratuito de Firebase (20,000 escrituras/día). Los cambios no se guardarán hasta que la cuota se reinicie mañana.";
  }

  // Offline sensing
  if (errorMessage.includes('client is offline')) {
    errorMessage = "ERROR DE CONEXIÓN: La aplicación no puede conectar con Firebase. Por favor, verifica tu conexión a internet o el estado de los servicios de Firebase.";
  }

  const errInfo: FirestoreErrorInfo = {
    error: errorMessage,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Helper to check for placeholder values
const isPlaceholder = (val: string | undefined): boolean => {
  if (!val) return true;
  return val.trim() === '' || val.includes('remixed-') || val === 'placeholder-api-key';
};

// Use environment variables if present, otherwise fall back to firebase-applet-config.json
const finalConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || firebaseConfig.apiKey || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || firebaseConfig.authDomain || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseConfig.projectId || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || firebaseConfig.storageBucket || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseConfig.messagingSenderId || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || firebaseConfig.appId || '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || firebaseConfig.measurementId || '',
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || firebaseConfig.firestoreDatabaseId || ''
};

// Check for placeholder values and guide the user
if (isPlaceholder(finalConfig.apiKey)) {
  console.warn("Firebase Information: No valid API Key found. Real-time collaboration features will be unavailable until VITE_FIREBASE_API_KEY is set in the Secrets panel.");
}

if (isPlaceholder(finalConfig.authDomain)) {
  console.warn("Firebase Warning: No valid authDomain found. Google Login popups may fail. Please set VITE_FIREBASE_AUTH_DOMAIN in the Secrets panel (usually your-project-id.firebaseapp.com).");
}

const app = initializeApp(finalConfig);
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  }),
  experimentalForceLongPolling: true,
  ignoreUndefinedProperties: true
}, finalConfig.firestoreDatabaseId || '(default)');

// Initialize Auth with clear persistence and resolver from the start for better performance in iframes
export const auth = initializeAuth(app, {
  persistence: browserLocalPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

async function testConnection() {
  try {
    // Attempt to fetch a non-existent doc from a test collection to verify connectivity
    await getDocFromServer(doc(db, 'test', 'connection'));
    console.log("Firebase connection verified.");
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Firebase Connection Error: The client is offline. Check your Firebase configuration or network.");
    } else {
      // Ignore other errors during connection test (like permission denied if doc doesn't exist)
      console.log("Firebase initialized.");
    }
  }
}
testConnection();

export { onAuthStateChanged, signInWithPopup, signOut, browserPopupRedirectResolver };
