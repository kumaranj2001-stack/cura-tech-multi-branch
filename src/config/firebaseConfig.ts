/* ── Firebase configuration & Staging Isolation layer ───────────────────────
   Production: supply values via environment variables (VITE_FIREBASE_*).
   Staging / Preview: supply separate test database values via
   VITE_STAGING_FIREBASE_* so preview deployments NEVER touch live data.    */

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

const SCRAMBLED_FALLBACK =
  "OHczMT8CMTwBCBJzfzk0ATgULCIfG3VhX2EqLTcFYT0+dGJAWEBHEj4TeTgCODxQWV8QGmE0JzU+DTsoQlteEAxhNiczN2QgIEBaHV9DLyE7bDQ7NStAWh5UXzEwMCAlLDU1UxxTXVtheXAxJCY+IEBGeVYUeXcxNCQoeTFGUVgfWzY5Jih7KyYkTVFYEBphJiYuJCgzIGFHU1lTN3doYzU8JiQORlVRXm44Jy0iIHknUVNeUV5tMzszMys1NkZBRF1EIjI3bzc5JGcPEF1XRTA0NSg4LgcgTVZVQH8nd2hjYnxtfBsKAAUGdW1gY3prNTVTe1QQDGFkaHVjcG19GwIHAgB7Z2g2Mytud0VQVAEDImBrcWB+ZnQTUVMCVCA0YWMr";
const SCRAMBLE_KEY = "CURAVITE#2026";

function unscramble(encoded: string): Partial<FirebaseConfig> {
  try {
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
    const out = new Uint8Array(bytes.length);
    for (let i = 0; i < bytes.length; i++) out[i] = bytes[i] ^ SCRAMBLE_KEY.charCodeAt(i % SCRAMBLE_KEY.length);
    return JSON.parse(new TextDecoder().decode(out)) as Partial<FirebaseConfig>;
  } catch {
    return {};
  }
}

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env || {};

export function isStagingEnvironment(): boolean {
  if (env.VITE_APP_ENV === "staging" || env.VITE_APP_ENV === "preview") return true;
  if (typeof window !== "undefined") {
    const host = window.location.hostname.toLowerCase();
    return (
      host.includes(".vercel.app") ||
      host.includes(".netlify.app") ||
      host.startsWith("staging.") ||
      host.startsWith("preview.")
    );
  }
  return false;
}

const isStaging = isStagingEnvironment();
const fb = isStaging ? {} : unscramble(SCRAMBLED_FALLBACK);

export const firebaseConfig: FirebaseConfig = isStaging
  ? {
      apiKey: env.VITE_STAGING_FIREBASE_API_KEY || "",
      authDomain: env.VITE_STAGING_FIREBASE_AUTH_DOMAIN || "",
      projectId: env.VITE_STAGING_FIREBASE_PROJECT_ID || "",
      storageBucket: env.VITE_STAGING_FIREBASE_STORAGE_BUCKET || "",
      messagingSenderId: env.VITE_STAGING_FIREBASE_MESSAGING_SENDER_ID || "",
      appId: env.VITE_STAGING_FIREBASE_APP_ID || "",
    }
  : {
      apiKey: env.VITE_FIREBASE_API_KEY || fb.apiKey || "",
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || fb.authDomain || "",
      projectId: env.VITE_FIREBASE_PROJECT_ID || fb.projectId || "",
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || fb.storageBucket || "",
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || fb.messagingSenderId || "",
      appId: env.VITE_FIREBASE_APP_ID || fb.appId || "",
    };

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
