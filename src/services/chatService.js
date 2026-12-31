// src/services/chatService.js
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  limitToLast,
  onSnapshot,
  serverTimestamp,
  deleteField,
  arrayUnion,
  arrayRemove,
} from 'firebase/firestore';
import { db } from './firebase';

const CLOUDINARY_CLOUD = import.meta.env.VITE_CLOUDINARY_CLOUD_NAME;
const CLOUDINARY_PRESET = import.meta.env.VITE_CLOUDINARY_UPLOAD_PRESET;

// Compress image/blob to lightweight Base64 fallback (works on free Spark plan)
const fileToCompressedDataUrl = (fileOrBlob, maxWidth = 800, quality = 0.7) =>
  new Promise((resolve, reject) => {
    if (!fileOrBlob.type?.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(fileOrBlob);
      return;
    }

    const img = new Image();
    const url = URL.createObjectURL(fileOrBlob);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxWidth / img.width);
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(url);
      reject(err);
    };
    img.src = url;
  });

// Upload to Cloudinary if configured in .env; otherwise fall back to compressed Base64
const uploadMediaAsset = async (fileOrBlob, maxWidth = 800, quality = 0.7) => {
  if (CLOUDINARY_CLOUD && CLOUDINARY_PRESET) {
    try {
      const formData = new FormData();
      formData.append('file', fileOrBlob);
      formData.append('upload_preset', CLOUDINARY_PRESET);
      const res = await fetch(
        `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD}/auto/upload`,
        { method: 'POST', body: formData }
      );
      if (res.ok) {
        const data = await res.json();
        if (data.secure_url) return data.secure_url;
      }
    } catch {
      // Fallback to local compression if Cloudinary request fails
    }
  }
  return fileToCompressedDataUrl(fileOrBlob, maxWidth, quality);
};

export const getDirectChatId = (uid1, uid2) => [uid1, uid2].sort().join('_');

export const findUserByPhone = async (phoneNumber) => {
  const q = query(collection(db, 'users'), where('phoneNumber', '==', phoneNumber.replace(/\s+/g, '')));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data();
};

// Find user by phone number OR email address
export const findUserByContact = async (input) => {
  const clean = input.trim();
  if (!clean) return null;

  const normalizedPhone = clean.replace(/\s+/g, '');
  const byPhone = await getDocs(
    query(collection(db, 'users'), where('phoneNumber', '==', normalizedPhone))
  );
  if (!byPhone.empty) return byPhone.docs[0].data();

  const byEmail = await getDocs(
    query(collection(db, 'users'), where('email', '==', clean.toLowerCase()))
  );
  if (!byEmail.empty) return byEmail.docs[0].data();

  return null;
};

// Subscribe to PulseChat users directory (for instant Google/Guest discovery)
export const subscribeToDirectoryUsers = (currentUid, callback) => {
  const q = query(collection(db, 'users'), limit(30));
  return onSnapshot(q, (snapshot) => {
    const users = snapshot.docs
      .map((d) => ({ uid: d.id, ...d.data() }))
      .filter((u) => u.uid !== currentUid);
    callback(users);
  });
};

export const uploadAvatar = async (uid, file) => {
  return uploadMediaAsset(file, 256, 0.75);
};

export const updateUserProfile = async (uid, updates) => {
  await setDoc(doc(db, 'users', uid), updates, { merge: true });
};

export const getOrCreateDirectChat = async (currentUserProfile, targetUserProfile) => {
  const chatId = getDirectChatId(currentUserProfile.uid, targetUserProfile.uid);
  const chatRef = doc(db, 'chats', chatId);
  const snap = await getDoc(chatRef);

  if (!snap.exists()) {
    await setDoc(chatRef, {
      id: chatId,
      type: 'direct',
      participants: [currentUserProfile.uid, targetUserProfile.uid],
      participantDetails: {
        [currentUserProfile.uid]: {
          name: currentUserProfile.name || 'PulseChat User',
          phoneNumber: currentUserProfile.phoneNumber || '',
          email: currentUserProfile.email || '',
          avatar: currentUserProfile.avatar || '',
        },
        [targetUserProfile.uid]: {
          name: targetUserProfile.name || 'PulseChat User',
          phoneNumber: targetUserProfile.phoneNumber || '',
          email: targetUserProfile.email || '',
          avatar: targetUserProfile.avatar || '',
        },
      },
      typing: {},
      lastReadAt: { [currentUserProfile.uid]: serverTimestamp() },
      pinnedMessage: null,
      wallpaper: null,
      lastMessage: '',
      lastSenderId: '',
      updatedAt: serverTimestamp(),
    });
  }

  return chatId;
};

