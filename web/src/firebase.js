import { initializeApp, deleteApp } from "firebase/app";
import { getAuth, initializeAuth, inMemoryPersistence, connectAuthEmulator, createUserWithEmailAndPassword, signOut } from "firebase/auth";
import { initializeFirestore, connectFirestoreEmulator } from "firebase/firestore";

const env = import.meta.env;
export const configured = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID);
const useEmulators = env.VITE_USE_EMULATORS === "true";

const config = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  appId: env.VITE_FIREBASE_APP_ID,
};
const app = configured ? initializeApp(config) : null;

export const auth = app ? getAuth(app) : null;
export const db = app ? initializeFirestore(app, { ignoreUndefinedProperties: true }) : null;

if (app && useEmulators) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

/**
 * Creates a sign-in for someone else without signing the faculty member out.
 * Uses a short-lived second Firebase app, so this works on the free plan (no server code).
 * The new person gets a random password and sets their own through the reset email.
 */
export async function createLogin(email) {
  const temp = initializeApp(config, "create-" + Date.now());
  try {
    const a = initializeAuth(temp, { persistence: inMemoryPersistence });
    if (useEmulators) connectAuthEmulator(a, "http://127.0.0.1:9099", { disableWarnings: true });
    const pw = Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(16).padStart(2, "0")).join("") + "aA1!";
    const cred = await createUserWithEmailAndPassword(a, email, pw);
    await signOut(a);
    return cred.user.uid;
  } finally {
    await deleteApp(temp);
  }
}
