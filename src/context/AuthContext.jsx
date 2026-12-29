// src/context/AuthContext.jsx
import { createContext, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../services/firebase';

const AuthContext = createContext(null);

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);

      if (firebaseUser) {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(userRef);

        if (snap.exists()) {
          setProfile(snap.data());
          await setDoc(userRef, { online: true, lastSeen: serverTimestamp() }, { merge: true });
        } else {
          const initialProfile = {
            uid: firebaseUser.uid,
            phoneNumber: firebaseUser.phoneNumber || '',
            name: 'PulseChat User',
            about: 'Hey there! I am using PulseChat.',
            avatar: '',
            online: true,
            createdAt: serverTimestamp(),
            lastSeen: serverTimestamp(),
          };
          await setDoc(userRef, initialProfile);
          setProfile(initialProfile);
        }
      } else {
        setProfile(null);
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const setupRecaptcha = (containerId = 'recaptcha-container') => {
    if (!window.recaptchaVerifier) {
      window.recaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
        size: 'invisible',
      });
    }
    return window.recaptchaVerifier;
  };

  const sendOtp = async (phoneNumber) => {
    const verifier = setupRecaptcha();
    const confirmationResult = await signInWithPhoneNumber(auth, phoneNumber, verifier);
    window.confirmationResult = confirmationResult;
    return confirmationResult;
  };

  const verifyOtp = async (otpCode, displayName) => {
    if (!window.confirmationResult) {
      throw new Error('No OTP session found. Please request a new code.');
    }
    const result = await window.confirmationResult.confirm(otpCode);

    if (displayName?.trim()) {
      const userRef = doc(db, 'users', result.user.uid);
      await setDoc(
        userRef,
        {
          uid: result.user.uid,
          phoneNumber: result.user.phoneNumber,
          name: displayName.trim(),
          online: true,
          lastSeen: serverTimestamp(),
        },
        { merge: true }
      );
      setProfile((prev) => ({ ...prev, name: displayName.trim() }));
    }

    return result.user;
  };

  const updateUserProfile = async (updates) => {
    if (!user) return;
    const userRef = doc(db, 'users', user.uid);
    await setDoc(userRef, { ...updates, lastSeen: serverTimestamp() }, { merge: true });
    setProfile((prev) => ({ ...prev, ...updates }));
  };

  const logout = async () => {
    if (user) {
      await setDoc(
        doc(db, 'users', user.uid),
        { online: false, lastSeen: serverTimestamp() },
        { merge: true }
      );
    }
    await signOut(auth);
  };

  return (
    <AuthContext.Provider
      value={{ user, profile, loading, sendOtp, verifyOtp, updateUserProfile, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}