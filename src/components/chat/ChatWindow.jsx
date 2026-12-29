// src/components/chat/ChatWindow.jsx
import { useEffect, useRef, useState } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  subscribeToMessages,
  subscribeToChatDoc,
  subscribeToUserPresence,
  setTypingStatus,
  sendMessage,
  toggleReaction,
  uploadChatMedia,
  sendPoll,
  votePoll,
  deleteMessage,
  pinMessage,
  unpinMessage,
  updateChatWallpaper,
} from '../../services/chatService';
import PollModal from './PollModal';
import DoodleModal from './DoodleModal';
import WallpaperModal, { getWallpaperStyle } from './WallpaperModal';

const QUICK_REACTIONS = ['❤️', '😂', '👍', '🔥', '😮'];
const COMPOSER_EMOJIS = ['😀', '😂', '❤️', '🔥', '👍', '🎉', '😮', '😢', '🙏', '✨', '🚀', '💯'];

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

function GhostContent({ msg, onExpire, onPreviewImage }) {
  const [revealed, setRevealed] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(10);

  useEffect(() => {
    if (!revealed) return;
    if (secondsLeft <= 0) {
      onExpire();
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [revealed, secondsLeft, onExpire]);

  if (!revealed) {
    return (
      <button
        type="button"
        onClick={() => setRevealed(true)}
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
          className="rounded-xl max-h-64 object-cover cursor-zoom-in"
        />
      )}
      {msg.text && <p className="text-sm whitespace-pre-wrap break-words">{msg.text}</p>}
    </div>
  );
}

export default function ChatWindow({ activeChat, onBack, theme, onOpenHomeBg }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [liveChat, setLiveChat] = useState(activeChat);
  const [peerPresence, setPeerPresence] = useState(null);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);
  const [showPollModal, setShowPollModal] = useState(false);
  const [showDoodleModal, setShowDoodleModal] = useState(false);
  const [showWallpaperModal, setShowWallpaperModal] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [showEmojis, setShowEmojis] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const [ghostMode, setGhostMode] = useState(false);
  const [stagedImage, setStagedImage] = useState(null);
  const [isDragging, setIsDragging] = useState(false);

  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const typingTimeoutRef = useRef(null);
  const prevMsgCountRef = useRef(0);

  const isGroup = activeChat?.type === 'group';
  const otherUid = !isGroup
    ? activeChat?.participants?.find((uid) => uid !== user?.uid)
    : null;

  useEffect(() => {
    if (!activeChat?.id) return;
    setReplyTo(null);
    setStagedImage(null);
    prevMsgCountRef.current = 0;
    const unsubMsgs = subscribeToMessages(activeChat.id, setMessages);
    const unsubChat = subscribeToChatDoc(activeChat.id, setLiveChat);
    return () => {
      unsubMsgs();
      unsubChat();
      if (user?.uid) setTypingStatus(activeChat.id, user.uid, false);
    };
  }, [activeChat?.id, user?.uid]);

  useEffect(() => {
    if (!otherUid) {
      setPeerPresence(null);
      return;
    }
    return subscribeToUserPresence(otherUid, setPeerPresence);
  }, [otherUid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (messages.length > prevMsgCountRef.current && prevMsgCountRef.current > 0) {
      const latest = messages[messages.length - 1];
      if (latest.senderId !== user?.uid) {
        playPopSound();
        if (document.hidden) setUnreadCount((c) => c + 1);
      }
    }
    prevMsgCountRef.current = messages.length;
  }, [messages, user?.uid]);

  useEffect(() => {
    document.title = unreadCount > 0 ? `(${unreadCount}) PulseChat` : 'PulseChat — Real-Time Messaging';
    const onFocus = () => setUnreadCount(0);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [unreadCount]);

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
          Select a conversation from the sidebar or start a new 1-on-1 or group chat.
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
    ? chatData.participantDetails?.[otherUid] || { name: 'PulseChat User', phoneNumber: '', avatar: '' }
    : { name: chatData.groupName || 'Group Chat', phoneNumber: `${chatData.participants?.length || 0} members`, avatar: '' };

  const peerAvatar = !isGroup ? peerPresence?.avatar || contact.avatar : '';

  const typingUids = Object.entries(chatData.typing || {})
    .filter(([uid, isTyping]) => isTyping && uid !== user?.uid)
    .map(([uid]) => uid);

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
    if (isGroup) return `${chatData.participants?.length || 0} members`;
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
    return contact.phoneNumber;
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
    const quote = replyTo;
    const isGhost = ghostMode;
    const imageToSend = stagedImage;

    setText('');
    setReplyTo(null);
    setShowEmojis(false);
    setStagedImage(null);
    clearTimeout(typingTimeoutRef.current);
    setTypingStatus(activeChat.id, user.uid, false);

    if (imageToSend) {
      setUploading(true);
      try {
        const mediaUrl = await uploadChatMedia(activeChat.id, imageToSend.file, imageToSend.file.name);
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
      const mediaUrl = await uploadChatMedia(activeChat.id, blob, 'doodle.png');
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
          const mediaUrl = await uploadChatMedia(activeChat.id, blob, 'voice-note.webm');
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

  const formatTime = (timestamp) => {
    if (!timestamp?.toDate) return '...';
    return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <main
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className="flex-1 flex flex-col h-full relative"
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
      <header className="px-4 py-3 bg-slate-900/60 backdrop-blur-xl border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            title="Back to Home"
            className="p-2 -ml-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="relative">
            <div
              className={`w-10 h-10 rounded-full bg-gradient-to-br ${theme.gradient} flex items-center justify-center font-bold text-white overflow-hidden`}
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
          <div>
            <h3 className="font-semibold text-sm">{contact.name}</h3>
            <p
              className={`text-xs ${
                typingUids.length > 0 ? 'text-emerald-400 font-medium animate-pulse' : 'text-slate-400'
              }`}
            >
              {getHeaderSubtitle()}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => setShowWallpaperModal(true)}
            title="Customize Chat Background"
            className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <Paintbrush className="w-4 h-4" />
          </button>
          <button
            onClick={() => alert('WebRTC Voice Calls coming next!')}
            className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <Phone className="w-4 h-4" />
          </button>
          <button
            onClick={() => alert('WebRTC Video Calls coming next!')}
            className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <Video className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Pinned Message Banner */}
      {chatData.pinnedMessage && (
        <div className="px-4 py-2 bg-slate-900/80 border-b border-white/10 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <span className="font-semibold text-amber-300 mr-1.5">
                {chatData.pinnedMessage.senderName}:
              </span>
              <span className="text-slate-300 truncate">{chatData.pinnedMessage.text}</span>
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
        style={getWallpaperStyle(chatData.wallpaper)}
        className={`flex-1 overflow-y-auto p-4 space-y-4 ${!chatData.wallpaper ? 'chat-bg-pattern' : ''}`}
      >
        {messages.map((msg) => {
          const isMe = msg.senderId === user?.uid;
          const senderName = chatData.participantDetails?.[msg.senderId]?.name || 'User';
          const reactionsList = Object.values(msg.reactions || {});
          const myReaction = msg.reactions?.[user?.uid];

          return (
            <div
              key={msg.id}
              className={`group flex flex-col animate-msg-in ${isMe ? 'items-end' : 'items-start'}`}
            >
              {/* Hover Action Bar */}
              <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 mb-1 bg-slate-900/90 border border-white/10 rounded-full px-2 py-0.5 shadow-lg">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    onClick={() => toggleReaction(activeChat.id, msg.id, user.uid, emoji, myReaction)}
                    className={`text-sm hover:scale-125 transition px-0.5 cursor-pointer ${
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
                      text: msg.text || (msg.type === 'image' ? '📷 Photo' : msg.type === 'doodle' ? '🎨 Doodle' : '🎤 Voice Note'),
                      senderName: isMe ? 'You' : senderName,
                    })
                  }
                  title="Reply"
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <Reply className="w-3.5 h-3.5" />
                </button>
                {!msg.isGhost && (
                  <button
                    onClick={() => pinMessage(activeChat.id, msg, isMe ? 'You' : senderName)}
                    title="Pin message"
                    className="p-1 text-slate-400 hover:text-amber-400 cursor-pointer"
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>
                )}
                {isMe && (
                  <button
                    onClick={() => deleteMessage(activeChat.id, msg.id)}
                    title="Delete message"
                    className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Message Bubble */}
              <div
                className={`relative max-w-[75%] md:max-w-[65%] rounded-2xl px-4 py-2.5 shadow-md ${
                  msg.isGhost
                    ? 'bg-slate-900/90 border border-dashed border-cyan-400/50 text-slate-100'
                    : isMe
                      ? `bg-gradient-to-br ${theme.gradient} text-white rounded-br-sm`
                      : 'bg-slate-800/80 border border-white/10 text-slate-100 rounded-bl-sm'
                }`}
              >
                {isGroup && !isMe && (
                  <p className="text-[11px] font-semibold text-cyan-300 mb-1">{senderName}</p>
                )}

                {msg.replyTo && (
                  <div className="mb-2 px-2.5 py-1.5 rounded-xl bg-black/25 border-l-2 border-white/60 text-xs">
                    <p className="font-semibold opacity-90">{msg.replyTo.senderName}</p>
                    <p className="opacity-75 truncate">{msg.replyTo.text}</p>
                  </div>
                )}

                {msg.isGhost ? (
                  <GhostContent
                    msg={msg}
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
                        className="rounded-xl max-h-64 object-cover mb-1.5 cursor-zoom-in"
                      />
                    )}

                    {msg.type === 'audio' && msg.mediaUrl && (
                      <audio controls src={msg.mediaUrl} className="max-w-full h-9 my-1" />
                    )}

                    {msg.type === 'poll' && msg.poll && (() => {
                      const votes = msg.poll.votes || {};
                      const totalVotes = Object.keys(votes).length;
                      const myVote = votes[user?.uid];
                      return (
                        <div className="min-w-[220px] space-y-2 my-1">
                          <p className="font-semibold text-sm">📊 {msg.poll.question}</p>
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
                                <div className="relative flex justify-between text-xs font-medium">
                                  <span>{opt.text}</span>
                                  <span>{pct}% ({count})</span>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}

                    {msg.text && <p className="text-sm whitespace-pre-wrap break-words">{msg.text}</p>}
                  </>
                )}

                <div className="flex items-center justify-end gap-1 mt-1 opacity-75">
                  <span className="text-[10px]">{formatTime(msg.createdAt)}</span>
                  {isMe && <CheckCheck className="w-3.5 h-3.5" />}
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

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="p-3 bg-slate-900/60 backdrop-blur-xl border-t border-white/10">
        {replyTo && (
          <div className="max-w-4xl mx-auto mb-2 px-3 py-2 rounded-xl bg-slate-800/90 border-l-4 border-indigo-400 flex items-center justify-between text-xs">
            <div className="min-w-0">
              <p className="font-semibold text-indigo-300">Replying to {replyTo.senderName}</p>
              <p className="text-slate-400 truncate">{replyTo.text}</p>
            </div>
            <button onClick={() => setReplyTo(null)} className="p-1 text-slate-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {stagedImage && (
          <div className="max-w-4xl mx-auto mb-2 p-2 rounded-2xl bg-slate-800/90 border border-white/10 flex items-center gap-3 animate-modal-in">
            <img
              src={stagedImage.previewUrl}
              alt="Staged preview"
              className="w-16 h-16 rounded-xl object-cover border border-white/10"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-white truncate">{stagedImage.file.name}</p>
              <p className="text-[11px] text-slate-400">Type a caption below or press Send</p>
            </div>
            <button
              type="button"
              onClick={() => setStagedImage(null)}
              className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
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

        <form onSubmit={handleSend} className="flex items-center gap-1.5 sm:gap-2 max-w-4xl mx-auto">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageSelect}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            title="Attach Image"
            className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition cursor-pointer disabled:opacity-50"
          >
            {uploading ? <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" /> : <ImageIcon className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>

          <button
            type="button"
            onClick={() => setShowDoodleModal(true)}
            title="Draw Neon Doodle"
            className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
          >
            <PenTool className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowPollModal(true)}
            title="Create Poll"
            className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
          >
            <BarChart2 className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowEmojis((s) => !s)}
            title="Insert Emoji"
            className={`p-2.5 rounded-xl transition cursor-pointer ${
              showEmojis ? 'bg-white/15 text-white' : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
            }`}
          >
            <Smile className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            onClick={() => setGhostMode((g) => !g)}
            title={ghostMode ? 'Ghost Mode ON (10s self-destruct)' : 'Enable Ghost Mode'}
            className={`p-2.5 rounded-xl transition cursor-pointer ${
              ghostMode
                ? 'bg-cyan-500/25 border border-cyan-400/50 text-cyan-300'
                : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
            }`}
          >
            <Ghost className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>

          <button
            type="button"
            disabled={uploading}
            onClick={toggleRecording}
            title={recording ? 'Stop & Send Voice Note' : 'Record Voice Note'}
            className={`p-2.5 rounded-xl transition cursor-pointer ${
              recording
                ? 'bg-rose-500 text-white animate-pulse'
                : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
            }`}
          >
            {recording ? <Square className="w-4 h-4 sm:w-5 sm:h-5" /> : <Mic className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>

          <input
            type="text"
            value={text}
            onChange={handleTextChange}
            placeholder={
              recording
                ? 'Recording voice note...'
                : ghostMode
                  ? 'Type a self-destructing Ghost message...'
                  : stagedImage
                    ? 'Add a caption...'
                    : 'Type a message...'
            }
            disabled={recording}
            className={`flex-1 min-w-0 bg-slate-800/80 border rounded-xl px-4 py-2.5 text-sm placeholder:text-slate-500 focus:outline-none ${
              ghostMode ? 'border-cyan-400/50 focus:border-cyan-400' : 'border-white/10 focus:border-white/25'
            }`}
          />

          <button
            type="submit"
            disabled={(!text.trim() && !stagedImage) || recording || uploading}
            className={`p-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white transition-all duration-150 hover:scale-105 active:scale-90 cursor-pointer disabled:opacity-40`}
          >
            <Send className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </form>
      </div>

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