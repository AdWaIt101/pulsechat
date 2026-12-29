// src/components/moments/MomentsBar.jsx
import { useEffect, useRef, useState } from 'react';
import { Plus, X, Image as ImageIcon, Loader2, Sparkles } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { postMoment, subscribeToMoments, uploadChatMedia } from '../../services/chatService';

const BG_GRADIENTS = [
  'from-indigo-600 via-purple-600 to-cyan-500',
  'from-rose-500 via-pink-600 to-orange-400',
  'from-emerald-500 via-teal-600 to-cyan-500',
  'from-amber-500 via-orange-600 to-rose-500',
];

export default function MomentsBar({ theme }) {
  const { profile } = useAuth();
  const [moments, setMoments] = useState([]);
  const [showCreate, setShowCreate] = useState(false);
  const [activeMoment, setActiveMoment] = useState(null);

  const [momentText, setMomentText] = useState('');
  const [selectedBg, setSelectedBg] = useState(BG_GRADIENTS[0]);
  const [photoFile, setPhotoFile] = useState(null);
  const [posting, setPosting] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    return subscribeToMoments(setMoments);
  }, []);

  const handlePostMoment = async (e) => {
    e.preventDefault();
    if (!momentText.trim() && !photoFile) return;
    setPosting(true);
    try {
      let mediaUrl = '';
      if (photoFile) {
        mediaUrl = await uploadChatMedia('moments', photoFile, photoFile.name);
      }
      await postMoment(profile, {
        text: momentText,
        mediaUrl,
        bgGradient: selectedBg,
      });
      setMomentText('');
      setPhotoFile(null);
      setShowCreate(false);
    } catch (err) {
      alert('Could not post moment: ' + err.message);
    } finally {
      setPosting(false);
    }
  };

  const formatTime = (ts) => {
    if (!ts?.toDate) return 'Just now';
    return ts.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="flex-1 overflow-y-auto p-3 space-y-3">
      {/* Add Moment Card */}
      <button
        onClick={() => setShowCreate(true)}
        className="w-full flex items-center gap-3 p-3 rounded-2xl bg-slate-800/60 hover:bg-slate-800 border border-dashed border-white/20 hover:border-white/40 transition cursor-pointer text-left"
      >
        <div
          className={`w-11 h-11 rounded-full bg-gradient-to-br ${theme.gradient} flex items-center justify-center text-white shrink-0`}
        >
          <Plus className="w-5 h-5" />
        </div>
        <div>
          <p className="font-semibold text-sm text-white">Share a Moment</p>
          <p className="text-xs text-slate-400">Disappears after 24 hours</p>
        </div>
      </button>

      {/* Active Moments List */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-1">
          Recent Moments ({moments.length})
        </p>

        {moments.length === 0 ? (
          <div className="text-center py-10 px-4 text-slate-500">
            <Sparkles className="w-8 h-8 mx-auto mb-2 opacity-40" />
            <p className="text-sm">No active moments</p>
            <p className="text-xs mt-1">Be the first to share a 24h update.</p>
          </div>
        ) : (
          moments.map((m) => (
            <button
              key={m.id}
              onClick={() => setActiveMoment(m)}
              className="w-full flex items-center gap-3 p-2.5 rounded-2xl hover:bg-white/5 border border-transparent hover:border-white/10 transition-all duration-200 hover:translate-x-1 cursor-pointer text-left"
            >
              <div className={`p-[2px] rounded-full bg-gradient-to-tr ${theme.gradient} shrink-0`}>
                <div className="w-11 h-11 rounded-full bg-slate-900 flex items-center justify-center overflow-hidden border-2 border-slate-900">
                  {m.mediaUrl ? (
                    <img src={m.mediaUrl} alt={m.authorName} className="w-full h-full object-cover" />
                  ) : m.authorAvatar ? (
                    <img src={m.authorAvatar} alt={m.authorName} className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xs font-bold text-white">
                      {m.authorName?.[0]?.toUpperCase() || 'M'}
                    </span>
                  )}
                </div>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-sm truncate">
                    {m.uid === profile?.uid ? 'You' : m.authorName}
                  </span>
                  <span className="text-[11px] text-slate-400 shrink-0">
                    {formatTime(m.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-slate-400 truncate mt-0.5">
                  {m.text || '📷 Photo Moment'}
                </p>
              </div>
            </button>
          ))
        )}
      </div>

      {/* Create Moment Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl animate-modal-in">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-indigo-400" />
                <h3 className="font-bold text-base">Share a Moment</h3>
              </div>
              <button
                onClick={() => setShowCreate(false)}
                className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handlePostMoment} className="space-y-4">
              <div
                className={`rounded-2xl p-5 min-h-[140px] flex items-center justify-center text-center bg-gradient-to-br ${selectedBg}`}
              >
                <textarea
                  rows={3}
                  value={momentText}
                  onChange={(e) => setMomentText(e.target.value)}
                  placeholder="What's on your mind?"
                  className="w-full bg-transparent text-white placeholder:text-white/70 text-center font-medium text-base resize-none focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {BG_GRADIENTS.map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setSelectedBg(g)}
                      className={`w-6 h-6 rounded-full bg-gradient-to-br ${g} cursor-pointer ${
                        selectedBg === g ? 'ring-2 ring-white scale-110' : 'opacity-70'
                      }`}
                    />
                  ))}
                </div>

                <div>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={(e) => setPhotoFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    {photoFile ? 'Photo Ready' : 'Add Photo'}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={posting || (!momentText.trim() && !photoFile)}
                className={`w-full py-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white font-semibold text-sm cursor-pointer disabled:opacity-50`}
              >
                {posting ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Post Moment'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Full-Screen Moment Viewer */}
      {activeMoment && (
        <div
          onClick={() => setActiveMoment(null)}
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md min-h-[420px] rounded-3xl overflow-hidden relative flex flex-col justify-between shadow-2xl animate-modal-in bg-gradient-to-br ${
              activeMoment.bgGradient || theme.gradient
            }`}
          >
            <div className="p-4 bg-gradient-to-b from-black/60 to-transparent flex items-center justify-between z-10">
              <div>
                <p className="font-semibold text-sm text-white">{activeMoment.authorName}</p>
                <p className="text-[11px] text-white/75">{formatTime(activeMoment.createdAt)}</p>
              </div>
              <button
                onClick={() => setActiveMoment(null)}
                className="p-1.5 rounded-full bg-black/40 text-white hover:bg-black/60 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeMoment.mediaUrl && (
              <img
                src={activeMoment.mediaUrl}
                alt="Moment"
                className="absolute inset-0 w-full h-full object-cover"
              />
            )}

            {activeMoment.text && (
              <div className="relative z-10 p-6 mt-auto bg-gradient-to-t from-black/75 via-black/40 to-transparent">
                <p className="text-white text-center text-lg font-semibold drop-shadow">
                  {activeMoment.text}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}