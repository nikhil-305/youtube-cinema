import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  MonitorPlay,
  Clapperboard,
  Eye,
  EyeOff,
  RotateCcw,
  RotateCw,
  ExternalLink,
  AlertTriangle,
  RefreshCw,
  X,
  PictureInPicture2,
  SkipBack,
  SkipForward,
  Loader2,
  Settings,
  Subtitles,
} from 'lucide-react';
import { useApp } from '../context/AppContext.jsx';
import { useYouTubeAPI } from '../hooks/useYouTubeAPI.js';
import { formatSeconds, getYouTubeErrorMessage } from '../utils/youtubeParser.js';

const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const QUALITY_OPTIONS = [
  { id: 'default', label: 'Auto (Recommended)' },
  { id: 'hd1080', label: '1080p HD' },
  { id: 'hd720', label: '720p HD' },
  { id: 'large', label: '480p' },
  { id: 'medium', label: '360p' },
];

const QUALITY_LABELS = {
  highres: '4K / High',
  hd2160: '2160p',
  hd1440: '1440p',
  hd1080: '1080p',
  hd720: '720p',
  large: '480p',
  medium: '360p',
  small: '240p',
  tiny: '144p',
  default: 'Auto',
  unknown: 'Auto',
};

/**
 * Single persistent YouTube IFrame Player component.
 * Never unmounts or reloads when transitioning between Watch View and floating Mini Player.
 */
