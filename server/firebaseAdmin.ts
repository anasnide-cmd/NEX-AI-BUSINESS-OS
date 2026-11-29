import { initializeApp, getApps, cert, applicationDefault, App } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import firebaseConfig from '../firebase-applet-config.json';

/**
 * Firebase Admin for the server.
 *
 * Verifying sign-in tokens needs only the project id. Reading and writing Firestore from the
 * server (plan activation, PayPal webhooks, storefront checkout) needs credentials, given by:
 * - FIREBASE_SERVICE_ACCOUNT_KEY: the service account JSON (raw or base64-encoded), or
 * - FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS=true when the host already provides them.
 */
function loadServiceAccount(): Record<string, any> | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_KEY;
  if (!raw) return null;
  try {
    const json = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    console.error('FIREBASE_SERVICE_ACCOUNT_KEY is set but is not valid JSON (or base64-encoded JSON).');
    return null;
  }
}

const serviceAccount = loadServiceAccount();
const useApplicationDefault = process.env.FIREBASE_USE_APPLICATION_DEFAULT_CREDENTIALS === 'true';

export const adminApp: App = getApps()[0] || initializeApp({
  projectId: firebaseConfig.projectId,
  ...(serviceAccount
    ? { credential: cert(serviceAccount as any) }
    : useApplicationDefault
      ? { credential: applicationDefault() }
      : {})
});

export const adminAuth = getAuth(adminApp);

/** True when the server can read and write Firestore. */
export const serverDbEnabled = Boolean(serviceAccount || useApplicationDefault || process.env.FIRESTORE_EMULATOR_HOST);

let serverDb: Firestore | null = null;
export function getServerDb(): Firestore | null {
  if (!serverDbEnabled) return null;
  if (!serverDb) {
    serverDb = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);
  }
  return serverDb;
}

export const SERVER_DB_MISSING_MESSAGE =
  'The server is not connected to Firestore yet. Set FIREBASE_SERVICE_ACCOUNT_KEY to enable this.';
