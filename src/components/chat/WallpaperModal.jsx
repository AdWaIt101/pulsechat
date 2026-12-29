// src/components/chat/WallpaperModal.jsx
import { useRef, useState } from 'react';
import { X, Upload, RotateCcw, Paintbrush, Loader2, Check } from 'lucide-react';
import { compressWallpaper } from '../../services/chatService';

export const WALLPAPER_PRESETS = [
  {
    id: 'midnight',
    name: 'Midnight Aurora',
    css: 'radial-gradient(circle at 20% 20%, rgba(99,102,241,0.35), transparent 50%), radial-gradient(circle at 80% 80%, rgba(34,211,238,0.28), transparent 50%), #020617',
  },
  {
    id: 'sunset',
    name: 'Neon Sunset',
    css: 'linear-gradient(135deg, #1e1b4b 0%, #4c1d95 45%, #831843 100%)',
  },
  {
    id: 'emerald',
    name: 'Deep Forest',
    css: 'radial-gradient(circle at 30% 10%, rgba(16,185,129,0.32), transparent 55%), linear-gradient(180deg, #022c22 0%, #020617 100%)',
  },
  {
    id: 'cyber',
    name: 'Cyber Grid',
    css: 'linear-gradient(rgba(56,189,248,0.08) 1px, transparent 1px) 0 0 / 28px 28px, linear-gradient(90deg, rgba(168,85,247,0.08) 1px, transparent 1px) 0 0 / 28px 28px, #090d16',
  },
  {
    id: 'amber',
    name: 'Warm Dusk',
    css: 'linear-gradient(135deg, #0f172a 0%, #3b0764 50%, #7c2d12 100%)',
  },
  {
    id: 'obsidian',
    name: 'Pure Obsidian',
    css: '#020617',
  },
];

export const getWallpaperStyle = (wallpaper) => {
  if (!wallpaper) return {};
  if (wallpaper.type === 'image' && wallpaper.url) {
    return {
      backgroundImage: `linear-gradient(rgba(2, 6, 23, 0.55), rgba(2, 6, 23, 0.65)), url(${wallpaper.url})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
    };
  }
  if (wallpaper.type === 'preset' && wallpaper.css) {
    return { background: wallpaper.css };
  }
  return {};
};

export default function WallpaperModal({ title = 'Customize Background', current, onSelect, onClose, theme }) {
  const fileRef = useRef(null);
  const [processing, setProcessing] = useState(false);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setProcessing(true);
    try {
      const url = await compressWallpaper(file);
      await onSelect({ type: 'image', url });
      onClose();
    } catch (err) {
      alert('Could not apply image: ' + err.message);
    } finally {
      setProcessing(false);
      e.target.value = '';
    }
  };

  const handlePreset = async (preset) => {
    await onSelect({ type: 'preset', id: preset.id, css: preset.css });
    onClose();
  };

  const handleReset = async () => {
    await onSelect(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl animate-modal-in space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Paintbrush className="w-5 h-5 text-cyan-400" />
            <h3 className="font-bold text-base">{title}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Preset Wallpapers */}
        <div>
          <p className="text-xs text-slate-400 mb-2.5">Presets</p>
          <div className="grid grid-cols-3 gap-2.5">
            {WALLPAPER_PRESETS.map((preset) => {
              const isSelected = current?.type === 'preset' && current?.id === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handlePreset(preset)}
                  style={{ background: preset.css }}
                  className={`h-20 rounded-2xl border p-2 flex flex-col justify-end text-left relative overflow-hidden transition hover:scale-[1.03] cursor-pointer ${
                    isSelected ? 'border-white ring-2 ring-cyan-400' : 'border-white/15'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-cyan-500 text-slate-950 flex items-center justify-center">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                  <span className="text-[11px] font-semibold text-white drop-shadow">
                    {preset.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Image Upload */}
        <div className="flex items-center gap-2">
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            onChange={handleUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={processing}
            onClick={() => fileRef.current?.click()}
            className={`flex-1 py-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50`}
          >
            {processing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {processing ? 'Applying...' : 'Upload Custom Photo'}
          </button>

          <button
            type="button"
            onClick={handleReset}
            title="Reset to Default"
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-sm flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset
          </button>
        </div>
      </div>
    </div>
  );
}