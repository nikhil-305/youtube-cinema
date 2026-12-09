import React, { useMemo, useState } from 'react';
import { BarChart3, Clock, PlaySquare, Tv, Tag } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { CATEGORY_LABELS } from '../utils/storage.js';

function formatWatchDuration(totalSeconds) {
  const secs = Math.max(0, Math.floor(totalSeconds || 0));
  const hrs = Math.floor(secs / 3600);
  const mins = Math.floor((secs % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m`;
  return `${secs}s`;
}

export function AnalyticsView() {
  const { history, analyticsSessions } = useApp();
  const [range, setRange] = useState('weekly'); // 'daily' | 'weekly' | 'monthly'

  const stats = useMemo(() => {
    const totalSeconds = analyticsSessions.reduce((acc, s) => acc + (s.seconds || 0), 0);
    const totalVideos = history.length;

    const todayStr = new Date().toISOString().slice(0, 10);
    const todaySeconds = analyticsSessions
      .filter((s) => s.date === todayStr)
      .reduce((acc, s) => acc + (s.seconds || 0), 0);

    // Build day buckets for activity chart
    const daysCount = range === 'daily' ? 1 : range === 'weekly' ? 7 : 30;
    const buckets = [];
    const byDate = {};
    for (const s of analyticsSessions) {
      byDate[s.date] = (byDate[s.date] || 0) + (s.seconds || 0);
    }

    for (let i = daysCount - 1; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const label =
        daysCount <= 7
          ? d.toLocaleDateString(undefined, { weekday: 'short' })
          : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      buckets.push({ date: iso, label, seconds: byDate[iso] || 0 });
    }

    // Most watched channels from real history + analytics
    const channelMap = {};
    for (const s of analyticsSessions) {
      if (!s.channelTitle) continue;
      channelMap[s.channelTitle] = (channelMap[s.channelTitle] || 0) + (s.seconds || 0);
    }
    if (Object.keys(channelMap).length === 0) {
      for (const h of history) {
        if (!h.channelTitle) continue;
        channelMap[h.channelTitle] =
          (channelMap[h.channelTitle] || 0) + Math.max(h.lastPosition || 0, 1);
      }
    }
    const topChannels = Object.entries(channelMap)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);

    // Favorite categories from real watched metadata
    const catMap = {};
    for (const h of history) {
      if (!h.categoryId) continue;
      const label = CATEGORY_LABELS[h.categoryId] || `Category ${h.categoryId}`;
      catMap[label] = (catMap[label] || 0) + 1;
    }
    const topCategories = Object.entries(catMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const maxBucket = Math.max(...buckets.map((b) => b.seconds), 60);

    return {
      totalSeconds,
      todaySeconds,
      totalVideos,
      buckets,
      maxBucket,
      topChannels,
      topCategories,
    };
  }, [history, analyticsSessions, range]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <BarChart3 className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
              Personal Viewing Analytics
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Calculated strictly from your real recorded YouTube Cinema playback sessions.
            </p>
          </div>
        </div>

        <div className="flex rounded-xl bg-zinc-100 dark:bg-white/[0.06] p-1">
          {[
            { id: 'daily', label: 'Today' },
            { id: 'weekly', label: '7 Days' },
            { id: 'monthly', label: '30 Days' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                range === opt.id
                  ? 'bg-accent text-white'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
            <PlaySquare className="h-4 w-4 text-accent" />
            Videos Watched
          </div>
          <p className="mt-2 text-3xl font-extrabold text-zinc-950 dark:text-white">
            {stats.totalVideos}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Unique videos in your history</p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
            <Clock className="h-4 w-4 text-accent" />
            Recorded Watch Time
          </div>
          <p className="mt-2 text-3xl font-extrabold text-zinc-950 dark:text-white">
            {formatWatchDuration(stats.totalSeconds)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {formatWatchDuration(stats.todaySeconds)} watched today
          </p>
        </div>

        <div className="glass-card rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-500">
            <Tv className="h-4 w-4 text-accent" />
            Top Channel
          </div>
          <p className="mt-2 text-xl font-extrabold text-zinc-950 dark:text-white truncate">
            {stats.topChannels[0]?.name || '—'}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {stats.topChannels[0]
              ? `${formatWatchDuration(stats.topChannels[0].value)} recorded`
              : 'Watch videos to populate'}
          </p>
        </div>
      </div>

      {/* Activity Bar Chart */}
      <section className="glass-card rounded-2xl p-5 space-y-4">
        <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
          Watch Activity ({range === 'daily' ? 'Today' : range === 'weekly' ? 'Last 7 Days' : 'Last 30 Days'})
        </h2>

        {stats.totalSeconds === 0 ? (
          <p className="py-8 text-center text-xs text-zinc-500">
            No active watch sessions recorded yet. Play any video for at least 10 seconds to start tracking real viewing activity.
          </p>
        ) : (
          <div className="flex items-end gap-1.5 sm:gap-2 h-44 pt-4">
            {stats.buckets.map((b) => {
              const pct = Math.max(4, Math.round((b.seconds / stats.maxBucket) * 100));
              return (
                <div key={b.date} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <div
                    title={`${b.date}: ${formatWatchDuration(b.seconds)}`}
                    className={`w-full rounded-t-lg transition-all ${
                      b.seconds > 0 ? 'bg-accent' : 'bg-zinc-200 dark:bg-white/[0.06]'
                    }`}
                    style={{ height: `${b.seconds > 0 ? pct : 4}%` }}
                  />
                  {stats.buckets.length <= 7 && (
                    <span className="text-[10px] font-medium text-zinc-500 truncate max-w-full">
                      {b.label}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Top Channels & Favorite Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="glass-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Tv className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              Most Watched Channels
            </h2>
          </div>
          {stats.topChannels.length > 0 ? (
            <ul className="space-y-2.5">
              {stats.topChannels.map((ch) => {
                const maxVal = stats.topChannels[0].value || 1;
                const width = Math.max(8, Math.round((ch.value / maxVal) * 100));
                return (
                  <li key={ch.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200 truncate">
                        {ch.name}
                      </span>
                      <span className="font-mono text-zinc-500">
                        {formatWatchDuration(ch.value)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-white/[0.07] overflow-hidden">
                      <div className="h-full bg-accent rounded-full" style={{ width: `${width}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-xs text-zinc-500 py-4">No channel activity recorded yet.</p>
          )}
        </section>

        <section className="glass-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Tag className="h-4 w-4 text-accent" />
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              Favorite Categories
            </h2>
          </div>
          {stats.topCategories.length > 0 ? (
            <ul className="space-y-2.5">
              {stats.topCategories.map((cat) => {
                const maxVal = stats.topCategories[0].count || 1;
                const width = Math.max(10, Math.round((cat.count / maxVal) * 100));
                return (
                  <li key={cat.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                        {cat.name}
                      </span>
                      <span className="font-mono text-zinc-500">
                        {cat.count} {cat.count === 1 ? 'video' : 'videos'}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-zinc-200 dark:bg-white/[0.07] overflow-hidden">
                      <div className="h-full bg-accent rounded-full" style={{ width: `${width}%` }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-xs text-zinc-500 py-4">
              Category stats populate as you watch videos enriched via YouTube Data API v3.
            </p>
          )}
        </section>
      </div>
    </div>
  );
}
