/**
 * Central Server Configuration & Secrets Abstraction Layer
 * Keeps API keys, staging DB isolation, HTTPS policy, and backup settings
 * securely encapsulated on the server.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function loadEnv() {
  const envPath = path.resolve(__dirname, "..", ".env");
  if (fs.existsSync(envPath)) {
    try {
      if (typeof process.loadEnvFile === "function") {
        process.loadEnvFile(envPath);
      } else {
        const content = fs.readFileSync(envPath, "utf8");
        for (const line of content.split("\n")) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith("#")) continue;
          const idx = trimmed.indexOf("=");
          if (idx !== -1) {
            const key = trimmed.slice(0, idx).trim();
            const val = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "");
            if (!process.env[key]) {
              process.env[key] = val;
            }
          }
        }
      }
    } catch (e) {
      console.warn("[Config] Notice: .env file auto-load skipped:", e.message);
    }
  }
}

loadEnv();

export function maskSecret(secret = "") {
  if (!secret || secret.length < 8) return "••••••••";
  return `${secret.slice(0, 4)}••••••••${secret.slice(-4)}`;
}

const isStaging =
  process.env.NODE_ENV === "staging" ||
  process.env.APP_ENV === "staging" ||
  process.env.VITE_APP_ENV === "staging";

export const config = {
  env: process.env.NODE_ENV || "development",
  isStaging,
  port: parseInt(process.env.PORT || "3001", 10),
  forceHttps: process.env.FORCE_HTTPS === "true",
  publicDomain: process.env.VITE_PUBLIC_APP_DOMAIN || "https://erp.curatechpharma.com",
  previewAccessPassword: process.env.PREVIEW_ACCESS_PASSWORD || "",
  alertWebhookUrl: process.env.ALERT_WEBHOOK_URL || "",
  backup: {
    dir: path.resolve(__dirname, "..", process.env.BACKUP_DIR || "backups"),
    intervalHours: Math.max(1, parseInt(process.env.BACKUP_INTERVAL_HOURS || "6", 10)),
    retentionCount: Math.max(3, parseInt(process.env.BACKUP_RETENTION_COUNT || "14", 10)),
  },
  openRouter: {
    apiKey: process.env.OPENROUTER_API_KEY || "",
    isConfigured: Boolean(process.env.OPENROUTER_API_KEY),
  },
  firebase: isStaging
    ? {
        apiKey: process.env.STAGING_FIREBASE_API_KEY || process.env.VITE_STAGING_FIREBASE_API_KEY || "",
        authDomain: process.env.STAGING_FIREBASE_AUTH_DOMAIN || process.env.VITE_STAGING_FIREBASE_AUTH_DOMAIN || "",
        projectId: process.env.STAGING_FIREBASE_PROJECT_ID || process.env.VITE_STAGING_FIREBASE_PROJECT_ID || "",
        storageBucket: process.env.STAGING_FIREBASE_STORAGE_BUCKET || process.env.VITE_STAGING_FIREBASE_STORAGE_BUCKET || "",
        messagingSenderId: process.env.STAGING_FIREBASE_MESSAGING_SENDER_ID || process.env.VITE_STAGING_FIREBASE_MESSAGING_SENDER_ID || "",
        appId: process.env.STAGING_FIREBASE_APP_ID || process.env.VITE_STAGING_FIREBASE_APP_ID || "",
      }
    : {
        apiKey: process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || "",
        authDomain: process.env.FIREBASE_AUTH_DOMAIN || process.env.VITE_FIREBASE_AUTH_DOMAIN || "",
        projectId: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || "",
        storageBucket: process.env.FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET || "",
        messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID || process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
        appId: process.env.FIREBASE_APP_ID || process.env.VITE_FIREBASE_APP_ID || "",
      },
};
