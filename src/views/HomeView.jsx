import React, { useEffect, useMemo, useState } from 'react';
import {
  Link2,
  History,
  ArrowRight,
  RefreshCw,
  KeyRound,
  AlertCircle,
  Users,
  Sparkles,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { QuickUrlBar } from '../components/QuickUrlBar.jsx';
import { VideoCard, VideoCardSkeleton } from '../components/VideoCard.jsx';
import { fetchHomeFeed } from '../utils/api.js';

const HOME_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'music', label: 'Music' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'technology', label: 'Technology' },
  { id: 'education', label: 'Education' },
  { id: 'entertainment', label: 'Entertainment' },
  { id: 'news', label: 'News' },
  { id: 'sports', label: 'Sports' },
  { id: 'podcasts', label: 'Podcasts' },
  { id: 'live', label: 'Live' },
];

export function HomeView() {
  const {
    history,
    subscriptions,
    hiddenChannels,
    notInterested,
    navigate,
    removeHistoryItem,
    preferences,
  } = useApp();

  const [category, setCategory] = useState('all');
  const [showQuickUrl, setShowQuickUrl] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedState, setFeedState] = useState({
    configured: true,
    items: [],
    nextPageToken: null,
    error: null,
    quotaFallback: false,
  });

  const loadFeed = async ({ cat = category, pageToken = '', append = false, force = false } = {}) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    const res = await fetchHomeFeed({
      region: preferences.regionCode || 'IN',
      category: cat,
      pageToken,
      forceRefresh: force,
    });

    if (!res.configured) {
      setFeedState({
        configured: false,
        items: [],
        nextPageToken: null,
        error: null,
        quotaFallback: false,
      });
    } else if (!res.ok || res.error) {
      setFeedState((prev) => ({
        configured: true,
        items: append ? prev.items : [],
        nextPageToken: null,
        error: res.error || 'Could not load YouTube recommendations.',
        quotaFallback: false,
      }));
    } else {
      setFeedState((prev) => {
        const incoming = res.items || [];
        const merged = append
          ? [...prev.items, ...incoming.filter((v) => !prev.items.some((p) => p.videoId === v.videoId))]
          : incoming;
        return {
          configured: true,
          items: merged,
          nextPageToken: res.nextPageToken || null,
          error: null,
          quotaFallback: Boolean(res.quotaFallback),
        };
      });
    }

    setLoading(false);
    setLoadingMore(false);
  };

  useEffect(() => {
    loadFeed({ cat: category });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [category, preferences.regionCode]);

  // Personalize ranking (boost followed channels & frequently watched categories) and apply user filters
  const visibleFeed = useMemo(() => {
    const followedSet = new Set(subscriptions.map((s) => s.channelId));
    const categoryWeight = {};
    for (const h of history.slice(0, 40)) {
      if (h.categoryId) {
        categoryWeight[h.categoryId] = (categoryWeight[h.categoryId] || 0) + 1;
      }
    }

    return feedState.items
      .filter(
        (v) =>
          !notInterested.includes(v.videoId) &&
          !hiddenChannels.includes(v.channelId) &&
          !hiddenChannels.includes(v.channelTitle)
      )
      .sort((a, b) => {
        const scoreA =
          (followedSet.has(a.channelId) ? 10 : 0) + (categoryWeight[a.categoryId] || 0);
        const scoreB =
          (followedSet.has(b.channelId) ? 10 : 0) + (categoryWeight[b.categoryId] || 0);
        return scoreB - scoreA;
      });
  }, [feedState.items, subscriptions, history, notInterested, hiddenChannels]);

  const continueWatching = useMemo(() => history.slice(0, 4), [history]);
  const isCompact = preferences.density === 'compact';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Traditional YouTube Category Navigation Bar + Quick URL Trigger */}
      <div className="flex items-center justify-between gap-3">
        <div
          className="flex-1 flex items-center gap-2 overflow-x-auto pb-1.5 no-scrollbar"
          role="tablist"
          aria-label="Video categories"
        >
          {HOME_CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(cat.id)}
                className={`shrink-0 rounded-xl px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition-all ${
                  active
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 shadow-sm'
                    : 'bg-zinc-200/75 dark:bg-white/[0.07] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-300/80 dark:hover:bg-white/[0.13]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowQuickUrl((s) => !s)}
          className={`btn-subtle py-1.5 px-3 text-xs shrink-0 ${
            showQuickUrl ? 'border-accent/40 text-accent' : ''
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Paste URL</span>
          {showQuickUrl ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Collapsible Quick Video Player (always available, never crowds the YouTube feed) */}
      {(showQuickUrl || !feedState.configured) && <QuickUrlBar compact={feedState.configured} />}

      {/* Quota Fallback Notice */}
      {feedState.quotaFallback && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-2.5 text-xs text-amber-300 flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0" />
          Showing cached YouTube recommendations because the daily YouTube Data API quota was reached.
        </div>
      )}

      {/* Primary YouTube-Style Recommendation Grid */}
      <section className="space-y-4">
        {loading && (
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${
              isCompact ? 'gap-3' : 'gap-4'
            }`}
          >
            {Array.from({ length: 12 }).map((_, i) => (
              <VideoCardSkeleton key={i} />
            ))}
          </div>
        )}

        {/* Honest API Setup State — Zero Fake Videos */}
        {!loading && !feedState.configured && (
          <div className="glass-card rounded-2xl p-6 max-w-2xl">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 shrink-0">
                <KeyRound className="h-5 w-5" />
              </span>
              <div className="space-y-2.5">
                <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                  Connect YouTube Data API v3 for Live Homepage Recommendations
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  YouTube Cinema never shows fake videos or fabricated stats. Add{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">
                    YOUTUBE_API_KEY
                  </code>{' '}
                  in your Netlify site environment variables to unlock real homepage recommendations, category feeds, search, and related videos. Direct URL playback works right now above.
                </p>
              </div>
            </div>
          </div>
        )}

        {!loading && feedState.configured && feedState.error && (
          <div className="glass-card rounded-2xl p-5 border-rose-500/30 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-zinc-900 dark:text-white">
                  Could not load recommendations
                </h3>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">{feedState.error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => loadFeed({ cat: category, force: true })}
              className="btn-subtle text-xs shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Retry
            </button>
          </div>
        )}

        {!loading && feedState.configured && visibleFeed.length > 0 && (
          <>
            <div
              className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${
                isCompact ? 'gap-3' : 'gap-4'
              }`}
            >
              {visibleFeed.map((video) => (
                <VideoCard key={video.videoId} video={video} compact={isCompact} />
              ))}
            </div>

            {feedState.nextPageToken && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() =>
                    loadFeed({
                      cat: category,
                      pageToken: feedState.nextPageToken,
                      append: true,
                    })
                  }
                  className="btn-subtle px-6 py-2.5 text-sm"
                >
                  {loadingMore ? 'Loading more...' : 'Load More Videos'}
                </button>
              </div>
            )}
          </>
        )}
      </section>

      {/* Continue Watching Shelf (compact secondary row, only when history exists) */}
      {continueWatching.length > 0 && (
        <section className="pt-4 border-t border-zinc-200/70 dark:border-white/[0.07] space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-accent" />
              <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white">
                Continue Watching
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('history')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              View history ({history.length})
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${
              isCompact ? 'gap-3' : 'gap-4'
            }`}
          >
            {continueWatching.map((video) => (
              <VideoCard
                key={video.videoId}
                video={video}
                showProgress
                compact={isCompact}
                showFeedActions={false}
                onRemove={removeHistoryItem}
                removeLabel="Remove from history"
              />
            ))}
          </div>
        </section>
      )}

      {/* Followed Channels Quick Banner */}
      {subscriptions.length > 0 && (
        <section className="pt-4 border-t border-zinc-200/70 dark:border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="h-5 w-5 text-accent" />
            <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              Following {subscriptions.length}{' '}
              {subscriptions.length === 1 ? 'channel' : 'channels'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('subscriptions')}
            className="btn-subtle text-xs"
          >
            Open Subscriptions Feed
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      )}
    </div>
  );
}
