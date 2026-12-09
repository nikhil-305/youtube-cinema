import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Heart,
  ListPlus,
  Trash2,
  Clock,
  MoreVertical,
  EyeOff,
  UserPlus,
  UserCheck,
  Ban,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import {
  formatRelativeDate,
  formatSeconds,
  formatViewCount,
  getThumbnailUrl,
} from '../utils/youtubeParser.js';

export function VideoCard({
  video,
  onPlay,
  onRemove,
  removeLabel = 'Remove',
  showProgress = false,
  compact = false,
  showFeedActions = true,
}) {
  const {
    isFavorite,
    toggleFavorite,
    isInWatchLater,
    toggleWatchLater,
    isSubscribed,
    toggleSubscription,
    markNotInterested,
    hideChannel,
    setPlaylistModalVideo,
    playVideo,
  } = useApp();

  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDocClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [menuOpen]);

  const fav = isFavorite(video.videoId);
  const savedLater = isInWatchLater(video.videoId);
  const followed = isSubscribed(video.channelId, video.channelTitle);
  const thumb = video.thumbnail || getThumbnailUrl(video.videoId);
  const progressPct =
    showProgress && video.duration > 0 && video.lastPosition > 0
      ? Math.min(100, Math.round((video.lastPosition / video.duration) * 100))
      : 0;

  const handleCardPlay = () => {
    if (onPlay) {
      onPlay(video);
    } else {
      playVideo(video);
    }
  };

  return (
    <article className="group glass-card glass-card-hover rounded-2xl flex flex-col relative">
      {/* 16:9 Thumbnail */}
      <button
        type="button"
        onClick={handleCardPlay}
        className="relative aspect-video w-full overflow-hidden rounded-t-2xl bg-surface-900 text-left focus:outline-none"
        aria-label={`Play ${video.title || video.videoId}`}
      >
        <img
          src={thumb}
          alt={video.title || 'YouTube video thumbnail'}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-80 group-hover:opacity-95 transition-opacity" />

        {/* Hover Quick Play */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-white shadow-lg shadow-black/50 scale-95 group-hover:scale-100 transition-transform">
            <Play className="h-5 w-5 fill-current ml-0.5" />
          </span>
        </div>

        {/* Live badge or Duration badge */}
        {video.isLive ? (
          <span className="absolute bottom-2 right-2 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
            LIVE
          </span>
        ) : video.duration && typeof video.duration === 'string' ? (
          <span className="absolute bottom-2 right-2 rounded-md bg-black/85 px-1.5 py-0.5 text-[11px] font-semibold text-white">
            {video.duration}
          </span>
        ) : null}

        {showProgress && video.lastPosition > 5 && (
          <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-black/85 px-1.5 py-0.5 text-[11px] font-medium text-zinc-200">
            <Clock className="h-3 w-3 text-accent" />
            {formatSeconds(video.lastPosition)}
          </span>
        )}

        {progressPct > 0 && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/25">
            <div className="h-full bg-accent" style={{ width: `${progressPct}%` }} />
          </div>
        )}
      </button>

      {/* YouTube-Style Metadata Row with Channel Avatar + Three-Dot Context Menu */}
      <div className={`flex flex-1 gap-3 ${compact ? 'p-3' : 'p-3.5'}`}>
        {/* Channel Avatar */}
        {video.channelTitle && (
          <div className="shrink-0 mt-0.5">
            {video.channelAvatar ? (
              <img
                src={video.channelAvatar}
                alt={video.channelTitle}
                loading="lazy"
                className="h-8 w-8 rounded-full object-cover bg-surface-800"
              />
            ) : (
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-200 dark:bg-white/[0.09] text-xs font-bold text-zinc-700 dark:text-zinc-200">
                {video.channelTitle.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
        )}

        {/* Title & Meta */}
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={handleCardPlay}
            className="text-left text-sm font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 leading-snug hover:text-accent transition-colors"
          >
            {video.title || `YouTube Video (${video.videoId})`}
          </button>

          {video.channelTitle && (
            <p className="mt-1 text-xs font-medium text-zinc-600 dark:text-zinc-400 truncate">
              {video.channelTitle}
            </p>
          )}

          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
            {video.viewCount ? <span>{formatViewCount(video.viewCount)}</span> : null}
            {video.viewCount && (video.watchedAt || video.publishedAt) ? <span>•</span> : null}
            {video.watchedAt && <span>Watched {formatRelativeDate(video.watchedAt)}</span>}
            {!video.watchedAt && video.publishedAt && (
              <span>{formatRelativeDate(video.publishedAt)}</span>
            )}
          </div>
        </div>

        {/* Three-Dot Context Menu */}
        <div ref={menuRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08] hover:text-zinc-900 dark:hover:text-white transition-colors"
            aria-label="Video options"
          >
            <MoreVertical className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-8 z-30 w-52 rounded-xl glass-panel p-1.5 shadow-2xl animate-fade-in">
              <button
                type="button"
                onClick={() => {
                  toggleWatchLater(video);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08]"
              >
                <Clock className={`h-3.5 w-3.5 ${savedLater ? 'text-accent' : ''}`} />
                {savedLater ? 'Remove from Watch Later' : 'Save to Watch Later'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setPlaylistModalVideo(video);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08]"
              >
                <ListPlus className="h-3.5 w-3.5" />
                Add to Playlist
              </button>

              <button
                type="button"
                onClick={() => {
                  toggleFavorite(video);
                  setMenuOpen(false);
                }}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08]"
              >
                <Heart className={`h-3.5 w-3.5 ${fav ? 'text-accent fill-current' : ''}`} />
                {fav ? 'Remove Favorite' : 'Add to Favorites'}
              </button>

              {video.channelTitle && (
                <button
                  type="button"
                  onClick={() => {
                    toggleSubscription({
                      channelId: video.channelId,
                      channelTitle: video.channelTitle,
                      channelAvatar: video.channelAvatar,
                    });
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-200 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08]"
                >
                  {followed ? (
                    <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <UserPlus className="h-3.5 w-3.5" />
                  )}
                  {followed ? 'Unfollow Channel' : 'Follow Channel'}
                </button>
              )}

              {showFeedActions && (
                <>
                  <div className="my-1 border-t border-zinc-200/70 dark:border-white/[0.08]" />
                  <button
                    type="button"
                    onClick={() => {
                      markNotInterested(video.videoId);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08]"
                  >
                    <EyeOff className="h-3.5 w-3.5" />
                    Not Interested
                  </button>
                  {(video.channelId || video.channelTitle) && (
                    <button
                      type="button"
                      onClick={() => {
                        hideChannel(video.channelId || video.channelTitle, video.channelTitle);
                        setMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08]"
                    >
                      <Ban className="h-3.5 w-3.5" />
                      Don&apos;t Recommend Channel
                    </button>
                  )}
                </>
              )}

              {onRemove && (
                <>
                  <div className="my-1 border-t border-zinc-200/70 dark:border-white/[0.08]" />
                  <button
                    type="button"
                    onClick={() => {
                      onRemove(video.videoId);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-rose-500 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {removeLabel}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

export function VideoCardSkeleton() {
  return (
    <div className="glass-card rounded-2xl overflow-hidden">
      <div className="aspect-video w-full skeleton-shimmer" />
      <div className="p-3.5 flex gap-3">
        <div className="h-8 w-8 rounded-full skeleton-shimmer shrink-0" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-5/6 rounded-md skeleton-shimmer" />
          <div className="h-3 w-1/2 rounded-md skeleton-shimmer" />
        </div>
      </div>
    </div>
  );
}
