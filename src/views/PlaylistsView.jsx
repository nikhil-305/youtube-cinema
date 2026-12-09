import React, { useState } from 'react';
import {
  ListVideo,
  Plus,
  Play,
  Pencil,
  Trash2,
  Check,
  X,
  Link2,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { getThumbnailUrl, parseYouTubeInput } from '../utils/youtubeParser.js';
import { fetchVideoOEmbed } from '../utils/api.js';

export function PlaylistsView() {
  const {
    playlists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addVideoToPlaylist,
    removeVideoFromPlaylist,
    playCustomPlaylist,
    playVideo,
  } = useApp();

  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [selectedId, setSelectedId] = useState(() => playlists[0]?.id || null);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [addUrl, setAddUrl] = useState('');
  const [addError, setAddError] = useState('');
  const [addingVideo, setAddingVideo] = useState(false);

  const selectedPlaylist =
    playlists.find((pl) => pl.id === selectedId) || playlists[0] || null;

  const handleCreatePlaylist = (e) => {
    e.preventDefault();
    if (!newPlaylistName.trim()) return;
    const created = createPlaylist(newPlaylistName);
    if (created) setSelectedId(created.id);
    setNewPlaylistName('');
  };

  const handleSaveRename = (id) => {
    if (editName.trim()) {
      renamePlaylist(id, editName);
    }
    setEditingId(null);
    setEditName('');
  };

  const handleAddUrlToPlaylist = async (e) => {
    e.preventDefault();
    if (!selectedPlaylist) return;
    const parsed = parseYouTubeInput(addUrl);
    if (!parsed.valid || !parsed.videoId) {
      setAddError(
        parsed.error || 'Please paste a YouTube video URL (playlist-only URLs can be played directly from Home).'
      );
      return;
    }
    setAddError('');
    setAddingVideo(true);

    const meta = await fetchVideoOEmbed(parsed.videoId);
    addVideoToPlaylist(selectedPlaylist.id, {
      videoId: parsed.videoId,
      title: meta?.title || `YouTube Video (${parsed.videoId})`,
      channelTitle: meta?.channelTitle || '',
      thumbnail: meta?.thumbnail || getThumbnailUrl(parsed.videoId),
    });

    setAddUrl('');
    setAddingVideo(false);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent/15 text-accent">
            <ListVideo className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-zinc-950 dark:text-white">
              Custom Playlists
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Create, rename, organize, and play custom YouTube queues stored locally on your device.
            </p>
          </div>
        </div>
      </div>

      {/* Create New Playlist Form */}
      <form onSubmit={handleCreatePlaylist} className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row gap-2.5 max-w-xl">
        <input
          type="text"
          value={newPlaylistName}
          onChange={(e) => setNewPlaylistName(e.target.value)}
          placeholder="Create a new playlist (e.g., Coding Tutorials, Study Music)..."
          maxLength={60}
          className="input-glass flex-1 py-2.5 text-sm"
        />
        <button type="submit" disabled={!newPlaylistName.trim()} className="btn-primary py-2.5 px-4">
          <Plus className="h-4 w-4" />
          Create Playlist
        </button>
      </form>

      {playlists.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            You haven&apos;t created any playlists yet
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Create your first playlist above, then add videos by URL or from any video card.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Playlists List */}
          <div className="lg:col-span-4 space-y-2">
            {playlists.map((pl) => {
              const isSelected = selectedPlaylist?.id === pl.id;
              const isEditing = editingId === pl.id;
              return (
                <div
                  key={pl.id}
                  className={`glass-card rounded-2xl p-3.5 transition-all ${
                    isSelected ? 'border-accent/50 bg-accent/[0.08]' : ''
                  }`}
                >
                  {isEditing ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleSaveRename(pl.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        autoFocus
                        className="input-glass flex-1 py-1.5 px-2.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(pl.id)}
                        className="btn-ghost p-1.5 text-emerald-500"
                        aria-label="Save name"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="btn-ghost p-1.5"
                        aria-label="Cancel rename"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedId(pl.id)}
                        className="flex-1 min-w-0 text-left"
                      >
                        <p className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                          {pl.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {pl.videos.length} {pl.videos.length === 1 ? 'video' : 'videos'}
                        </p>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(pl.id);
                            setEditName(pl.name);
                          }}
                          className="btn-ghost p-1.5"
                          title="Rename playlist"
                          aria-label="Rename playlist"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deletePlaylist(pl.id)}
                          className="btn-ghost p-1.5 hover:text-rose-500"
                          title="Delete playlist"
                          aria-label="Delete playlist"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Right: Selected Playlist Details */}
          {selectedPlaylist && (
            <div className="lg:col-span-8 glass-card rounded-2xl p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-zinc-200/70 dark:border-white/[0.07]">
                <div>
                  <h2 className="text-lg font-bold text-zinc-950 dark:text-white">
                    {selectedPlaylist.name}
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    {selectedPlaylist.videos.length}{' '}
                    {selectedPlaylist.videos.length === 1 ? 'video' : 'videos'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={selectedPlaylist.videos.length === 0}
                  onClick={() => playCustomPlaylist(selectedPlaylist, 0)}
                  className="btn-primary text-xs sm:text-sm"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Play All
                </button>
              </div>

              {/* Add Video by URL directly into this playlist */}
              <form onSubmit={handleAddUrlToPlaylist} className="space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <Link2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
                    <input
                      type="text"
                      value={addUrl}
                      onChange={(e) => {
                        setAddUrl(e.target.value);
                        if (addError) setAddError('');
                      }}
                      placeholder="Paste a YouTube video URL to add to this playlist..."
                      className="input-glass pl-10 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={addingVideo || !addUrl.trim()}
                    className="btn-subtle py-2 px-4 text-sm shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                    {addingVideo ? 'Adding...' : 'Add Video'}
                  </button>
                </div>
                {addError && (
                  <p className="flex items-center gap-1.5 text-xs text-rose-500">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {addError}
                  </p>
                )}
              </form>

              {/* Playlist Videos */}
              {selectedPlaylist.videos.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  This playlist is empty. Paste a YouTube link above or click &ldquo;Save to Playlist&rdquo; on any video.
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedPlaylist.videos.map((video, index) => (
                    <div
                      key={video.videoId}
                      className="flex items-center gap-3 rounded-xl bg-zinc-100/80 dark:bg-white/[0.03] hover:bg-zinc-200/70 dark:hover:bg-white/[0.06] border border-zinc-200/60 dark:border-white/[0.06] p-2.5 transition-colors"
                    >
                      <span className="w-6 text-center text-xs font-mono text-zinc-400 shrink-0">
                        {index + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => playCustomPlaylist(selectedPlaylist, index)}
                        className="relative w-28 aspect-video rounded-lg overflow-hidden bg-surface-900 shrink-0 group"
                      >
                        <img
                          src={video.thumbnail || getThumbnailUrl(video.videoId)}
                          alt={video.title}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity text-white">
                          <Play className="h-5 w-5 fill-current" />
                        </span>
                      </button>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => playCustomPlaylist(selectedPlaylist, index)}
                          className="text-left text-sm font-semibold text-zinc-900 dark:text-white line-clamp-2 hover:text-accent transition-colors"
                        >
                          {video.title || `YouTube Video (${video.videoId})`}
                        </button>
                        {video.channelTitle && (
                          <p className="text-xs text-zinc-500 truncate mt-0.5">
                            {video.channelTitle}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => playVideo(video)}
                          className="btn-ghost p-2"
                          title="Play video"
                          aria-label="Play video"
                        >
                          <Play className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            removeVideoFromPlaylist(selectedPlaylist.id, video.videoId)
                          }
                          className="btn-ghost p-2 hover:text-rose-500"
                          title="Remove from playlist"
                          aria-label="Remove from playlist"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
