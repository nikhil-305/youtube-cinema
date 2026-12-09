import React, { useMemo, useState } from 'react';
import { Heart, Search } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { VideoCard } from '../components/VideoCard.jsx';

export function FavoritesView() {
  const { favorites, toggleFavorite, preferences } = useApp();
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return favorites;
    return favorites.filter(
      (item) =>
        item.title?.toLowerCase().includes(q) ||
        item.channelTitle?.toLowerCase().includes(q) ||
        item.videoId?.toLowerCase().includes(q)
    );
  }, [favorites, filter]);

  const isCompact = preferences.density === 'compact';

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-center gap-2.5">
        <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
          <Heart className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
            Favorites
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {favorites.length} bookmarked {favorites.length === 1 ? 'video' : 'videos'} saved in local storage.
          </p>
        </div>
      </div>

      {favorites.length > 0 && (
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter favorites..."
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
              compact={isCompact}
              onRemove={() => toggleFavorite(video)}
              removeLabel="Remove from favorites"
            />
          ))}
        </div>
      ) : (
        <div className="glass-card rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            {favorites.length === 0 ? 'No saved favorites yet' : 'No matching favorites'}
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Click the heart icon on any video while watching or browsing to bookmark it here.
          </p>
        </div>
      )}
    </div>
  );
}
