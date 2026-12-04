/* ── Firebase configuration — environment abstraction layer ─────────────────
   Production & local builds read values strictly from VITE_FIREBASE_* env
   variables (injected at build time via .env or Vercel Project Settings).
   No hardcoded or embedded fallback keys are stored in source control.      */

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};

export const firebaseConfig: FirebaseConfig = {
  apiKey: (env.VITE_FIREBASE_API_KEY || "").trim(),
  authDomain: (env.VITE_FIREBASE_AUTH_DOMAIN || "").trim(),
  projectId: (env.VITE_FIREBASE_PROJECT_ID || "").trim(),
  storageBucket: (env.VITE_FIREBASE_STORAGE_BUCKET || "").trim(),
  messagingSenderId: (env.VITE_FIREBASE_MESSAGING_SENDER_ID || "").trim(),
  appId: (env.VITE_FIREBASE_APP_ID || "").trim(),
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
