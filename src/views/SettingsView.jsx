import React, { useRef, useState } from 'react';
import {
  Settings,
  Sun,
  Moon,
  Palette,
  LayoutGrid,
  Sparkles,
  Download,
  Upload,
  Trash2,
  Check,
  Cloud,
  LogIn,
  LogOut,
  EyeOff,
  KeyRound,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { ACCENT_PRESETS, exportAllData } from '../utils/storage.js';

export function SettingsView() {
  const {
    preferences,
    updatePreferences,
    importBackupData,
    clearAllLocalData,
    apiStatus,
    user,
    supabaseConfigured,
    syncStatus,
    signInWithGoogle,
    signOut,
    hiddenChannels,
    notInterested,
    resetFeedFilters,
    showToast,
  } = useApp();

  const fileInputRef = useRef(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleExport = () => {
    const data = exportAllData();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `youtube-cinema-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup exported as JSON', 'success');
  };

  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        importBackupData(parsed);
      } catch {
        showToast('Could not parse backup JSON file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="max-w-3xl space-y-6 animate-fade-in">
      <div className="flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
          <Settings className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
            Settings, Cloud Sync &amp; Preferences
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Manage Google Sign-In, cross-device sync, appearance, playback behavior, and local backups.
          </p>
        </div>
      </div>

      {/* Google Account & Cloud Sync Status */}
      <section className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Cloud className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              Google Sign-In &amp; Cloud Sync
            </h2>
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
              user
                ? 'bg-emerald-500/15 text-emerald-400'
                : supabaseConfigured
                  ? 'bg-blue-500/15 text-blue-400'
                  : 'bg-amber-500/15 text-amber-400'
            }`}
          >
            {user ? `Synced (${syncStatus})` : supabaseConfigured ? 'Ready to Sign In' : 'Local-Only Mode'}
          </span>
        </div>

        {user ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-zinc-100/80 dark:bg-white/[0.04] p-3.5">
            <div>
              <p className="text-sm font-bold text-zinc-900 dark:text-white">
                {user.user_metadata?.full_name || user.email}
              </p>
              <p className="text-xs text-zinc-500">
                {user.email} · Syncs YouTube Cinema history, Watch Later, favorites, playlists &amp; followed channels across devices.
              </p>
            </div>
            <button type="button" onClick={signOut} className="btn-subtle text-xs text-rose-500">
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        ) : supabaseConfigured ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-lg leading-relaxed">
              Sign in with Google to synchronize your YouTube Cinema library across desktop and mobile. Existing LocalStorage data can be migrated cleanly after sign-in.
            </p>
            <button type="button" onClick={signInWithGoogle} className="btn-primary text-xs">
              <LogIn className="h-4 w-4" />
              Sign in with Google
            </button>
          </div>
        ) : (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/20 p-4 space-y-2">
            <p className="text-xs font-semibold text-amber-400 flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5" />
              Supabase Cloud Auth Not Configured (Local-Only Mode Active)
            </p>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
              To enable Google Sign-In and cross-device sync, add{' '}
              <code className="font-mono">VITE_SUPABASE_URL</code> and{' '}
              <code className="font-mono">VITE_SUPABASE_ANON_KEY</code> in Netlify Environment Variables, enable Google OAuth in Supabase Auth, and run <code className="font-mono">supabase/schema.sql</code>.
            </p>
          </div>
        )}
      </section>

      {/* Theme Mode */}
      <section className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Moon className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-white">Theme</h2>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[
            { id: 'dark', label: 'Dark Cinema', desc: 'Deep black & charcoal', icon: Moon },
            { id: 'light', label: 'Light Studio', desc: 'Clean bright surface', icon: Sun },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = preferences.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => updatePreferences({ theme: opt.id })}
                className={`flex items-center gap-3 rounded-xl p-3.5 text-left border transition-all ${
                  active
                    ? 'border-accent bg-accent/10'
                    : 'border-zinc-200 dark:border-white/[0.08] bg-zinc-100/70 dark:bg-white/[0.03]'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'text-accent' : 'text-zinc-400'}`} />
                <div>
                  <p className="text-sm font-semibold text-zinc-900 dark:text-white">{opt.label}</p>
                  <p className="text-xs text-zinc-500">{opt.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Accent Color */}
      <section className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Palette className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-white">Accent Color</h2>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {ACCENT_PRESETS.map((preset) => {
            const active = preferences.accentId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => updatePreferences({ accentId: preset.id })}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left border transition-all ${
                  active
                    ? 'border-accent bg-accent/10'
                    : 'border-zinc-200 dark:border-white/[0.08] bg-zinc-100/70 dark:bg-white/[0.03]'
                }`}
              >
                <span
                  className="flex h-6 w-6 items-center justify-center rounded-full shrink-0 text-white"
                  style={{ backgroundColor: preset.hex }}
                >
                  {active && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  {preset.name}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Layout & Playback */}
      <section className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <LayoutGrid className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-white">Layout &amp; Playback</h2>
        </div>

        <div className="flex items-center justify-between gap-4 py-1">
          <div>
            <p className="text-sm font-semibold text-zinc-900 dark:text-white">Layout Density</p>
            <p className="text-xs text-zinc-500">Choose comfortable spacing or tighter cards.</p>
          </div>
          <div className="flex rounded-xl bg-zinc-200/70 dark:bg-white/[0.06] p-1">
            {['comfortable', 'compact'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => updatePreferences({ density: d })}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition-colors ${
                  preferences.density === d
                    ? 'bg-accent text-white'
                    : 'text-zinc-600 dark:text-zinc-400'
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        {[
          {
            key: 'ambientLighting',
            title: 'Ambient Cinema Glow',
            desc: 'Illuminates the backdrop behind the player using video artwork.',
          },
          {
            key: 'resumeFromTimestamp',
            title: 'Resume Where You Left Off',
            desc: 'Starts previously watched videos from their saved timestamp.',
          },
          {
            key: 'autoplayNext',
            title: 'Autoplay Next Video',
            desc: 'Automatically advances through custom playlists and related recommendations.',
          },
          {
            key: 'captionsEnabled',
            title: 'Prefer Closed Captions',
            desc: 'Requests captions by default when supported by the video.',
          },
        ].map((item) => (
          <label
            key={item.key}
            className="flex items-center justify-between gap-4 pt-3 border-t border-zinc-200/70 dark:border-white/[0.06] cursor-pointer"
          >
            <div>
              <p className="text-sm font-semibold text-zinc-900 dark:text-white">{item.title}</p>
              <p className="text-xs text-zinc-500">{item.desc}</p>
            </div>
            <input
              type="checkbox"
              checked={Boolean(preferences[item.key])}
              onChange={(e) => updatePreferences({ [item.key]: e.target.checked })}
              className="h-5 w-5 accent-[rgb(var(--accent-rgb))] rounded cursor-pointer shrink-0"
            />
          </label>
        ))}
      </section>

      {/* Feed Filters & API Status */}
      <section className="glass-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <EyeOff className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              Recommendation Filters &amp; API Status
            </h2>
          </div>
          {(hiddenChannels.length > 0 || notInterested.length > 0) && (
            <button type="button" onClick={resetFeedFilters} className="btn-subtle text-xs py-1">
              Reset Filters ({hiddenChannels.length + notInterested.length})
            </button>
          )}
        </div>
        <p className="text-xs text-zinc-600 dark:text-zinc-400">
          <strong>YouTube Data API v3:</strong>{' '}
          {apiStatus.configured
            ? 'Connected via Netlify Function (Homepage feed, Search, Related videos & Channel uploads enabled).'
            : 'Not configured (URL playback, playlists, history, watch later, favorites & oEmbed titles remain active).'}
        </p>
      </section>

      {/* Backup & Reset */}
      <section className="glass-card rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
            Backup &amp; Local Storage
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button type="button" onClick={handleExport} className="btn-subtle text-xs">
            <Download className="h-4 w-4" />
            Export Library JSON
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-subtle text-xs"
          >
            <Upload className="h-4 w-4" />
            Import Backup JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImport}
            className="hidden"
          />

          {confirmReset ? (
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => {
                  clearAllLocalData();
                  setConfirmReset(false);
                }}
                className="rounded-xl bg-rose-500 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-600"
              >
                Confirm Reset All
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="btn-ghost text-xs"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="btn-subtle text-xs text-rose-500 hover:bg-rose-500/10 ml-auto"
            >
              <Trash2 className="h-4 w-4" />
              Reset Local Data
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
