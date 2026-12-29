// src/App.jsx
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import PhoneSignIn from './components/auth/PhoneSignIn';
import Sidebar from './components/sidebar/Sidebar';
import ChatWindow from './components/chat/ChatWindow';
import WallpaperModal, { getWallpaperStyle } from './components/chat/WallpaperModal';
import { subscribeToUserChats } from './services/chatService';

const THEMES = [
  {
    name: 'Cyber Indigo',
    gradient: 'from-indigo-500 via-purple-500 to-cyan-500',
    glow: 'bg-indigo-500/20',
  },
  {
    name: 'Neon Rose',
    gradient: 'from-rose-500 via-pink-500 to-orange-400',
    glow: 'bg-rose-500/20',
  },
  {
    name: 'Emerald Pulse',
    gradient: 'from-emerald-500 via-teal-500 to-cyan-400',
    glow: 'bg-emerald-500/20',
  },
  {
    name: 'Solar Amber',
    gradient: 'from-amber-500 via-orange-500 to-rose-500',
    glow: 'bg-amber-500/20',
  },
];

export default function App() {
  const { user, loading } = useAuth();
  const [chats, setChats] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [themeIndex, setThemeIndex] = useState(0);

  const [showHomeBgModal, setShowHomeBgModal] = useState(false);
  const [homeBg, setHomeBg] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('pulsechat_home_bg') || 'null');
    } catch {
      return null;
    }
  });

  const theme = THEMES[themeIndex];

  useEffect(() => {
    if (!user?.uid) {
      setChats([]);
      setActiveChat(null);
      return;
    }
    return subscribeToUserChats(user.uid, setChats);
  }, [user?.uid]);

  const handleSelectHomeBg = (wp) => {
    setHomeBg(wp);
    try {
      if (wp) localStorage.setItem('pulsechat_home_bg', JSON.stringify(wp));
      else localStorage.removeItem('pulsechat_home_bg');
    } catch {
      // Ignore storage quota errors
    }
  };

  if (loading) {
    return (
      <div className="h-screen bg-slate-950 text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
      </div>
    );
  }

  if (!user) {
    return <PhoneSignIn theme={theme} />;
  }

  return (
    <div
      style={getWallpaperStyle(homeBg)}
      className="h-screen w-screen bg-slate-950 text-slate-100 flex overflow-hidden relative"
    >
      {/* Dynamic Floating Neon Orbs (only shown on default background) */}
      {!homeBg && (
        <>
          <div
            className={`absolute -top-24 right-1/4 w-96 h-96 ${theme.glow} rounded-full blur-3xl pointer-events-none transition-colors duration-700 animate-float`}
          />
          <div
            className={`absolute -bottom-24 left-1/4 w-80 h-80 ${theme.glow} rounded-full blur-3xl pointer-events-none transition-colors duration-700 animate-float-delayed opacity-75`}
          />
        </>
      )}

      <div className="relative z-10 flex w-full h-full">
        <Sidebar
          chats={chats}
          activeChat={activeChat}
          onSelectChat={setActiveChat}
          theme={theme}
          onCycleTheme={() => setThemeIndex((i) => (i + 1) % THEMES.length)}
          onOpenHomeBg={() => setShowHomeBgModal(true)}
        />
        <ChatWindow
          activeChat={activeChat}
          onBack={() => setActiveChat(null)}
          theme={theme}
          onOpenHomeBg={() => setShowHomeBgModal(true)}
        />
      </div>

      {showHomeBgModal && (
        <WallpaperModal
          title="Home Screen Background"
          current={homeBg}
          onSelect={handleSelectHomeBg}
          onClose={() => setShowHomeBgModal(false)}
          theme={theme}
        />
      )}
    </div>
  );
}