import { 
  createUserWithEmailAndPassword, 
  signInWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  User 
} from 'firebase/auth';
import { auth } from '@/lib/firebase';

export const signUp = async (email: string, password: string) => {
  return createUserWithEmailAndPassword(auth, email, password);
};

export const signIn = async (email: string, password: string) => {
  return signInWithEmailAndPassword(auth, email, password);
};

export const signInWithGoogle = async () => {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    return await signInWithPopup(auth, provider);
  } catch (err: any) {
    console.warn("Google Sign-In caught error:", err);
    if (
      err?.message?.includes('Pending promise was never set') ||
      err?.message?.includes('INTERNAL ASSERTION FAILED') ||
      err?.code === 'auth/popup-blocked' ||
      err?.code === 'auth/cancelled-popup-request'
    ) {
      throw new Error(
        'Google Sign-In popup was blocked or unavailable in the preview window. Please log in with email/password or open the application in a new tab.'
      );
    }
    throw err;
  }
};

export const logOut = async () => {
  return signOut(auth);
};

export const subscribeToAuthChanges = (callback: (user: User | null) => void) => {
  return onAuthStateChanged(auth, callback);
};
