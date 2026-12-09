import React, { useMemo, useState } from 'react';
import { History, Trash2, Search } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { VideoCard } from '../components/VideoCard.jsx';

export function HistoryView() {
  const { history, removeHistoryItem, clearHistory, preferences } = useApp();
  const [filter, setFilter] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (item) =>
        item.title?.toLowerCase().includes(q) ||
        item.channelTitle?.toLowerCase().includes(q) ||
        item.videoId?.toLowerCase().includes(q)
    );
  }, [history, filter]);

  const isCompact = preferences.density === 'compact';

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <History className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
              Watch History
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              {history.length} {history.length === 1 ? 'video' : 'videos'} saved locally with resume timestamps.
            </p>
          </div>
        </div>

        {history.length > 0 && (
          <div className="flex items-center gap-2">
            {confirmClear ? (
              <div className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/30 px-3 py-1.5">
                <span className="text-xs font-medium text-rose-400">Clear all?</span>
                <button
                  type="button"
                  onClick={() => {
                    clearHistory();
                    setConfirmClear(false);
                  }}
                  className="rounded-lg bg-rose-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-600"
                >
                  Yes, Clear
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-xs text-zinc-400 hover:text-white px-1"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="btn-subtle text-xs text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear History
              </button>
            )}
          </div>
        )}
      </div>

      {history.length > 0 && (
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter watch history..."
            className="input-glass pl-10 py-2 text-sm"
          />
        </div>
      )}

      {filtered.length > 0 ? (
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${
            isCompact ? 'gap-3' : 'gap-4'
          }`}
        >
          {filtered.map((video) => (
            <VideoCard
              key={video.videoId}
              video={video}
              showProgress
              compact={isCompact}
              onRemove={removeHistoryItem}
              removeLabel="Remove from history"
            />
          ))}
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {history.length === 0 ? 'No watch history yet' : 'No matching videos'}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            {history.length === 0
              ? 'Videos you watch inside YouTube Cinema will appear here automatically.'
              : 'Try clearing your filter query.'}
          </p>
        </div>
      )}
    </div>
  );
}
