import React, { useEffect, useState } from 'react';
import { Flame, RefreshCw, KeyRound, AlertCircle, Globe } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { fetchTrendingVideos } from '../utils/api.js';
import { VideoCard, VideoCardSkeleton } from '../components/VideoCard.jsx';
import { QuickUrlBar } from '../components/QuickUrlBar.jsx';

const REGIONS = [
  { code: 'IN', label: 'India' },
  { code: 'US', label: 'United States' },
  { code: 'GB', label: 'United Kingdom' },
  { code: 'CA', label: 'Canada' },
  { code: 'AU', label: 'Australia' },
  { code: 'JP', label: 'Japan' },
];

const CATEGORIES = [
  { id: '', label: 'All' },
  { id: '10', label: 'Music' },
  { id: '20', label: 'Gaming' },
  { id: '28', label: 'Science & Tech' },
  { id: '27', label: 'Education' },
  { id: '24', label: 'Entertainment' },
];

export function TrendingView() {
  const { preferences, updatePreferences } = useApp();
  const [region, setRegion] = useState(preferences.regionCode || 'IN');
  const [categoryId, setCategoryId] = useState('');
  const [loading, setLoading] = useState(true);
  const [state, setState] = useState({ configured: true, items: [], error: null });

  const loadTrending = async (reg = region, cat = categoryId) => {
    setLoading(true);
    const res = await fetchTrendingVideos(reg, cat);
    if (!res.configured) {
      setState({ configured: false, items: [], error: null });
    } else if (!res.ok || res.error) {
      setState({
        configured: true,
        items: [],
        error: res.error || 'Could not load trending videos.',
      });
    } else {
      setState({ configured: true, items: res.items || [], error: null });
    }
    setLoading(false);
  };

  useEffect(() => {
    loadTrending(region, categoryId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [region, categoryId]);

  const handleRegionChange = (code) => {
    setRegion(code);
    updatePreferences({ regionCode: code });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <Flame className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
              Trending Discovery
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Live popular videos powered by YouTube Data API v3 via Netlify Functions.
            </p>
          </div>
        </div>

        {state.configured && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-100 dark:bg-white/[0.06] border border-zinc-200 dark:border-white/[0.08] px-3 py-1.5">
              <Globe className="h-3.5 w-3.5 text-zinc-500" />
              <select
                value={region}
                onChange={(e) => handleRegionChange(e.target.value)}
                aria-label="Select region"
                className="bg-transparent text-xs font-semibold text-zinc-800 dark:text-zinc-200 outline-none"
              >
                {REGIONS.map((r) => (
                  <option key={r.code} value={r.code} className="bg-surface-900 text-white">
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => loadTrending(region, categoryId)}
              className="btn-subtle py-1.5 px-3 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        )}
      </div>

      {/* Category Pills */}
      {state.configured && (
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id || 'all'}
              type="button"
              onClick={() => setCategoryId(cat.id)}
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                categoryId === cat.id
                  ? 'bg-accent text-white shadow-sm'
                  : 'bg-zinc-100 dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/80 dark:hover:bg-white/[0.12]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      )}

      {/* Loading Skeletons */}
      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <VideoCardSkeleton key={i} />
          ))}
        </div>
      )}

      {/* Honest Unconfigured API State — zero fake trending videos */}
      {!loading && !state.configured && (
        <div className="space-y-6">
          <div className="glass-card rounded-2xl p-6 sm:p-8 max-w-2xl">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 shrink-0">
                <KeyRound className="h-5 w-5" />
              </span>
              <div className="space-y-3">
                <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white">
                  YouTube Data API v3 Not Configured Yet
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Trending discovery requires a server-side YouTube Data API v3 key so this app never shows fabricated videos. URL-based playback, playlists, history, and favorites already work without any API key.
                </p>
                <ol className="list-decimal list-inside space-y-1.5 text-xs sm:text-sm text-zinc-600 dark:text-zinc-300">
                  <li>Enable <strong>YouTube Data API v3</strong> in Google Cloud Console and create an API key.</li>
                  <li>In Netlify, open <strong>Site configuration → Environment variables</strong>.</li>
                  <li>Add <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">YOUTUBE_API_KEY</code> and redeploy your site.</li>
                </ol>
              </div>
            </div>
          </div>
          <QuickUrlBar />
        </div>
      )}

      {/* Error / Quota Limit State */}
      {!loading && state.configured && state.error && (
        <div className="glass-card rounded-2xl p-6 border-rose-500/30 flex items-start gap-3">
          <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
              Unable to load Trending videos
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">{state.error}</p>
          </div>
        </div>
      )}

      {/* Legitimate Trending Results */}
      {!loading && state.configured && !state.error && state.items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {state.items.map((video) => (
            <VideoCard key={video.videoId} video={video} />
          ))}
        </div>
      )}
    </div>
  );
}
