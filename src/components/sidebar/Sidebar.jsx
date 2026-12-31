// src/components/sidebar/Sidebar.jsx
import { useEffect, useRef, useState } from 'react';
import {
  Search,
  UserPlus,
  Users,
  LogOut,
  Palette,
  Paintbrush,
  X,
  Loader2,
  MessageSquare,
  Plus,
  Sparkles,
  Bell,
  BellOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  findUserByContact,
  getOrCreateDirectChat,
  createGroupChat,
  subscribeToDirectoryUsers,
} from '../../services/chatService';
import ProfileModal from '../profile/ProfileModal';
import MomentsBar from '../moments/MomentsBar';

export default function Sidebar({
  chats,
  activeChat,
  onSelectChat,
  theme,
  onCycleTheme,
  onOpenHomeBg,
}) {
  const { user, profile, logout } = useAuth();
  const [activeTab, setActiveTab] = useState('chats');
  const [search, setSearch] = useState('');
  const [panelMode, setPanelMode] = useState(null);
  const [showProfile, setShowProfile] = useState(false);
  const [notifStatus, setNotifStatus] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'denied'
  );

  const [lookupContact, setLookupContact] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);

  const [groupName, setGroupName] = useState('');
  const [groupContact, setGroupContact] = useState('');
  const [groupMembers, setGroupMembers] = useState([]);
  const [directoryUsers, setDirectoryUsers] = useState([]);

  const searchInputRef = useRef(null);

  useEffect(() => {
    if (!user?.uid) return;
    return subscribeToDirectoryUsers(user.uid, setDirectoryUsers);
  }, [user?.uid]);

  // Ctrl+K / Cmd+K shortcut to jump straight to chat search
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (activeTab === 'moments') setActiveTab('chats');
        setTimeout(() => searchInputRef.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab]);

  const handleToggleNotifications = async () => {
    if (typeof Notification === 'undefined') {
      alert('Desktop notifications are not supported in this browser.');
      return;
    }
    if (Notification.permission === 'granted') {
      alert('Desktop notifications are already enabled!');
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifStatus(perm);
  };

  const isChatUnread = (chat) => {
    if (!chat.lastSenderId || chat.lastSenderId === user?.uid) return false;
    if (activeChat?.id === chat.id) return false;
    const updatedMs = chat.updatedAt?.toMillis?.() || 0;
    const lastReadMs = chat.lastReadAt?.[user?.uid]?.toMillis?.() || 0;
    return updatedMs > lastReadMs;
  };

  const unreadDirectCount = chats.filter((c) => c.type !== 'group' && isChatUnread(c)).length;
  const unreadGroupCount = chats.filter((c) => c.type === 'group' && isChatUnread(c)).length;

  const getChatMeta = (chat) => {
    if (chat.type === 'group') {
      return {
        name: chat.groupName || 'Unnamed Group',
        subtitle: `${chat.participants?.length || 0} members`,
        avatar: '',
        isGroup: true,
      };
    }
    const otherUid = chat.participants?.find((uid) => uid !== user?.uid);
    const other = chat.participantDetails?.[otherUid] || {
      name: 'Unknown User',
      phoneNumber: '',
      email: '',
      avatar: '',
    };
    return {
      name: other.name,
      subtitle: other.phoneNumber || other.email || 'PulseChat user',
      avatar: other.avatar || '',
      isGroup: false,
    };
  };

  const tabChats = chats.filter((chat) =>
    activeTab === 'groups' ? chat.type === 'group' : chat.type !== 'group'
  );

  const filteredChats = tabChats.filter((chat) => {
    const meta = getChatMeta(chat);
    const q = search.toLowerCase();
    return (
      meta.name?.toLowerCase().includes(q) ||
      meta.subtitle?.toLowerCase().includes(q)
    );
  });

  const openDirectChatWith = async (targetUser) => {
    const myProfile = profile || {
      uid: user.uid,
      name: user.displayName || 'PulseChat User',
      phoneNumber: user.phoneNumber || '',
      email: user.email || '',
      avatar: user.photoURL || '',
    };
    const chatId = await getOrCreateDirectChat(myProfile, targetUser);
    setActiveTab('chats');
    onSelectChat({
      id: chatId,
      type: 'direct',
      participants: [myProfile.uid, targetUser.uid],
      participantDetails: {
        [myProfile.uid]: myProfile,
        [targetUser.uid]: targetUser,
      },
    });
    setPanelMode(null);
    setLookupContact('');
  };

  const handleStartNewChat = async (e) => {
    e.preventDefault();
    setLookupError('');
    const clean = lookupContact.trim();
    if (!clean) return;

    setLookupLoading(true);
    try {
      const targetUser = await findUserByContact(clean);
      if (!targetUser) {
        setLookupError('No PulseChat account found with that phone or email.');
        return;
      }
      if (targetUser.uid === user?.uid) {
        setLookupError("You can't start a chat with yourself.");
        return;
      }
      await openDirectChatWith(targetUser);
    } catch (err) {
      setLookupError(err.message || 'Could not start chat.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleAddGroupMember = async () => {
    setLookupError('');
    const clean = groupContact.trim();
    if (!clean) return;

    setLookupLoading(true);
    try {
      const found = await findUserByContact(clean);
      if (!found) {
        setLookupError('No PulseChat account found with that phone or email.');
        return;
      }
      if (found.uid === user?.uid) {
        setLookupError('You are automatically added to the group.');
        return;
      }
      if (groupMembers.some((m) => m.uid === found.uid)) {
        setLookupError('Member already added.');
        return;
      }
      setGroupMembers((prev) => [...prev, found]);
      setGroupContact('');
    } catch (err) {
      setLookupError(err.message || 'Lookup failed.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    setLookupError('');
    if (!groupName.trim()) return setLookupError('Enter a group name.');
    if (groupMembers.length === 0) return setLookupError('Add at least one member.');

    const myProfile = profile || {
      uid: user.uid,
      name: user.displayName || 'PulseChat User',
      phoneNumber: user.phoneNumber || '',
      email: user.email || '',
      avatar: user.photoURL || '',
    };

    setLookupLoading(true);
    try {
      const newGroup = await createGroupChat(myProfile, groupName, groupMembers);
      setActiveTab('groups');
      onSelectChat(newGroup);
      setPanelMode(null);
      setGroupName('');
      setGroupMembers([]);
    } catch (err) {
      setLookupError(err.message || 'Failed to create group.');
    } finally {
      setLookupLoading(false);
    }
  };

  const formatTime = (timestamp) => {
    if (!timestamp?.toDate) return '';
    return timestamp.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <aside
      className={`${
        activeChat ? 'hidden md:flex' : 'flex'
      } w-full md:w-80 lg:w-96 flex-col bg-slate-900/60 backdrop-blur-xl border-r border-white/10 h-full`}
    >
      {/* Top Profile Header */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2">
        <div
          onClick={() => setShowProfile(true)}
          className="flex items-center gap-3 min-w-0 cursor-pointer hover:opacity-80"
        >
          <div
            className={`w-10 h-10 rounded-full bg-gradient-to-br ${theme.gradient} flex items-center justify-center font-bold text-white shrink-0 overflow-hidden`}
          >
            {profile?.avatar ? (
              <img src={profile.avatar} alt={profile.name} className="w-full h-full object-cover" />
            ) : (
              profile?.name?.[0]?.toUpperCase() || 'P'
            )}
          </div>
          <div className="min-w-0">
            <h2 className="font-semibold text-sm truncate">{profile?.name || 'PulseChat'}</h2>
            <p className="text-xs text-slate-400 truncate">
              {profile?.vibe || profile?.phoneNumber || profile?.email || 'Guest Demo'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            onClick={() => {
              setLookupError('');
              setPanelMode(panelMode === 'direct' ? null : 'direct');
            }}
            title="New Chat"
            className={`p-2 rounded-xl transition cursor-pointer ${
              panelMode === 'direct' ? 'bg-white/15 text-white' : 'hover:bg-white/10 text-slate-300'
            }`}
          >
            <UserPlus className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setLookupError('');
              setPanelMode(panelMode === 'group' ? null : 'group');
            }}
            title="New Group Chat"
            className={`p-2 rounded-xl transition cursor-pointer ${
              panelMode === 'group' ? 'bg-white/15 text-white' : 'hover:bg-white/10 text-slate-300'
            }`}
          >
            <Users className="w-4 h-4" />
          </button>
          <button
            onClick={handleToggleNotifications}
            title={notifStatus === 'granted' ? 'Notifications Enabled' : 'Enable Desktop Notifications'}
            className={`p-2 rounded-xl transition cursor-pointer ${
              notifStatus === 'granted'
                ? 'text-emerald-400 hover:bg-white/10'
                : 'text-slate-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            {notifStatus === 'granted' ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
          </button>
          <button
            onClick={onCycleTheme}
            title={`Theme: ${theme.name}`}
            className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
          >
            <Palette className="w-4 h-4" />
          </button>
          {onOpenHomeBg && (
            <button
              onClick={onOpenHomeBg}
              title="Home Screen Background"
              className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer"
            >
              <Paintbrush className="w-4 h-4" />
            </button>
          )}
          <button
            onClick={logout}
            title="Sign Out"
            className="p-2 rounded-xl hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3-Tab Navigation Bar: Chats | Groups | Moments */}
      <div className="p-2 border-b border-white/10 grid grid-cols-3 gap-1 bg-slate-950/30">
        {[
          { id: 'chats', label: 'Chats', icon: MessageSquare, badge: unreadDirectCount },
          { id: 'groups', label: 'Groups', icon: Users, badge: unreadGroupCount },
          { id: 'moments', label: 'Moments', icon: Sparkles, badge: 0 },
        ].map(({ id, label, icon: Icon, badge }) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer relative ${
                isActive
                  ? `bg-gradient-to-r ${theme.gradient} text-white shadow`
                  : 'text-slate-400 hover:text-white hover:bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
              {badge > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-cyan-400 text-slate-950">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Direct Chat Panel + People Directory */}
      {panelMode === 'direct' && (
        <form onSubmit={handleStartNewChat} className="p-3 bg-slate-800/70 border-b border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-300">Start chat by phone or email</p>
            <button type="button" onClick={() => setPanelMode(null)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={lookupContact}
              onChange={(e) => setLookupContact(e.target.value)}
              placeholder="+91... or email@gmail.com"
              className="flex-1 bg-slate-900/80 border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-white/30"
              required
            />
            <button
              type="submit"
              disabled={lookupLoading}
              className={`px-3 py-2 rounded-xl bg-gradient-to-r ${theme.gradient} text-xs font-semibold text-white cursor-pointer disabled:opacity-50`}
            >
              {lookupLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Chat'}
            </button>
          </div>
          {lookupError && <p className="text-xs text-rose-400">{lookupError}</p>}

          {directoryUsers.length > 0 && (
            <div className="pt-2 border-t border-white/10 space-y-1 max-h-40 overflow-y-auto">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                People on PulseChat
              </p>
              {directoryUsers.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => openDirectChatWith(u)}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-white/10 text-left text-xs transition cursor-pointer"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-6 h-6 rounded-full bg-slate-700 overflow-hidden flex items-center justify-center text-[10px] font-bold text-white shrink-0">
                      {u.avatar ? (
                        <img src={u.avatar} alt={u.name} className="w-full h-full object-cover" />
                      ) : (
                        u.name?.[0]?.toUpperCase() || '?'
                      )}
                    </div>
                    <span className="truncate font-medium text-slate-200">{u.name}</span>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      u.online ? 'bg-emerald-400' : 'bg-slate-600'
                    }`}
                  />
                </button>
              ))}
            </div>
          )}
        </form>
      )}

      {/* Group Chat Panel */}
      {panelMode === 'group' && (
        <form onSubmit={handleCreateGroup} className="p-3 bg-slate-800/70 border-b border-white/10 space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-300">Create Group Chat</p>
            <button type="button" onClick={() => setPanelMode(null)} className="text-slate-400 hover:text-white cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <input
            type="text"
            value={groupName}
            onChange={(e) => setGroupName(e.target.value)}
            placeholder="Group Name (e.g., Squad)"
            className="w-full bg-slate-900/80 border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-white/30"
            required
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={groupContact}
              onChange={(e) => setGroupContact(e.target.value)}
              placeholder="+91... or email@gmail.com"
              className="flex-1 bg-slate-900/80 border border-white/10 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-white/30"
            />
            <button
              type="button"
              onClick={handleAddGroupMember}
              disabled={lookupLoading}
              className="px-2.5 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-xs text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {groupMembers.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {groupMembers.map((m) => (
                <span
                  key={m.uid}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[11px]"
                >
                  {m.name}
                  <button
                    type="button"
                    onClick={() => setGroupMembers((prev) => prev.filter((x) => x.uid !== m.uid))}
                    className="hover:text-rose-400 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {directoryUsers.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-1">
              {directoryUsers
                .filter((u) => !groupMembers.some((m) => m.uid === u.uid))
                .slice(0, 6)
                .map((u) => (
                  <button
                    key={u.uid}
                    type="button"
                    onClick={() => setGroupMembers((prev) => [...prev, u])}
                    className="px-2 py-0.5 rounded-full bg-slate-900/80 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 cursor-pointer"
                  >
                    + {u.name}
                  </button>
                ))}
            </div>
          )}

          {lookupError && <p className="text-xs text-rose-400">{lookupError}</p>}

          <button
            type="submit"
            disabled={lookupLoading}
            className={`w-full py-2 rounded-xl bg-gradient-to-r ${theme.gradient} text-xs font-semibold text-white cursor-pointer disabled:opacity-50`}
          >
            {lookupLoading ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Create Group'}
          </button>
        </form>
      )}

      {/* Tab Content */}
      {activeTab === 'moments' ? (
        <MomentsBar theme={theme} />
      ) : (
        <>
          {/* Search Bar */}
          <div className="p-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                ref={searchInputRef}
                type="text"
                placeholder={activeTab === 'groups' ? 'Search groups... (Ctrl+K)' : 'Search chats... (Ctrl+K)'}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-slate-800/60 border border-white/10 rounded-xl pl-10 pr-4 py-2 text-sm placeholder:text-slate-500 focus:outline-none focus:border-white/25"
              />
            </div>
          </div>

          {/* Chat / Group List */}
          <div className="flex-1 overflow-y-auto px-2 space-y-1">
            {filteredChats.length === 0 ? (
              <div className="text-center py-12 px-4 text-slate-500">
                {activeTab === 'groups' ? (
                  <>
                    <Users className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <p className="text-sm">No groups yet</p>
                    <button
                      onClick={() => setPanelMode('group')}
                      className="mt-3 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs text-white cursor-pointer"
                    >
                      Create a Group
                    </button>
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-40" />
                    <p className="text-sm">No direct chats yet</p>
                    <p className="text-xs mt-1">Click the + icon above to start chatting.</p>
                  </>
                )}
              </div>
            ) : (
              filteredChats.map((chat) => {
                const meta = getChatMeta(chat);
                const isActive = activeChat?.id === chat.id;
                const unread = isChatUnread(chat);

                return (
                  <button
                    key={chat.id}
                    onClick={() => onSelectChat(chat)}
                    className={`w-full flex items-center gap-3 p-3 rounded-2xl text-left transition-all duration-200 hover:translate-x-1 cursor-pointer ${
                      isActive
                        ? 'bg-white/10 border border-white/15'
                        : 'hover:bg-white/5 border border-transparent'
                    }`}
                  >
                    <div
                      className={`w-11 h-11 rounded-full bg-gradient-to-br ${theme.gradient} flex items-center justify-center font-bold text-white shrink-0 overflow-hidden`}
                    >
                      {meta.isGroup ? (
                        <Users className="w-5 h-5" />
                      ) : meta.avatar ? (
                        <img src={meta.avatar} alt={meta.name} className="w-full h-full object-cover" />
                      ) : (
                        meta.name?.[0]?.toUpperCase() || '?'
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-sm truncate ${unread ? 'font-bold text-white' : 'font-medium'}`}>
                          {meta.name}
                        </span>
                        <span className={`text-[11px] shrink-0 ${unread ? 'text-cyan-400 font-semibold' : 'text-slate-400'}`}>
                          {formatTime(chat.updatedAt)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className={`text-xs truncate ${unread ? 'text-slate-200 font-medium' : 'text-slate-400'}`}>
                          {chat.lastMessage || meta.subtitle}
                        </p>
                        {unread && <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shrink-0 shadow shadow-cyan-400/60" />}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </>
      )}

      {showProfile && <ProfileModal onClose={() => setShowProfile(false)} theme={theme} />}
    </aside>
  );
}