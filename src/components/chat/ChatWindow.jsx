// src/components/chat/ChatWindow.jsx
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  Send,
  Image as ImageIcon,
  Mic,
  Square,
  ArrowLeft,
  Phone,
  Video,
  CheckCheck,
  Sparkles,
  Loader2,
  Reply,
  X,
  Users,
  BarChart2,
  Trash2,
  Smile,
  Ghost,
  Pin,
  PenTool,
  Eye,
  Upload,
  Paintbrush,
  Search,
  Pencil,
  ChevronUp,
  Settings,
  UserMinus,
  UserPlus,
  LogOut,
  Wand2,
  Plus,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  subscribeToMessages,
  subscribeToChatDoc,
  subscribeToUserPresence,
  setTypingStatus,
  markChatAsRead,
  sendMessage,
  editMessage,
  startGhostDestruct,
  toggleReaction,
  uploadChatMedia,
  sendPoll,
  votePoll,
  deleteMessage,
  pinMessage,
  unpinMessage,
  updateChatWallpaper,
  findUserByContact,
  renameGroup,
  addMemberToGroup,
  removeMemberFromGroup,
} from '../../services/chatService';
import { getWallpaperStyle } from './WallpaperModal';

const PollModal = lazy(() => import('./PollModal'));
const DoodleModal = lazy(() => import('./DoodleModal'));
const WallpaperModal = lazy(() => import('./WallpaperModal'));

const QUICK_REACTIONS = ['❤️', '😂', '👍', '🔥', '😮'];
const COMPOSER_EMOJIS = ['😀', '😂', '❤️', '🔥', '👍', '🎉', '😮', '😢', '🙏', '✨', '🚀', '💯'];
const PAGE_SIZE = 40;

const playPopSound = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(780, ctx.currentTime + 0.08);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
  } catch {
    // Ignore autoplay restriction
  }
};

// Local fallback recap when running on Vite dev server without Vercel CLI / GEMINI_API_KEY
const buildLocalRecap = (transcript) => {
  const speakers = [...new Set(transcript.map((m) => m.sender))];
  const questions = transcript.filter((m) => m.text.includes('?'));
  const latest = transcript[transcript.length - 1];

  const bullets = [
    `${transcript.length} recent messages from ${speakers.slice(0, 3).join(', ')}${
      speakers.length > 3 ? ` +${speakers.length - 3} more` : ''
    }.`,
    questions.length > 0
      ? `Open question from ${questions[questions.length - 1].sender}: "${questions[
          questions.length - 1
        ].text.slice(0, 80)}"`
      : `Latest update from ${latest.sender}: "${latest.text.slice(0, 80)}"`,
  ];

  const replies =
    questions.length > 0
      ? ['Sounds good to me!', 'Let me check and get back to you', 'Yes, works for me 👍']
      : ['Got it, thanks!', 'Awesome 🔥', 'Catching up now!'];

  return { bullets, replies, mode: 'local' };
};

