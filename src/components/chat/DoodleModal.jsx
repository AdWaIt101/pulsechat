// src/components/chat/DoodleModal.jsx
import { useEffect, useRef, useState } from 'react';
import { X, Eraser, Send, PenTool } from 'lucide-react';

const COLORS = ['#38bdf8', '#a855f7', '#f43f5e', '#10b981', '#facc15', '#ffffff'];

export default function DoodleModal({ onClose, onSendDoodle, theme }) {
  const canvasRef = useRef(null);
  const [drawing, setDrawing] = useState(false);
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(4);

  const fillBackground = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    fillBackground();
  }, []);

  const getCoords = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: ((clientX - rect.left) / rect.width) * canvas.width,
      y: ((clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const startDraw = (e) => {
    e.preventDefault();
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    setDrawing(true);
  };

  const draw = (e) => {
    if (!drawing) return;
    e.preventDefault();
    const ctx = canvasRef.current.getContext('2d');
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const endDraw = () => setDrawing(false);

  const handleSend = () => {
    canvasRef.current.toBlob((blob) => {
      if (blob) onSendDoodle(blob);
      onClose();
    }, 'image/png');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-5 shadow-2xl animate-modal-in space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PenTool className="w-5 h-5 text-cyan-400" />
            <h3 className="font-bold text-base">Neon Doodle Pad</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <canvas
          ref={canvasRef}
          width={420}
          height={300}
          onMouseDown={startDraw}
          onMouseMove={draw}
          onMouseUp={endDraw}
          onMouseLeave={endDraw}
          onTouchStart={startDraw}
          onTouchMove={draw}
          onTouchEnd={endDraw}
          className="w-full rounded-2xl border border-white/15 cursor-crosshair touch-none"
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                style={{ backgroundColor: c }}
                className={`w-6 h-6 rounded-full cursor-pointer transition ${
                  color === c ? 'ring-2 ring-white scale-110' : 'opacity-75'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="range"
              min="2"
              max="14"
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
              className="w-16 accent-cyan-400"
            />
            <button
              type="button"
              onClick={fillBackground}
              title="Clear Canvas"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <Eraser className="w-4 h-4" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSend}
          className={`w-full py-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer`}
        >
          <Send className="w-4 h-4" />
          Send Doodle
        </button>
      </div>
    </div>
  );
}