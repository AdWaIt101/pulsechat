// src/services/callService.js
import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  getDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from './firebase';

export const ICE_SERVERS = {
  iceServers: [
    {
      urls: [
        'stun:stun.l.google.com:19302',
        'stun:stun1.l.google.com:19302',
        'stun:stun2.l.google.com:19302',
      ],
    },
  ],
  iceCandidatePoolSize: 10,
};

export const createCallDoc = async (callId, data) => {
  await setDoc(doc(db, 'calls', callId), {
    ...data,
    createdAt: serverTimestamp(),
  });
};

export const getCallDoc = async (callId) => {
  const snap = await getDoc(doc(db, 'calls', callId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};

export const updateCallDoc = async (callId, updates) => {
  await updateDoc(doc(db, 'calls', callId), updates).catch(() => {});
};

export const endCallDoc = async (callId, status = 'ended') => {
  if (!callId) return;
  await updateDoc(doc(db, 'calls', callId), {
    status,
    endedAt: serverTimestamp(),
  }).catch(() => {});
};

export const subscribeToCall = (callId, callback) => {
  return onSnapshot(doc(db, 'calls', callId), (snap) => {
    if (snap.exists()) callback({ id: snap.id, ...snap.data() });
  });
};

// Single-field query (no composite index needed) — filters active ringing calls in JS
export const subscribeToIncomingCalls = (uid, callback) => {
  const q = query(collection(db, 'calls'), where('calleeId', '==', uid));
  return onSnapshot(q, (snapshot) => {
    const cutoff = Date.now() - 60 * 1000; // Ignore stale calls older than 60s
    const ringing = snapshot.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((c) => c.status === 'ringing' && (!c.createdAt?.toMillis || c.createdAt.toMillis() >= cutoff))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
    callback(ringing[0] || null);
  });
};

export const addIceCandidateDoc = async (callId, role, candidate) => {
  const sub = role === 'caller' ? 'callerCandidates' : 'calleeCandidates';
  await addDoc(collection(db, 'calls', callId, sub), candidate.toJSON()).catch(() => {});
};

export const subscribeToIceCandidates = (callId, remoteRole, onCandidate) => {
  const sub = remoteRole === 'caller' ? 'callerCandidates' : 'calleeCandidates';
  return onSnapshot(collection(db, 'calls', callId, sub), (snapshot) => {
    snapshot.docChanges().forEach((change) => {
      if (change.type === 'added') {
        onCandidate(change.doc.data());
      }
    });
  });
};