import React, { useEffect, useState } from 'react';
import { Users, UserMinus, RefreshCw, KeyRound } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { fetchChannelUploads } from '../utils/api.js';
import { VideoCard, VideoCardSkeleton } from '../components/VideoCard.jsx';

export function SubscriptionsView() {
  const { subscriptions, toggleSubscription, apiStatus } = useApp();
  const [selectedChannelId, setSelectedChannelId] = useState('all');
  const [loading, setLoading] = useState(false);
  const [uploads, setUploads] = useState([]);
  const [error, setError] = useState('');

  const loadUploads = async () => {
    const validChannels = subscriptions.filter(
      (s) => s.channelId && !s.channelId.startsWith('name:')
    );
    if (!apiStatus.configured || validChannels.length === 0) {
      setUploads([]);
      return;
    }

    setLoading(true);
    setError('');

    const targets =
      selectedChannelId === 'all'
        ? validChannels.slice(0, 4) // Quota-conscious cap: max 4 channels per feed load
        : validChannels.filter((c) => c.channelId === selectedChannelId);

    const results = await Promise.all(targets.map((ch) => fetchChannelUploads(ch.channelId, 6)));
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
    setError(firstErr);
    setLoading(false);
  };

  useEffect(() => {
    loadUploads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscriptions.length, selectedChannelId, apiStatus.configured]);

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
              Your YouTube Cinema channel subscriptions — synced separately from native YouTube.
            </p>
          </div>
        </div>

        {apiStatus.configured && subscriptions.length > 0 && (
          <button type="button" onClick={loadUploads} className="btn-subtle text-xs">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Uploads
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
          {/* Followed Channels Strip */}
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
                    onClick={() => toggleSubscription(ch)}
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

          {/* Latest Uploads Grid */}
          {!apiStatus.configured ? (
            <div className="glass-card rounded-2xl p-6 max-w-2xl flex items-start gap-3">
              <KeyRound className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
                Your followed channels are saved. Add <code className="font-mono">YOUTUBE_API_KEY</code> in Netlify Environment Variables to automatically fetch their latest uploads here.
              </p>
            </div>
          ) : loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {Array.from({ length: 8 }).map((_, i) => (
                <VideoCardSkeleton key={i} />
              ))}
            </div>
          ) : error && uploads.length === 0 ? (
            <div className="glass-card rounded-2xl p-5 text-xs text-rose-400">{error}</div>
          ) : uploads.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {uploads.map((video) => (
                <VideoCard key={video.videoId} video={video} />
              ))}
            </div>
          ) : (
            <div className="glass-card rounded-2xl p-8 text-center text-xs text-zinc-500">
              No recent uploads loaded for the selected channel. Follow channels from Homepage/Search results so their official YouTube Channel ID is stored.
            </div>
          )}
        </>
      )}
    </div>
  );
}
