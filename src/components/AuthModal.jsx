import React, { useState } from 'react';
import { X, Mail, CheckCircle2, ShieldCheck, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';

export function AuthModal() {
  const { authModalOpen, setAuthModalOpen, signInWithGoogle, signInWithMagicLink } = useApp();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [sentEmail, setSentEmail] = useState('');
  const [error, setError] = useState('');

  if (!authModalOpen) return null;

  const handleClose = () => {
    setAuthModalOpen(false);
    setError('');
    setSentEmail('');
    setEmail('');
  };

  const handleGoogle = async () => {
    setError('');
    const err = await signInWithGoogle();
    if (err) setError(err);
  };

  const handleMagicLink = async (e) => {
    e.preventDefault();
    const cleaned = email.trim();
    if (!cleaned || !cleaned.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    setError('');
    setSending(true);
    const res = await signInWithMagicLink(cleaned);
    setSending(false);
    if (res?.error) {
      setError(res.error);
    } else {
      setSentEmail(cleaned);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="glass-panel w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-5 animate-slide-up">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="auth-modal-title" className="text-lg font-extrabold text-zinc-950 dark:text-white">
              Sign in to YouTube Cinema
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Sync Watch History, Watch Later, Playlists, Followed Channels &amp; Interests across your phone and laptop.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="btn-ghost p-1.5"
            aria-label="Close sign in dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Primary: Google OAuth */}
        <button
          type="button"
          onClick={handleGoogle}
          className="flex w-full items-center justify-center gap-3 rounded-xl bg-white text-zinc-900 border border-zinc-200 px-4 py-3 text-sm font-semibold shadow-sm hover:bg-zinc-100 transition-colors"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.55-5.17 3.55-8.65z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.29A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.29v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.39l4.01-3.1z"
            />
            <path
              fill="#EA4335"
              d="M12 4.76c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.61l4.01 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
            />
          </svg>
          Continue with Google
        </button>

        {/* Divider */}
        <div className="relative flex items-center">
          <div className="flex-1 border-t border-zinc-200 dark:border-white/10" />
          <span className="px-3 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
            or passwordless email
          </span>
          <div className="flex-1 border-t border-zinc-200 dark:border-white/10" />
        </div>

        {/* Fallback: Email Magic Link (works even inside WhatsApp/in-app browsers) */}
        {sentEmail ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 text-center space-y-2">
            <CheckCircle2 className="h-6 w-6 text-emerald-400 mx-auto" />
            <p className="text-sm font-bold text-zinc-900 dark:text-white">
              Check your inbox
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              We sent a one-click sign-in link to <strong>{sentEmail}</strong>. Open it on this device to sign in automatically.
            </p>
            <button
              type="button"
              onClick={() => setSentEmail('')}
              className="text-xs font-semibold text-accent hover:underline pt-1"
            >
              Use a different email
            </button>
          </div>
        ) : (
          <form onSubmit={handleMagicLink} className="space-y-2.5">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (error) setError('');
                }}
                placeholder="Enter your email for a Magic Link..."
                className="input-glass pl-10 py-2.5 text-sm"
                required
              />
            </div>
            <button
              type="submit"
              disabled={sending || !email.trim()}
              className="btn-primary w-full py-2.5 text-sm"
            >
              {sending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Sending link...
                </>
              ) : (
                'Send Magic Sign-In Link'
              )}
            </button>
          </form>
        )}

        {error && (
          <p className="rounded-xl bg-rose-500/10 border border-rose-500/25 px-3 py-2 text-xs text-rose-400">
            {error}
          </p>
        )}

        <div className="flex items-start gap-2 pt-2 border-t border-zinc-200/70 dark:border-white/[0.07] text-[11px] text-zinc-500">
          <ShieldCheck className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
          <span>
            No passwords stored. Your library is isolated per account with Supabase Row Level Security.
          </span>
        </div>
      </div>
    </div>
  );
}
