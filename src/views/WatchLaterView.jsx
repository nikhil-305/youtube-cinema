import React, { useMemo, useState } from 'react';
import {
  Clock,
  Play,
  CheckCircle2,
  Circle,
  Trash2,
  ArrowUpDown,
  Link2,
  Plus,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { formatRelativeDate, getThumbnailUrl, parseYouTubeInput } from '../utils/youtubeParser.js';
import { fetchVideoOEmbed } from '../utils/api.js';

export function WatchLaterView() {
  const {
    watchLater,
    toggleWatchLater,
    toggleWatchLaterWatched,
    playCustomPlaylist,
    playVideo,
  } = useApp();

  const [sortOrder, setSortOrder] = useState('newest'); // 'newest' | 'oldest'
  const [hideWatched, setHideWatched] = useState(false);
  const [urlInput, setUrlInput] = useState('');
  const [urlError, setUrlError] = useState('');
  const [adding, setAdding] = useState(false);

  const visibleList = useMemo(() => {
    const filtered = hideWatched ? watchLater.filter((i) => !i.watched) : [...watchLater];
    filtered.sort((a, b) => {
      const ta = new Date(a.addedAt || 0).getTime();
      const tb = new Date(b.addedAt || 0).getTime();
      return sortOrder === 'newest' ? tb - ta : ta - tb;
    });
    return filtered;
  }, [watchLater, sortOrder, hideWatched]);

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    const parsed = parseYouTubeInput(urlInput);
    if (!parsed.valid || !parsed.videoId) {
      setUrlError(parsed.error || 'Paste a valid YouTube video URL.');
      return;
    }
    setUrlError('');
    setAdding(true);
    const meta = await fetchVideoOEmbed(parsed.videoId);
    toggleWatchLater({
      videoId: parsed.videoId,
      title: meta?.title || `YouTube Video (${parsed.videoId})`,
      channelTitle: meta?.channelTitle || '',
      thumbnail: meta?.thumbnail || getThumbnailUrl(parsed.videoId),
    });
    setUrlInput('');
    setAdding(false);
  };

  const handlePlayAll = () => {
    if (!visibleList.length) return;
    playCustomPlaylist({ id: 'watch_later', name: 'Watch Later', videos: visibleList }, 0);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <Clock className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
              Watch Later
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {watchLater.length} saved · {watchLater.filter((w) => !w.watched).length} unwatched
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSortOrder((s) => (s === 'newest' ? 'oldest' : 'newest'))}
            className="btn-subtle text-xs"
          >
            <ArrowUpDown className="h-3.5 w-3.5" />
            {sortOrder === 'newest' ? 'Newest first' : 'Oldest first'}
          </button>

          <button
            type="button"
            onClick={() => setHideWatched((h) => !h)}
            className={`btn-subtle text-xs ${hideWatched ? 'border-accent/40 text-accent' : ''}`}
          >
            {hideWatched ? 'Showing Unwatched' : 'Hide Watched'}
          </button>

          <button
            type="button"
            disabled={visibleList.length === 0}
            onClick={handlePlayAll}
            className="btn-primary text-xs"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Play All
          </button>
        </div>
      </div>

      {/* Quick Add URL to Watch Later */}
      <form onSubmit={handleQuickAdd} className="glass-card rounded-2xl p-4 space-y-2 max-w-2xl">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Link2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (urlError) setUrlError('');
              }}
              placeholder="Quick-add any YouTube video URL to Watch Later..."
              className="input-glass pl-10 py-2 text-sm"
            />
          </div>
          <button type="submit" disabled={adding || !urlInput.trim()} className="btn-subtle px-4 py-2 text-xs">
            <Plus className="h-4 w-4" />
            {adding ? 'Adding...' : 'Add'}
          </button>
        </div>
        {urlError && (
          <p className="flex items-center gap-1.5 text-xs text-rose-500">
            <AlertCircle className="h-3.5 w-3.5" />
            {urlError}
          </p>
        )}
      </form>

      {visibleList.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            Your Watch Later queue is empty
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Use the three-dot menu on any video card, click Watch Later on a video page, or paste a URL above.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleList.map((video, idx) => (
            <div
              key={video.videoId}
              className={`glass-card rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center gap-3.5 transition-opacity ${
                video.watched ? 'opacity-65' : ''
              }`}
            >
              <button
                type="button"
                onClick={() =>
                  playCustomPlaylist(
                    { id: 'watch_later', name: 'Watch Later', videos: visibleList },
                    idx
                  )
                }
                className="relative w-full sm:w-40 aspect-video rounded-xl overflow-hidden bg-surface-900 shrink-0 group"
              >
                <img
                  src={video.thumbnail || getThumbnailUrl(video.videoId)}
                  alt={video.title}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
                <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity text-white">
                  <Play className="h-6 w-6 fill-current" />
                </span>
                {video.duration && typeof video.duration === 'string' && (
                  <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {video.duration}
                  </span>
                )}
              </button>

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => playVideo(video)}
                  className={`text-left text-sm font-bold line-clamp-2 hover:text-accent ${
                    video.watched
                      ? 'line-through text-zinc-500'
                      : 'text-zinc-900 dark:text-white'
                  }`}
                >
                  {video.title}
                </button>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-zinc-500">
                  {video.channelTitle && <span>{video.channelTitle}</span>}
                  {video.addedAt && <span>• Added {formatRelativeDate(video.addedAt)}</span>}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleWatchLaterWatched(video.videoId)}
                  className={`btn-subtle py-1.5 px-3 text-xs ${
                    video.watched ? 'text-emerald-500 border-emerald-500/30' : ''
                  }`}
                >
                  {video.watched ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Watched
                    </>
                  ) : (
                    <>
                      <Circle className="h-3.5 w-3.5" />
                      Mark Watched
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => toggleWatchLater(video)}
                  className="btn-ghost p-2 hover:text-rose-500"
                  title="Remove from Watch Later"
                  aria-label="Remove from Watch Later"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
