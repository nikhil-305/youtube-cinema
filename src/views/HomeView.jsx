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
  SlidersHorizontal,
  Plus,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { QuickUrlBar } from '../components/QuickUrlBar.jsx';
import { VideoCard, VideoCardSkeleton } from '../components/VideoCard.jsx';
import { fetchForYouFeed, fetchHomeFeed } from '../utils/api.js';
import { INTEREST_PRESETS } from '../utils/storage.js';

const HOME_CATEGORIES = [
  { id: 'foryou', label: 'For You' },
  { id: 'coding', label: 'Coding' },
  { id: 'webdev', label: 'Web Dev' },
  { id: 'aitech', label: 'AI & Tech' },
  { id: 'education', label: 'Education' },
  { id: 'podcasts', label: 'Podcasts' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'music', label: 'Music' },
  { id: 'sports', label: 'Sports' },
  { id: 'news', label: 'News' },
  { id: 'live', label: 'Live' },
];

function extractHistoryTopics(history = [], favorites = []) {
  const stopWords = new Set([
    'video',
    'official',
    'full',
    'course',
    'tutorial',
    'with',
    'from',
    'this',
    'that',
    'your',
    'best',
    '2024',
    '2025',
    '2026',
    'hindi',
    'english',
    'youtube',
    'shorts',
  ]);
  const counts = {};
  for (const item of [...favorites.slice(0, 6), ...history.slice(0, 10)]) {
    const words = (item.title || '')
      .toLowerCase()
      .replace(/[^a-z0-9+\s#]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !stopWords.has(w));
    for (const w of words) {
      counts[w] = (counts[w] || 0) + 1;
    }
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([word]) => word);
}

export function HomeView() {
  const {
    history,
    favorites,
    subscriptions,
    hiddenChannels,
    notInterested,
    navigate,
    removeHistoryItem,
    preferences,
    updatePreferences,
  } = useApp();

  const [category, setCategory] = useState('foryou');
  const [showQuickUrl, setShowQuickUrl] = useState(false);
  const [showInterestsEditor, setShowInterestsEditor] = useState(false);
  const [customTopic, setCustomTopic] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [feedState, setFeedState] = useState({
    configured: true,
    items: [],
    nextPageToken: null,
    error: null,
    quotaFallback: false,
  });

  const userInterests = useMemo(
    () =>
      Array.isArray(preferences.interests) && preferences.interests.length > 0
        ? preferences.interests
        : ['Coding & Programming', 'Web Development', 'AI & Tech'],
    [preferences.interests]
  );

  const combinedTopics = useMemo(() => {
    const learned = extractHistoryTopics(history, favorites);
    return [...new Set([...userInterests, ...learned])].slice(0, 5);
  }, [userInterests, history, favorites]);

  const followedChannelIds = useMemo(
    () =>
      subscriptions
        .map((s) => s.channelId)
        .filter((cid) => cid && cid.startsWith('UC')),
    [subscriptions]
  );

  const loadFeed = async ({ cat = category, pageToken = '', append = false, force = false } = {}) => {
    if (append) {
      setLoadingMore(true);
    } else {
      setLoading(true);
    }

    const res =
      cat === 'foryou'
        ? await fetchForYouFeed({
            topics: combinedTopics,
            channels: followedChannelIds,
            region: preferences.regionCode || 'IN',
            pageToken,
            forceRefresh: force,
          })
        : await fetchHomeFeed({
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
          ? [
              ...prev.items,
              ...incoming.filter((v) => !prev.items.some((p) => p.videoId === v.videoId)),
            ]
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
  }, [category, preferences.regionCode, userInterests.join('|'), followedChannelIds.join('|')]);

  const toggleInterest = (topic) => {
    const exists = userInterests.includes(topic);
    const next = exists
      ? userInterests.filter((t) => t !== topic)
      : [...userInterests, topic];
    if (next.length === 0) return; // keep at least 1 topic active
    updatePreferences({ interests: next });
  };

  const handleAddCustomTopic = (e) => {
    e.preventDefault();
    const cleaned = customTopic.trim();
    if (!cleaned) return;
    if (!userInterests.includes(cleaned)) {
      updatePreferences({ interests: [cleaned, ...userInterests].slice(0, 8) });
    }
    setCustomTopic('');
  };

  const visibleFeed = useMemo(() => {
    const followedSet = new Set(subscriptions.map((s) => s.channelId));
    return feedState.items
      .filter(
        (v) =>
          !notInterested.includes(v.videoId) &&
          !hiddenChannels.includes(v.channelId) &&
          !hiddenChannels.includes(v.channelTitle)
      )
      .sort((a, b) => {
        const scoreA = followedSet.has(a.channelId) ? 5 : 0;
        const scoreB = followedSet.has(b.channelId) ? 5 : 0;
        return scoreB - scoreA;
      });
  }, [feedState.items, subscriptions, notInterested, hiddenChannels]);

  const continueWatching = useMemo(() => history.slice(0, 4), [history]);
  const isCompact = preferences.density === 'compact';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Category Navigation Bar + Personalize Interests + Quick URL */}
      <div className="flex items-center justify-between gap-2">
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

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowInterestsEditor((s) => !s)}
            className={`btn-subtle py-1.5 px-3 text-xs ${
              showInterestsEditor ? 'border-accent/40 text-accent' : ''
            }`}
            title="Customize your For You topics"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Interests</span>
          </button>

          <button
            type="button"
            onClick={() => setShowQuickUrl((s) => !s)}
            className={`btn-subtle py-1.5 px-3 text-xs ${
              showQuickUrl ? 'border-accent/40 text-accent' : ''
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Paste URL</span>
            {showQuickUrl ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Personalized Interests Editor Panel */}
      {showInterestsEditor && (
        <div className="glass-card rounded-2xl p-4 sm:p-5 space-y-3.5 border-accent/25 animate-slide-up">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                Tune Your &ldquo;For You&rdquo; Feed
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Select topics you care about (blended automatically with your Followed Channels and Watch History).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowInterestsEditor(false)}
              className="btn-ghost p-1.5"
              aria-label="Close interests editor"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {[...new Set([...userInterests, ...INTEREST_PRESETS])].map((topic) => {
              const active = userInterests.includes(topic);
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => toggleInterest(topic)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition-all ${
                    active
                      ? 'bg-accent/15 border-accent/40 text-accent'
                      : 'bg-zinc-100 dark:bg-white/[0.04] border-zinc-200 dark:border-white/[0.08] text-zinc-600 dark:text-zinc-300 hover:border-white/20'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {topic}
                </button>
              );
            })}
          </div>

          <form onSubmit={handleAddCustomTopic} className="flex gap-2 max-w-md">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Add custom topic (e.g., C++ DSA, React, Node.js)..."
              maxLength={40}
              className="input-glass flex-1 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={!customTopic.trim()}
              className="btn-primary py-1.5 px-3 text-xs"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          </form>
        </div>
      )}

      {/* Collapsible Quick Video/Playlist URL Bar */}
      {(showQuickUrl || !feedState.configured) && <QuickUrlBar compact={feedState.configured} />}

      {/* Active For You Context Chip */}
      {category === 'foryou' && feedState.configured && !loading && visibleFeed.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5 text-accent" />
            Personalized for:{' '}
            <strong className="text-zinc-800 dark:text-zinc-200">
              {userInterests.slice(0, 3).join(', ')}
            </strong>
            {followedChannelIds.length > 0 ? ` + ${followedChannelIds.length} followed channels` : ''}
          </span>
          <button
            type="button"
            onClick={() => loadFeed({ cat: category, force: true })}
            className="inline-flex items-center gap-1 hover:text-accent transition-colors"
          >
            <RefreshCw className="h-3 w-3" />
            Refresh
          </button>
        </div>
      )}

      {feedState.quotaFallback && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-4 py-2.5 text-xs text-amber-300 flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0" />
          Showing cached recommendations because the daily YouTube Data API quota was reached.
        </div>
      )}

      {/* Primary Video Recommendation Grid */}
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

        {!loading && !feedState.configured && (
          <div className="glass-card rounded-2xl p-6 max-w-2xl">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-400 shrink-0">
                <KeyRound className="h-5 w-5" />
              </span>
              <div className="space-y-2.5">
                <h2 className="text-base font-bold text-zinc-900 dark:text-white">
                  Connect YouTube Data API v3 for Live Personalized Recommendations
                </h2>
                <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Add{' '}
                  <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs">
                    YOUTUBE_API_KEY
                  </code>{' '}
                  in your Netlify site environment variables to unlock your personalized feed, search, and related videos. Direct URL playback works right now above.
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

      {/* Continue Watching Shelf */}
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
