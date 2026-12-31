import { getApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import type { PersistedState, SupportTicket } from '../types';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyDlbH-JAecxZEjjpsQd_dAOC87OsIPPoQQ',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'dhun-music-hm26.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'dhun-music-hm26',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'dhun-music-hm26.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '633734536016',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:633734536016:web:641d9b03c95c787d4bea55',
};

export const isFirebaseConfigured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

if (isFirebaseConfigured) {
  appInstance = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
  authInstance = getAuth(appInstance);
  dbInstance = getFirestore(appInstance);
  void setPersistence(authInstance, indexedDBLocalPersistence).catch(() =>
    setPersistence(authInstance!, browserLocalPersistence).catch(() => {}),
  );
}

export const firebaseApp = appInstance;
export const firebaseAuth = authInstance;
export const firestoreDb = dbInstance;

export function formatFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: string }).code || '')
      : '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check and retry.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email. Sign in instead.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network error while reaching Firebase Auth.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing login.';
    case 'auth/unauthorized-domain':
      return 'This domain needs to be added to Firebase Console -> Auth -> Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled in Firebase Authentication yet.';
    default:
      return err instanceof Error && err.message
        ? err.message
        : 'Authentication request failed. Please try again.';
  }
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  if (!firebaseAuth) return () => {};
  return onAuthStateChanged(firebaseAuth, callback);
}

export async function signUpWithFirebase(
  email: string,
  password: string,
  displayName: string,
): Promise<{ user: User; verificationSent: boolean }> {
  if (!firebaseAuth) throw new Error('Firebase Auth is not initialized.');
  const cred = await createUserWithEmailAndPassword(firebaseAuth, email.trim(), password);
  if (displayName.trim()) {
    await updateProfile(cred.user, { displayName: displayName.trim() });
  }
  let verificationSent = false;
  try {
    await sendEmailVerification(cred.user);
    verificationSent = true;
  } catch {
    verificationSent = false;
  }
  return { user: cred.user, verificationSent };
}

export async function signInWithFirebase(email: string, password: string): Promise<User> {
  if (!firebaseAuth) throw new Error('Firebase Auth is not initialized.');
  const cred = await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
  return cred.user;
}

export async function signInGuestFirebase(): Promise<User | null> {
  if (!firebaseAuth) return null;
  const cred = await signInAnonymously(firebaseAuth);
  return cred.user;
}

export async function signInWithGoogleFirebase(): Promise<User | null> {
  if (!firebaseAuth) throw new Error('Firebase Auth is not initialized.');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(firebaseAuth, provider);
    return cred.user;
  } catch (err) {
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: string }).code || '')
        : '';
    // In mobile WebViews or strict popup blockers, fall back cleanly to OAuth redirect flow
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(firebaseAuth, provider);
      return null;
    }
    throw err;
  }
}

export async function checkGoogleRedirectResult(): Promise<User | null> {
  if (!firebaseAuth) return null;
  try {
    const res = await getRedirectResult(firebaseAuth);
    return res?.user || null;
  } catch {
    return null;
  }
}

export async function sendFirebasePasswordReset(email: string): Promise<void> {
  if (!firebaseAuth) throw new Error('Firebase Auth is not initialized.');
  await sendPasswordResetEmail(firebaseAuth, email.trim());
}

export async function sendCurrentUserVerification(): Promise<void> {
  if (!firebaseAuth?.currentUser) throw new Error('No signed-in user.');
  await sendEmailVerification(firebaseAuth.currentUser);
}

export async function signOutFirebase(): Promise<void> {
  if (!firebaseAuth) return;
  await signOut(firebaseAuth);
}

export interface CloudUserDocument {
  userId: string;
  profile: PersistedState['profile'];
  likedTrackIds: string[];
  savedAlbumIds: string[];
  savedPlaylistIds: string[];
  followedArtistIds: string[];
  recentlyPlayedIds: string[];
  customPlaylists: PersistedState['customPlaylists'];
  playlistTrackOverrides: PersistedState['playlistTrackOverrides'];
  audio: PersistedState['audio'];
  theme: PersistedState['theme'];
  app: PersistedState['app'];
  privacy: PersistedState['privacy'];
  listeningMinutesMonth: number;
}

export async function loadUserFromFirestore(uid: string): Promise<Partial<CloudUserDocument> | null> {
  if (!firestoreDb || !uid) return null;
  const snap = await getDoc(doc(firestoreDb, 'users', uid));
  if (!snap.exists()) return null;
  return snap.data() as Partial<CloudUserDocument>;
}

export async function saveUserToFirestore(uid: string, state: PersistedState): Promise<void> {
  if (!firestoreDb || !uid) return;
  const payload: CloudUserDocument & { updatedAt: ReturnType<typeof serverTimestamp> } = {
    userId: uid,
    profile: {
      name: state.profile.name,
      handle: state.profile.handle,
      email: state.profile.email.slice(0, 254),
      bio: state.profile.bio,
      moods: state.profile.moods.slice(0, 12),
      isGuest: state.profile.isGuest,
      memberSince: state.profile.memberSince,
      planLabel: state.profile.planLabel,
    },
    likedTrackIds: state.likedTrackIds.slice(0, 500),
    savedAlbumIds: state.savedAlbumIds.slice(0, 500),
    savedPlaylistIds: state.savedPlaylistIds.slice(0, 500),
    followedArtistIds: state.followedArtistIds.slice(0, 500),
    recentlyPlayedIds: state.recentlyPlayedIds.slice(0, 50),
    customPlaylists: state.customPlaylists.slice(0, 100),
    playlistTrackOverrides: state.playlistTrackOverrides,
    audio: state.audio,
    theme: state.theme,
    app: state.app,
    privacy: state.privacy,
    listeningMinutesMonth: state.listeningMinutesMonth,
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(firestoreDb, 'users', uid), payload, { merge: true });
}

export async function saveSupportTicketToFirestore(
  uid: string,
  ticket: SupportTicket,
): Promise<void> {
  if (!firestoreDb || !uid) return;
  await setDoc(doc(firestoreDb, 'users', uid, 'tickets', ticket.id), {
    id: ticket.id.slice(0, 64),
    userId: uid,
    topic: ticket.topic.slice(0, 100),
    subject: ticket.subject.slice(0, 200),
    message: ticket.message.slice(0, 2000),
    includeDiagnostics: ticket.includeDiagnostics,
    createdAt: ticket.createdAt.slice(0, 64),
  });
}
