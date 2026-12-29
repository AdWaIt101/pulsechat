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
} from '../../services/chatService';

const QUICK_REACTIONS = ['❤️', '😂', '👍', '🔥', '😮'];

export default function ChatWindow({ activeChat, onBack, theme }) {
  const { user } = useAuth();
  const [messages, setMessages] = useState([]);
  const [liveChat, setLiveChat] = useState(activeChat);
  const [peerPresence, setPeerPresence] = useState(null);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [recording, setRecording] = useState(false);

  const bottomRef = useRef(null);
  const fileInputRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const typingTimeoutRef = useRef(null);

  const isGroup = activeChat?.type === 'group';
  const otherUid = !isGroup
    ? activeChat?.participants?.find((uid) => uid !== user?.uid)
    : null;

  // Subscribe to messages & live chat doc (for typing indicators)
  useEffect(() => {
    if (!activeChat?.id) return;
    setReplyTo(null);
    const unsubMsgs = subscribeToMessages(activeChat.id, setMessages);
    const unsubChat = subscribeToChatDoc(activeChat.id, setLiveChat);
    return () => {
      unsubMsgs();
      unsubChat();
      if (user?.uid) setTypingStatus(activeChat.id, user.uid, false);
    };
  }, [activeChat?.id, user?.uid]);

  // Subscribe to peer's online / lastSeen status (for 1-on-1 chats)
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
      </main>
    );
  }

  const chatData = liveChat || activeChat;
  const contact = !isGroup
    ? chatData.participantDetails?.[otherUid] || { name: 'PulseChat User', phoneNumber: '' }
    : { name: chatData.groupName || 'Group Chat', phoneNumber: `${chatData.participants?.length || 0} members` };

  // Check who else is currently typing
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

  const handleSendText = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    const body = text.trim();
    const quote = replyTo;
    setText('');
    setReplyTo(null);
    clearTimeout(typingTimeoutRef.current);
    setTypingStatus(activeChat.id, user.uid, false);

    await sendMessage(activeChat.id, user.uid, {
      text: body,
      type: 'text',
      replyTo: quote,
    });
  };

  const handleImageSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const mediaUrl = await uploadChatMedia(activeChat.id, file, file.name);
      await sendMessage(activeChat.id, user.uid, { type: 'image', mediaUrl, replyTo });
      setReplyTo(null);
    } catch (err) {
      alert('Image upload failed: ' + err.message);
    } finally {
      setUploading(false);
      e.target.value = '';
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
    <main className="flex-1 flex flex-col h-full relative">
      {/* Chat Header */}
      <header className="px-4 py-3 bg-slate-900/60 backdrop-blur-xl border-b border-white/10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="md:hidden p-2 -ml-2 rounded-xl hover:bg-white/10 text-slate-300"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="relative">
            <div
              className={`w-10 h-10 rounded-full bg-gradient-to-br ${theme.gradient} flex items-center justify-center font-bold text-white`}
            >
              {isGroup ? <Users className="w-5 h-5" /> : contact.name?.[0]?.toUpperCase() || '?'}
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

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((msg) => {
          const isMe = msg.senderId === user?.uid;
          const senderName = chatData.participantDetails?.[msg.senderId]?.name || 'User';
          const reactionsList = Object.values(msg.reactions || {});
          const myReaction = msg.reactions?.[user?.uid];

          return (
            <div
              key={msg.id}
              className={`group flex flex-col ${isMe ? 'items-end' : 'items-start'}`}
            >
              {/* Hover Action Bar (Reply + Quick Reactions) */}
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
                      text: msg.text || (msg.type === 'image' ? '📷 Photo' : '🎤 Voice Note'),
                      senderName: isMe ? 'You' : senderName,
                    })
                  }
                  title="Reply"
                  className="p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  <Reply className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Message Bubble */}
              <div
                className={`relative max-w-[75%] md:max-w-[65%] rounded-2xl px-4 py-2.5 shadow-md ${
                  isMe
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

                {msg.type === 'image' && msg.mediaUrl && (
                  <img
                    src={msg.mediaUrl}
                    alt="Shared media"
                    className="rounded-xl max-h-64 object-cover mb-1.5"
                  />
                )}

                {msg.type === 'audio' && msg.mediaUrl && (
                  <audio controls src={msg.mediaUrl} className="max-w-full h-9 my-1" />
                )}

                {msg.text && <p className="text-sm whitespace-pre-wrap break-words">{msg.text}</p>}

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

        <form onSubmit={handleSendText} className="flex items-center gap-2 max-w-4xl mx-auto">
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
            title="Send Image"
            className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 transition cursor-pointer disabled:opacity-50"
          >
            {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <ImageIcon className="w-5 h-5" />}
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
            {recording ? <Square className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          </button>

          <input
            type="text"
            value={text}
            onChange={handleTextChange}
            placeholder={recording ? 'Recording voice note...' : 'Type a message...'}
            disabled={recording}
            className="flex-1 bg-slate-800/80 border border-white/10 rounded-xl px-4 py-2.5 text-sm placeholder:text-slate-500 focus:outline-none focus:border-white/25"
          />

          <button
            type="submit"
            disabled={!text.trim() || recording}
            className={`p-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white transition cursor-pointer disabled:opacity-40`}
          >
            <Send className="w-5 h-5" />
          </button>
        </form>
      </div>
    </main>
  );
}