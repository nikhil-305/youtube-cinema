import React, { useEffect, useRef, useState } from 'react';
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
  RefreshCw,
  Smartphone,
  ExternalLink,
  ClipboardPaste,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import {
  formatRelativeDate,
  getThumbnailUrl,
  parseYouTubeInput,
} from '../utils/youtubeParser.js';
import { fetchVideoOEmbed } from '../utils/api.js';

function getLinkedYouTubeId(playlist) {
  if (!playlist) return null;
  if (playlist.youtubePlaylistId) return playlist.youtubePlaylistId;
  if (playlist.id?.startsWith('ytpl_')) return playlist.id.slice(5);
  return null;
}

export function PlaylistsView() {
  const {
    playlists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addVideoToPlaylist,
    removeVideoFromPlaylist,
    importOrSyncYouTubePlaylist,
    playCustomPlaylist,
    playVideo,
    showToast,
  } = useApp();

  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [importUrl, setImportUrl] = useState('');
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  const [syncingId, setSyncingId] = useState(null);

  const [selectedId, setSelectedId] = useState(() => playlists[0]?.id || null);
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [addUrl, setAddUrl] = useState('');
  const [addError, setAddError] = useState('');
  const [addingVideo, setAddingVideo] = useState(false);

  const autoSyncedRef = useRef(new Set());

  const selectedPlaylist =
    playlists.find((pl) => pl.id === selectedId) || playlists[0] || null;
  const selectedYtId = getLinkedYouTubeId(selectedPlaylist);

  // Auto-sync a linked YouTube playlist when opened if not synced in the last 3 minutes
  useEffect(() => {
    if (!selectedPlaylist || !selectedYtId) return;
    const lastSyncMs = selectedPlaylist.lastSyncedAt
      ? new Date(selectedPlaylist.lastSyncedAt).getTime()
      : 0;
    const isStale = Date.now() - lastSyncMs > 3 * 60 * 1000;
    const key = `${selectedYtId}_${Math.floor(Date.now() / (3 * 60 * 1000))}`;
    if (isStale && !autoSyncedRef.current.has(key)) {
      autoSyncedRef.current.add(key);
      setSyncingId(selectedPlaylist.id);
      importOrSyncYouTubePlaylist(selectedYtId, { forceRefresh: false, silent: true }).finally(
        () => setSyncingId(null)
      );
    }
  }, [selectedPlaylist, selectedYtId, importOrSyncYouTubePlaylist]);

  const handleImportYouTubePlaylist = async (e) => {
    e.preventDefault();
    const raw = importUrl.trim();
    if (!raw) return;

    // Accept full YouTube playlist URL, watch?v=...&list=..., or raw PL... playlist ID
    let playlistId = null;
    if (/^[a-zA-Z0-9_-]{12,}$/.test(raw) && !raw.includes('.') && !raw.includes('/')) {
      playlistId = raw;
    } else {
      const parsed = parseYouTubeInput(raw);
      if (parsed.valid && parsed.playlistId) {
        playlistId = parsed.playlistId;
      }
    }

    if (!playlistId) {
      setImportError(
        'Paste a YouTube playlist link (e.g., https://youtube.com/playlist?list=PL...) or a video link from that playlist.'
      );
      return;
    }

    setImportError('');
    setImporting(true);
    const res = await importOrSyncYouTubePlaylist(playlistId, { forceRefresh: true });
    setImporting(false);

    if (res.ok) {
      setSelectedId(res.playlistId);
      setImportUrl('');
    } else {
      setImportError(res.error || 'Unable to import playlist.');
    }
  };

  const handleManualSync = async (playlist) => {
    const ytId = getLinkedYouTubeId(playlist);
    if (!ytId) return;
    setSyncingId(playlist.id);
    await importOrSyncYouTubePlaylist(ytId, { forceRefresh: true });
    setSyncingId(null);
  };

  const handlePasteImportUrl = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setImportUrl(text.trim());
        setImportError('');
      }
    } catch {
      showToast('Clipboard access blocked — press Ctrl+V / Cmd+V to paste.', 'info');
    }
  };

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
      setAddError(parsed.error || 'Please paste a YouTube video URL.');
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
              Playlists &amp; Live YouTube Sync
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Link any Public or Unlisted YouTube playlist from your phone to auto-sync new videos here, or build custom local playlists.
            </p>
          </div>
        </div>
      </div>

      {/* Top Grid: Link YouTube Playlist (Phone-to-Laptop Sync) + Create Local Playlist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Link / Import Public or Unlisted YouTube Playlist */}
        <form
          onSubmit={handleImportYouTubePlaylist}
          className="lg:col-span-7 glass-card rounded-2xl p-4 sm:p-5 space-y-3 border-accent/25"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="h-4 w-4 text-accent" />
              <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
                Link YouTube Playlist (Auto-Sync from Phone)
              </h2>
            </div>
            <button
              type="button"
              onClick={handlePasteImportUrl}
              className="btn-subtle py-1 px-2.5 text-xs"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              Paste
            </button>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Save videos into a <strong>Public</strong> or <strong>Unlisted</strong> playlist in the YouTube app on your phone, paste its link once below, and click <strong>Sync Now</strong> anytime to pull newly added videos.
          </p>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
              <input
                type="text"
                value={importUrl}
                onChange={(e) => {
                  setImportUrl(e.target.value);
                  if (importError) setImportError('');
                }}
                placeholder="https://youtube.com/playlist?list=PL..."
                className="input-glass pl-10 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={importing || !importUrl.trim()}
              className="btn-primary py-2.5 px-4 text-sm shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${importing ? 'animate-spin' : ''}`} />
              {importing ? 'Fetching...' : 'Import & Link'}
            </button>
          </div>
          {importError && (
            <p className="flex items-center gap-1.5 text-xs text-rose-500">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {importError}
            </p>
          )}
        </form>

        {/* Create Custom Local Playlist */}
        <form
          onSubmit={handleCreatePlaylist}
          className="lg:col-span-5 glass-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3"
        >
          <div>
            <h2 className="text-sm font-bold text-zinc-900 dark:text-white">
              Create Custom Playlist
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              Organize videos manually inside YouTube Cinema (syncs via Google Login if enabled).
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={newPlaylistName}
              onChange={(e) => setNewPlaylistName(e.target.value)}
              placeholder="e.g., Coding Tutorials, Study Music..."
              maxLength={60}
              className="input-glass flex-1 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={!newPlaylistName.trim()}
              className="btn-subtle py-2.5 px-4 text-sm shrink-0"
            >
              <Plus className="h-4 w-4" />
              Create
            </button>
          </div>
        </form>
      </div>

      {playlists.length === 0 ? (
        <div className="glass-card rounded-2xl p-10 text-center">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
            No playlists yet
          </p>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Paste a Public or Unlisted YouTube playlist link above to auto-sync it, or create a custom playlist.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Playlists List */}
          <div className="lg:col-span-4 space-y-2">
            {playlists.map((pl) => {
              const isSelected = selectedPlaylist?.id === pl.id;
              const isEditing = editingId === pl.id;
              const isLinked = Boolean(getLinkedYouTubeId(pl));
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
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                            {pl.name}
                          </p>
                          {isLinked && (
                            <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-accent shrink-0">
                              YT Sync
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                          {pl.videos.length} {pl.videos.length === 1 ? 'video' : 'videos'}
                        </p>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        {isLinked && (
                          <button
                            type="button"
                            onClick={() => handleManualSync(pl)}
                            className="btn-ghost p-1.5 text-accent"
                            title="Sync latest videos from YouTube"
                            aria-label="Sync latest videos from YouTube"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${syncingId === pl.id ? 'animate-spin' : ''}`}
                            />
                          </button>
                        )}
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
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-zinc-950 dark:text-white truncate">
                      {selectedPlaylist.name}
                    </h2>
                    {selectedYtId && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 border border-accent/25 px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                        <RefreshCw className="h-3 w-3" />
                        Live YouTube Sync
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {selectedPlaylist.videos.length}{' '}
                    {selectedPlaylist.videos.length === 1 ? 'video' : 'videos'}
                    {selectedPlaylist.lastSyncedAt
                      ? ` · Synced ${formatRelativeDate(selectedPlaylist.lastSyncedAt)}`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {selectedYtId && (
                    <>
                      <button
                        type="button"
                        disabled={syncingId === selectedPlaylist.id}
                        onClick={() => handleManualSync(selectedPlaylist)}
                        className="btn-subtle text-xs"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${
                            syncingId === selectedPlaylist.id ? 'animate-spin' : ''
                          }`}
                        />
                        {syncingId === selectedPlaylist.id ? 'Syncing...' : 'Sync Now'}
                      </button>
                      <a
                        href={`https://www.youtube.com/playlist?list=${selectedYtId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-ghost text-xs"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        YouTube
                      </a>
                    </>
                  )}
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
              </div>

              {/* Add Video by URL (for custom playlists) */}
              {!selectedYtId && (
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
              )}

              {/* Playlist Videos */}
              {selectedPlaylist.videos.length === 0 ? (
                <p className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                  {selectedYtId
                    ? 'No public videos found in this YouTube playlist yet. Add videos from your phone and click Sync Now.'
                    : 'This playlist is empty. Paste a YouTube link above or click "Add to Playlist" on any video.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {selectedPlaylist.videos.map((video, index) => (
                    <div
                      key={`${video.videoId}_${index}`}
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
                        {video.duration && typeof video.duration === 'string' && (
                          <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[10px] font-semibold text-white">
                            {video.duration}
                          </span>
                        )}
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
                        {!selectedYtId && (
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
                        )}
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
