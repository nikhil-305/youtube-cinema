import React, { useEffect, useState } from 'react';
import { Search, KeyRound, AlertCircle } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { searchYouTubeVideos } from '../utils/api.js';
import { VideoCard, VideoCardSkeleton } from '../components/VideoCard.jsx';
import { QuickUrlBar } from '../components/QuickUrlBar.jsx';

const SORT_OPTIONS = [
  { id: 'relevance', label: 'Relevance' },
  { id: 'date', label: 'Upload Date' },
  { id: 'viewCount', label: 'View Count' },
];

export function SearchView() {
  const { searchQuery } = useApp();
  const [order, setOrder] = useState('relevance');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [state, setState] = useState({
    configured: true,
    items: [],
    nextPageToken: null,
    error: null,
  });

  const runSearch = async ({ pageToken = '', append = false } = {}) => {
    const q = searchQuery.trim();
    if (!q) {
      setState({ configured: true, items: [], nextPageToken: null, error: null });
      return;
    }

    if (append) setLoadingMore(true);
    else setLoading(true);

    const res = await searchYouTubeVideos(q, { order, pageToken });
    if (!res.configured) {
      setState({ configured: false, items: [], nextPageToken: null, error: null });
    } else if (!res.ok || res.error) {
      setState((prev) => ({
        configured: true,
        items: append ? prev.items : [],
        nextPageToken: null,
        error: res.error || 'Search failed.',
      }));
    } else {
      setState((prev) => {
        const incoming = res.items || [];
        return {
          configured: true,
          items: append
            ? [...prev.items, ...incoming.filter((v) => !prev.items.some((p) => p.videoId === v.videoId))]
            : incoming,
          nextPageToken: res.nextPageToken || null,
          error: null,
        };
      });
    }

    setLoading(false);
    setLoadingMore(false);
  };

  useEffect(() => {
    runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, order]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <Search className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
              {searchQuery ? `Results for “${searchQuery}”` : 'Search YouTube'}
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Cached server-side search via Netlify Functions, or paste a YouTube URL anytime.
            </p>
          </div>
        </div>

        {searchQuery && state.configured && (
          <div className="flex items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-white/[0.06] p-1">
            {SORT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setOrder(opt.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  order === opt.id
                    ? 'bg-accent text-white'
                    : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {!searchQuery && <QuickUrlBar />}

      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <VideoCardSkeleton key={i} />
          ))}
        </div>
      )}

      {!loading && searchQuery && !state.configured && (
        <div className="space-y-5">
          <div className="glass-card rounded-2xl p-6 max-w-2xl flex items-start gap-4">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 shrink-0">
              <KeyRound className="h-5 w-5" />
            </span>
            <div className="space-y-2">
              <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                Keyword Search Requires YOUTUBE_API_KEY
              </h2>
              <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Add <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">YOUTUBE_API_KEY</code> in Netlify Environment Variables to enable server-side YouTube search. URL playback works right now below.
              </p>
            </div>
          </div>
          <QuickUrlBar />
        </div>
      )}

      {!loading && state.configured && state.error && (
        <div className="glass-card rounded-2xl p-5 border-rose-500/30 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">Search Unavailable</h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{state.error}</p>
          </div>
        </div>
      )}

      {!loading && state.items.length > 0 && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {state.items.map((video) => (
              <VideoCard key={video.videoId} video={video} />
            ))}
          </div>

          {state.nextPageToken && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => runSearch({ pageToken: state.nextPageToken, append: true })}
                className="btn-subtle px-6 py-2.5 text-sm"
              >
                {loadingMore ? 'Loading more...' : 'Load More Results'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
