import React, { useCallback } from 'react';
import { CloudUpload, X } from 'lucide-react';
import { useApp } from './context/AppContext.jsx';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts.js';
import { Sidebar } from './components/Sidebar.jsx';
import { TopBar } from './components/TopBar.jsx';
import { PersistentPlayer } from './components/PersistentPlayer.jsx';
import { PlaylistModal } from './components/PlaylistModal.jsx';
import { AuthModal } from './components/AuthModal.jsx';
import { HomeView } from './views/HomeView.jsx';
import { WatchView } from './views/WatchView.jsx';
import { TrendingView } from './views/TrendingView.jsx';
import { SubscriptionsView } from './views/SubscriptionsView.jsx';
import { WatchLaterView } from './views/WatchLaterView.jsx';
import { SearchView } from './views/SearchView.jsx';
import { HistoryView } from './views/HistoryView.jsx';
import { FavoritesView } from './views/FavoritesView.jsx';
import { PlaylistsView } from './views/PlaylistsView.jsx';
import { AnalyticsView } from './views/AnalyticsView.jsx';
import { SettingsView } from './views/SettingsView.jsx';

export default function App() {
  const {
    activeView,
    currentVideo,
    theaterMode,
    setTheaterMode,
    cinemaMode,
    setCinemaMode,
    focusMode,
    setFocusMode,
    playerControlRef,
    pendingMigration,
    migrateLocalToCloud,
    dismissMigration,
    toast,
  } = useApp();

  const handleEscape = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      return;
    }
    if (focusMode) {
      setFocusMode(false);
      return;
    }
    if (cinemaMode) {
      setCinemaMode(false);
      return;
    }
    if (theaterMode) {
      setTheaterMode(false);
    }
  }, [focusMode, cinemaMode, theaterMode, setFocusMode, setCinemaMode, setTheaterMode]);

  useKeyboardShortcuts({
    enabled: Boolean(currentVideo),
    onTogglePlay: () => playerControlRef.current?.togglePlay?.(),
    onSeekBy: (delta) => playerControlRef.current?.seekBy?.(delta),
    onToggleMute: () => playerControlRef.current?.toggleMute?.(),
    onVolumeBy: (delta) => playerControlRef.current?.volumeBy?.(delta),
    onToggleFullscreen: () => playerControlRef.current?.toggleFullscreen?.(),
    onToggleTheater: () => {
      if (activeView === 'watch') {
        setFocusMode(false);
        setCinemaMode(false);
        setTheaterMode((t) => !t);
      }
    },
    onToggleFocus: () => {
      if (activeView === 'watch') {
        setCinemaMode(false);
        setFocusMode((f) => !f);
      }
    },
    onEscape: handleEscape,
  });

  const renderView = () => {
    switch (activeView) {
      case 'watch':
        return <WatchView />;
      case 'trending':
        return <TrendingView />;
      case 'subscriptions':
        return <SubscriptionsView />;
      case 'watch-later':
        return <WatchLaterView />;
      case 'search':
        return <SearchView />;
      case 'history':
        return <HistoryView />;
      case 'favorites':
        return <FavoritesView />;
      case 'playlists':
        return <PlaylistsView />;
      case 'analytics':
        return <AnalyticsView />;
      case 'settings':
        return <SettingsView />;
      case 'home':
      default:
        return <HomeView />;
    }
  };

  return (
    <div
      className={`min-h-screen flex transition-colors duration-300 ${
        focusMode || cinemaMode
          ? 'bg-black text-zinc-100'
          : 'bg-zinc-50 dark:bg-surface-950 text-zinc-900 dark:text-zinc-100'
      }`}
    >
      {!focusMode && !cinemaMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 -z-20 overflow-hidden"
        >
          <div className="absolute -top-40 left-1/4 h-96 w-96 rounded-full bg-accent/[0.06] blur-3xl" />
          <div className="absolute bottom-0 right-1/4 h-96 w-96 rounded-full bg-blue-500/[0.04] dark:bg-accent/[0.04] blur-3xl" />
        </div>
      )}

      <Sidebar />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopBar />

        {/* LocalStorage -> Cloud Account Migration Banner */}
        {pendingMigration && !focusMode && (
          <div className="mx-4 sm:mx-6 lg:mx-8 mt-4 rounded-2xl glass-panel border-accent/30 bg-accent/[0.08] px-4 py-3 flex flex-wrap items-center justify-between gap-3 animate-slide-up">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100">
              <CloudUpload className="h-4 w-4 text-accent shrink-0" />
              <span>
                Found <strong>{pendingMigration.count}</strong> local library items on this device. Migrate them to your cloud account without duplicates?
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={migrateLocalToCloud}
                className="btn-primary py-1.5 px-3.5 text-xs"
              >
                Migrate to Cloud
              </button>
              <button
                type="button"
                onClick={dismissMigration}
                className="btn-ghost p-1.5"
                aria-label="Dismiss migration prompt"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        <main
          className={`flex-1 w-full mx-auto pb-24 lg:pb-10 transition-all duration-200 ${
            focusMode || cinemaMode
              ? 'px-3 sm:px-6 py-6 max-w-7xl'
              : activeView === 'watch' && theaterMode
                ? 'px-3 sm:px-6 py-5 max-w-[1600px]'
                : 'px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px]'
          }`}
        >
          {/* PersistentPlayer remains mounted at a fixed tree position so switching between Watch and Mini Player never reloads the YouTube iframe */}
          <PersistentPlayer />

          {renderView()}
        </main>
      </div>

      <PlaylistModal />
      <AuthModal />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 right-4 z-50 rounded-xl glass-panel px-4 py-2.5 text-xs sm:text-sm font-medium text-zinc-900 dark:text-white shadow-xl border-accent/30 animate-slide-up"
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
