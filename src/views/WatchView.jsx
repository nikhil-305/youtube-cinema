import React, { useEffect, useMemo, useState } from 'react';
import {
  Heart,
  ListPlus,
  ExternalLink,
  Share2,
  MonitorPlay,
  EyeOff,
  BookmarkPlus,
  Clock,
  Trash2,
  ListVideo,
  Play,
  X,
  UserPlus,
  UserCheck,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Ban,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { QuickUrlBar } from '../components/QuickUrlBar.jsx';
import {
  formatRelativeDate,
  formatSeconds,
  formatViewCount,
  getThumbnailUrl,
} from '../utils/youtubeParser.js';
import { fetchRelatedVideos } from '../utils/api.js';

export function WatchView() {
  const {
    currentVideo,
    isFavorite,
    toggleFavorite,
    isInWatchLater,
    toggleWatchLater,
    isSubscribed,
    toggleSubscription,
    markNotInterested,
    hideChannel,
    hiddenChannels,
    notInterested,
    setPlaylistModalVideo,
    theaterMode,
    setTheaterMode,
    cinemaMode,
    setCinemaMode,
    focusMode,
    setFocusMode,
    preferences,
    updatePreferences,
    playerControlRef,
    playerState,
    activeQueue,
    relatedVideos,
    setRelatedVideos,
    playVideo,
    history,
    notes,
    addVideoNote,
    deleteVideoNote,
    showToast,
  } = useApp();

  const [noteText, setNoteText] = useState('');
  const [descExpanded, setDescExpanded] = useState(false);
  const [loadingRelated, setLoadingRelated] = useState(false);
  const [relatedError, setRelatedError] = useState('');

  // Fetch cached related videos whenever active videoId changes
  const loadRelated = async (force = false) => {
    if (!currentVideo?.videoId) return;
    setLoadingRelated(true);
    setRelatedError('');
    const res = await fetchRelatedVideos(
      {
        videoId: currentVideo.videoId,
        title: currentVideo.title !== 'Loading video...' ? currentVideo.title : '',
        channelTitle: currentVideo.channelTitle || '',
        categoryId: currentVideo.categoryId || '',
        region: preferences.regionCode || 'IN',
      },
      force
    );
    if (res.configured && res.ok && Array.isArray(res.items)) {
      setRelatedVideos(res.items);
    } else if (res.error) {
      setRelatedError(res.error);
    }
    setLoadingRelated(false);
  };

  useEffect(() => {
    setDescExpanded(false);
    if (currentVideo?.videoId) {
      loadRelated(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentVideo?.videoId, currentVideo?.categoryId]);

  const filteredRelated = useMemo(
    () =>
      relatedVideos.filter(
        (v) =>
          v.videoId !== currentVideo?.videoId &&
          !notInterested.includes(v.videoId) &&
          !hiddenChannels.includes(v.channelId) &&
          !hiddenChannels.includes(v.channelTitle)
      ),
    [relatedVideos, currentVideo?.videoId, notInterested, hiddenChannels]
  );

  if (!currentVideo) {
    return (
      <div className="max-w-3xl mx-auto py-8 space-y-6 animate-fade-in">
        <div className="text-center space-y-2">
          <h1 className="text-2xl font-extrabold text-zinc-900 dark:text-white">
            No Video Playing
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Paste a YouTube link below or pick any video from the homepage.
          </p>
        </div>
        <QuickUrlBar />
      </div>
    );
  }

  const fav = isFavorite(currentVideo.videoId);
  const savedLater = isInWatchLater(currentVideo.videoId);
  const followed = isSubscribed(currentVideo.channelId, currentVideo.channelTitle);
  const videoNotes = currentVideo.videoId ? notes[currentVideo.videoId] || [] : [];
  const youtubeUrl = currentVideo.videoId
    ? `https://www.youtube.com/watch?v=${currentVideo.videoId}`
    : `https://www.youtube.com/playlist?list=${currentVideo.playlistId}`;

  const handleCopyTimestampLink = async () => {
    const sec = Math.floor(
      playerControlRef.current?.getCurrentTime?.() || playerState.currentTime || 0
    );
    const shareUrl = currentVideo.videoId
      ? `https://www.youtube.com/watch?v=${currentVideo.videoId}${sec > 0 ? `&t=${sec}s` : ''}`
      : youtubeUrl;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(
        sec > 0 ? `Copied link at ${formatSeconds(sec)}` : 'Copied YouTube link',
        'success'
      );
    } catch {
      showToast('Could not access clipboard.', 'error');
    }
  };

  const handleAddNote = (e) => {
    e.preventDefault();
    if (!noteText.trim() || !currentVideo.videoId) return;
    const sec = playerControlRef.current?.getCurrentTime?.() || playerState.currentTime || 0;
    addVideoNote(currentVideo.videoId, noteText, sec);
    setNoteText('');
  };

  if (focusMode) {
    return (
      <div className="max-w-6xl mx-auto mt-4 flex flex-wrap items-center justify-between gap-3 px-1 animate-fade-in">
        <div className="min-w-0">
          <h1 className="text-base font-bold text-white truncate">
            {currentVideo.title || 'Now Playing'}
          </h1>
          {currentVideo.channelTitle && (
            <p className="text-xs text-zinc-400 truncate">{currentVideo.channelTitle}</p>
          )}
        </div>
        <button type="button" onClick={() => setFocusMode(false)} className="btn-subtle text-xs">
          <EyeOff className="h-3.5 w-3.5" />
          Exit Focus Mode (Esc)
        </button>
      </div>
    );
  }

  const sidebarItems =
    filteredRelated.length > 0
      ? filteredRelated
      : history.filter((h) => h.videoId !== currentVideo.videoId).slice(0, 10);
  const upNextVideo =
    activeQueue.items.length > 0 && activeQueue.index + 1 < activeQueue.items.length
      ? activeQueue.items[activeQueue.index + 1]
      : sidebarItems[0] || null;

  return (
    <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 animate-fade-in">
      {/* Left Main Column: Title, Channel + Follow, Actions, Description, Timestamp Notes */}
      <div className="lg:col-span-8 space-y-5">
        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-lg sm:text-xl font-bold text-zinc-950 dark:text-white leading-snug flex-1">
              {currentVideo.title || `YouTube Video (${currentVideo.videoId})`}
            </h1>
            {(theaterMode || cinemaMode) && (
              <button
                type="button"
                onClick={() => {
                  setTheaterMode(false);
                  setCinemaMode(false);
                }}
                className="btn-subtle text-xs py-1.5"
              >
                <X className="h-3.5 w-3.5" />
                Exit {cinemaMode ? 'Cinema' : 'Theater'}
              </button>
            )}
          </div>

          {/* Channel Row + Follow Button */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {currentVideo.channelAvatar ? (
                <img
                  src={currentVideo.channelAvatar}
                  alt={currentVideo.channelTitle}
                  className="h-10 w-10 rounded-full object-cover bg-surface-800 shrink-0"
                />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent/15 text-sm font-bold text-accent shrink-0">
                  {(currentVideo.channelTitle || 'Y').charAt(0).toUpperCase()}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                  {currentVideo.channelTitle || 'YouTube Channel'}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-zinc-500 dark:text-zinc-400">
                  {currentVideo.viewCount ? (
                    <span>{formatViewCount(currentVideo.viewCount)}</span>
                  ) : null}
                  {currentVideo.publishedAt && (
                    <span>• {formatRelativeDate(currentVideo.publishedAt)}</span>
                  )}
                </div>
              </div>
            </div>

            {currentVideo.channelTitle && (
              <button
                type="button"
                onClick={() =>
                  toggleSubscription({
                    channelId: currentVideo.channelId,
                    channelTitle: currentVideo.channelTitle,
                    channelAvatar: currentVideo.channelAvatar,
                  })
                }
                className={
                  followed
                    ? 'btn-subtle text-xs px-4 py-2 border-emerald-500/30 text-emerald-500'
                    : 'btn-primary text-xs px-4 py-2'
                }
              >
                {followed ? (
                  <>
                    <UserCheck className="h-4 w-4" />
                    Following
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Follow
                  </>
                )}
              </button>
            )}
          </div>

          {/* Traditional YouTube Action Strip */}
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-zinc-200/70 dark:border-white/[0.06]">
            {currentVideo.videoId && (
              <button
                type="button"
                onClick={() => toggleFavorite(currentVideo)}
                className={`btn-subtle text-xs ${
                  fav ? 'border-accent/40 bg-accent/15 text-accent' : ''
                }`}
              >
                <Heart className={`h-4 w-4 ${fav ? 'fill-current' : ''}`} />
                {fav ? 'Liked' : 'Like'}
              </button>
            )}

            {currentVideo.videoId && (
              <button
                type="button"
                onClick={() => toggleWatchLater(currentVideo)}
                className={`btn-subtle text-xs ${
                  savedLater ? 'border-accent/40 bg-accent/15 text-accent' : ''
                }`}
              >
                <Clock className="h-4 w-4" />
                {savedLater ? 'In Watch Later' : 'Watch Later'}
              </button>
            )}

            {currentVideo.videoId && (
              <button
                type="button"
                onClick={() => setPlaylistModalVideo(currentVideo)}
                className="btn-subtle text-xs"
              >
                <ListPlus className="h-4 w-4" />
                Save
              </button>
            )}

            <button type="button" onClick={handleCopyTimestampLink} className="btn-subtle text-xs">
              <Share2 className="h-4 w-4" />
              Share ({formatSeconds(playerState.currentTime)})
            </button>

            <button
              type="button"
              onClick={() => setTheaterMode((t) => !t)}
              className={`btn-subtle text-xs ${theaterMode ? 'text-accent border-accent/40' : ''}`}
            >
              <MonitorPlay className="h-4 w-4" />
              Theater
            </button>

            <a
              href={youtubeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost text-xs ml-auto"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              YouTube
            </a>
          </div>

          {/* Real Video Description Box (Expandable) */}
          {currentVideo.description && (
            <div className="rounded-xl bg-zinc-100/90 dark:bg-white/[0.04] p-3.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300">
              <p
                className={`whitespace-pre-line leading-relaxed ${
                  descExpanded ? '' : 'line-clamp-3'
                }`}
              >
                {currentVideo.description}
              </p>
              <button
                type="button"
                onClick={() => setDescExpanded((e) => !e)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-zinc-900 dark:text-white hover:text-accent"
              >
                {descExpanded ? (
                  <>
                    Show less <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Show more <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Timestamped Notes */}
        {currentVideo.videoId && (
          <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookmarkPlus className="h-4 w-4 text-accent" />
                <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                  Timestamped Notes ({videoNotes.length})
                </h2>
              </div>
              <span className="text-[11px] font-mono text-zinc-500">
                {formatSeconds(playerState.currentTime)}
              </span>
            </div>

            <form onSubmit={handleAddNote} className="flex gap-2">
              <input
                type="text"
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                placeholder={`Bookmark a note at ${formatSeconds(playerState.currentTime)}...`}
                className="input-glass flex-1 py-2 text-xs sm:text-sm"
              />
              <button
                type="submit"
                disabled={!noteText.trim()}
                className="btn-primary py-2 px-4 text-xs"
              >
                Save
              </button>
            </form>

            {videoNotes.length > 0 && (
              <ul className="space-y-2">
                {videoNotes.map((note) => (
                  <li
                    key={note.id}
                    className="flex items-start justify-between gap-3 rounded-xl bg-zinc-100/80 dark:bg-white/[0.04] px-3 py-2.5 text-sm"
                  >
                    <button
                      type="button"
                      onClick={() => playerControlRef.current?.seekTo?.(note.timestamp)}
                      className="inline-flex items-center gap-1 rounded-lg bg-accent/15 px-2 py-0.5 font-mono text-xs font-semibold text-accent hover:bg-accent/25 shrink-0"
                    >
                      <Clock className="h-3 w-3" />
                      {formatSeconds(note.timestamp)}
                    </button>
                    <p className="flex-1 text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
                      {note.text}
                    </p>
                    <button
                      type="button"
                      onClick={() => deleteVideoNote(currentVideo.videoId, note.id)}
                      className="rounded-lg p-1 text-zinc-400 hover:text-rose-500 shrink-0"
                      aria-label="Delete note"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Right Column: Active Queue / Up Next + Autoplay Toggle + Related Videos */}
      <aside className="lg:col-span-4 space-y-4">
        {/* Active Custom Playlist Queue (when playing a playlist) */}
        {activeQueue.items.length > 0 && (
          <div className="glass-card rounded-2xl p-4 space-y-3 border-accent/25">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <ListVideo className="h-4 w-4 text-accent shrink-0" />
                <h2 className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                  {activeQueue.name}
                </h2>
              </div>
              <span className="text-xs font-mono text-zinc-500">
                {activeQueue.index + 1}/{activeQueue.items.length}
              </span>
            </div>
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {activeQueue.items.map((item, idx) => (
                <button
                  key={`${item.videoId}_${idx}`}
                  type="button"
                  onClick={() =>
                    playVideo(item, { resume: false, queue: { ...activeQueue, index: idx } })
                  }
                  className={`flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition-colors ${
                    idx === activeQueue.index
                      ? 'bg-accent/15 border border-accent/30'
                      : 'hover:bg-zinc-200/70 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="relative w-20 aspect-video rounded-lg overflow-hidden bg-surface-900 shrink-0">
                    <img
                      src={item.thumbnail || getThumbnailUrl(item.videoId)}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                    {idx === activeQueue.index && (
                      <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-accent">
                        <Play className="h-3.5 w-3.5 fill-current" />
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 flex-1">
                    {item.title}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Up Next & Related Videos */}
        <div className="glass-card rounded-2xl p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              {filteredRelated.length > 0 ? 'Related Videos' : 'Up Next (Recent)'}
            </h2>
            <div className="flex items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 cursor-pointer">
                <span>Autoplay</span>
                <input
                  type="checkbox"
                  checked={Boolean(preferences.autoplayNext)}
                  onChange={(e) => updatePreferences({ autoplayNext: e.target.checked })}
                  className="h-3.5 w-3.5 accent-[rgb(var(--accent-rgb))]"
                />
              </label>
              <button
                type="button"
                onClick={() => loadRelated(true)}
                className="btn-ghost p-1.5"
                title="Refresh recommendations"
                aria-label="Refresh recommendations"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingRelated ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {upNextVideo && activeQueue.items.length === 0 && (
            <div className="rounded-xl bg-accent/[0.07] border border-accent/20 p-2">
              <p className="text-[10px] font-bold uppercase tracking-wider text-accent px-1 mb-1">
                Up Next
              </p>
              <button
                type="button"
                onClick={() => playVideo(upNextVideo, { resume: false })}
                className="flex w-full items-center gap-2.5 text-left group"
              >
                <div className="relative w-28 aspect-video rounded-lg overflow-hidden bg-surface-900 shrink-0">
                  <img
                    src={upNextVideo.thumbnail || getThumbnailUrl(upNextVideo.videoId)}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                  {upNextVideo.duration && typeof upNextVideo.duration === 'string' && (
                    <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[10px] font-semibold text-white">
                      {upNextVideo.duration}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-zinc-900 dark:text-white line-clamp-2 group-hover:text-accent">
                    {upNextVideo.title}
                  </p>
                  {upNextVideo.channelTitle && (
                    <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                      {upNextVideo.channelTitle}
                    </p>
                  )}
                </div>
              </button>
            </div>
          )}

          {relatedError && (
            <p className="text-xs text-amber-400 bg-amber-500/10 rounded-xl p-2.5">
              {relatedError}
            </p>
          )}

          {loadingRelated ? (
            <div className="space-y-2.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex gap-2.5">
                  <div className="w-28 aspect-video rounded-lg skeleton-shimmer shrink-0" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-3 w-5/6 rounded skeleton-shimmer" />
                    <div className="h-2.5 w-1/2 rounded skeleton-shimmer" />
                  </div>
                </div>
              ))}
            </div>
          ) : sidebarItems.length > 0 ? (
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {sidebarItems.map((item) => (
                <div
                  key={item.videoId}
                  className="group flex items-start gap-2.5 rounded-xl p-1.5 hover:bg-zinc-200/70 dark:hover:bg-white/[0.06] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => playVideo(item, { resume: false })}
                    className="relative w-28 aspect-video rounded-lg overflow-hidden bg-surface-900 shrink-0"
                  >
                    <img
                      src={item.thumbnail || getThumbnailUrl(item.videoId)}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                    {item.duration && typeof item.duration === 'string' && (
                      <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[10px] font-semibold text-white">
                        {item.duration}
                      </span>
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => playVideo(item, { resume: false })}
                      className="text-left text-xs font-semibold text-zinc-900 dark:text-zinc-100 line-clamp-2 hover:text-accent"
                    >
                      {item.title}
                    </button>
                    {item.channelTitle && (
                      <p className="mt-0.5 text-[11px] text-zinc-500 truncate">
                        {item.channelTitle}
                      </p>
                    )}
                    <div className="mt-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={() => toggleWatchLater(item)}
                        className="rounded p-1 text-zinc-400 hover:text-accent"
                        title="Watch Later"
                        aria-label="Watch Later"
                      >
                        <Clock className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => markNotInterested(item.videoId)}
                        className="rounded p-1 text-zinc-400 hover:text-zinc-200"
                        title="Not Interested"
                        aria-label="Not Interested"
                      >
                        <EyeOff className="h-3 w-3" />
                      </button>
                      {(item.channelId || item.channelTitle) && (
                        <button
                          type="button"
                          onClick={() =>
                            hideChannel(item.channelId || item.channelTitle, item.channelTitle)
                          }
                          className="rounded p-1 text-zinc-400 hover:text-rose-400"
                          title="Hide channel"
                          aria-label="Hide channel"
                        >
                          <Ban className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-zinc-500 dark:text-zinc-400 py-4 text-center">
              Connect YOUTUBE_API_KEY for live related recommendations, or watch more videos to build your Up Next list.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}
