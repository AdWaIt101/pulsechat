// src/components/profile/ProfileModal.jsx
import { useState } from 'react';
import { X, Save, Loader2, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function ProfileModal({ onClose, theme }) {
  const { profile, updateUserProfile } = useAuth();
  const [name, setName] = useState(profile?.name || '');
  const [about, setAbout] = useState(profile?.about || 'Hey there! I am using PulseChat.');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await updateUserProfile({ name: name.trim(), about: about.trim() });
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
          <div className="flex items-center gap-2">
            <User className="w-5 h-5 text-indigo-400" />
            <h3 className="font-bold text-base">Edit Profile</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="flex items-center gap-4 pb-2">
            <div className={`w-14 h-14 rounded-full bg-gradient-to-br ${theme.gradient} flex items-center justify-center text-xl font-bold text-white`}>
              {name?.[0]?.toUpperCase() || 'P'}
            </div>
            <div>
              <p className="text-sm font-medium">{profile?.phoneNumber}</p>
              <p className="text-xs text-slate-400">Verified Phone Account</p>
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Display Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-800/80 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-white/30"
              required
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">About</label>
            <input
              type="text"
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              className="w-full bg-slate-800/80 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-white/30"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className={`w-full py-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50`}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Save className="w-4 h-4" /> Save Changes</>}
          </button>
        </form>
      </div>
    </div>
 
);
}