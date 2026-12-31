// src/components/auth/PhoneSignIn.jsx
import { useState } from 'react';
import { RecaptchaVerifier, signInWithPhoneNumber } from 'firebase/auth';
import { Sparkles, Phone, User, Loader2, ArrowRight, ShieldCheck } from 'lucide-react';
import { auth } from '../../services/firebase';
import { useAuth } from '../../context/AuthContext';

export default function PhoneSignIn({ theme }) {
  const { signInWithGoogle, signInAsGuest, ensureUserProfile } = useAuth();
  const [mode, setMode] = useState('quick'); // 'quick' | 'phone'
  const [guestName, setGuestName] = useState('');

  // Phone OTP state
  const [phone, setPhone] = useState('+91');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [confirmation, setConfirmation] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const formatAuthError = (err) => {
    if (err.code === 'auth/operation-not-allowed') {
      return 'Enable this sign-in provider in Firebase Console → Authentication → Sign-in method.';
    }
    if (err.code === 'auth/popup-closed-by-user') {
      return 'Sign-in popup was closed before completing.';
    }
    return err.message || 'Authentication failed.';
  };

  const handleGoogleLogin = async () => {
    setError('');
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGuestLogin = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await signInAsGuest(guestName);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (!window.recaptchaVerifier) {
        window.recaptchaVerifier = new RecaptchaVerifier(auth, 'recaptcha-container', {
          size: 'invisible',
        });
      }
      const result = await signInWithPhoneNumber(
        auth,
        phone.replace(/\s+/g, ''),
        window.recaptchaVerifier
      );
      setConfirmation(result);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const cred = await confirmation.confirm(otp.trim());
      await ensureUserProfile(cred.user, { name: name.trim() || 'PulseChat User' });
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Ambient Orbs */}
      <div className={`absolute -top-32 left-1/4 w-96 h-96 ${theme.glow} rounded-full blur-3xl pointer-events-none`} />
      <div className={`absolute -bottom-32 right-1/4 w-96 h-96 ${theme.glow} rounded-full blur-3xl pointer-events-none opacity-75`} />

      <div className="relative z-10 w-full max-w-md bg-slate-900/75 backdrop-blur-2xl border border-white/15 rounded-3xl p-7 shadow-2xl space-y-6">
        {/* Logo Header */}
        <div className="text-center space-y-2">
          <div
            className={`w-14 h-14 rounded-2xl bg-gradient-to-br ${theme.gradient} flex items-center justify-center mx-auto shadow-lg`}
          >
            <Sparkles className="w-7 h-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">PulseChat</h1>
          <p className="text-xs text-slate-400">
            Real-time messaging, WebRTC calls, Moments, Ghost mode & Neon doodles
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-950/60 border border-white/10">
          <button
            type="button"
            onClick={() => {
              setMode('quick');
              setError('');
            }}
            className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              mode === 'quick' ? `bg-gradient-to-r ${theme.gradient} text-white` : 'text-slate-400 hover:text-white'
            }`}
          >
            Quick Access
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('phone');
              setError('');
            }}
            className={`py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
              mode === 'phone' ? `bg-gradient-to-r ${theme.gradient} text-white` : 'text-slate-400 hover:text-white'
            }`}
          >
            Phone OTP
          </button>
        </div>

        {mode === 'quick' ? (
          <div className="space-y-4">
            {/* Google Sign-In */}
            <button
              type="button"
              disabled={busy}
              onClick={handleGoogleLogin}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2.5 transition cursor-pointer disabled:opacity-50 shadow-lg"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                  />
                </svg>
              )}
              Continue with Google
            </button>

            <div className="flex items-center gap-3 text-[11px] text-slate-500">
              <div className="h-px flex-1 bg-white/10" />
              <span>OR TRY INSTANT DEMO</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>

            {/* Instant Guest Demo */}
            <form onSubmit={handleGuestLogin} className="space-y-2.5">
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Optional nickname (e.g., Alex)"
                  className="w-full bg-slate-800/80 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm placeholder:text-slate-500 focus:outline-none focus:border-white/30"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className={`w-full py-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50`}
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                Continue as Guest
              </button>
            </form>
          </div>
        ) : !confirmation ? (
          <form onSubmit={handleSendOtp} className="space-y-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Display Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="w-full bg-slate-800/80 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-white/30"
                required
              />
            </div>
            <div>
              <label className="text-xs text-slate-400 block mb-1">Phone Number</label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+919876543210"
                  className="w-full bg-slate-800/80 border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-white/30"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className={`w-full py-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50`}
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Send Verification Code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-3">
            <div>
              <label className="text-xs text-slate-400 block mb-1">Enter 6-Digit OTP</label>
              <input
                type="text"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                className="w-full bg-slate-800/80 border border-white/10 rounded-xl px-4 py-2.5 text-center tracking-widest text-lg font-bold focus:outline-none focus:border-white/30"
                required
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className={`w-full py-2.5 rounded-xl bg-gradient-to-r ${theme.gradient} text-white font-semibold text-sm cursor-pointer disabled:opacity-50`}
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : 'Verify & Sign In'}
            </button>
          </form>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          <span>Secured by Firebase Authentication</span>
        </div>

        <div id="recaptcha-container" />
      </div>
    </div>
  );
}