// src/context/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signOut,
  GoogleAuthProvider,
  signInWithPopup,
  signInAnonymously,
} from 'firebase/auth';
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../services/firebase';

const AuthContext = createContext(null);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  const ensureUserProfile = async (firebaseUser, overrides = {}) => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const snap = await getDoc(userRef);

    if (!snap.exists()) {
      const newProfile = {
        uid: firebaseUser.uid,
        name:
          overrides.name ||
          firebaseUser.displayName ||
          (firebaseUser.isAnonymous
            ? `Guest ${Math.floor(1000 + Math.random() * 9000)}`
            : 'PulseChat User'),
        email: firebaseUser.email || '',
        phoneNumber: firebaseUser.phoneNumber || '',
        avatar: firebaseUser.photoURL || '',
        vibe: overrides.vibe || (firebaseUser.isAnonymous ? '✨ Exploring PulseChat' : ''),
        isGuest: Boolean(firebaseUser.isAnonymous),
        online: true,
        lastSeen: serverTimestamp(),
        createdAt: serverTimestamp(),
      };
      await setDoc(userRef, newProfile);
      return newProfile;
    }

    const existing = snap.data();
    await setDoc(
      userRef,
      {
        online: true,
        lastSeen: serverTimestamp(),
        ...(overrides.name ? { name: overrides.name } : {}),
        ...(firebaseUser.photoURL && !existing.avatar ? { avatar: firebaseUser.photoURL } : {}),
      },
      { merge: true }
    );
    return existing;
  };

  useEffect(() => {
    let unsubProfile = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }

      if (!firebaseUser) {
        setUser(null);
        setProfile(null);
        setLoading(false);
        return;
      }

      setUser(firebaseUser);
      await ensureUserProfile(firebaseUser).catch(() => {});

      unsubProfile = onSnapshot(doc(db, 'users', firebaseUser.uid), (snap) => {
        if (snap.exists()) {
          setProfile({ uid: firebaseUser.uid, ...snap.data() });
        }
        setLoading(false);
      });
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, []);

  // Keep presence synced on tab close / visibility change
  useEffect(() => {
    if (!user?.uid) return;
    const userRef = doc(db, 'users', user.uid);

    const setOnline = (isOnline) => {
      setDoc(userRef, { online: isOnline, lastSeen: serverTimestamp() }, { merge: true }).catch(
        () => {}
      );
    };

    const handleVisibility = () => setOnline(!document.hidden);
    const handleUnload = () => setOnline(false);

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [user?.uid]);

  const signInWithGoogle = async () => {
    const provider = new GoogleAuthProvider();
    const res = await signInWithPopup(auth, provider);
    await ensureUserProfile(res.user);
    return res.user;
  };

  const signInAsGuest = async (customName = '') => {
    const res = await signInAnonymously(auth);
    await ensureUserProfile(res.user, {
      name: customName.trim() || `Guest ${Math.floor(1000 + Math.random() * 9000)}`,
    });
    return res.user;
  };

  const logout = async () => {
    if (user?.uid) {
      await setDoc(
        doc(db, 'users', user.uid),
        { online: false, lastSeen: serverTimestamp() },
        { merge: true }
      ).catch(() => {});
    }
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        loading,
        signInWithGoogle,
        signInAsGuest,
        ensureUserProfile,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}