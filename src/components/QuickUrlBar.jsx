import React, { useMemo, useState } from 'react';
import {
  Play,
  Link2,
  CheckCircle2,
  AlertCircle,
  ListPlus,
  Clock,
  Film,
  ClipboardPaste,
  RefreshCw,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { formatSeconds, getThumbnailUrl, parseYouTubeInput } from '../utils/youtubeParser.js';

export function QuickUrlBar({ compact = false }) {
  const {
    playVideo,
    setPlaylistModalVideo,
    importOrSyncYouTubePlaylist,
    navigate,
    showToast,
  } = useApp();
  const [urlInput, setUrlInput] = useState('');
  const [submittedError, setSubmittedError] = useState('');
  const [importing, setImporting] = useState(false);

  const liveParse = useMemo(() => {
    if (!urlInput.trim()) return null;
    return parseYouTubeInput(urlInput);
  }, [urlInput]);

  const handlePlay = (e) => {
    e.preventDefault();
    const result = parseYouTubeInput(urlInput);
    if (!result.valid) {
      setSubmittedError(result.error);
      return;
    }
    setSubmittedError('');
    playVideo({
      videoId: result.videoId,
      playlistId: result.playlistId,
      startSeconds: result.startSeconds,
      isShort: result.isShort,
    });
    setUrlInput('');
  };

  const handleImportPlaylist = async () => {
    if (!liveParse?.valid || !liveParse.playlistId) return;
    setImporting(true);
    const res = await importOrSyncYouTubePlaylist(liveParse.playlistId, { forceRefresh: true });
    setImporting(false);
    if (res.ok) {
      setUrlInput('');
      navigate('playlists');
    } else if (res.error) {
      setSubmittedError(res.error);
    }
  };

  const handlePasteClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrlInput(text.trim());
        setSubmittedError('');
      }
    } catch {
      showToast('Clipboard permission denied — press Ctrl+V / Cmd+V to paste.', 'info');
    }
  };

  const handleAddToPlaylist = () => {
    if (!liveParse?.valid || !liveParse.videoId) return;
    setPlaylistModalVideo({
      videoId: liveParse.videoId,
      title: `YouTube Video (${liveParse.videoId})`,
      thumbnail: getThumbnailUrl(liveParse.videoId),
    });
  };

  return (
    <div
      className={`glass-card rounded-2xl relative overflow-hidden ${
        compact ? 'p-4' : 'p-5 sm:p-7'
      }`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-56 w-56 rounded-full bg-accent/15 blur-3xl"
      />

      <div className="relative">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent/15 text-accent">
              <Link2 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-white">
                Quick Video &amp; Playlist Player
              </h2>
              {!compact && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Paste any YouTube video, Shorts, youtu.be link, or Public/Unlisted playlist URL to watch or sync.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handlePasteClipboard}
            className="btn-subtle py-1.5 px-3 text-xs"
          >
            <ClipboardPaste className="h-3.5 w-3.5" />
            Paste Link
          </button>
        </div>

        <form onSubmit={handlePlay} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (submittedError) setSubmittedError('');
            }}
            placeholder="Paste YouTube video, Shorts, or playlist URL (youtube.com/playlist?list=...)..."
            aria-label="YouTube video or playlist URL"
            className="input-glass flex-1 py-3 text-sm"
          />
          <div className="flex gap-2 shrink-0">
            <button type="submit" className="btn-primary flex-1 sm:flex-none px-5 py-3">
              <Play className="h-4 w-4 fill-current" />
              Watch Now
            </button>
            {liveParse?.valid && liveParse.playlistId && (
              <button
                type="button"
                disabled={importing}
                onClick={handleImportPlaylist}
                className="btn-subtle px-3.5 py-3 border-accent/40 text-accent"
                title="Import & auto-sync this YouTube playlist"
              >
                <RefreshCw className={`h-4 w-4 ${importing ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">{importing ? 'Syncing...' : 'Import Playlist'}</span>
              </button>
            )}
            {liveParse?.valid && liveParse.videoId && !liveParse.playlistId && (
              <button
                type="button"
                onClick={handleAddToPlaylist}
                className="btn-subtle px-3.5 py-3"
                title="Add to custom playlist"
                aria-label="Add to custom playlist"
              >
                <ListPlus className="h-4 w-4" />
              </button>
            )}
          </div>
        </form>

        {liveParse && (
          <div className="mt-3">
            {liveParse.valid ? (
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="font-medium">Valid YouTube link detected:</span>
                {liveParse.videoId && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 font-mono text-[11px]">
                    <Film className="h-3 w-3" />
                    ID: {liveParse.videoId}
                  </span>
                )}
                {liveParse.isShort && (
                  <span className="rounded-lg bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">
                    Shorts
                  </span>
                )}
                {liveParse.playlistId && (
                  <span className="rounded-lg bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 font-mono text-[11px] text-blue-600 dark:text-blue-400">
                    Playlist: {liveParse.playlistId.slice(0, 14)}...
                  </span>
                )}
                {liveParse.startSeconds > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-zinc-200 dark:bg-white/10 px-2 py-0.5 text-[11px] text-zinc-700 dark:text-zinc-300">
                    <Clock className="h-3 w-3" />
                    Starts at {formatSeconds(liveParse.startSeconds)}
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-rose-500 dark:text-rose-400">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{submittedError || liveParse.error}</span>
              </div>
            )}
          </div>
        )}

        {!liveParse && submittedError && (
          <div className="mt-3 flex items-center gap-2 text-xs text-rose-500 dark:text-rose-400">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{submittedError}</span>
          </div>
        )}
      </div>
    </div>
  );
}