export const createGroupChat = async (currentUserProfile, groupName, memberProfiles) => {
  const allMembers = [currentUserProfile, ...memberProfiles];
  const participants = allMembers.map((m) => m.uid);
  const participantDetails = {};

  allMembers.forEach((m) => {
    participantDetails[m.uid] = {
      name: m.name || 'PulseChat User',
      phoneNumber: m.phoneNumber || '',
      email: m.email || '',
      avatar: m.avatar || '',
    };
  });

  const chatRef = await addDoc(collection(db, 'chats'), {
    type: 'group',
    groupName: groupName.trim(),
    createdBy: currentUserProfile.uid,
    participants,
    participantDetails,
    typing: {},
    lastReadAt: { [currentUserProfile.uid]: serverTimestamp() },
    pinnedMessage: null,
    wallpaper: null,
    lastMessage: `${currentUserProfile.name || 'Someone'} created the group`,
    lastSenderId: currentUserProfile.uid,
    updatedAt: serverTimestamp(),
  });

  return {
    id: chatRef.id,
    type: 'group',
    groupName: groupName.trim(),
    createdBy: currentUserProfile.uid,
    participants,
    participantDetails,
  };
};

// Group Admin Controls
export const renameGroup = async (chatId, newName) => {
  await updateDoc(doc(db, 'chats', chatId), {
    groupName: newName.trim(),
    updatedAt: serverTimestamp(),
  });
};

export const addMemberToGroup = async (chatId, memberProfile) => {
  await updateDoc(doc(db, 'chats', chatId), {
    participants: arrayUnion(memberProfile.uid),
    [`participantDetails.${memberProfile.uid}`]: {
      name: memberProfile.name || 'PulseChat User',
      phoneNumber: memberProfile.phoneNumber || '',
      email: memberProfile.email || '',
      avatar: memberProfile.avatar || '',
    },
    lastMessage: `${memberProfile.name || 'A member'} joined the group`,
    updatedAt: serverTimestamp(),
  });
};

export const removeMemberFromGroup = async (chatId, memberUid, memberName = 'A member') => {
  await updateDoc(doc(db, 'chats', chatId), {
    participants: arrayRemove(memberUid),
    [`participantDetails.${memberUid}`]: deleteField(),
    lastMessage: `${memberName} left the group`,
    updatedAt: serverTimestamp(),
  });
};

export const subscribeToUserChats = (uid, callback) => {
  const q = query(
    collection(db, 'chats'),
    where('participants', 'array-contains', uid),
    orderBy('updatedAt', 'desc')
  );

  return onSnapshot(q, (snapshot) => {
    const chats = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(chats);
  });
};

export const subscribeToChatDoc = (chatId, callback) => {
  return onSnapshot(doc(db, 'chats', chatId), (snap) => {
    if (snap.exists()) callback({ id: snap.id, ...snap.data() });
  });
};

export const subscribeToUserPresence = (uid, callback) => {
  return onSnapshot(doc(db, 'users', uid), (snap) => {
    if (snap.exists()) callback(snap.data());
  });
};

export const setTypingStatus = async (chatId, uid, isTyping) => {
  const chatRef = doc(db, 'chats', chatId);
  await updateDoc(chatRef, {
    [`typing.${uid}`]: isTyping,
  }).catch(() => {});
};

// Real Read Receipts
export const markChatAsRead = async (chatId, uid) => {
  if (!chatId || !uid) return;
  await updateDoc(doc(db, 'chats', chatId), {
    [`lastReadAt.${uid}`]: serverTimestamp(),
  }).catch(() => {});
};

// Paginated Real-Time Message Subscription
export const subscribeToMessages = (chatId, messageLimit = 40, callback) => {
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'asc'),
    limitToLast(messageLimit)
  );

  return onSnapshot(q, (snapshot) => {
    const messages = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
    callback(messages);
  });
};

