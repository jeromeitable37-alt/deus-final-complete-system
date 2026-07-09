// DEUS Firebase client setup. Values come from .env.local locally and Vercel Environment Variables online.
import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID
};

function valid(value) {
  return typeof value === 'string' && value.trim() && !value.includes('your_') && value !== 'undefined';
}

export const firebaseConfigured =
  typeof window !== 'undefined' &&
  valid(firebaseConfig.apiKey) &&
  firebaseConfig.apiKey.startsWith('AIza') &&
  valid(firebaseConfig.authDomain) &&
  valid(firebaseConfig.projectId) &&
  valid(firebaseConfig.storageBucket) &&
  valid(firebaseConfig.messagingSenderId) &&
  valid(firebaseConfig.appId);

let app = null;
let auth = null;
let googleProvider = null;
let db = null;
let storage = null;

if (firebaseConfigured) {
  app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  auth = getAuth(app);
  googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  db = getFirestore(app);
  storage = getStorage(app);
}

export { app, auth, googleProvider, db, storage };

export function adminEmails() {
  return (process.env.NEXT_PUBLIC_ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}
