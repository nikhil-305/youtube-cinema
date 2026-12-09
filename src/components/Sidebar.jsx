import React from 'react';
import {
  Home,
  Flame,
  Users,
  Clock,
  History,
  Heart,
  ListVideo,
  BarChart3,
  Settings,
  PlaySquare,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { YouTubeLogo } from './YouTubeLogo.jsx';

const PRIMARY_NAV = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'trending', label: 'Trending', icon: Flame },
  { id: 'subscriptions', label: 'Subscriptions', icon: Users },
];

const LIBRARY_NAV = [
  { id: 'watch', label: 'Now Playing', icon: PlaySquare },
  { id: 'watch-later', label: 'Watch Later', icon: Clock },
  { id: 'history', label: 'History', icon: History },
  { id: 'favorites', label: 'Favorites', icon: Heart },
  { id: 'playlists', label: 'Playlists', icon: ListVideo },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

export function Sidebar() {
  const {
    activeView,
    navigate,
    sidebarOpen,
    setSidebarOpen,
    sidebarCollapsed,
    setSidebarCollapsed,
    currentVideo,
    history,
    watchLater,
    favorites,
    playlists,
    subscriptions,
    focusMode,
  } = useApp();

  if (focusMode) return null;

  const badgeCount = (id) => {
    if (id === 'watch-later' && watchLater.length > 0) return watchLater.length;
    if (id === 'history' && history.length > 0) return history.length;
    if (id === 'favorites' && favorites.length > 0) return favorites.length;
    if (id === 'playlists' && playlists.length > 0) return playlists.length;
    if (id === 'subscriptions' && subscriptions.length > 0) return subscriptions.length;
    return null;
  };

  const renderItem = (item, compact) => {
    const Icon = item.icon;
    const isActive = activeView === item.id;
    const count = badgeCount(item.id);
    const isLiveWatch = item.id === 'watch' && Boolean(currentVideo);

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => navigate(item.id)}
        title={compact ? item.label : undefined}
        className={`group relative flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all duration-150 ${
          isActive
            ? 'bg-accent/15 text-accent dark:text-white border border-accent/25 shadow-sm'
            : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-white/[0.06] hover:text-zinc-950 dark:hover:text-white border border-transparent'
        } ${compact ? 'justify-center px-2' : ''}`}
      >
        <span className="relative flex items-center justify-center shrink-0">
          <Icon className={`h-[18px] w-[18px] ${isActive ? 'text-accent' : ''}`} />
          {isLiveWatch && (
            <span className="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-accent animate-pulse" />
          )}
        </span>
        {!compact && (
          <>
            <span className="flex-1 text-left truncate">{item.label}</span>
            {count !== null && (
              <span className="rounded-full bg-zinc-200/80 dark:bg-white/[0.08] px-2 py-0.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                {count}
              </span>
            )}
          </>
        )}
      </button>
    );
  };

  const renderNavSections = (compact = false) => (
    <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-4" aria-label="Main navigation">
      <div className="space-y-1">{PRIMARY_NAV.map((item) => renderItem(item, compact))}</div>

      <div className="pt-3 border-t border-zinc-200/70 dark:border-white/[0.06] space-y-1">
        {!compact && (
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            You
          </p>
        )}
        {LIBRARY_NAV.map((item) => renderItem(item, compact))}
      </div>

      {!compact && subscriptions.length > 0 && (
        <div className="pt-3 border-t border-zinc-200/70 dark:border-white/[0.06] space-y-1">
          <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
            Followed Channels
          </p>
          {subscriptions.slice(0, 6).map((ch) => (
            <button
              key={ch.channelId}
              type="button"
              onClick={() => navigate('subscriptions')}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-white/[0.06] hover:text-zinc-950 dark:hover:text-white transition-colors"
            >
              {ch.channelAvatar ? (
                <img
                  src={ch.channelAvatar}
                  alt=""
                  className="h-5 w-5 rounded-full object-cover shrink-0"
                />
              ) : (
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-accent/20 text-[10px] font-bold text-accent shrink-0">
                  {(ch.channelTitle || 'C').charAt(0).toUpperCase()}
                </span>
              )}
              <span className="truncate">{ch.channelTitle}</span>
            </button>
          ))}
        </div>
      )}

      <div className="pt-3 border-t border-zinc-200/70 dark:border-white/[0.06] space-y-1">
        {renderItem({ id: 'settings', label: 'Settings', icon: Settings }, compact)}
      </div>
    </nav>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen glass-panel border-y-0 border-l-0 z-30 transition-all duration-200 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-60'
        }`}
      >
        <div
          className={`flex items-center h-16 px-4 border-b border-zinc-200/70 dark:border-white/[0.06] ${
            sidebarCollapsed ? 'justify-center' : 'justify-between'
          }`}
        >
          <button
            type="button"
            onClick={() => navigate('home')}
            className="focus:outline-none"
            aria-label="Go to Home"
          >
            <YouTubeLogo compact={sidebarCollapsed} />
          </button>
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              className="btn-ghost p-1.5"
              title="Collapse sidebar"
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          )}
        </div>

        {renderNavSections(sidebarCollapsed)}

        {sidebarCollapsed && (
          <div className="p-2.5 border-t border-zinc-200/70 dark:border-white/[0.06]">
            <button
              type="button"
              onClick={() => setSidebarCollapsed(false)}
              className="btn-ghost w-full justify-center p-2"
              title="Expand sidebar"
              aria-label="Expand sidebar"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        )}
      </aside>

      {/* Mobile Slide-over Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm animate-fade-in"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-white dark:bg-surface-900 border-r border-zinc-200 dark:border-white/10 shadow-2xl animate-slide-up">
            <div className="flex items-center justify-between h-16 px-4 border-b border-zinc-200 dark:border-white/[0.06]">
              <button type="button" onClick={() => navigate('home')}>
                <YouTubeLogo />
              </button>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="btn-ghost p-2"
                aria-label="Close navigation menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {renderNavSections(false)}
          </aside>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="fixed bottom-0 inset-x-0 z-30 lg:hidden glass-panel border-x-0 border-b-0 px-1 py-1.5 flex items-center justify-around"
      >
        {[
          { id: 'home', label: 'Home', icon: Home },
          { id: 'trending', label: 'Trending', icon: Flame },
          { id: 'subscriptions', label: 'Subs', icon: Users },
          { id: 'watch-later', label: 'Later', icon: Clock },
          { id: 'playlists', label: 'Library', icon: ListVideo },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigate(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 py-1 text-[11px] font-medium transition-colors ${
                isActive ? 'text-accent' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