export function PersistentPlayer() {
  const {
    activeView,
    navigate,
    currentVideo,
    miniPlayerVisible,
    closePlayer,
    theaterMode,
    setTheaterMode,
    cinemaMode,
    setCinemaMode,
    focusMode,
    setFocusMode,
    preferences,
    updatePreferences,
    activeQueue,
    relatedVideos,
    playNextInQueue,
    playPrevInQueue,
    playerControlRef,
    playerState,
    setPlayerState,
    upsertHistory,
    recordWatchPulse,
    enrichVideoMetadata,
    showToast,
  } = useApp();

  const { ready: apiReady, loadError: apiLoadError } = useYouTubeAPI();

  const wrapperRef = useRef(null);
  const iframeHostRef = useRef(null);
  const ytPlayerRef = useRef(null);
  const loadedKeyRef = useRef('');
  const progressTimerRef = useRef(null);
  const lastSavedSecRef = useRef(0);
  const analyticsTicksRef = useRef(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showSettingsMenu, setShowSettingsMenu] = useState(false);
  const settingsRef = useRef(null);

  const isMainMode = activeView === 'watch';
  const isMiniMode = !isMainMode && miniPlayerVisible && Boolean(currentVideo);
  const shouldShow = Boolean(currentVideo) && (isMainMode || isMiniMode);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  useEffect(() => {
    if (!showSettingsMenu) return undefined;
    const onDocClick = (e) => {
      if (settingsRef.current && !settingsRef.current.contains(e.target)) {
        setShowSettingsMenu(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [showSettingsMenu]);

  const syncProgress = useCallback(() => {
    const player = ytPlayerRef.current;
    if (!player || typeof player.getCurrentTime !== 'function') return;
    try {
      const currentTime = player.getCurrentTime() || 0;
      const duration = player.getDuration() || 0;
      const actualQuality = player.getPlaybackQuality?.() || 'default';
      const isPlayingNow = player.getPlayerState?.() === window.YT?.PlayerState?.PLAYING;

      setPlayerState((prev) => ({
        ...prev,
        currentTime,
        duration,
        actualQuality,
      }));

      if (currentVideo?.videoId && Math.abs(currentTime - lastSavedSecRef.current) >= 4) {
        lastSavedSecRef.current = currentTime;
        upsertHistory(currentVideo, currentTime, duration);
      }

      if (isPlayingNow && currentVideo?.videoId) {
        analyticsTicksRef.current += 1;
        if (analyticsTicksRef.current >= 10) {
          analyticsTicksRef.current = 0;
          recordWatchPulse(currentVideo, 10);
        }
      }
    } catch {
      // Ignore transient iframe reads
    }
  }, [currentVideo, setPlayerState, upsertHistory, recordWatchPulse]);

  useEffect(() => {
    const controls = {
      togglePlay: () => {
        const p = ytPlayerRef.current;
        if (!p || typeof p.getPlayerState !== 'function') return;
        if (p.getPlayerState() === window.YT?.PlayerState?.PLAYING) {
          p.pauseVideo();
        } else {
          p.playVideo();
        }
      },
      seekTo: (seconds) => {
        const p = ytPlayerRef.current;
        if (!p || typeof p.seekTo !== 'function') return;
        const target = Math.max(0, seconds);
        p.seekTo(target, true);
        setPlayerState((prev) => ({ ...prev, currentTime: target }));
      },
      seekBy: (delta) => {
        const p = ytPlayerRef.current;
        if (!p || typeof p.getCurrentTime !== 'function') return;
        const duration = p.getDuration() || 0;
        const next = Math.min(
          duration > 0 ? duration : Infinity,
          Math.max(0, (p.getCurrentTime() || 0) + delta)
        );
        p.seekTo(next, true);
        setPlayerState((prev) => ({ ...prev, currentTime: next }));
      },
      toggleMute: () => {
        const p = ytPlayerRef.current;
        if (!p || typeof p.isMuted !== 'function') return;
        if (p.isMuted()) {
          p.unMute();
          setPlayerState((prev) => ({ ...prev, isMuted: false }));
        } else {
          p.mute();
          setPlayerState((prev) => ({ ...prev, isMuted: true }));
        }
      },
      setVolume: (vol) => {
        const p = ytPlayerRef.current;
        const clamped = Math.min(100, Math.max(0, Math.round(vol)));
        if (p && typeof p.setVolume === 'function') {
          p.setVolume(clamped);
          if (clamped > 0 && p.isMuted?.()) p.unMute();
        }
        setPlayerState((prev) => ({ ...prev, volume: clamped, isMuted: clamped === 0 }));
      },
      volumeBy: (delta) => {
        const p = ytPlayerRef.current;
        if (!p || typeof p.getVolume !== 'function') return;
        const next = Math.min(100, Math.max(0, (p.getVolume() || 0) + delta));
        p.setVolume(next);
        if (next > 0 && p.isMuted?.()) p.unMute();
        setPlayerState((prev) => ({ ...prev, volume: next, isMuted: next === 0 }));
      },
      setPlaybackRate: (rate) => {
        const p = ytPlayerRef.current;
        if (p && typeof p.setPlaybackRate === 'function') {
          p.setPlaybackRate(rate);
        }
        setPlayerState((prev) => ({ ...prev, playbackRate: rate }));
      },
      requestQuality: (qualityId) => {
        updatePreferences({ preferredQuality: qualityId });
        const p = ytPlayerRef.current;
        if (p && typeof p.setPlaybackQuality === 'function') {
          try {
            p.setPlaybackQuality(qualityId);
          } catch {
            // YouTube adaptive streaming may override requested quality
          }
        }
        showToast(
          'Quality preference saved (YouTube adaptive player manages final resolution)',
          'info'
        );
      },
      toggleCaptions: () => {
        const next = !preferences.captionsEnabled;
        updatePreferences({ captionsEnabled: next });
        const p = ytPlayerRef.current;
        if (p) {
          try {
            if (next) {
              p.loadModule?.('captions');
            } else {
              p.unloadModule?.('captions');
            }
          } catch {
            // Captions controlled by YouTube player when available
          }
        }
      },
      toggleFullscreen: () => {
        const el = wrapperRef.current;
        if (!el) return;
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        } else {
          el.requestFullscreen?.().catch(() => {});
        }
      },
      getCurrentTime: () => ytPlayerRef.current?.getCurrentTime?.() || 0,
    };
    playerControlRef.current = controls;
  }, [playerControlRef, setPlayerState, preferences.captionsEnabled, updatePreferences, showToast]);

  useEffect(() => {
    if (!apiReady || !currentVideo || !iframeHostRef.current) return;

    const targetKey = `${currentVideo.videoId || ''}|${currentVideo.playlistId || ''}|${
      currentVideo.startSeconds || 0
    }`;
    if (loadedKeyRef.current === targetKey && ytPlayerRef.current) return;

    if (progressTimerRef.current) {
      clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
    if (ytPlayerRef.current && typeof ytPlayerRef.current.destroy === 'function') {
      try {
        ytPlayerRef.current.destroy();
      } catch {
        // ignore
      }
    }
    ytPlayerRef.current = null;
    loadedKeyRef.current = targetKey;
    lastSavedSecRef.current = currentVideo.startSeconds || 0;
    analyticsTicksRef.current = 0;

    const hostEl = iframeHostRef.current;
    hostEl.innerHTML = '';
    const mountDiv = document.createElement('div');
    mountDiv.style.width = '100%';
    mountDiv.style.height = '100%';
    hostEl.appendChild(mountDiv);

    const playerVars = {
      autoplay: 1,
      rel: 0,
      modestbranding: 1,
      playsinline: 1,
      enablejsapi: 1,
      cc_load_policy: preferences.captionsEnabled ? 1 : 0,
      origin: window.location.origin,
    };

    if (currentVideo.startSeconds > 0) {
      playerVars.start = Math.floor(currentVideo.startSeconds);
    }
    if (currentVideo.playlistId) {
      playerVars.listType = 'playlist';
      playerVars.list = currentVideo.playlistId;
    }

    setPlayerState((prev) => ({ ...prev, isBuffering: true, errorCode: null }));

    const player = new window.YT.Player(mountDiv, {
      width: '100%',
      height: '100%',
      videoId: currentVideo.videoId || undefined,
      playerVars,
      events: {
        onReady: (event) => {
          const p = event.target;
          if (preferences.preferredQuality && preferences.preferredQuality !== 'default') {
            try {
              p.setPlaybackQuality?.(preferences.preferredQuality);
            } catch {
              // YouTube manages adaptive quality
            }
          }
          const data = p.getVideoData?.();
          if (data?.video_id && data?.title) {
            enrichVideoMetadata(data.video_id, {
              title: data.title,
              channelTitle: data.author || '',
            });
          }
          setPlayerState((prev) => ({
            ...prev,
            isBuffering: false,
            duration: p.getDuration?.() || 0,
            volume: p.getVolume?.() ?? 100,
            isMuted: Boolean(p.isMuted?.()),
            actualQuality: p.getPlaybackQuality?.() || 'default',
          }));
          if (progressTimerRef.current) clearInterval(progressTimerRef.current);
          progressTimerRef.current = setInterval(syncProgress, 1000);
        },
        onPlaybackQualityChange: (event) => {
          setPlayerState((prev) => ({
            ...prev,
            actualQuality: event.data || 'default',
          }));
        },
        onStateChange: (event) => {
          const YTState = window.YT?.PlayerState;
          const s = event.data;
          const p = event.target;

          const data = p.getVideoData?.();
          if (data?.video_id && data?.title) {
            enrichVideoMetadata(data.video_id, {
              title: data.title,
              channelTitle: data.author || '',
            });
          }

          setPlayerState((prev) => ({
            ...prev,
            isPlaying: s === YTState?.PLAYING,
            isBuffering: s === YTState?.BUFFERING,
            duration: p.getDuration?.() || prev.duration,
          }));

          if (s === YTState?.PAUSED || s === YTState?.ENDED) {
            syncProgress();
          }

          if (s === YTState?.ENDED && preferences.autoplayNext) {
            playNextInQueue();
          }
        },
        onError: (event) => {
          setPlayerState((prev) => ({
            ...prev,
            isPlaying: false,
            isBuffering: false,
            errorCode: event.data,
          }));
        },
      },
    });

    ytPlayerRef.current = player;
  }, [
    apiReady,
    currentVideo,
    enrichVideoMetadata,
    playNextInQueue,
    preferences.autoplayNext,
    preferences.captionsEnabled,
    preferences.preferredQuality,
    setPlayerState,
    syncProgress,
  ]);

  useEffect(() => {
    if (!currentVideo) {
      loadedKeyRef.current = '';
      if (progressTimerRef.current) {
        clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
      if (ytPlayerRef.current?.destroy) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // ignore
        }
        ytPlayerRef.current = null;
      }
    }
  }, [currentVideo]);

  const handleRetry = () => {
    loadedKeyRef.current = '';
    setPlayerState((prev) => ({ ...prev, errorCode: null, isBuffering: true }));
    if (ytPlayerRef.current && currentVideo?.videoId) {
      try {
        ytPlayerRef.current.loadVideoById({
          videoId: currentVideo.videoId,
          startSeconds: currentVideo.startSeconds || 0,
        });
      } catch {
        // Fallback
      }
    }
  };

  if (!shouldShow) return null;

  const errorInfo = playerState.errorCode ? getYouTubeErrorMessage(playerState.errorCode) : null;
  const watchOnYouTubeUrl = currentVideo.videoId
    ? `https://www.youtube.com/watch?v=${currentVideo.videoId}`
    : `https://www.youtube.com/playlist?list=${currentVideo.playlistId}`;

  const controls = playerControlRef.current;
  const progressPct =
    playerState.duration > 0
      ? Math.min(100, (playerState.currentTime / playerState.duration) * 100)
      : 0;
  const hasNextVideo =
    (activeQueue.items.length > 0 && activeQueue.index < activeQueue.items.length - 1) ||
    relatedVideos.length > 0;

  return (
    <div
      ref={wrapperRef}
      className={
        isMiniMode
          ? 'fixed bottom-20 lg:bottom-5 right-3 sm:right-5 z-40 w-[300px] sm:w-[360px] rounded-2xl glass-panel shadow-2xl overflow-hidden animate-slide-up'
          : `relative w-full ${focusMode || cinemaMode ? 'max-w-6xl mx-auto' : ''}`
      }
    >
      {/* Ambient Cinema Glow */}
      {isMainMode && (preferences.ambientLighting || cinemaMode) && currentVideo.thumbnail && !errorInfo && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-6 -z-10 rounded-3xl blur-3xl scale-105 transition-opacity duration-700 ${
            cinemaMode ? 'opacity-75' : 'opacity-40 dark:opacity-55'
          }`}
          style={{
            backgroundImage: `url(${currentVideo.thumbnail})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}

      {/* Mini Player Header */}
      {isMiniMode && (
        <div className="flex items-center justify-between gap-2 px-3 py-2 bg-surface-900/95 text-white border-b border-white/10">
          <button
            type="button"
            onClick={() => navigate('watch')}
            className="flex-1 min-w-0 text-left text-xs font-semibold truncate hover:text-accent transition-colors"
            title="Return to main player"
          >
            {currentVideo.title || 'Now Playing'}
          </button>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => controls?.togglePlay?.()}
              className="rounded-lg p-1.5 hover:bg-white/10"
              aria-label={playerState.isPlaying ? 'Pause' : 'Play'}
            >
              {playerState.isPlaying ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => navigate('watch')}
              className="rounded-lg p-1.5 hover:bg-white/10"
              title="Expand to Watch View"
              aria-label="Expand to Watch View"
            >
              <Maximize className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={closePlayer}
              className="rounded-lg p-1.5 hover:bg-rose-500/20 hover:text-rose-400"
              title="Close mini player"
              aria-label="Close mini player"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Video Stage */}
      <div
        className={`relative w-full aspect-video bg-black overflow-hidden ${
          isMiniMode
            ? ''
            : 'rounded-2xl shadow-cinema border border-zinc-200/80 dark:border-white/10'
        }`}
      >
        <div
          ref={iframeHostRef}
          className={`h-full w-full ${errorInfo || apiLoadError ? 'hidden' : 'block'}`}
        />

        {(!apiReady || playerState.isBuffering) && !errorInfo && !apiLoadError && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/50 backdrop-blur-[2px]">
            <Loader2 className="h-8 w-8 text-accent animate-spin" />
            <span className="mt-2 text-xs font-medium text-zinc-300">
              {apiReady ? 'Buffering stream...' : 'Loading YouTube Player...'}
            </span>
          </div>
        )}

        {(errorInfo || apiLoadError) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-surface-900 to-black">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400 mb-3">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              {errorInfo?.title || 'Player API Failed to Load'}
            </h3>
            <p className="mt-1.5 max-w-md text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {errorInfo?.detail || apiLoadError}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <a
                href={watchOnYouTubeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary text-xs sm:text-sm"
              >
                <ExternalLink className="h-4 w-4" />
                Watch on YouTube
              </a>
              <button type="button" onClick={handleRetry} className="btn-subtle text-xs sm:text-sm">
                <RefreshCw className="h-4 w-4" />
                Retry
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Cinema Control Bar */}
      {isMainMode && !errorInfo && (
        <div className="mt-3 glass-card rounded-2xl px-3.5 py-2.5 space-y-2">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 w-11 text-right shrink-0">
              {formatSeconds(playerState.currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={playerState.duration || 100}
              value={Math.min(playerState.currentTime, playerState.duration || 100)}
              onChange={(e) => controls?.seekTo?.(Number(e.target.value))}
              aria-label="Seek video timeline"
              className="cinema-range flex-1"
              style={{
                background: `linear-gradient(to right, rgb(var(--accent-rgb)) ${progressPct}%, rgba(161,161,170,0.28) ${progressPct}%)`,
                borderRadius: '9999px',
                height: '5px',
              }}
            />
            <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 w-11 shrink-0">
              {formatSeconds(playerState.duration)}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1">
              {activeQueue.items.length > 1 && (
                <button
                  type="button"
                  onClick={playPrevInQueue}
                  disabled={activeQueue.index <= 0}
                  className="btn-ghost p-2 disabled:opacity-40"
                  title="Previous video"
                  aria-label="Previous video"
                >
                  <SkipBack className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => controls?.seekBy?.(-10)}
                className="btn-ghost p-2"
                title="Rewind 10s (J)"
                aria-label="Rewind 10 seconds"
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => controls?.togglePlay?.()}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-white hover:brightness-110 transition-all"
                title="Play / Pause (Space)"
                aria-label={playerState.isPlaying ? 'Pause' : 'Play'}
              >
                {playerState.isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => controls?.seekBy?.(10)}
                className="btn-ghost p-2"
                title="Forward 10s (L)"
                aria-label="Forward 10 seconds"
              >
                <RotateCw className="h-4 w-4" />
              </button>

              {hasNextVideo && (
                <button
                  type="button"
                  onClick={playNextInQueue}
                  className="btn-ghost p-2"
                  title="Next video"
                  aria-label="Next video"
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              )}

              {/* Volume */}
              <div className="hidden sm:flex items-center gap-1.5 ml-1 pl-2 border-l border-zinc-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => controls?.toggleMute?.()}
                  className="btn-ghost p-1.5"
                  title="Mute / Unmute (M)"
                  aria-label={playerState.isMuted ? 'Unmute' : 'Mute'}
                >
                  {playerState.isMuted || playerState.volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={playerState.isMuted ? 0 : playerState.volume}
                  onChange={(e) => controls?.setVolume?.(Number(e.target.value))}
                  aria-label="Volume"
                  className="cinema-range w-20"
                  style={{
                    background: `linear-gradient(to right, rgb(var(--accent-rgb)) ${
                      playerState.isMuted ? 0 : playerState.volume
                    }%, rgba(161,161,170,0.28) ${playerState.isMuted ? 0 : playerState.volume}%)`,
                    borderRadius: '9999px',
                    height: '4px',
                  }}
                />
              </div>
            </div>

            {/* Right Controls: Captions, Quality/Speed Settings, Mini, Theater, Cinema, Focus, Fullscreen */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => controls?.toggleCaptions?.()}
                className={`btn-ghost p-2 ${
                  preferences.captionsEnabled ? 'text-accent bg-accent/10' : ''
                }`}
                title="Captions preference"
                aria-label="Toggle captions"
              >
                <Subtitles className="h-4 w-4" />
              </button>

              {/* Player Settings Popover (Quality, Speed, Autoplay) */}
              <div ref={settingsRef} className="relative">
                <button
                  type="button"
                  onClick={() => setShowSettingsMenu((s) => !s)}
                  className={`btn-ghost px-2 py-1.5 text-xs font-mono ${
                    showSettingsMenu ? 'text-accent bg-accent/10' : ''
                  }`}
                  title="Playback quality & speed settings"
                >
                  <Settings className="h-4 w-4" />
                  <span className="hidden sm:inline">
                    {QUALITY_LABELS[playerState.actualQuality] || 'Auto'} · {playerState.playbackRate}x
                  </span>
                </button>

                {showSettingsMenu && (
                  <div className="absolute bottom-full right-0 mb-2 w-64 rounded-2xl glass-panel p-3 shadow-2xl z-30 space-y-3 animate-slide-up">
                    {/* Playback Speed */}
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1.5">
                        Playback Speed
                      </p>
                      <div className="grid grid-cols-4 gap-1">
                        {PLAYBACK_RATES.map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => controls?.setPlaybackRate?.(rate)}
                            className={`rounded-lg py-1 text-xs font-mono ${
                              playerState.playbackRate === rate
                                ? 'bg-accent text-white font-bold'
                                : 'bg-zinc-100 dark:bg-white/[0.06] text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200 dark:hover:bg-white/15'
                            }`}
                          >
                            {rate}x
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Quality Preference */}
                    <div className="pt-2 border-t border-zinc-200/70 dark:border-white/[0.08]">
                      <div className="flex items-center justify-between mb-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
                          Quality Preference
                        </p>
                        <span className="text-[10px] font-mono text-accent">
                          Active: {QUALITY_LABELS[playerState.actualQuality] || 'Auto'}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {QUALITY_OPTIONS.map((q) => (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => controls?.requestQuality?.(q.id)}
                            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                              preferences.preferredQuality === q.id
                                ? 'bg-accent/15 text-accent font-semibold'
                                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-white/[0.08]'
                            }`}
                          >
                            <span>{q.label}</span>
                          </button>
                        ))}
                      </div>
                      <p className="mt-1.5 text-[10px] text-zinc-500 leading-snug">
                        YouTube&apos;s official player controls adaptive resolution; use the in-player gear icon to override manually.
                      </p>
                    </div>

                    {/* Autoplay toggle */}
                    <label className="pt-2 border-t border-zinc-200/70 dark:border-white/[0.08] flex items-center justify-between text-xs text-zinc-700 dark:text-zinc-200 cursor-pointer">
                      <span>Autoplay next video</span>
                      <input
                        type="checkbox"
                        checked={Boolean(preferences.autoplayNext)}
                        onChange={(e) => updatePreferences({ autoplayNext: e.target.checked })}
                        className="h-4 w-4 accent-[rgb(var(--accent-rgb))]"
                      />
                    </label>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => navigate('home')}
                className="btn-ghost p-2"
                title="Mini Player"
                aria-label="Switch to Mini Player"
              >
                <PictureInPicture2 className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setFocusMode(false);
                  setCinemaMode(false);
                  setTheaterMode((t) => !t);
                }}
                className={`btn-ghost p-2 ${theaterMode ? 'text-accent bg-accent/10' : ''}`}
                title="Theater Mode (T)"
                aria-label="Toggle Theater Mode"
              >
                <MonitorPlay className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setFocusMode(false);
                  setTheaterMode(false);
                  setCinemaMode((c) => !c);
                }}
                className={`btn-ghost p-2 ${cinemaMode ? 'text-accent bg-accent/10' : ''}`}
                title="Cinema Mode (Dimmed Ambience)"
                aria-label="Toggle Cinema Mode"
              >
                <Clapperboard className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setCinemaMode(false);
                  setFocusMode((f) => !f);
                }}
                className={`btn-ghost p-2 ${focusMode ? 'text-accent bg-accent/10' : ''}`}
                title="Focus Mode (Shift+F)"
                aria-label="Toggle Focus Mode"
              >
                {focusMode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => controls?.toggleFullscreen?.()}
                className="btn-ghost p-2"
                title="Fullscreen (F)"
                aria-label="Toggle Fullscreen"
              >
                {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