// Safely render clickable URLs inside text bubbles
const renderTextWithLinks = (content) => {
  const parts = content.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((part, idx) =>
    /^https?:\/\//.test(part) ? (
      <a
        key={idx}
        href={part}
        target="_blank"
        rel="noopener noreferrer"
        className="underline decoration-white/70 hover:text-cyan-200 break-all"
      >
        {part}
      </a>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
};

function GhostContent({ msg, onReveal, onExpire, onPreviewImage }) {
  const [secondsLeft, setSecondsLeft] = useState(() =>
    msg.expiresAt ? Math.max(0, Math.ceil((msg.expiresAt - Date.now()) / 1000)) : 10
  );

  const isRevealed = Boolean(msg.expiresAt);

  useEffect(() => {
    if (!msg.expiresAt) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((msg.expiresAt - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining <= 0) onExpire();
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [msg.expiresAt, onExpire]);

  if (!isRevealed) {
    return (
      <button
        type="button"
        onClick={onReveal}
        className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/30 hover:bg-black/45 border border-white/20 text-xs font-medium transition cursor-pointer"
      >
        <Eye className="w-4 h-4 text-cyan-300" />
        <span>👻 Ghost Message — Tap to reveal (10s)</span>
      </button>
    );
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300 animate-pulse">
        <Ghost className="w-3.5 h-3.5" />
        <span>Self-destructing in {secondsLeft}s...</span>
      </div>
      {msg.mediaUrl && (
        <img
          src={msg.mediaUrl}
          alt="Ghost media"
          onClick={() => onPreviewImage(msg.mediaUrl)}
          className="rounded-xl max-h-64 max-w-full object-cover cursor-zoom-in"
        />
      )}
      {msg.text && (
        <p className="text-sm whitespace-pre-wrap break-words">{renderTextWithLinks(msg.text)}</p>
      )}
    </div>
  );
}

export default function ChatWindow({ activeChat, onBack, theme, onOpenHomeBg, onStartCall }) {
  const { user, profile } = useAuth();
  const [messages, setMessages] = useState([]);
  const [messageLimit, setMessageLimit] = useState(PAGE_SIZE);
  const [liveChat, setLiveChat] = useState(activeChat);
  const [peerPresence, setPeerPresence] = useState(null);

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [editingMsg, setEditingMsg] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);

  const [showPollModal, setShowPollModal] = useState(false);
  const [showDoodleModal, setShowDoodleModal] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [showGroupSettings, setShowGroupSettings] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [showEmojis, setShowEmojis] = useState(false);
  const [showMobileTools, setShowMobileTools] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // AI Catch-Me-Up Recap state
  const [aiLoading, setAiLoading] = useState(false);
  const [aiRecap, setAiRecap] = useState(null);

  // In-chat search
  const [showSearch, setShowSearch] = useState(false);
  const [chatSearch, setChatSearch] = useState('');

  // Group admin form state
  const [editGroupName, setEditGroupName] = useState('');
  const [newMemberContact, setNewMemberContact] = useState('');
  const [groupAdminError, setGroupAdminError] = useState('');
  const [groupAdminBusy, setGroupAdminBusy] = useState(false);

  const [ghostMode, setGhostMode] = useState(false);
  const [stagedImage, setStagedImage] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const feedRef = useRef(null);
  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const typingTimeoutRef = useRef(null);
  const prevMsgCountRef = useRef(0);
  const msgRefs = useRef({});
  const composerInputRef = useRef(null);

  const isGroup = activeChat?.type === 'group';
  const otherUid = !isGroup
    ? activeChat?.participants?.find((uid) => uid !== user?.uid)
    : null;

  useEffect(() => {
    setMessageLimit(PAGE_SIZE);
    setReplyTo(null);
    setEditingMsg(null);
    setStagedImage(null);
    setShowSearch(false);
    setChatSearch('');
    setShowGroupSettings(false);
    setShowMobileTools(false);
    setAiRecap(null);
    prevMsgCountRef.current = 0;
  }, [activeChat?.id]);

  useEffect(() => {
    if (!activeChat?.id) return;
    const unsubMsgs = subscribeToMessages(activeChat.id, messageLimit, setMessages);
    const unsubChat = subscribeToChatDoc(activeChat.id, setLiveChat);
    return () => {
      unsubMsgs();
      unsubChat();
      if (user?.uid) setTypingStatus(activeChat.id, user.uid, false);
    };
  }, [activeChat?.id, messageLimit, user?.uid]);

  useEffect(() => {
    if (!activeChat?.id || !user?.uid) return;
    if (!document.hidden) {
      markChatAsRead(activeChat.id, user.uid);
    }
    const onFocus = () => markChatAsRead(activeChat.id, user.uid);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [activeChat?.id, user?.uid, messages.length]);

  useEffect(() => {
    if (!otherUid) {
      setPeerPresence(null);
      return;
    }
    return subscribeToUserPresence(otherUid, setPeerPresence);
  }, [otherUid]);

  // Scroll only the message feed container (never scrollIntoView on the whole viewport)
  useEffect(() => {
    if (messageLimit === PAGE_SIZE && feedRef.current) {
      feedRef.current.scrollTo({
        top: feedRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages.length, messageLimit]);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current && prevMsgCountRef.current > 0) {
      const latest = messages[messages.length - 1];
      if (latest.senderId !== user?.uid) {
        playPopSound();
        if (document.hidden) {
          setUnreadCount((c) => c + 1);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            const sender =
              (liveChat || activeChat)?.participantDetails?.[latest.senderId]?.name || 'PulseChat';
            new Notification(sender, {
              body: latest.isGhost ? '👻 Sent a Ghost Message' : latest.text || 'Sent media',
            });
          }
        }
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages, user?.uid, liveChat, activeChat]);

  useEffect(() => {
    document.title = unreadCount > 0 ? `(${unreadCount}) PulseChat` : 'PulseChat — Real-Time Messaging';
    const onFocus = () => setUnreadCount(0);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [unreadCount]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (previewImage) setPreviewImage(null);
      else if (showWallpaperModal) setShowWallpaperModal(false);
      else if (showDoodleModal) setShowDoodleModal(false);
      else if (showPollModal) setShowPollModal(false);
      else if (showGroupSettings) setShowGroupSettings(false);
      else if (aiRecap) setAiRecap(null);
      else if (showSearch) {
        setShowSearch(false);
        setChatSearch('');
      } else if (editingMsg) {
        setEditingMsg(null);
        setText('');
      } else if (replyTo) setReplyTo(null);
      else if (activeChat) onBack();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    previewImage,
    showWallpaperModal,
    showDoodleModal,
    showPollModal,
    showGroupSettings,
    aiRecap,
    showSearch,
    editingMsg,
    replyTo,
    activeChat,
    onBack,
  ]);

  if (!activeChat) {
    return (
      <main className="hidden md:flex flex-1 flex-col items-center justify-center p-8 text-center">
        <div
          className={`w-16 h-16 rounded-3xl bg-gradient-to-br ${theme.gradient} flex items-center justify-center shadow-xl mb-4`}
        >
          <Sparkles className="w-8 h-8 text-white" />
        </div>
        <h2 className="text-xl font-bold">Welcome to PulseChat</h2>
        <p className="text-sm text-slate-400 max-w-sm mt-2">
          Select a conversation from the sidebar or press{' '}
          <kbd className="px-1.5 py-0.5 rounded bg-slate-800 border border-white/10 text-[11px]">
            Ctrl+K
          </kbd>{' '}
          to jump straight to a chat.
        </p>
        {onOpenHomeBg && (
          <button
            onClick={onOpenHomeBg}
            className="mt-5 px-4 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-white/10 text-xs font-medium text-slate-200 flex items-center gap-2 transition cursor-pointer"
          >
            <Paintbrush className="w-3.5 h-3.5 text-cyan-400" />
            Customize Home Background
          </button>
        )}
      </main>
    );
  }

  const chatData = liveChat || activeChat;
  const contact = !isGroup
    ? chatData.participantDetails?.[otherUid] || {
        name: 'PulseChat User',
        phoneNumber: '',
        email: '',
        avatar: '',
      }
    : {
        name: chatData.groupName || 'Group Chat',
        phoneNumber: `${chatData.participants?.length || 0} members`,
        email: '',
        avatar: '',
      };

  const peerAvatar = !isGroup ? peerPresence?.avatar || contact.avatar : '';
  const isGroupAdmin = isGroup && chatData.createdBy === user?.uid;

  const typingUids = Object.entries(chatData.typing || {})
    .filter(([uid, isTyping]) => isTyping && uid !== user?.uid)
    .map(([uid]) => uid);

  const isMessageSeen = (msg) => {
    const msgMs = msg.createdAt?.toMillis?.();
    if (!msgMs || !chatData.lastReadAt) return false;
    return Object.entries(chatData.lastReadAt).some(
      ([uid, ts]) => uid !== user?.uid && (ts?.toMillis?.() || 0) >= msgMs
    );
  };

  const getHeaderSubtitle = () => {
    if (typingUids.length > 0) {
      if (isGroup) {
        const names = typingUids
          .map((uid) => chatData.participantDetails?.[uid]?.name || 'Someone')
          .join(', ');
        return `${names} typing...`;
      }
      return 'typing...';
    }
    if (isGroup) return `${chatData.participants?.length || 0} members • Tap settings to manage`;
    if (peerPresence?.vibe) {
      return `${peerPresence.online ? 'Online' : 'Offline'} • ${peerPresence.vibe}`;
    }
    if (peerPresence?.online) return 'Online';
    if (peerPresence?.lastSeen?.toDate) {
      const t = peerPresence.lastSeen.toDate().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      });
      return `Last seen at ${t}`;
    }
    return contact.phoneNumber || contact.email || 'PulseChat user';
  };

  const handleCatchMeUp = async () => {
    const transcript = visibleMessages
      .filter((m) => !m.isGhost && (m.text || m.type === 'poll'))
      .slice(-25)
      .map((m) => ({
        sender:
          m.senderId === user?.uid
            ? 'You'
            : chatData.participantDetails?.[m.senderId]?.name || 'User',
        text: m.type === 'poll' ? `Poll: ${m.poll?.question}` : m.text,
      }));

    if (transcript.length < 2) {
      setAiRecap({
        bullets: ['Send at least 2 text messages in this chat to generate an AI recap.'],
        replies: [],
        mode: 'local',
      });
      return;
    }

    setAiLoading(true);
    try {
      const res = await fetch('/api/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transcript, chatName: contact.name }),
      });

      if (!res.ok) throw new Error('Fallback to local recap');
      const data = await res.json();
      if (!data.bullets?.length) throw new Error('Empty summary');
      setAiRecap({ bullets: data.bullets, replies: data.replies || [], mode: 'gemini' });
    } catch {
      setAiRecap(buildLocalRecap(transcript));
    } finally {
      setAiLoading(false);
    }
  };

  const handleTextChange = (e) => {
    setText(e.target.value);
    if (!activeChat?.id || !user?.uid) return;

    setTypingStatus(activeChat.id, user.uid, true);
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      setTypingStatus(activeChat.id, user.uid, false);
    }, 1500);
  };

  const stageImageFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    setStagedImage({ file, previewUrl: URL.createObjectURL(file) });
  };

  const handleImageSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) stageImageFile(file);
    e.target.value = '';
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) stageImageFile(file);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() && !stagedImage) return;

    const body = text.trim();

    if (editingMsg) {
      const targetId = editingMsg.id;
      setEditingMsg(null);
      setText('');
      if (body && body !== editingMsg.text) {
        await editMessage(activeChat.id, targetId, body);
      }
      return;
    }

    const quote = replyTo;
    const isGhost = ghostMode;
    const imageToSend = stagedImage;

    setText('');
    setReplyTo(null);
    setShowEmojis(false);
    setShowMobileTools(false);
    setStagedImage(null);
    clearTimeout(typingTimeoutRef.current);
    setTypingStatus(activeChat.id, user.uid, false);

    if (imageToSend) {
      setUploading(true);
      try {
        const mediaUrl = await uploadChatMedia(activeChat.id, imageToSend.file);
        await sendMessage(activeChat.id, user.uid, {
          text: body,
          type: 'image',
          mediaUrl,
          replyTo: quote,
          isGhost,
        });
      } catch (err) {
        alert('Image upload failed: ' + err.message);
      } finally {
        setUploading(false);
      }
      return;
    }

    await sendMessage(activeChat.id, user.uid, {
      text: body,
      type: 'text',
      replyTo: quote,
      isGhost,
    });
  };

  const handleSendDoodle = async (blob) => {
    setUploading(true);
    try {
      const mediaUrl = await uploadChatMedia(activeChat.id, blob);
      await sendMessage(activeChat.id, user.uid, {
        type: 'doodle',
        mediaUrl,
        replyTo,
        isGhost: ghostMode,
      });
      setReplyTo(null);
    } catch (err) {
      alert('Doodle upload failed: ' + err.message);
    } finally {
      setUploading(false);
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        setUploading(true);
        try {
          const mediaUrl = await uploadChatMedia(activeChat.id, blob);
          await sendMessage(activeChat.id, user.uid, { type: 'audio', mediaUrl, replyTo });
          setReplyTo(null);
        } catch (err) {
          alert('Voice upload failed: ' + err.message);
        } finally {
          setUploading(false);
        }
      };

      recorder.start();
      mediaRecorderRef.current = recorder;
      setRecording(true);
    } catch {
      alert('Microphone permission is required to record voice notes.');
    }
  };

  const openGroupSettings = () => {
    setEditGroupName(chatData.groupName || '');
    setNewMemberContact('');
    setGroupAdminError('');
    setShowGroupSettings(true);
  };

  const handleRenameGroup = async (e) => {
    e.preventDefault();
    if (!editGroupName.trim()) return;
    setGroupAdminBusy(true);
    try {
      await renameGroup(activeChat.id, editGroupName);
    } catch (err) {
      setGroupAdminError(err.message);
    } finally {
      setGroupAdminBusy(false);
    }
  };

  const handleAddMemberToGroup = async (e) => {
    e.preventDefault();
    setGroupAdminError('');
    const clean = newMemberContact.trim();
    if (!clean) return;
    setGroupAdminBusy(true);
    try {
      const found = await findUserByContact(clean);
      if (!found) {
        setGroupAdminError('No PulseChat account found with that phone or email.');
        return;
      }
      if (chatData.participants?.includes(found.uid)) {
        setGroupAdminError('User is already in this group.');
        return;
      }
      await addMemberToGroup(activeChat.id, found);
      setNewMemberContact('');
    } catch (err) {
      setGroupAdminError(err.message);
    } finally {
      setGroupAdminBusy(false);
    }
  };

  const handleLeaveGroup = async () => {
    await removeMemberFromGroup(activeChat.id, user.uid, profile?.name || 'A member');
    setShowGroupSettings(false);
    onBack();
  };

  const formatTime = (timestamp) => {
    if (!timestamp?.toDate) return '...';
    return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const visibleMessages = messages.filter(
    (m) => !(m.isGhost && m.expiresAt && m.expiresAt <= Date.now())
  );
  const searchQuery = chatSearch.trim().toLowerCase();
  const matchedIds = searchQuery
    ? visibleMessages
        .filter((m) => !m.isGhost && m.text?.toLowerCase().includes(searchQuery))
        .map((m) => m.id)
    : [];

  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className="flex-1 flex flex-col h-dvh w-full max-w-full min-w-0 overflow-hidden relative"
    >
      {/* Drag-and-Drop Overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-40 bg-slate-950/80 backdrop-blur-md border-2 border-dashed border-cyan-400 m-3 rounded-3xl flex flex-col items-center justify-center pointer-events-none">
          <Upload className="w-12 h-12 text-cyan-400 mb-3 animate-bounce" />
          <p className="text-lg font-semibold text-white">Drop image to attach</p>
          <p className="text-xs text-slate-400 mt-1">You can add a caption before sending</p>
        </div>
      )}

      {/* Chat Header */}
      <header className="safe-top relative z-20 shrink-0 px-3 sm:px-4 pb-2.5 sm:pb-3 bg-slate-900/80 backdrop-blur-xl border-b border-white/10 flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <button
            onClick={onBack}
            title="Back to Home (Esc)"
            className="p-2 -ml-1 sm:-ml-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="relative shrink-0">
            <div
              className={`w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-gradient-to-br ${theme.gradient} flex items-center justify-center font-bold text-white overflow-hidden`}
            >
              {isGroup ? (
                <Users className="w-5 h-5" />
              ) : peerAvatar ? (
                <img src={peerAvatar} alt={contact.name} className="w-full h-full object-cover" />
              ) : (
                contact.name?.[0]?.toUpperCase() || '?'
              )}
            </div>
            {!isGroup && peerPresence?.online && (
              <span className="w-3 h-3 rounded-full bg-emerald-400 border-2 border-slate-900 absolute bottom-0 right-0" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="font-semibold text-sm truncate">{contact.name}</h3>
            <p
              className={`text-xs truncate ${
                typingUids.length > 0 ? 'text-emerald-400 font-medium animate-pulse' : 'text-slate-400'
              }`}
            >
              {getHeaderSubtitle()}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          <button
            onClick={handleCatchMeUp}
            disabled={aiLoading}
            title="AI Catch Me Up & Smart Replies"
            className={`p-2 rounded-xl transition cursor-pointer disabled:opacity-50 ${
              aiRecap
                ? 'bg-indigo-500/25 text-indigo-300'
                : 'hover:bg-white/10 text-slate-300 hover:text-indigo-300'
            }`}
          >
            {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
          </button>
          <button
            onClick={() => {
              setShowSearch((s) => !s);
              setChatSearch('');
            }}
            title="Search Messages"
            className={`p-2 rounded-xl transition cursor-pointer ${
              showSearch ? 'bg-white/15 text-white' : 'hover:bg-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <Search className="w-4 h-4" />
          </button>
          {isGroup && (
            <button
              onClick={openGroupSettings}
              title="Group Info & Settings"
              className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={() => setShowWallpaperModal(true)}
            title="Customize Chat Background"
            className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <Paintbrush className="w-4 h-4" />
          </button>
          {!isGroup && (
            <>
              <button
                onClick={() =>
                  onStartCall?.(
                    { uid: otherUid, name: contact.name, avatar: peerAvatar },
                    'audio'
                  )
                }
                title="Voice Call"
                className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-emerald-400 transition cursor-pointer"
              >
                <Phone className="w-4 h-4" />
              </button>
              <button
                onClick={() =>
                  onStartCall?.(
                    { uid: otherUid, name: contact.name, avatar: peerAvatar },
                    'video'
                  )
                }
                title="Video Call"
                className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-cyan-400 transition cursor-pointer"
              >
                <Video className="w-4 h-4" />
              </button>
            </>
          )}
        </div>
      </header>

      {/* AI Catch-Me-Up Summary & Smart Replies Banner */}
      {aiRecap && (
        <div className="shrink-0 px-3 sm:px-4 py-3 bg-slate-900/90 backdrop-blur-xl border-b border-indigo-400/25 space-y-2.5 animate-modal-in">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Catch Me Up</span>
              <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-[10px] font-normal text-slate-300">
                {aiRecap.mode === 'gemini' ? 'Gemini AI' : 'Local Recap'}
              </span>
            </div>
            <button
              onClick={() => setAiRecap(null)}
              className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <ul className="space-y-1 text-xs text-slate-200 list-disc pl-4">
            {aiRecap.bullets.map((b, i) => (
              <li key={i}>{b}</li>
            ))}
          </ul>

          {aiRecap.replies?.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-1">
                Quick replies:
              </span>
              {aiRecap.replies.map((reply, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setText(reply);
                    composerInputRef.current?.focus();
                  }}
                  className="px-2.5 py-1 rounded-full bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/30 text-[11px] text-indigo-200 transition cursor-pointer"
                >
                  {reply}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* In-Chat Search Bar */}
      {showSearch && (
        <div className="shrink-0 px-3 sm:px-4 py-2 bg-slate-900/85 border-b border-white/10 flex items-center gap-2 min-w-0">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={chatSearch}
            onChange={(e) => setChatSearch(e.target.value)}
            placeholder="Search messages in this chat..."
            className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
          />
          {searchQuery && (
            <div className="flex items-center gap-2 text-[11px] text-slate-400 shrink-0">
              <span>{matchedIds.length} found</span>
              {matchedIds.length > 0 && (
                <button
                  onClick={() =>
                    msgRefs.current[matchedIds[matchedIds.length - 1]]?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'center',
                    })
                  }
                  className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  Jump
                </button>
              )}
            </div>
          )}
          <button
            onClick={() => {
              setShowSearch(false);
              setChatSearch('');
            }}
            className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Pinned Message Banner */}
      {chatData.pinnedMessage && (
        <div className="shrink-0 px-3 sm:px-4 py-2 bg-slate-900/80 border-b border-white/10 flex items-center justify-between gap-3 text-xs min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <div className="min-w-0 truncate">
              <span className="font-semibold text-amber-300 mr-1.5">
                {chatData.pinnedMessage.senderName}:
              </span>
              <span className="text-slate-300">{chatData.pinnedMessage.text}</span>
            </div>
          </div>
          <button
            onClick={() => unpinMessage(activeChat.id)}
            title="Unpin"
            className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Messages Feed */}
      <div
        ref={feedRef}
        style={getWallpaperStyle(chatData.wallpaper)}
        className={`min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-3 sm:p-4 space-y-4 w-full ${
          !chatData.wallpaper ? 'chat-bg-pattern' : ''
        }`}
      >
        {messages.length >= messageLimit && (
          <div className="flex justify-center pb-2">
            <button
              onClick={() => setMessageLimit((l) => l + PAGE_SIZE)}
              className="px-3.5 py-1.5 rounded-full bg-slate-900/85 hover:bg-slate-800 border border-white/10 text-xs text-slate-300 inline-flex items-center gap-1.5 transition cursor-pointer shadow"
            >
              <ChevronUp className="w-3.5 h-3.5" />
              Load older messages
            </button>
          </div>
        )}

        {visibleMessages.map((msg) => {
          const isMe = msg.senderId === user?.uid;
          const senderName = chatData.participantDetails?.[msg.senderId]?.name || 'User';
          const reactionsList = Object.values(msg.reactions || {});
          const myReaction = msg.reactions?.[user?.uid];
          const isSearchMatch = matchedIds.includes(msg.id);
          const seen = isMe && isMessageSeen(msg);

          return (
            <div
              key={msg.id}
              ref={(el) => {
                msgRefs.current[msg.id] = el;
              }}
              className={`group flex flex-col w-full min-w-0 animate-msg-in ${
                isMe ? 'items-end' : 'items-start'
              }`}
            >
              {/* Hover Action Bar */}
              <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 mb-1 bg-slate-900/90 border border-white/10 rounded-full px-2 py-0.5 shadow-lg max-w-full overflow-x-auto">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => toggleReaction(activeChat.id, msg.id, user.uid, emoji, myReaction)}
                    className={`text-sm hover:scale-125 transition px-0.5 cursor-pointer shrink-0 ${
                      myReaction === emoji ? 'scale-125' : ''
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
                <button
                  onClick={() =>
                    setReplyTo({
                      id: msg.id,
                      text:
                        msg.text ||
                        (msg.type === 'image' ? '📷 Photo' : msg.type === 'doodle' ? '🎨 Doodle' : '🎤 Voice Note'),
                      senderName: isMe ? 'You' : senderName,
                    })
                  }
                  title="Reply"
                  className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
                >
                  <Reply className="w-3.5 h-3.5" />
                </button>
                {isMe && msg.type === 'text' && !msg.isGhost && (
                  <button
                    onClick={() => {
                      setEditingMsg(msg);
                      setReplyTo(null);
                      setText(msg.text || '');
                    }}
                    title="Edit message"
                    className="p-1 text-slate-400 hover:text-cyan-300 cursor-pointer shrink-0"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
                {!msg.isGhost && (
                  <button
                    onClick={() => pinMessage(activeChat.id, msg, isMe ? 'You' : senderName)}
                    title="Pin message"
                    className="p-1 text-slate-400 hover:text-amber-400 cursor-pointer shrink-0"
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>
                )}
                {isMe && (
                  <button
                    onClick={() => deleteMessage(activeChat.id, msg.id)}
                    title="Delete message"
                    className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Message Bubble */}
              <div
                className={`relative max-w-[82%] sm:max-w-[75%] md:max-w-[65%] min-w-0 rounded-2xl px-3.5 sm:px-4 py-2.5 shadow-md transition ${
                  isSearchMatch ? 'ring-2 ring-amber-400' : ''
                } ${
                  msg.isGhost
                    ? 'bg-slate-900/90 border border-dashed border-cyan-400/50 text-slate-100'
                    : isMe
                      ? `bg-gradient-to-br ${theme.gradient} text-white rounded-br-sm`
                      : 'bg-slate-800/80 border border-white/10 text-slate-100 rounded-bl-sm'
                }`}
              >
                {isGroup && !isMe && (
                  <p className="text-[11px] font-semibold text-cyan-300 mb-1 truncate">{senderName}</p>
                )}

                {msg.replyTo && (
                  <div className="mb-2 px-2.5 py-1.5 rounded-xl bg-black/25 border-l-2 border-white/60 text-xs min-w-0">
                    <p className="font-semibold opacity-90 truncate">{msg.replyTo.senderName}</p>
                    <p className="opacity-75 truncate">{msg.replyTo.text}</p>
                  </div>
                )}

                {msg.isGhost ? (
                  <GhostContent
                    msg={msg}
                    onReveal={() => startGhostDestruct(activeChat.id, msg.id)}
                    onExpire={() => deleteMessage(activeChat.id, msg.id)}
                    onPreviewImage={setPreviewImage}
                  />
                ) : (
                  <>
                    {(msg.type === 'image' || msg.type === 'doodle') && msg.mediaUrl && (
                      <img
                        src={msg.mediaUrl}
                        alt={msg.type === 'doodle' ? 'Doodle' : 'Shared media'}
                        onClick={() => setPreviewImage(msg.mediaUrl)}
                        className="rounded-xl max-h-64 max-w-full object-cover mb-1.5 cursor-zoom-in"
                      />
                    )}

                    {msg.type === 'audio' && msg.mediaUrl && (
                      <audio controls src={msg.mediaUrl} className="w-full max-w-full h-9 my-1" />
                    )}

                    {msg.type === 'poll' && msg.poll && (() => {
                      const votes = msg.poll.votes || {};
                      const totalVotes = Object.keys(votes).length;
                      const myVote = votes[user?.uid];
                      return (
                        <div className="w-full max-w-[260px] space-y-2 my-1">
                          <p className="font-semibold text-sm break-words">📊 {msg.poll.question}</p>
                          {msg.poll.options.map((opt) => {
                            const count = Object.values(votes).filter((v) => v === opt.id).length;
                            const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                            const selected = myVote === opt.id;
                            return (
                              <button
                                key={opt.id}
                                onClick={() => votePoll(activeChat.id, msg.id, user.uid, opt.id)}
                                className={`w-full text-left p-2 rounded-xl border transition cursor-pointer relative overflow-hidden ${
                                  selected ? 'border-white bg-black/30' : 'border-white/20 bg-black/15 hover:bg-black/25'
                                }`}
                              >
                                <div className="absolute inset-y-0 left-0 bg-white/15" style={{ width: `${pct}%` }} />
                                <div className="relative flex justify-between gap-2 text-xs font-medium">
                                  <span className="truncate">{opt.text}</span>
                                  <span className="shrink-0">{pct}% ({count})</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {msg.text && (
                      <p className="text-sm whitespace-pre-wrap break-words">
                        {renderTextWithLinks(msg.text)}
                      </p>
                    )}
                  </>
                )}

                <div className="flex items-center justify-end gap-1 mt-1 opacity-80">
                  {msg.edited && <span className="text-[10px] italic mr-0.5">edited</span>}
                  <span className="text-[10px]">{formatTime(msg.createdAt)}</span>
                  {isMe && (
                    <CheckCheck
                      title={seen ? 'Seen' : 'Sent'}
                      className={`w-3.5 h-3.5 ${seen ? 'text-cyan-200 drop-shadow' : 'opacity-60'}`}
                    />
                  )}
                </div>
              </div>

              {/* Reaction Pills */}
              {reactionsList.length > 0 && (
                <div className="flex items-center gap-1 -mt-2 px-2 py-0.5 rounded-full bg-slate-900 border border-white/15 text-xs shadow">
                  {[...new Set(reactionsList)].map((emoji) => (
                    <span key={emoji}>
                      {emoji}
                      {reactionsList.filter((e) => e === emoji).length > 1
                        ? ` ${reactionsList.filter((e) => e === emoji).length}`
                        : ''}
                    </span>
                  ))}
                </div>
              )}
            </div>
          );
        })}

        {typingUids.length > 0 && (
          <div className="flex items-start animate-msg-in">
            <div className="bg-slate-800/80 border border-white/10 rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-1.5 shadow-md">
              <span className="w-2 h-2 rounded-full bg-slate-400 typing-dot" style={{ animationDelay: '0ms' }} />
              <span className="w-2 h-2 rounded-full bg-slate-400 typing-dot" style={{ animationDelay: '150ms' }} />
              <span className="w-2 h-2 rounded-full bg-slate-400 typing-dot" style={{ animationDelay: '300ms' }} />
            </div>
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="safe-bottom relative z-20 shrink-0 px-2.5 sm:p-3 bg-slate-900/80 backdrop-blur-xl border-t border-white/10 w-full max-w-full min-w-0">
        {editingMsg && (
          <div className="max-w-4xl mx-auto mb-2 px-3 py-2 rounded-xl bg-slate-800/90 border-l-4 border-cyan-400 flex items-center justify-between text-xs min-w-0">
            <div className="min-w-0">
              <p className="font-semibold text-cyan-300">Editing message</p>
              <p className="text-slate-400 truncate">{editingMsg.text}</p>
            </div>
            <button
              onClick={() => {
                setEditingMsg(null);
                setText('');
              }}
              className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {replyTo && (
          <div className="max-w-4xl mx-auto mb-2 px-3 py-2 rounded-xl bg-slate-800/90 border-l-4 border-indigo-400 flex items-center justify-between text-xs min-w-0">
            <div className="min-w-0">
              <p className="font-semibold text-indigo-300">Replying to {replyTo.senderName}</p>
              <p className="text-slate-400 truncate">{replyTo.text}</p>
            </div>
            <button onClick={() => setReplyTo(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer shrink-0">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {stagedImage && (
          <div className="max-w-4xl mx-auto mb-2 p-2 rounded-2xl bg-slate-800/90 border border-white/10 flex items-center gap-3 animate-modal-in min-w-0">
            <img
              src={stagedImage.previewUrl}
              alt="Staged preview"
              className="w-16 h-16 rounded-xl object-cover border border-white/10 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-white truncate">{stagedImage.file.name}</p>
              <p className="text-[11px] text-slate-400">Type a caption below or press Send</p>
            </div>
            <button
              type="button"
              onClick={() => setStagedImage(null)}
              className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Mobile Secondary Tools Drawer */}
        {showMobileTools && (
          <div className="sm:hidden max-w-4xl mx-auto mb-2 p-2 rounded-2xl bg-slate-800/95 border border-white/10 flex items-center justify-around gap-1.5 animate-modal-in">
            <button
              type="button"
              disabled={uploading || Boolean(editingMsg)}
              onClick={() => {
                setShowMobileTools(false);
                fileInputRef.current?.click();
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-xl hover:bg-white/10 text-slate-200 text-[11px] cursor-pointer disabled:opacity-40"
            >
              <ImageIcon className="w-4 h-4 text-cyan-300" />
              <span>Photo</span>
            </button>
            <button
              type="button"
              disabled={Boolean(editingMsg)}
              onClick={() => {
                setShowMobileTools(false);
                setShowDoodleModal(true);
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-xl hover:bg-white/10 text-slate-200 text-[11px] cursor-pointer disabled:opacity-40"
            >
              <PenTool className="w-4 h-4 text-fuchsia-300" />
              <span>Doodle</span>
            </button>
            <button
              type="button"
              disabled={Boolean(editingMsg)}
              onClick={() => {
                setShowMobileTools(false);
                setShowPollModal(true);
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-xl hover:bg-white/10 text-slate-200 text-[11px] cursor-pointer disabled:opacity-40"
            >
              <BarChart2 className="w-4 h-4 text-amber-300" />
              <span>Poll</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMobileTools(false);
                setShowEmojis((s) => !s);
              }}
              className="flex flex-col items-center gap-1 p-2 rounded-xl hover:bg-white/10 text-slate-200 text-[11px] cursor-pointer"
            >
              <Smile className="w-4 h-4 text-emerald-300" />
              <span>Emoji</span>
            </button>
          </div>
        )}

        {showEmojis && (
          <div className="max-w-4xl mx-auto mb-2 p-2 rounded-2xl bg-slate-800/95 border border-white/10 flex flex-wrap gap-1.5 shadow-xl animate-modal-in">
            {COMPOSER_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => setText((prev) => prev + emoji)}
                className="text-lg p-1.5 rounded-xl hover:bg-white/10 transition hover:scale-110 cursor-pointer"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleSend} className="flex items-center gap-1.5 sm:gap-2 max-w-4xl mx-auto min-w-0">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageSelect}
            className="hidden"
          />

          {/* Mobile '+' toggle for secondary tools */}
          <button
            type="button"
            disabled={Boolean(editingMsg)}
            onClick={() => setShowMobileTools((v) => !v)}
            title="More tools"
            className={`sm:hidden p-2 rounded-xl transition cursor-pointer shrink-0 disabled:opacity-40 ${
              showMobileTools
                ? 'bg-indigo-500/30 text-indigo-200 border border-indigo-400/40'
                : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
            }`}
          >
            {showMobileTools ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          </button>

          {/* Desktop / tablet inline tool buttons */}
          <button
            type="button"
            disabled={uploading || Boolean(editingMsg)}
            onClick={() => fileInputRef.current?.click()}
            title="Attach Image"
            className="hidden sm:inline-flex p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition cursor-pointer shrink-0 disabled:opacity-40"
          >
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ImageIcon className="w-5 h-5" />}
          </button>

          <button
            type="button"
            disabled={Boolean(editingMsg)}
            onClick={() => setShowDoodleModal(true)}
            title="Draw Neon Doodle"
            className="hidden sm:inline-flex p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition cursor-pointer shrink-0 disabled:opacity-40"
          >
            <PenTool className="w-5 h-5" />
          </button>

          <button
            type="button"
            disabled={Boolean(editingMsg)}
            onClick={() => setShowPollModal(true)}
            title="Create Poll"
            className="hidden sm:inline-flex p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition cursor-pointer shrink-0 disabled:opacity-40"
          >
            <BarChart2 className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowEmojis((s) => !s)}
            title="Insert Emoji"
            className={`hidden sm:inline-flex p-2.5 rounded-xl transition cursor-pointer shrink-0 ${
              showEmojis ? 'bg-white/15 text-white' : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
            }`}
          >
            <Smile className="w-5 h-5" />
          </button>

          <button
            type="button"
            disabled={Boolean(editingMsg)}
            onClick={() => setGhostMode((g) => !g)}
            title={ghostMode ? 'Ghost Mode ON (10s self-destruct)' : 'Enable Ghost Mode'}
            className={`p-2 sm:p-2.5 rounded-xl transition cursor-pointer shrink-0 disabled:opacity-40 ${
              ghostMode
                ? 'bg-cyan-500/25 border border-cyan-400/50 text-cyan-300'
                : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
            }`}
          >
            <Ghost className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            disabled={uploading || Boolean(editingMsg)}
            onClick={toggleRecording}
            title={recording ? 'Stop & Send Voice Note' : 'Record Voice Note'}
            className={`p-2 sm:p-2.5 rounded-xl transition cursor-pointer shrink-0 disabled:opacity-40 ${
              recording
                ? 'bg-rose-500 text-white animate-pulse'
                : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
            }`}
          >
            {recording ? <Square className="w-4 h-4 sm:w-5 sm:h-5" /> : <Mic className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>

          <input
            ref={composerInputRef}
            type="text"
            value={text}
            onChange={handleTextChange}
            placeholder={
              editingMsg
                ? 'Edit your message...'
                : recording
                  ? 'Recording voice note...'
                  : ghostMode
                    ? 'Type a Ghost message...'
                    : stagedImage
                      ? 'Add a caption...'
                      : 'Type a message...'
            }
            disabled={recording}
            className={`flex-1 min-w-0 bg-slate-800/80 border rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 text-sm placeholder:text-slate-500 focus:outline-none ${
              ghostMode ? 'border-cyan-400/50 focus:border-cyan-400' : 'border-white/10 focus:border-white/25'
            }`}
          />

          <button
            type="submit"
            disabled={(!text.trim() && !stagedImage) || recording || uploading}
            className={`p-2 sm:p-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white transition-all duration-150 hover:scale-105 active:scale-90 cursor-pointer shrink-0 disabled:opacity-40`}
          >
            {uploading ? (
              <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" />
            ) : (
              <Send className="w-4 h-4 sm:w-5 sm:h-5" />
            )}
          </button>
        </form>
      </div>

      {/* Group Settings & Admin Modal */}
      {showGroupSettings && isGroup && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl animate-modal-in space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-cyan-400" />
                <h3 className="font-bold text-base">Group Settings</h3>
              </div>
              <button
                onClick={() => setShowGroupSettings(false)}
                className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleRenameGroup} className="flex gap-2">
              <input
                type="text"
                value={editGroupName}
                onChange={(e) => setEditGroupName(e.target.value)}
                placeholder="Group name"
                className="flex-1 min-w-0 bg-slate-800/80 border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-white/30"
              />
              <button
                type="submit"
                disabled={groupAdminBusy}
                className={`px-3.5 py-2 rounded-xl bg-gradient-to-r ${theme.gradient} text-xs font-semibold text-white cursor-pointer shrink-0 disabled:opacity-50`}
              >
                Rename
              </button>
            </form>

            <form onSubmit={handleAddMemberToGroup} className="flex gap-2">
              <input
                type="text"
                value={newMemberContact}
                onChange={(e) => setNewMemberContact(e.target.value)}
                placeholder="Add member (+91... or email)"
                className="flex-1 min-w-0 bg-slate-800/80 border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-white/30"
              />
              <button
                type="submit"
                disabled={groupAdminBusy}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>

            {groupAdminError && <p className="text-xs text-rose-400">{groupAdminError}</p>}

            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Members ({chatData.participants?.length || 0})
              </p>
              {(chatData.participants || []).map((uid) => {
                const member = chatData.participantDetails?.[uid] || {
                  name: 'User',
                  phoneNumber: '',
                  email: '',
                };
                const isCreator = uid === chatData.createdBy;
                return (
                  <div
                    key={uid}
                    className="flex items-center justify-between p-2 rounded-xl bg-slate-800/60 border border-white/5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-white truncate">
                        {uid === user?.uid ? `${member.name} (You)` : member.name}
                        {isCreator && (
                          <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">
                            Admin
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate">
                        {member.phoneNumber || member.email || 'Guest'}
                      </p>
                    </div>
                    {isGroupAdmin && uid !== user?.uid && (
                      <button
                        onClick={() => removeMemberFromGroup(activeChat.id, uid, member.name)}
                        title="Remove member"
                        className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 cursor-pointer shrink-0"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              onClick={handleLeaveGroup}
              className="w-full py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-400 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Leave Group
            </button>
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        {showPollModal && (
          <PollModal
            onClose={() => setShowPollModal(false)}
            onCreatePoll={(q, opts) => sendPoll(activeChat.id, user.uid, q, opts)}
            theme={theme}
          />
        )}

        {showDoodleModal && (
          <DoodleModal
            onClose={() => setShowDoodleModal(false)}
            onSendDoodle={handleSendDoodle}
            theme={theme}
          />
        )}

        {showWallpaperModal && (
          <WallpaperModal
            title="Chat Background"
            current={chatData.wallpaper}
            onSelect={(wp) => updateChatWallpaper(activeChat.id, wp)}
            onClose={() => setShowWallpaperModal(false)}
            theme={theme}
          />
        )}
      </Suspense>

      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 cursor-zoom-out"
        >
          <img
            src={previewImage}
            alt="Full preview"
            className="max-h-[90vh] max-w-[92vw] rounded-2xl shadow-2xl animate-modal-in"
          />
        </div>
      )}
    </main>
  );
}