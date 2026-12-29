// src/components/chat/PollModal.jsx
import { useState } from 'react';
import { X, Plus, BarChart2 } from 'lucide-react';

export default function PollModal({ onClose, onCreatePoll, theme }) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);

  const updateOption = (index, value) => {
    setOptions((prev) => prev.map((opt, i) => (i === index ? value : opt)));
  };

  const addOption = () => {
    if (options.length < 5) setOptions((prev) => [...prev, '']);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const validOptions = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim() || validOptions.length < 2) return;
    onCreatePoll(question.trim(), validOptions);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-white/15 rounded-3xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-cyan-400" />
            <h3 className="font-bold text-base">Create Poll</h3>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Question</label>
            <input
              type="text"
              placeholder="Where should we meet?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full bg-slate-800/80 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-white/30"
              required
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs text-slate-400">Options (min 2)</label>
            {options.map((opt, idx) => (
              <input
                key={idx}
                type="text"
                placeholder={`Option ${idx + 1}`}
                value={opt}
                onChange={(e) => updateOption(idx, e.target.value)}
                className="w-full bg-slate-800/80 border border-white/10 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:border-white/30"
                required={idx < 2}
              />
            ))}
            {options.length < 5 && (
              <button
                type="button"
                onClick={addOption}
                className="flex items-center gap-1 text-xs text-cyan-400 hover:text-cyan-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add option
              </button>
            )}
          </div>

          <button
            type="submit"
            className={`w-full py-2.5 mt-2 rounded-xl bg-gradient-to-r ${theme.gradient} text-white font-semibold text-sm cursor-pointer`}
          >
            Send Poll
          </button>
        </form>
      </div>
    </div>
  );
}