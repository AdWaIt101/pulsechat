// src/App.jsx
import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from './context/AuthContext';
import { subscribeToUserChats } from './services/chatService';
import PhoneSignIn from './components/auth/PhoneSignIn';
import Sidebar from './components/sidebar/Sidebar';
import ChatWindow from './components/chat/ChatWindow';

const THEMES = [
  { name: 'Electric Indigo', gradient: 'from-indigo-500 to-cyan-500', glow: 'bg-indigo-600/20' },
  { name: 'Emerald Cyber', gradient: 'from-emerald-500 to-teal-400', glow: 'bg-emerald-600/20' },
  { name: 'Sunset Rose', gradient: 'from-rose-500 to-orange-400', glow: 'bg-rose-600/20' },
  { name: 'Ocean Cyan', gradient: 'from-sky-500 to-blue-600', glow: 'bg-sky-600/20' },
];

export default function App() {
  const { user, loading } = useAuth();
  const [chats, setChats] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [themeIndex, setThemeIndex] = useState(0);

  const theme = THEMES[themeIndex];

  useEffect(() => {
    if (!user?.uid) {
      setChats([]);
      setActiveChat(null);
      return;
    }
    const unsubscribe = subscribeToUserChats(user.uid, (userChats) => {
      setChats(userChats);
    });
    return () => unsubscribe();
  }, [user?.uid]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 text-white flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
      </div>
    );
  }

  if (!user) {
    return <PhoneSignIn />;
  }

  return (
    <div className="h-screen w-screen bg-slate-950 text-slate-100 flex overflow-hidden relative">
      {/* Dynamic Floating Neon Orbs */}
      <div
        className={`absolute -top-24 right-1/4 w-96 h-96 ${theme.glow} rounded-full blur-3xl pointer-events-none transition-colors duration-700 animate-float`}
      />
      <div
        className={`absolute -bottom-24 left-1/4 w-80 h-80 ${theme.glow} rounded-full blur-3xl pointer-events-none transition-colors duration-700 animate-float-delayed opacity-75`}
      />
     

      <div className="flex w-full h-full relative z-10">
        <Sidebar
          chats={chats}
          activeChat={activeChat}
          onSelectChat={setActiveChat}
          theme={theme}
          onCycleTheme={() => setThemeIndex((i) => (i + 1) % THEMES.length)}
        />
        <ChatWindow
          activeChat={activeChat}
          onBack={() => setActiveChat(null)}
          theme={theme}
        />
      </div>
    </div>
  );
}