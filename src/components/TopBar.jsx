import React, { useEffect, useRef, useState } from 'react';
import {
  Menu,
  Search,
  Play,
  Sun,
  Moon,
  X,
  LogIn,
  LogOut,
  Cloud,
  CloudOff,
  BarChart3,
  Settings,
  User,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { YouTubeLogo } from './YouTubeLogo.jsx';
import { looksLikeYouTubeUrl, parseYouTubeInput } from '../utils/youtubeParser.js';
import { fetchSearchSuggestions } from '../utils/api.js';

export function TopBar() {
  const {
    navigate,
    searchQuery,
    setSearchQuery,
    setSidebarOpen,
    playVideo,
    preferences,
    updatePreferences,
    focusMode,
    showToast,
    user,
    authLoading,
    supabaseConfigured,
    syncStatus,
    setAuthModalOpen,
    syncNow,
    signOut,
  } = useApp();

  const [inputValue, setInputValue] = useState(searchQuery);
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [showAccountMenu, setShowAccountMenu] = useState(false);

  const searchBoxRef = useRef(null);
  const accountRef = useRef(null);

  // Sync external search query updates
  useEffect(() => {
    setInputValue(searchQuery);
  }, [searchQuery]);

  // Debounced zero-quota search suggestions
  useEffect(() => {
    const trimmed = inputValue.trim();
    if (trimmed.length < 2 || looksLikeYouTubeUrl(trimmed)) {
      setSuggestions([]);
      return undefined;
    }
    const timer = setTimeout(() => {
      fetchSearchSuggestions(trimmed).then((list) => setSuggestions(list));
    }, 260);
    return () => clearTimeout(timer);
  }, [inputValue]);

  // Close popovers on outside click
  useEffect(() => {
    const onDocClick = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
      if (accountRef.current && !accountRef.current.contains(e.target)) {
        setShowAccountMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  if (focusMode) return null;

  const isUrl = looksLikeYouTubeUrl(inputValue);

  const runSearchOrUrl = (raw) => {
    const trimmed = (raw || '').trim();
    if (!trimmed) return;
    setShowSuggestions(false);

    if (looksLikeYouTubeUrl(trimmed)) {
      const parsed = parseYouTubeInput(trimmed);
      if (parsed.valid) {
        playVideo({
          videoId: parsed.videoId,
          playlistId: parsed.playlistId,
          startSeconds: parsed.startSeconds,
          isShort: parsed.isShort,
        });
        setInputValue('');
        return;
      }
      showToast(parsed.error, 'error');
      return;
    }

    setSearchQuery(trimmed);
    navigate('search', { query: trimmed });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearchOrUrl(inputValue);
  };

  const userAvatar = user?.user_metadata?.avatar_url || user?.user_metadata?.picture || '';
  const userName =
    user?.user_metadata?.full_name || user?.user_metadata?.name || user?.email?.split('@')[0] || 'Account';

  return (
    <header className="sticky top-0 z-20 h-16 glass-panel border-x-0 border-t-0 px-3 sm:px-6 flex items-center gap-3">
      {/* Mobile menu & logo */}
      <div className="flex items-center gap-2 lg:hidden shrink-0">
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className="btn-ghost p-2"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <button type="button" onClick={() => navigate('home')} aria-label="Home">
          <YouTubeLogo compact />
        </button>
      </div>

      {/* Unified Search + Suggestions + Instant URL Bar */}
      <div ref={searchBoxRef} className="relative flex-1 max-w-2xl mx-auto">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400">
              {isUrl ? (
                <Play className="h-4 w-4 text-accent fill-accent" />
              ) : (
                <Search className="h-4 w-4" />
              )}
            </span>
            <input
              type="text"
              value={inputValue}
              onFocus={() => setShowSuggestions(true)}
              onChange={(e) => {
                setInputValue(e.target.value);
                setShowSuggestions(true);
              }}
              placeholder="Search YouTube or paste any YouTube URL / Shorts / Playlist..."
              aria-label="Search YouTube or paste a YouTube URL"
              className="input-glass pl-10 pr-9 py-2 text-sm"
            />
            {inputValue && (
              <button
                type="button"
                onClick={() => {
                  setInputValue('');
                  setSuggestions([]);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-zinc-400 hover:text-zinc-200"
                aria-label="Clear input"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button type="submit" className="btn-primary py-2 px-3.5 shrink-0">
            {isUrl ? (
              <>
                <Play className="h-4 w-4 fill-current" />
                <span className="hidden sm:inline">Play</span>
              </>
            ) : (
              <>
                <Search className="h-4 w-4" />
                <span className="hidden sm:inline">Search</span>
              </>
            )}
          </button>
        </form>

        {/* Debounced Search Suggestions Dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute left-0 right-12 mt-1.5 rounded-2xl glass-panel py-1.5 shadow-2xl z-30 animate-fade-in">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => {
                  setInputValue(s);
                  runSearchOrUrl(s);
                }}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-sm text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08] transition-colors"
              >
                <Search className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                <span className="truncate">{s}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Theme Toggle & Google Account Dropdown */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() =>
            updatePreferences({
              theme: preferences.theme === 'dark' ? 'light' : 'dark',
            })
          }
          title={preferences.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          aria-label="Toggle theme"
          className="btn-ghost p-2"
        >
          {preferences.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        {/* Account Control */}
        <div ref={accountRef} className="relative">
          {user ? (
            <button
              type="button"
              onClick={() => setShowAccountMenu((v) => !v)}
              className="flex items-center gap-2 rounded-full border border-zinc-200 dark:border-white/15 bg-zinc-100/80 dark:bg-white/[0.05] p-1 pr-2.5 hover:border-accent/50 transition-colors"
              aria-label="Open account menu"
            >
              {userAvatar ? (
                <img
                  src={userAvatar}
                  alt={userName}
                  className="h-7 w-7 rounded-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-xs font-bold text-white">
                  {userName.charAt(0).toUpperCase()}
                </span>
              )}
              <span className="hidden md:inline text-xs font-semibold text-zinc-800 dark:text-zinc-100 max-w-[110px] truncate">
                {userName}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={
                supabaseConfigured ? () => setAuthModalOpen(true) : () => navigate('settings')
              }
              className="btn-subtle py-1.5 px-3 text-xs"
              title={
                supabaseConfigured
                  ? 'Sign in with Google to sync your YouTube Cinema library'
                  : 'Set up Google Sign-In & Cloud Sync in Settings'
              }
            >
              <LogIn className="h-3.5 w-3.5 text-accent" />
              <span className="hidden sm:inline">
                {supabaseConfigured ? 'Sign in' : 'Cloud Sync'}
              </span>
            </button>
          )}

          {showAccountMenu && user && (
            <div className="absolute right-0 mt-2 w-64 rounded-2xl glass-panel p-2 shadow-2xl z-30 animate-slide-up">
              <div className="flex items-center gap-3 px-2.5 py-2.5 border-b border-zinc-200/70 dark:border-white/[0.08]">
                {userAvatar ? (
                  <img
                    src={userAvatar}
                    alt={userName}
                    className="h-9 w-9 rounded-full object-cover shrink-0"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-sm font-bold text-white shrink-0">
                    <User className="h-4 w-4" />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                    {userName}
                  </p>
                  <p className="text-[11px] text-zinc-500 truncate">{user.email}</p>
                </div>
              </div>

              <div className="px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                <div className="flex items-center gap-2 min-w-0">
                {syncStatus === 'synced' ? (
                  <>
                    <Cloud className="h-3.5 w-3.5 text-emerald-500" />
                    <span>Cloud library synced across devices</span>
                  </>
                ) : syncStatus === 'syncing' ? (
                  <>
                    <Cloud className="h-3.5 w-3.5 text-amber-400 animate-pulse" />
                    <span>Syncing cloud library...</span>
                  </>
                ) : (
                  <>
                    <CloudOff className="h-3.5 w-3.5 text-rose-400" />
                    <span>{syncStatus === 'offline' ? 'Offline — local cache active' : 'Sync paused — local cache'}</span>
                  </>
                )}
                </div>
                <button
                  type="button"
                  onClick={() => syncNow()}
                  className="rounded-lg p-1 text-accent hover:bg-accent/10 shrink-0"
                  title="Sync cloud library now"
                  aria-label="Sync cloud library now"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                </button>
              </div>

              <div className="pt-1 space-y-0.5 border-t border-zinc-200/70 dark:border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => {
                    setShowAccountMenu(false);
                    navigate('analytics');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08]"
                >
                  <BarChart3 className="h-4 w-4 text-accent" />
                  Viewing Analytics
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAccountMenu(false);
                    navigate('settings');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08]"
                >
                  <Settings className="h-4 w-4 text-zinc-400" />
                  Settings &amp; Sync
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAccountMenu(false);
                    signOut();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
