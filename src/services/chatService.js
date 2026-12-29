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
  onSnapshot,
  serverTimestamp,
  deleteField,
} from 'firebase/firestore';
import { db } from './firebase';

// Compress any image/blob to a lightweight Base64 data URL (works without Firebase Storage)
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

export const getDirectChatId = (uid1, uid2) => [uid1, uid2].sort().join('_');

export const findUserByPhone = async (phoneNumber) => {
  const q = query(collection(db, 'users'), where('phoneNumber', '==', phoneNumber.trim()));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data();
};

export const uploadAvatar = async (uid, file) => {
  return fileToCompressedDataUrl(file, 256, 0.75);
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
          name: currentUserProfile.name,
          phoneNumber: currentUserProfile.phoneNumber,
          avatar: currentUserProfile.avatar || '',
        },
        [targetUserProfile.uid]: {
          name: targetUserProfile.name,
          phoneNumber: targetUserProfile.phoneNumber,
          avatar: targetUserProfile.avatar || '',
        },
      },
      typing: {},
      pinnedMessage: null,
      wallpaper: null,
      lastMessage: '',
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
      name: m.name,
      phoneNumber: m.phoneNumber,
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
    pinnedMessage: null,
    wallpaper: null,
    lastMessage: `${currentUserProfile.name} created the group`,
    updatedAt: serverTimestamp(),
  });

  return {
    id: chatRef.id,
    type: 'group',
    groupName: groupName.trim(),
    participants,
    participantDetails,
  };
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

export const subscribeToMessages = (chatId, callback) => {
  const q = query(
    collection(db, 'chats', chatId, 'messages'),
    orderBy('createdAt', 'asc')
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
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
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
  return fileToCompressedDataUrl(fileOrBlob, 800, 0.7);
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
  await deleteDoc(doc(db, 'chats', chatId, 'messages', messageId));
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
  return fileToCompressedDataUrl(file, 1080, 0.65);
};

export const updateChatWallpaper = async (chatId, wallpaper) => {
  await updateDoc(doc(db, 'chats', chatId), {
    wallpaper: wallpaper || null,
  });
};