export const sendMessage = async (
  chatId,
  senderId,
  { text = '', type = 'text', mediaUrl = '', replyTo = null, isGhost = false }
) => {
  const messagesRef = collection(db, 'chats', chatId, 'messages');

  await addDoc(messagesRef, {
    senderId,
    text,
    type,
    mediaUrl,
    replyTo,
    isGhost,
    expiresAt: null,
    edited: false,
    reactions: {},
    status: 'sent',
    createdAt: serverTimestamp(),
  });

  const preview = isGhost
    ? '👻 Ghost Message'
    : text || (type === 'image' ? '📷 Photo' : type === 'doodle' ? '🎨 Doodle' : '🎤 Voice Note');

  await setDoc(
    doc(db, 'chats', chatId),
    {
      lastMessage: preview,
      lastSenderId: senderId,
      [`lastReadAt.${senderId}`]: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
};

// Server-Synced 10s Ghost Self-Destruct Timer
export const startGhostDestruct = async (chatId, messageId, durationMs = 10000) => {
  await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
    expiresAt: Date.now() + durationMs,
  }).catch(() => {});
};

// Edit Sent Message
export const editMessage = async (chatId, messageId, newText) => {
  await updateDoc(doc(db, 'chats', chatId, 'messages', messageId), {
    text: newText.trim(),
    edited: true,
    editedAt: serverTimestamp(),
  });
};

export const pinMessage = async (chatId, msg, senderName) => {
  await updateDoc(doc(db, 'chats', chatId), {
    pinnedMessage: {
      id: msg.id,
      text:
        msg.text ||
        (msg.type === 'image' ? '📷 Photo' : msg.type === 'doodle' ? '🎨 Doodle' : '🎤 Voice Note'),
      senderName,
    },
  });
};

export const unpinMessage = async (chatId) => {
  await updateDoc(doc(db, 'chats', chatId), {
    pinnedMessage: null,
  });
};

export const toggleReaction = async (chatId, messageId, uid, emoji, currentEmoji) => {
  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
  await updateDoc(msgRef, {
    [`reactions.${uid}`]: currentEmoji === emoji ? deleteField() : emoji,
  });
};

export const uploadChatMedia = async (chatId, fileOrBlob) => {
  return uploadMediaAsset(fileOrBlob, 800, 0.7);
};

export const sendPoll = async (chatId, senderId, question, options) => {
  const messagesRef = collection(db, 'chats', chatId, 'messages');

  await addDoc(messagesRef, {
    senderId,
    type: 'poll',
    poll: {
      question: question.trim(),
      options: options.map((text, index) => ({ id: index, text: text.trim() })),
      votes: {},
    },
    reactions: {},
    status: 'sent',
    createdAt: serverTimestamp(),
  });

  await setDoc(
    doc(db, 'chats', chatId),
    {
      lastMessage: `📊 Poll: ${question.trim()}`,
      lastSenderId: senderId,
      [`lastReadAt.${senderId}`]: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
};

export const votePoll = async (chatId, messageId, uid, optionIndex) => {
  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
  await updateDoc(msgRef, {
    [`poll.votes.${uid}`]: optionIndex,
  });
};

export const deleteMessage = async (chatId, messageId) => {
  await deleteDoc(doc(db, 'chats', chatId, 'messages', messageId)).catch(() => {});
};

export const postMoment = async (profile, { text = '', mediaUrl = '', bgGradient = '' }) => {
  await addDoc(collection(db, 'moments'), {
    uid: profile.uid,
    authorName: profile.name || 'PulseChat User',
    authorAvatar: profile.avatar || '',
    text: text.trim(),
    mediaUrl,
    bgGradient,
    createdAt: serverTimestamp(),
  });
};

export const subscribeToMoments = (callback) => {
  const q = query(collection(db, 'moments'), orderBy('createdAt', 'desc'));
  return onSnapshot(q, (snapshot) => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const moments = snapshot.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((m) => !m.createdAt?.toMillis || m.createdAt.toMillis() >= cutoff);
    callback(moments);
  });
};

export const compressWallpaper = async (file) => {
  return uploadMediaAsset(file, 1080, 0.65);
};

export const updateChatWallpaper = async (chatId, wallpaper) => {
  await updateDoc(doc(db, 'chats', chatId), {
    wallpaper: wallpaper || null,
  });
};