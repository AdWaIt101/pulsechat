// src/components/profile/ProfileModal.jsx
import { useRef, useState } from 'react';
import { X, Camera, Loader2, Check } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { uploadAvatar, updateUserProfile } from '../../services/chatService';

const VIBE_PRESETS = ['🎧 Coding', '☕ Coffee break', '🎮 Gaming', '🌙 Busy', '✨ Vibing', '🚀 Building'];

export default function ProfileModal({ onClose, theme }) {
  const { user, profile } = useAuth();
  const [name, setName] = useState(profile?.name || '');
  const [vibe, setVibe] = useState(profile?.vibe || '');
  const [avatarPreview, setAvatarPreview] = useState(profile?.avatar || '');
  const [avatarFile, setAvatarFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef(null);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      let avatarUrl = profile?.avatar || '';
      if (avatarFile) {
        avatarUrl = await uploadAvatar(user.uid, avatarFile);
      }
      await updateUserProfile(user.uid, {
        name: name.trim(),
        vibe: vibe.trim(),
        avatar: avatarUrl,
      });
      onClose();
    } catch (err) {
      alert('Failed to update profile: ' + err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl animate-modal-in">
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-bold text-lg">Edit Profile & Vibe</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          {/* Avatar Upload */}
          <div className="flex flex-col items-center gap-2">
            <div className="relative">
              <div
                className={`w-20 h-20 rounded-full bg-gradient-to-br ${theme.gradient} flex items-center justify-center text-2xl font-bold text-white overflow-hidden border-2 border-white/20`}
              >
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Avatar" className="w-full h-full object-cover" />
                ) : (
                  name?.[0]?.toUpperCase() || 'P'
                )}
              </div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="absolute bottom-0 right-0 p-1.5 rounded-full bg-slate-800 border border-white/20 text-white hover:bg-slate-700 cursor-pointer"
                title="Change Profile Photo"
              >
                <Camera className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-400">{profile?.phoneNumber}</p>
          </div>

          {/* Display Name */}
          <div>
            <label className="text-xs text-slate-400 block mb-1">Display Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-800/80 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-white/30"
              required
            />
          </div>

          {/* Mood / Vibe Status */}
          <div>
            <label className="text-xs text-slate-400 block mb-1">Mood / Vibe Status</label>
            <input
              type="text"
              value={vibe}
              onChange={(e) => setVibe(e.target.value)}
              placeholder="e.g., 🎧 Coding late"
              maxLength={30}
              className="w-full bg-slate-800/80 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-white/30"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {VIBE_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setVibe(preset)}
                  className={`px-2.5 py-1 rounded-full text-xs border transition cursor-pointer ${
                    vibe === preset
                      ? 'bg-white/15 border-white/40 text-white'
                      : 'bg-slate-800/60 border-white/10 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className={`w-full py-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50`}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </form>
      </div>
    </div>
  );
}