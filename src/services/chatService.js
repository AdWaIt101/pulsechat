// src/services/chatService.js
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  deleteField,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage } from './firebase';

export const getDirectChatId = (uid1, uid2) => [uid1, uid2].sort().join('_');

export const findUserByPhone = async (phoneNumber) => {
  const q = query(collection(db, 'users'), where('phoneNumber', '==', phoneNumber.trim()));
  const snap = await getDocs(q);
  if (snap.empty) return null;
  return snap.docs[0].data();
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
      lastMessage: '',
      updatedAt: serverTimestamp(),
    });
  }

  return chatId;
};

// Create a Group Chat with multiple members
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

// Listen to a single chat document (for live typing indicators)
export const subscribeToChatDoc = (chatId, callback) => {
  return onSnapshot(doc(db, 'chats', chatId), (snap) => {
    if (snap.exists()) callback({ id: snap.id, ...snap.data() });
  });
};

// Listen to another user's online / lastSeen status
export const subscribeToUserPresence = (uid, callback) => {
  return onSnapshot(doc(db, 'users', uid), (snap) => {
    if (snap.exists()) callback(snap.data());
  });
};

// Update typing indicator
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

// Send message with optional replyTo quote
export const sendMessage = async (
  chatId,
  senderId,
  { text = '', type = 'text', mediaUrl = '', replyTo = null }
) => {
  const messagesRef = collection(db, 'chats', chatId, 'messages');

  await addDoc(messagesRef, {
    senderId,
    text,
    type,
    mediaUrl,
    replyTo,
    reactions: {},
    status: 'sent',
    createdAt: serverTimestamp(),
  });

  await setDoc(
    doc(db, 'chats', chatId),
    {
      lastMessage: text || (type === 'image' ? '📷 Photo' : '🎤 Voice Note'),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
};

// Toggle an emoji reaction on a message
export const toggleReaction = async (chatId, messageId, uid, emoji, currentEmoji) => {
  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
  await updateDoc(msgRef, {
    [`reactions.${uid}`]: currentEmoji === emoji ? deleteField() : emoji,
  });
};

export const uploadChatMedia = async (chatId, fileOrBlob, fileName) => {
  const storageRef = ref(storage, `chats/${chatId}/${Date.now()}_${fileName}`);
  await uploadBytes(storageRef, fileOrBlob);
  return getDownloadURL(storageRef);
};
// Send a live poll message
export const sendPoll = async (chatId, senderId, question, options) => {
  const messagesRef = collection(db, 'chats', chatId, 'messages');

  await addDoc(messagesRef, {
    senderId,
    type: 'poll',
    poll: {
      question: question.trim(),
      options: options.map((text, index) => ({ id: index, text: text.trim() })),
      votes: {}, // { [uid]: optionIndex }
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

// Cast or change a vote on a poll
export const votePoll = async (chatId, messageId, uid, optionIndex) => {
  const msgRef = doc(db, 'chats', chatId, 'messages', messageId);
  await updateDoc(msgRef, {
    [`poll.votes.${uid}`]: optionIndex,
  });
};