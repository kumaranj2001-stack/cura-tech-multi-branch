import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, initializeFirestore } from "firebase/firestore";
import { config, getSealedFirebaseConfig } from "./config.mjs";

const sealedFirebase = getSealedFirebaseConfig();
export const isFirebaseConfigured = config.firebase.isConfigured;

export const app = getApps().length > 0 ? getApp() : initializeApp(sealedFirebase);

let firestoreInstance;
try {
  firestoreInstance = initializeFirestore(app, { ignoreUndefinedProperties: true });
} catch {
  firestoreInstance = getFirestore(app);
}
export const db = firestoreInstance;

export const COLLECTIONS = {
  branches: "gp_branches",
  users: "gp_users",
  medicines: "gp_medicines",
  patients: "gp_patients",
  doctors: "gp_doctors",
  invoices: "gp_invoices",
  suppliers: "gp_suppliers",
  grns: "gp_grns",
  returns: "gp_returns",
  audit: "gp_audit",
  meta: "gp_meta",
};
