import React, { useEffect, useMemo, useState } from 'react';
import { Users, UserMinus, RefreshCw, KeyRound, Search, ExternalLink } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { fetchChannelUploads } from '../utils/api.js';
import { VideoCard, VideoCardSkeleton } from '../components/VideoCard.jsx';

export function SubscriptionsView() {
  const { subscriptions, toggleSubscription, apiStatus } = useApp();
  const [selectedChannelId, setSelectedChannelId] = useState('all');
  const [filterText, setFilterText] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [uploads, setUploads] = useState([]);
  const [nextPageToken, setNextPageToken] = useState(null);
  const [totalResults, setTotalResults] = useState(null);
  const [error, setError] = useState('');

  const selectedChannel = useMemo(
    () => subscriptions.find((s) => s.channelId === selectedChannelId) || null,
    [subscriptions, selectedChannelId]
  );

  const loadUploads = async ({ pageToken = '', append = false, force = false } = {}) => {
    const validChannels = subscriptions.filter(
      (s) => s.channelId && !s.channelId.startsWith('name:')
    );
    if (!apiStatus.configured || validChannels.length === 0) {
      setUploads([]);
      setNextPageToken(null);
      setTotalResults(null);
      return;
    }

    if (append) setLoadingMore(true);
    else setLoading(true);
    setError('');

    // Single channel selected -> full paginated channel video library (24 per page, 2 quota units!)
    if (selectedChannelId !== 'all') {
      const res = await fetchChannelUploads(selectedChannelId, {
        maxResults: 24,
        pageToken,
        forceRefresh: force,
      });
      if (res.ok && Array.isArray(res.items)) {
        setUploads((prev) =>
          append
            ? [
                ...prev,
                ...res.items.filter((v) => !prev.some((p) => p.videoId === v.videoId)),
              ]
            : res.items
        );
        setNextPageToken(res.nextPageToken || null);
        setTotalResults(res.totalResults ?? null);
      } else if (res.error) {
        setError(res.error);
      }
      setLoading(false);
      setLoadingMore(false);
      return;
    }

    // "All Followed" combined feed -> fetch latest 8 from up to 8 followed channels (only 2 units each!)
    const targets = validChannels.slice(0, 8);
    const results = await Promise.all(
      targets.map((ch) =>
        fetchChannelUploads(ch.channelId, { maxResults: 8, forceRefresh: force })
      )
    );
    const combined = [];
    let firstErr = '';
    for (const r of results) {
      if (r.ok && Array.isArray(r.items)) {
        combined.push(...r.items);
      } else if (r.error && !firstErr) {
        firstErr = r.error;
      }
    }

    combined.sort(
      (a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()
    );
    setUploads(combined);
    setNextPageToken(null);
    setTotalResults(combined.length);
    setError(firstErr);
    setLoading(false);
    setLoadingMore(false);
  };

  useEffect(() => {
    setFilterText('');
    setNextPageToken(null);
    loadUploads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscriptions.length, selectedChannelId, apiStatus.configured]);

  const filteredUploads = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return uploads;
    return uploads.filter(
      (v) =>
        v.title?.toLowerCase().includes(q) || v.channelTitle?.toLowerCase().includes(q)
    );
  }, [uploads, filterText]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
              Followed Channels
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Click any channel to browse its entire video library with Load More pagination.
            </p>
          </div>
        </div>

        {apiStatus.configured && subscriptions.length > 0 && (
          <button
            type="button"
            onClick={() => loadUploads({ force: true })}
            className="btn-subtle text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        )}
      </div>

      {subscriptions.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            You aren&apos;t following any channels yet
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Click <strong>Follow</strong> on any watch page or choose <strong>Follow Channel</strong> from any video card menu.
          </p>
        </div>
      ) : (
        <>
          {/* Followed Channels Selector */}
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => setSelectedChannelId('all')}
              className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition-all ${
                selectedChannelId === 'all'
                  ? 'bg-accent text-white'
                  : 'glass-card text-zinc-700 dark:text-zinc-300'
              }`}
            >
              All Followed ({subscriptions.length})
            </button>

            {subscriptions.map((ch) => {
              const active = selectedChannelId === ch.channelId;
              return (
                <div
                  key={ch.channelId}
                  className={`inline-flex items-center gap-2 rounded-xl pl-2 pr-1.5 py-1.5 border transition-all ${
                    active
                      ? 'bg-accent/15 border-accent/40 text-accent'
                      : 'glass-card text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedChannelId(ch.channelId)}
                    className="inline-flex items-center gap-2 text-xs font-semibold"
                  >
                    {ch.channelAvatar ? (
                      <img
                        src={ch.channelAvatar}
                        alt=""
                        className="h-6 w-6 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent/20 text-[10px] font-bold text-accent">
                        {(ch.channelTitle || 'C').charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span>{ch.channelTitle}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedChannelId === ch.channelId) setSelectedChannelId('all');
                      toggleSubscription(ch);
                    }}
                    className="rounded-lg p-1 text-zinc-400 hover:text-rose-500"
                    title={`Unfollow ${ch.channelTitle}`}
                    aria-label={`Unfollow ${ch.channelTitle}`}
                  >
                    <UserMinus className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Dedicated Channel Header & In-Channel Filter when a specific channel is selected */}
          {selectedChannel && (
            <div className="glass-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {selectedChannel.channelAvatar ? (
                  <img
                    src={selectedChannel.channelAvatar}
                    alt={selectedChannel.channelTitle}
                    className="h-12 w-12 rounded-full object-cover shrink-0"
                  />
                ) : (
                  <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent/20 text-base font-bold text-accent shrink-0">
                    {(selectedChannel.channelTitle || 'C').charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-zinc-950 dark:text-white truncate">
                    {selectedChannel.channelTitle}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Showing {uploads.length}
                    {totalResults && totalResults > uploads.length
                      ? ` of ${totalResults.toLocaleString()} total videos`
                      : ' videos'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-zinc-400" />
                  <input
                    type="text"
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    placeholder="Filter loaded videos..."
                    className="input-glass pl-8 py-1.5 text-xs w-48 sm:w-56"
                  />
                </div>
                {selectedChannel.channelId?.startsWith('UC') && (
                  <a
                    href={`https://www.youtube.com/channel/${selectedChannel.channelId}/videos`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-ghost text-xs py-1.5"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    YouTube
                  </a>
                )}
              </div>
            </div>
          )}

          {/* Videos Grid */}
          {!apiStatus.configured ? (
            <div className="glass-card rounded-2xl p-6 max-w-2xl flex items-start gap-3">
              <KeyRound className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                Your followed channels are saved. Add <code className="font-mono">YOUTUBE_API_KEY</code> in Netlify Environment Variables to fetch their full video catalogs here.
              </p>
            </div>
          ) : loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 12 }).map((_, i) => (
                <VideoCardSkeleton key={i} />
              ))}
            </div>
          ) : error && uploads.length === 0 ? (
            <div className="glass-card rounded-2xl p-5 text-xs text-rose-400">{error}</div>
          ) : filteredUploads.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {filteredUploads.map((video) => (
                  <VideoCard key={video.videoId} video={video} />
                ))}
              </div>

              {selectedChannelId !== 'all' && nextPageToken && (
                <div className="flex justify-center pt-2">
                  <button
                    type="button"
                    disabled={loadingMore}
                    onClick={() =>
                      loadUploads({ pageToken: nextPageToken, append: true })
                    }
                    className="btn-subtle px-6 py-2.5 text-sm"
                  >
                    {loadingMore
                      ? 'Loading more videos...'
                      : `Load More Videos (${uploads.length}${
                          totalResults ? ` / ${totalResults.toLocaleString()}` : ''
                        })`}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-zinc-500">
              {filterText
                ? `No loaded videos match "${filterText}". Click Load More Videos or clear the filter.`
                : 'No videos loaded for this channel yet. Follow channels from Homepage/Search results so their official YouTube Channel ID is stored.'}
            </div>
          )}
        </>
      )}
    </div>
  );
}
