import React, { useState } from 'react';
import { X, Plus, Check, ListVideo } from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';

export function PlaylistModal() {
  const {
    playlistModalVideo,
    setPlaylistModalVideo,
    playlists,
    createPlaylist,
    addVideoToPlaylist,
  } = useApp();

  const [newName, setNewName] = useState('');

  if (!playlistModalVideo) return null;

  const handleCreateAndAdd = (e) => {
    e.preventDefault();
    if (!newName.trim()) return;
    createPlaylist(newName, playlistModalVideo);
    setNewName('');
    setPlaylistModalVideo(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-modal-title"
    >
      <div className="glass-panel w-full max-w-md rounded-2xl p-5 shadow-2xl animate-slide-up">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-200/70 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <ListVideo className="h-5 w-5 text-accent" />
            <h3 id="playlist-modal-title" className="text-base font-bold text-zinc-900 dark:text-white">
              Save to Playlist
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setPlaylistModalVideo(null)}
            className="btn-ghost p-1.5"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400 line-clamp-1">
          {playlistModalVideo.title || playlistModalVideo.videoId}
        </p>

        {/* Existing playlists */}
        <div className="mt-4 max-h-56 overflow-y-auto space-y-1.5">
          {playlists.length === 0 ? (
            <p className="rounded-xl bg-zinc-100 dark:bg-white/[0.04] p-4 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No custom playlists yet. Create your first playlist below.
            </p>
          ) : (
            playlists.map((pl) => {
              const alreadyIn = pl.videos.some((v) => v.videoId === playlistModalVideo.videoId);
              return (
                <button
                  key={pl.id}
                  type="button"
                  disabled={alreadyIn}
                  onClick={() => {
                    addVideoToPlaylist(pl.id, playlistModalVideo);
                    setPlaylistModalVideo(null);
                  }}
                  className="flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-sm transition-colors bg-zinc-100/80 dark:bg-white/[0.04] hover:bg-zinc-200/70 dark:hover:bg-white/[0.09] disabled:opacity-60"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-zinc-900 dark:text-white truncate">{pl.name}</p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {pl.videos.length} {pl.videos.length === 1 ? 'video' : 'videos'}
                    </p>
                  </div>
                  {alreadyIn ? (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-500">
                      <Check className="h-4 w-4" />
                      Saved
                    </span>
                  ) : (
                    <Plus className="h-4 w-4 text-zinc-400" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Create new playlist */}
        <form onSubmit={handleCreateAndAdd} className="mt-4 pt-4 border-t border-zinc-200/70 dark:border-white/[0.08] flex gap-2">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New playlist name..."
            maxLength={60}
            className="input-glass flex-1 py-2 text-sm"
          />
          <button type="submit" disabled={!newName.trim()} className="btn-primary py-2 px-4">
            Create
          </button>
        </form>
      </div>
    </div>
  );
}
