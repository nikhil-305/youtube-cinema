import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACCENT_PRESETS,
  DEFAULT_PREFERENCES,
  STORAGE_KEYS,
  readStorage,
  writeStorage,
} from '../utils/storage.js';
import { checkApiStatus, fetchVideoDetails, fetchVideoOEmbed, fetchYouTubePlaylist } from '../utils/api.js';
import { getThumbnailUrl } from '../utils/youtubeParser.js';
import { isSupabaseConfigured, supabase } from '../utils/supabase.js';
import {
  clearCloudHistory,
  deleteCloudFavoriteItem,
  deleteCloudHistoryItem,
  deleteCloudPlaylist,
  deleteCloudSubscription,
  deleteCloudWatchLaterItem,
  fetchCloudLibrary,
  migrateLocalLibraryToCloud,
  syncFavoriteItem,
  syncHistoryItem,
  syncPlaylist,
  syncSubscription,
  syncUserSettings,
  syncWatchLaterItem,
} from '../utils/cloudSync.js';

const AppContext = createContext(null);

const VALID_VIEWS = new Set([
  'home',
  'watch',
  'trending',
  'subscriptions',
  'watch-later',
  'search',
  'history',
  'favorites',
  'playlists',
  'analytics',
  'settings',
]);

function getInitialRoute() {
  if (typeof window === 'undefined') {
    return { view: 'home', query: '', videoId: null, playlistId: null, startSeconds: 0 };
  }
  const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  const params = new URLSearchParams(window.location.search);
  const view = VALID_VIEWS.has(path) ? path : 'home';
  return {
    view,
    query: params.get('q') || '',
    videoId: params.get('v') || null,
    playlistId: params.get('list') || null,
    startSeconds: parseInt(params.get('t') || '0', 10) || 0,
  };
}

const LAST_USER_STORAGE_KEY = 'yt_cinema_last_uid';

function getItemTimestamp(item) {
  const raw = item?.watchedAt || item?.updatedAt || item?.addedAt || item?.savedAt || item?.followedAt;
  const ms = raw ? new Date(raw).getTime() : 0;
  return Number.isNaN(ms) ? 0 : ms;
}

function mergeByKey(cloudArr, localArr, key) {
  const map = new Map();
  for (const item of cloudArr || []) {
    if (item?.[key]) map.set(item[key], item);
  }
  for (const item of localArr || []) {
    if (!item?.[key]) continue;
    const existing = map.get(item[key]);
    if (!existing) {
      map.set(item[key], item);
    } else if (getItemTimestamp(item) > getItemTimestamp(existing)) {
      // Last-Write-Wins: preserve newer local progress/edits (e.g., after offline watching)
      map.set(item[key], { ...existing, ...item });
    }
  }
  return Array.from(map.values()).sort((a, b) => getItemTimestamp(b) - getItemTimestamp(a));
}

export function AppProvider({ children }) {
  const initialRoute = useMemo(() => getInitialRoute(), []);

  // Navigation & layout state
  const [activeView, setActiveView] = useState(initialRoute.view);
  const [searchQuery, setSearchQuery] = useState(initialRoute.query);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theaterMode, setTheaterMode] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  // Auth & Cloud Sync state
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(isSupabaseConfigured);
  const [syncStatus, setSyncStatus] = useState('local'); // 'local' | 'syncing' | 'synced' | 'error' | 'offline'
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [pendingMigration, setPendingMigration] = useState(null);
  const settingsSyncTimerRef = useRef(null);
  const lastSyncAttemptRef = useRef(0);

  // Active video & playback state
  const [currentVideo, setCurrentVideo] = useState(() => {
    if (initialRoute.videoId || initialRoute.playlistId) {
      return {
        videoId: initialRoute.videoId,
        playlistId: initialRoute.playlistId,
        startSeconds: initialRoute.startSeconds,
        title: initialRoute.videoId ? 'Loading video...' : 'YouTube Playlist',
        channelId: '',
        channelTitle: '',
        channelAvatar: '',
        categoryId: '',
        description: '',
        thumbnail: initialRoute.videoId ? getThumbnailUrl(initialRoute.videoId) : '',
      };
    }
    return null;
  });

  // Queue for playlist / related autoplay
  const [activeQueue, setActiveQueue] = useState({ name: '', playlistId: null, items: [], index: 0 });
  const [relatedVideos, setRelatedVideos] = useState([]);
  const [miniPlayerVisible, setMiniPlayerVisible] = useState(false);

  // Live player state mirrored from YT.Player
  const playerControlRef = useRef(null);
  const [playerState, setPlayerState] = useState({
    isPlaying: false,
    isBuffering: false,
    currentTime: 0,
    duration: 0,
    volume: 100,
    isMuted: false,
    playbackRate: 1,
    actualQuality: 'auto',
    errorCode: null,
  });

  // Persisted user collections
  const [history, setHistory] = useState(() => readStorage(STORAGE_KEYS.HISTORY, []));
  const [watchLater, setWatchLater] = useState(() => readStorage(STORAGE_KEYS.WATCH_LATER, []));
  const [favorites, setFavorites] = useState(() => readStorage(STORAGE_KEYS.FAVORITES, []));
  const [playlists, setPlaylists] = useState(() => readStorage(STORAGE_KEYS.PLAYLISTS, []));
  const [subscriptions, setSubscriptions] = useState(() =>
    readStorage(STORAGE_KEYS.SUBSCRIPTIONS, [])
  );
  const [notes, setNotes] = useState(() => readStorage(STORAGE_KEYS.NOTES, {}));
  const [hiddenChannels, setHiddenChannels] = useState(() =>
    readStorage(STORAGE_KEYS.HIDDEN_CHANNELS, [])
  );
  const [notInterested, setNotInterested] = useState(() =>
    readStorage(STORAGE_KEYS.NOT_INTERESTED, [])
  );
  const [analyticsSessions, setAnalyticsSessions] = useState(() =>
    readStorage(STORAGE_KEYS.ANALYTICS, [])
  );
  const [preferences, setPreferences] = useState(() => ({
    ...DEFAULT_PREFERENCES,
    ...readStorage(STORAGE_KEYS.PREFERENCES, {}),
  }));

  // Modal & toast state
  const [playlistModalVideo, setPlaylistModalVideo] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  // Server-side YouTube Data API v3 status
  const [apiStatus, setApiStatus] = useState({ checked: false, configured: false, regionCode: 'IN' });

  const showToast = useCallback((message, type = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type, id: Date.now() });
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // Persist local collections
  useEffect(() => {
    writeStorage(STORAGE_KEYS.HISTORY, history);
  }, [history]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.WATCH_LATER, watchLater);
  }, [watchLater]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.FAVORITES, favorites);
  }, [favorites]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.PLAYLISTS, playlists);
  }, [playlists]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.SUBSCRIPTIONS, subscriptions);
  }, [subscriptions]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.NOTES, notes);
  }, [notes]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.HIDDEN_CHANNELS, hiddenChannels);
  }, [hiddenChannels]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.NOT_INTERESTED, notInterested);
  }, [notInterested]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.ANALYTICS, analyticsSessions);
  }, [analyticsSessions]);
  useEffect(() => {
    writeStorage(STORAGE_KEYS.PREFERENCES, preferences);
  }, [preferences]);

  // Apply theme & accent CSS variables
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const accent =
      ACCENT_PRESETS.find((a) => a.id === preferences.accentId) || ACCENT_PRESETS[0];
    root.style.setProperty('--accent-rgb', accent.rgb);
  }, [preferences.theme, preferences.accentId]);

  // Debounced cloud settings sync for signed-in users
  const scheduleSettingsSync = useCallback(
    (uid, payload) => {
      if (!uid || !supabase) return;
      if (settingsSyncTimerRef.current) clearTimeout(settingsSyncTimerRef.current);
      settingsSyncTimerRef.current = setTimeout(() => {
        syncUserSettings(uid, payload).catch(() => {});
      }, 1500);
    },
    []
  );

  useEffect(() => {
    if (!user?.id) return;
    scheduleSettingsSync(user.id, {
      preferences,
      notes,
      hiddenChannels,
      notInterested,
      analyticsSessions,
    });
  }, [user?.id, preferences, notes, hiddenChannels, notInterested, analyticsSessions, scheduleSettingsSync]);

  // Load cloud library on sign-in and detect LocalStorage items eligible for migration
  const hydrateFromCloud = useCallback(
    async (authUser, { silent = false } = {}) => {
      if (!authUser?.id || !supabase) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setSyncStatus('offline');
        return;
      }
      lastSyncAttemptRef.current = Date.now();
      setSyncStatus('syncing');
      try {
        const cloud = await fetchCloudLibrary(authUser.id);
        if (!cloud) return;

        // Edge case: detect switching to a different account on the same browser to prevent data leakage
        const prevUid = window.localStorage.getItem(LAST_USER_STORAGE_KEY);
        const isDifferentAccount = Boolean(prevUid && prevUid !== authUser.id);
        window.localStorage.setItem(LAST_USER_STORAGE_KEY, authUser.id);

        if (isDifferentAccount) {
          setPendingMigration(null);
          setHistory(cloud.history || []);
          setWatchLater(cloud.watchLater || []);
          setFavorites(cloud.favorites || []);
          setPlaylists(cloud.playlists || []);
          setSubscriptions(cloud.subscriptions || []);
          if (cloud.settings) {
            setPreferences({ ...DEFAULT_PREFERENCES, ...(cloud.settings.preferences || {}) });
            setNotes(cloud.settings.notes || {});
            setHiddenChannels(cloud.settings.hiddenChannels || []);
            setNotInterested(cloud.settings.notInterested || []);
            setAnalyticsSessions(cloud.settings.analyticsSessions || []);
          }
          setLastSyncedAt(new Date().toISOString());
          setSyncStatus('synced');
          if (!silent) showToast('Switched account and loaded cloud library', 'success');
          return;
        }

        const localHistory = readStorage(STORAGE_KEYS.HISTORY, []);
        const localWatchLater = readStorage(STORAGE_KEYS.WATCH_LATER, []);
        const localFavorites = readStorage(STORAGE_KEYS.FAVORITES, []);
        const localPlaylists = readStorage(STORAGE_KEYS.PLAYLISTS, []);
        const localSubs = readStorage(STORAGE_KEYS.SUBSCRIPTIONS, []);

        const cloudHistIds = new Set(cloud.history.map((i) => i.videoId));
        const cloudWlIds = new Set(cloud.watchLater.map((i) => i.videoId));
        const cloudFavIds = new Set(cloud.favorites.map((i) => i.videoId));
        const cloudPlIds = new Set(cloud.playlists.map((i) => i.id));
        const cloudSubIds = new Set(cloud.subscriptions.map((i) => i.channelId));

        const unmigratedCount =
          localHistory.filter((i) => !cloudHistIds.has(i.videoId)).length +
          localWatchLater.filter((i) => !cloudWlIds.has(i.videoId)).length +
          localFavorites.filter((i) => !cloudFavIds.has(i.videoId)).length +
          localPlaylists.filter((i) => !cloudPlIds.has(i.id)).length +
          localSubs.filter((i) => !cloudSubIds.has(i.channelId)).length;

        if (unmigratedCount > 0) {
          setPendingMigration({
            count: unmigratedCount,
            localSnapshot: {
              history: localHistory,
              watchLater: localWatchLater,
              favorites: localFavorites,
              playlists: localPlaylists,
              subscriptions: localSubs,
              preferences: readStorage(STORAGE_KEYS.PREFERENCES, DEFAULT_PREFERENCES),
              notes: readStorage(STORAGE_KEYS.NOTES, {}),
              hiddenChannels: readStorage(STORAGE_KEYS.HIDDEN_CHANNELS, []),
              notInterested: readStorage(STORAGE_KEYS.NOT_INTERESTED, []),
              analyticsSessions: readStorage(STORAGE_KEYS.ANALYTICS, []),
            },
          });
        }

        // Merge cloud data into state (cloud takes precedence for shared items)
        setHistory((prev) => mergeByKey(cloud.history, prev, 'videoId'));
        setWatchLater((prev) => mergeByKey(cloud.watchLater, prev, 'videoId'));
        setFavorites((prev) => mergeByKey(cloud.favorites, prev, 'videoId'));
        setPlaylists((prev) => mergeByKey(cloud.playlists, prev, 'id'));
        setSubscriptions((prev) => mergeByKey(cloud.subscriptions, prev, 'channelId'));

        if (cloud.settings) {
          if (cloud.settings.preferences && Object.keys(cloud.settings.preferences).length > 0) {
            setPreferences((prev) => ({ ...prev, ...cloud.settings.preferences }));
          }
          if (cloud.settings.notes) {
            setNotes((prev) => ({ ...prev, ...cloud.settings.notes }));
          }
          if (cloud.settings.hiddenChannels?.length) {
            setHiddenChannels((prev) => [...new Set([...cloud.settings.hiddenChannels, ...prev])]);
          }
          if (cloud.settings.notInterested?.length) {
            setNotInterested((prev) => [...new Set([...cloud.settings.notInterested, ...prev])]);
          }
          if (cloud.settings.analyticsSessions?.length) {
            setAnalyticsSessions((prev) => {
              const seen = new Set(cloud.settings.analyticsSessions.map((s) => s.id));
              return [
                ...cloud.settings.analyticsSessions,
                ...prev.filter((s) => !seen.has(s.id)),
              ].slice(-500);
            });
          }
        }

        setLastSyncedAt(new Date().toISOString());
        setSyncStatus('synced');
      } catch {
        setSyncStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'error');
      }
    },
    []
  );

  // Supabase Auth session listener
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      setSyncStatus('local');
      return undefined;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const sessionUser = data?.session?.user || null;
      setUser(sessionUser);
      setAuthLoading(false);
      if (sessionUser) {
        hydrateFromCloud(sessionUser);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const nextUser = session?.user || null;
      setUser(nextUser);
      if (nextUser) {
        hydrateFromCloud(nextUser);
      } else {
        setSyncStatus('local');
        setPendingMigration(null);
      }
    });

    return () => {
      mounted = false;
      listener?.subscription?.unsubscribe();
    };
  }, [hydrateFromCloud]);

  // Clean OAuth ?code=... or #access_token=... from URL bar once signed in
  useEffect(() => {
    if (!user || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    const hasOAuthParams =
      url.searchParams.has('code') ||
      url.hash.includes('access_token=') ||
      url.hash.includes('refresh_token=');
    if (hasOAuthParams) {
      url.searchParams.delete('code');
      url.hash = '';
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }, [user]);

  // Cross-device freshness: auto-sync when switching back to tab (>60s) or reconnecting online
  useEffect(() => {
    if (!user?.id || !supabase) return undefined;
    const handleReSync = () => {
      if (document.visibilityState === 'hidden') return;
      if (Date.now() - lastSyncAttemptRef.current > 60 * 1000) {
        hydrateFromCloud(user, { silent: true });
      }
    };
    window.addEventListener('visibilitychange', handleReSync);
    window.addEventListener('online', handleReSync);
    return () => {
      window.removeEventListener('visibilitychange', handleReSync);
      window.removeEventListener('online', handleReSync);
    };
  }, [user, hydrateFromCloud]);

  const syncNow = useCallback(async () => {
    if (!user?.id) return;
    await hydrateFromCloud(user, { silent: false });
    showToast('Cloud library synced', 'success');
  }, [user, hydrateFromCloud, showToast]);

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured || !supabase) {
      const msg = 'Configure VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY to enable Sign-In.';
      showToast(msg, 'info');
      return msg;
    }
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) {
      showToast(error.message || 'Google sign-in failed.', 'error');
      return error.message;
    }
    return null;
  }, [showToast]);

  const signInWithMagicLink = useCallback(
    async (email) => {
      if (!isSupabaseConfigured || !supabase) {
        return { error: 'Supabase Auth is not configured.' };
      }
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: window.location.origin },
      });
      if (error) return { error: error.message };
      showToast('Sign-in link sent to your email', 'success');
      return { ok: true };
    },
    [showToast]
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setUser(null);
    setSyncStatus('local');
    setLastSyncedAt(null);
    setPendingMigration(null);
    showToast('Signed out - local mode active');
  }, [showToast]);

  const migrateLocalToCloud = useCallback(async () => {
    if (!user?.id || !pendingMigration?.localSnapshot) return;
    setSyncStatus('syncing');
    try {
      await migrateLocalLibraryToCloud(user.id, pendingMigration.localSnapshot);
      setPendingMigration(null);
      setSyncStatus('synced');
      showToast('Local library migrated to your cloud account', 'success');
    } catch {
      setSyncStatus('error');
      showToast('Migration failed — verify Supabase schema is installed.', 'error');
    }
  }, [user?.id, pendingMigration, showToast]);

  const dismissMigration = useCallback(() => {
    setPendingMigration(null);
  }, []);

  // Check optional Netlify Function YouTube Data API status once
  useEffect(() => {
    let mounted = true;
    checkApiStatus().then((res) => {
      if (!mounted) return;
      setApiStatus({
        checked: true,
        configured: Boolean(res?.configured),
        regionCode: res?.regionCode || preferences.regionCode || 'IN',
      });
    });
    return () => {
      mounted = false;
    };
  }, [preferences.regionCode]);

  // Sync URL with SPA navigation
  const navigate = useCallback(
    (view, opts = {}) => {
      const target = VALID_VIEWS.has(view) ? view : 'home';
      setActiveView(target);
      setSidebarOpen(false);
      if (target !== 'watch') {
        setFocusMode(false);
        setCinemaMode(false);
        if (currentVideo) {
          setMiniPlayerVisible(true);
        }
      } else {
        setMiniPlayerVisible(false);
      }

      if (typeof window !== 'undefined' && !opts.skipHistory) {
        const params = new URLSearchParams();
        if (target === 'watch') {
          const vid = opts.videoId ?? currentVideo?.videoId;
          const list = opts.playlistId ?? currentVideo?.playlistId;
          if (vid) params.set('v', vid);
          if (list) params.set('list', list);
        } else if (target === 'search' && (opts.query ?? searchQuery)) {
          params.set('q', opts.query ?? searchQuery);
        }
        const qs = params.toString();
        const url = target === 'home' ? '/' : `/${target}${qs ? `?${qs}` : ''}`;
        window.history.pushState({ view: target }, '', url);
      }
    },
    [currentVideo, searchQuery]
  );

  // Browser back/forward navigation
  useEffect(() => {
    const onPopState = () => {
      const route = getInitialRoute();
      setActiveView(route.view);
      if (route.query) setSearchQuery(route.query);
      if (route.view === 'watch' && (route.videoId || route.playlistId)) {
        setCurrentVideo((prev) =>
          prev?.videoId === route.videoId && prev?.playlistId === route.playlistId
            ? prev
            : {
                videoId: route.videoId,
                playlistId: route.playlistId,
                startSeconds: route.startSeconds,
                title: 'Loading video...',
                channelId: '',
                channelTitle: '',
                channelAvatar: '',
                categoryId: '',
                description: '',
                thumbnail: route.videoId ? getThumbnailUrl(route.videoId) : '',
              }
        );
        setMiniPlayerVisible(false);
      } else if (route.view !== 'watch') {
        setFocusMode(false);
        setCinemaMode(false);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Record or update a video in watch history (+ cloud sync)
  const upsertHistory = useCallback(
    (video, progressSeconds = null, durationSeconds = null) => {
      if (!video?.videoId) return;
      let updatedItem = null;
      setHistory((prev) => {
        const existing = prev.find((item) => item.videoId === video.videoId);
        const merged = {
          videoId: video.videoId,
          title:
            video.title && video.title !== 'Loading video...'
              ? video.title
              : existing?.title || `YouTube Video (${video.videoId})`,
          channelId: video.channelId || existing?.channelId || '',
          channelTitle: video.channelTitle || existing?.channelTitle || '',
          channelAvatar: video.channelAvatar || existing?.channelAvatar || '',
          categoryId: video.categoryId || existing?.categoryId || '',
          thumbnail: video.thumbnail || existing?.thumbnail || getThumbnailUrl(video.videoId),
          playlistId: video.playlistId || existing?.playlistId || null,
          watchedAt: new Date().toISOString(),
          lastPosition:
            progressSeconds !== null ? Math.floor(progressSeconds) : existing?.lastPosition || 0,
          duration:
            durationSeconds !== null && durationSeconds > 0
              ? Math.floor(durationSeconds)
              : existing?.duration || 0,
        };
        updatedItem = merged;
        const filtered = prev.filter((item) => item.videoId !== video.videoId);
        return [merged, ...filtered].slice(0, 150);
      });
      if (user?.id && updatedItem) {
        syncHistoryItem(user.id, updatedItem).catch(() => {});
      }
    },
    [user?.id]
  );

  // Real watch-time analytics recorder (called every ~10s of active playback)
  const recordWatchPulse = useCallback((video, deltaSeconds = 10) => {
    if (!video?.videoId || deltaSeconds <= 0) return;
    const today = new Date().toISOString().slice(0, 10);
    setAnalyticsSessions((prev) => {
      const idx = prev.findIndex((s) => s.date === today && s.videoId === video.videoId);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          seconds: (copy[idx].seconds || 0) + deltaSeconds,
          channelTitle: video.channelTitle || copy[idx].channelTitle || '',
          categoryId: video.categoryId || copy[idx].categoryId || '',
        };
        return copy;
      }
      return [
        ...prev.slice(-499),
        {
          id: `${today}_${video.videoId}`,
          date: today,
          videoId: video.videoId,
          title: video.title || video.videoId,
          channelTitle: video.channelTitle || '',
          categoryId: video.categoryId || '',
          seconds: deltaSeconds,
        },
      ];
    });
  }, []);

  // Update metadata when real video details / oEmbed resolve
  const enrichVideoMetadata = useCallback((videoId, meta) => {
    if (!videoId || !meta) return;
    setCurrentVideo((prev) => {
      if (!prev || prev.videoId !== videoId) return prev;
      return {
        ...prev,
        title: meta.title || prev.title,
        channelId: meta.channelId || prev.channelId || '',
        channelTitle: meta.channelTitle || prev.channelTitle || '',
        channelAvatar: meta.channelAvatar || prev.channelAvatar || '',
        categoryId: meta.categoryId || prev.categoryId || '',
        description: meta.description || prev.description || '',
        viewCount: meta.viewCount ?? prev.viewCount ?? null,
        likeCount: meta.likeCount ?? prev.likeCount ?? null,
        publishedAt: meta.publishedAt || prev.publishedAt || '',
        duration: meta.duration || prev.duration || '',
        thumbnail: meta.thumbnail || prev.thumbnail || getThumbnailUrl(videoId),
      };
    });
    if (meta.title) {
      setHistory((prev) =>
        prev.map((item) =>
          item.videoId === videoId
            ? {
                ...item,
                title: meta.title || item.title,
                channelId: meta.channelId || item.channelId || '',
                channelTitle: meta.channelTitle || item.channelTitle || '',
                channelAvatar: meta.channelAvatar || item.channelAvatar || '',
                categoryId: meta.categoryId || item.categoryId || '',
              }
            : item
        )
      );
      setFavorites((prev) =>
        prev.map((item) =>
          item.videoId === videoId
            ? {
                ...item,
                title: meta.title || item.title,
                channelTitle: meta.channelTitle || item.channelTitle || '',
              }
            : item
        )
      );
    }
  }, []);

  // Play a video (from feed, URL, search, related, history, watch later, favorites, or playlists)
  const playVideo = useCallback(
    (videoInput, options = {}) => {
      const { queue = null, resume = preferences.resumeFromTimestamp } = options;
      const existingHistory = videoInput.videoId
        ? history.find((h) => h.videoId === videoInput.videoId)
        : null;

      let startSeconds = videoInput.startSeconds || 0;
      if (
        !startSeconds &&
        resume &&
        existingHistory?.lastPosition > 5 &&
        (!existingHistory.duration || existingHistory.lastPosition < existingHistory.duration - 10)
      ) {
        startSeconds = existingHistory.lastPosition;
      }

      const nextVideo = {
        videoId: videoInput.videoId || null,
        playlistId: videoInput.playlistId || null,
        startSeconds,
        isShort: Boolean(videoInput.isShort),
        title:
          videoInput.title ||
          existingHistory?.title ||
          (videoInput.videoId ? 'Loading video...' : 'YouTube Playlist'),
        channelId: videoInput.channelId || existingHistory?.channelId || '',
        channelTitle: videoInput.channelTitle || existingHistory?.channelTitle || '',
        channelAvatar: videoInput.channelAvatar || existingHistory?.channelAvatar || '',
        categoryId: videoInput.categoryId || existingHistory?.categoryId || '',
        description: videoInput.description || '',
        thumbnail:
          videoInput.thumbnail ||
          (videoInput.videoId ? getThumbnailUrl(videoInput.videoId) : ''),
        viewCount: videoInput.viewCount ?? null,
        likeCount: videoInput.likeCount ?? null,
        publishedAt: videoInput.publishedAt || '',
        duration: videoInput.duration || '',
      };

      setCurrentVideo(nextVideo);
      setMiniPlayerVisible(false);
      setPlayerState((prev) => ({ ...prev, errorCode: null, currentTime: startSeconds }));

      if (queue) {
        setActiveQueue(queue);
      } else if (!options.keepQueue) {
        setActiveQueue({ name: '', playlistId: null, items: [], index: 0 });
      }

      if (nextVideo.videoId) {
        upsertHistory(nextVideo, startSeconds);
        // Fetch rich details via cached API (1 unit) if missing description/channelId, else fallback to oEmbed
        const needsDetails = !nextVideo.description || !nextVideo.channelId || nextVideo.title === 'Loading video...';
        if (needsDetails) {
          fetchVideoDetails(nextVideo.videoId).then((details) => {
            if (details) {
              enrichVideoMetadata(nextVideo.videoId, details);
            } else if (!videoInput.title || videoInput.title === 'Loading video...') {
              fetchVideoOEmbed(nextVideo.videoId).then((meta) => {
                if (meta?.title) enrichVideoMetadata(nextVideo.videoId, meta);
              });
            }
          });
        }
      }

      navigate('watch', {
        videoId: nextVideo.videoId,
        playlistId: nextVideo.playlistId,
      });
    },
    [history, preferences.resumeFromTimestamp, upsertHistory, enrichVideoMetadata, navigate]
  );

  // Enrich initial /watch?v=... route on first mount
  useEffect(() => {
    if (initialRoute.videoId) {
      upsertHistory({
        videoId: initialRoute.videoId,
        playlistId: initialRoute.playlistId,
        title: 'Loading video...',
        thumbnail: getThumbnailUrl(initialRoute.videoId),
      });
      fetchVideoDetails(initialRoute.videoId).then((details) => {
        if (details) {
          enrichVideoMetadata(initialRoute.videoId, details);
        } else {
          fetchVideoOEmbed(initialRoute.videoId).then((meta) => {
            if (meta?.title) enrichVideoMetadata(initialRoute.videoId, meta);
          });
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const closePlayer = useCallback(() => {
    setCurrentVideo(null);
    setMiniPlayerVisible(false);
    setTheaterMode(false);
    setCinemaMode(false);
    setFocusMode(false);
    setActiveQueue({ name: '', playlistId: null, items: [], index: 0 });
    if (activeView === 'watch') {
      navigate('home');
    }
  }, [activeView, navigate]);

  // Favorites operations
  const isFavorite = useCallback(
    (videoId) => Boolean(videoId && favorites.some((f) => f.videoId === videoId)),
    [favorites]
  );

  const toggleFavorite = useCallback(
    (video) => {
      if (!video?.videoId) return;
      const exists = favorites.some((f) => f.videoId === video.videoId);
      if (exists) {
        setFavorites((prev) => prev.filter((f) => f.videoId !== video.videoId));
        if (user?.id) deleteCloudFavoriteItem(user.id, video.videoId).catch(() => {});
        showToast('Removed from Favorites');
      } else {
        const item = {
          videoId: video.videoId,
          title:
            video.title && video.title !== 'Loading video...'
              ? video.title
              : `YouTube Video (${video.videoId})`,
          channelId: video.channelId || '',
          channelTitle: video.channelTitle || '',
          channelAvatar: video.channelAvatar || '',
          thumbnail: video.thumbnail || getThumbnailUrl(video.videoId),
          savedAt: new Date().toISOString(),
        };
        setFavorites((prev) => [item, ...prev]);
        if (user?.id) syncFavoriteItem(user.id, item).catch(() => {});
        showToast('Saved to Favorites', 'success');
      }
    },
    [favorites, user?.id, showToast]
  );

  // Watch Later operations
  const isInWatchLater = useCallback(
    (videoId) => Boolean(videoId && watchLater.some((w) => w.videoId === videoId)),
    [watchLater]
  );

  const toggleWatchLater = useCallback(
    (video) => {
      if (!video?.videoId) return;
      const exists = watchLater.some((w) => w.videoId === video.videoId);
      if (exists) {
        setWatchLater((prev) => prev.filter((w) => w.videoId !== video.videoId));
        if (user?.id) deleteCloudWatchLaterItem(user.id, video.videoId).catch(() => {});
        showToast('Removed from Watch Later');
      } else {
        const item = {
          videoId: video.videoId,
          title:
            video.title && video.title !== 'Loading video...'
              ? video.title
              : `YouTube Video (${video.videoId})`,
          channelId: video.channelId || '',
          channelTitle: video.channelTitle || '',
          channelAvatar: video.channelAvatar || '',
          thumbnail: video.thumbnail || getThumbnailUrl(video.videoId),
          duration: typeof video.duration === 'string' ? video.duration : '',
          watched: false,
          addedAt: new Date().toISOString(),
        };
        setWatchLater((prev) => [item, ...prev]);
        if (user?.id) syncWatchLaterItem(user.id, item).catch(() => {});
        showToast('Saved to Watch Later', 'success');
      }
    },
    [watchLater, user?.id, showToast]
  );

  const toggleWatchLaterWatched = useCallback(
    (videoId) => {
      let updated = null;
      setWatchLater((prev) =>
        prev.map((item) => {
          if (item.videoId !== videoId) return item;
          updated = { ...item, watched: !item.watched };
          return updated;
        })
      );
      if (user?.id && updated) {
        syncWatchLaterItem(user.id, updated).catch(() => {});
      }
    },
    [user?.id]
  );

  // Followed Channels (Subscriptions)
  const isSubscribed = useCallback(
    (channelId, channelTitle = '') => {
      if (channelId) return subscriptions.some((s) => s.channelId === channelId);
      if (channelTitle) {
        return subscriptions.some(
          (s) => s.channelTitle.toLowerCase() === channelTitle.toLowerCase()
        );
      }
      return false;
    },
    [subscriptions]
  );

  const toggleSubscription = useCallback(
    (channel) => {
      const cid = channel?.channelId || `name:${(channel?.channelTitle || '').toLowerCase()}`;
      const ctitle = channel?.channelTitle || 'Channel';
      if (!cid || cid === 'name:') return;

      const exists = subscriptions.some((s) => s.channelId === cid);
      if (exists) {
        setSubscriptions((prev) => prev.filter((s) => s.channelId !== cid));
        if (user?.id) deleteCloudSubscription(user.id, cid).catch(() => {});
        showToast(`Unfollowed ${ctitle}`);
      } else {
        const sub = {
          channelId: cid,
          channelTitle: ctitle,
          channelAvatar: channel?.channelAvatar || '',
          followedAt: new Date().toISOString(),
        };
        setSubscriptions((prev) => [sub, ...prev]);
        if (user?.id) syncSubscription(user.id, sub).catch(() => {});
        showToast(`Following ${ctitle}`, 'success');
      }
    },
    [subscriptions, user?.id, showToast]
  );

  // Feed preference filters: Not Interested & Hide Channel
  const markNotInterested = useCallback(
    (videoId) => {
      if (!videoId) return;
      setNotInterested((prev) => (prev.includes(videoId) ? prev : [...prev, videoId]));
      showToast('Video hidden from recommendations');
    },
    [showToast]
  );

  const hideChannel = useCallback(
    (channelKey, channelTitle = '') => {
      if (!channelKey) return;
      setHiddenChannels((prev) => (prev.includes(channelKey) ? prev : [...prev, channelKey]));
      showToast(channelTitle ? `Hidden channel: ${channelTitle}` : 'Channel hidden');
    },
    [showToast]
  );

  const resetFeedFilters = useCallback(() => {
    setHiddenChannels([]);
    setNotInterested([]);
    showToast('Hidden channels and video filters cleared');
  }, [showToast]);

  // History operations
  const removeHistoryItem = useCallback(
    (videoId) => {
      setHistory((prev) => prev.filter((item) => item.videoId !== videoId));
      if (user?.id) deleteCloudHistoryItem(user.id, videoId).catch(() => {});
    },
    [user?.id]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    if (user?.id) clearCloudHistory(user.id).catch(() => {});
    showToast('Watch history cleared');
  }, [user?.id, showToast]);

  // Custom Playlist operations
  const createPlaylist = useCallback(
    (name, initialVideo = null) => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const newPlaylist = {
        id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name: trimmed,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        videos: initialVideo?.videoId
          ? [
              {
                videoId: initialVideo.videoId,
                title:
                  initialVideo.title && initialVideo.title !== 'Loading video...'
                    ? initialVideo.title
                    : `YouTube Video (${initialVideo.videoId})`,
                channelId: initialVideo.channelId || '',
                channelTitle: initialVideo.channelTitle || '',
                channelAvatar: initialVideo.channelAvatar || '',
                thumbnail: initialVideo.thumbnail || getThumbnailUrl(initialVideo.videoId),
                addedAt: new Date().toISOString(),
              },
            ]
          : [],
      };
      setPlaylists((prev) => [newPlaylist, ...prev]);
      if (user?.id) syncPlaylist(user.id, newPlaylist).catch(() => {});
      showToast(`Created playlist "${trimmed}"`, 'success');
      return newPlaylist;
    },
    [user?.id, showToast]
  );

  const renamePlaylist = useCallback(
    (playlistId, newName) => {
      const trimmed = newName.trim();
      if (!trimmed) return;
      let updatedPl = null;
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          updatedPl = { ...pl, name: trimmed, updatedAt: new Date().toISOString() };
          return updatedPl;
        })
      );
      if (user?.id && updatedPl) syncPlaylist(user.id, updatedPl).catch(() => {});
      showToast('Playlist renamed', 'success');
    },
    [user?.id, showToast]
  );

  const deletePlaylist = useCallback(
    (playlistId) => {
      setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
      if (user?.id) deleteCloudPlaylist(user.id, playlistId).catch(() => {});
      showToast('Playlist deleted');
    },
    [user?.id, showToast]
  );

  const addVideoToPlaylist = useCallback(
    (playlistId, video) => {
      if (!video?.videoId) return;
      let added = false;
      let updatedPl = null;
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          if (pl.videos.some((v) => v.videoId === video.videoId)) return pl;
          added = true;
          updatedPl = {
            ...pl,
            updatedAt: new Date().toISOString(),
            videos: [
              ...pl.videos,
              {
                videoId: video.videoId,
                title:
                  video.title && video.title !== 'Loading video...'
                    ? video.title
                    : `YouTube Video (${video.videoId})`,
                channelId: video.channelId || '',
                channelTitle: video.channelTitle || '',
                channelAvatar: video.channelAvatar || '',
                thumbnail: video.thumbnail || getThumbnailUrl(video.videoId),
                addedAt: new Date().toISOString(),
              },
            ],
          };
          return updatedPl;
        })
      );
      if (user?.id && updatedPl) syncPlaylist(user.id, updatedPl).catch(() => {});
      showToast(
        added ? 'Added to playlist' : 'Video is already in that playlist',
        added ? 'success' : 'info'
      );
    },
    [user?.id, showToast]
  );

  const removeVideoFromPlaylist = useCallback(
    (playlistId, videoId) => {
      let updatedPl = null;
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          updatedPl = {
            ...pl,
            updatedAt: new Date().toISOString(),
            videos: pl.videos.filter((v) => v.videoId !== videoId),
          };
          return updatedPl;
        })
      );
      if (user?.id && updatedPl) syncPlaylist(user.id, updatedPl).catch(() => {});
    },
    [user?.id]
  );

  const importOrSyncYouTubePlaylist = useCallback(
    async (playlistId, { forceRefresh = false, silent = false } = {}) => {
      if (!playlistId) return { ok: false, error: 'Invalid YouTube playlist ID.' };
      const res = await fetchYouTubePlaylist(playlistId, { forceRefresh });
      if (!res.configured) {
        const msg = 'Connect YOUTUBE_API_KEY in Netlify to import & sync YouTube playlists.';
        if (!silent) showToast(msg, 'error');
        return { ok: false, configured: false, error: msg };
      }
      if (!res.ok || res.error) {
        const msg = res.error || 'Could not fetch this YouTube playlist.';
        if (!silent) showToast(msg, 'error');
        return { ok: false, configured: true, error: msg };
      }

      const id = `ytpl_${playlistId}`;
      const nowIso = new Date().toISOString();
      const incomingVideos = (res.items || []).map((v) => ({
        videoId: v.videoId,
        title: v.title || `YouTube Video (${v.videoId})`,
        channelId: v.channelId || '',
        channelTitle: v.channelTitle || '',
        categoryId: v.categoryId || '',
        duration: v.duration || '',
        viewCount: v.viewCount ?? null,
        thumbnail: v.thumbnail || getThumbnailUrl(v.videoId),
        addedAt: v.publishedAt || nowIso,
      }));

      let savedPlaylist = null;
      let addedCount = 0;

      setPlaylists((prev) => {
        const existing = prev.find((pl) => pl.id === id);
        if (existing) {
          const oldIds = new Set(existing.videos.map((v) => v.videoId));
          addedCount = incomingVideos.filter((v) => !oldIds.has(v.videoId)).length;
          savedPlaylist = {
            ...existing,
            name: existing.name || res.title || 'YouTube Playlist',
            youtubePlaylistId: playlistId,
            channelTitle: res.channelTitle || existing.channelTitle || '',
            lastSyncedAt: nowIso,
            updatedAt: nowIso,
            videos: incomingVideos,
          };
          return prev.map((pl) => (pl.id === id ? savedPlaylist : pl));
        }
        addedCount = incomingVideos.length;
        savedPlaylist = {
          id,
          name: res.title || 'YouTube Playlist',
          youtubePlaylistId: playlistId,
          channelTitle: res.channelTitle || '',
          createdAt: nowIso,
          updatedAt: nowIso,
          lastSyncedAt: nowIso,
          videos: incomingVideos,
        };
        return [savedPlaylist, ...prev];
      });

      if (user?.id && savedPlaylist) {
        syncPlaylist(user.id, savedPlaylist).catch(() => {});
      }

      if (!silent) {
        showToast(
          addedCount > 0
            ? `Synced "${res.title}" (${incomingVideos.length} videos, ${addedCount} new)`
            : `Synced "${res.title}" — up to date (${incomingVideos.length} videos)`,
          'success'
        );
      }

      return {
        ok: true,
        playlistId: id,
        playlist: savedPlaylist,
        addedCount,
        totalCount: incomingVideos.length,
        skippedCount: res.skippedCount || 0,
      };
    },
    [user?.id, showToast]
  );

  const playCustomPlaylist = useCallback(
    (playlist, startIndex = 0) => {
      if (!playlist?.videos?.length) {
        showToast('This playlist has no videos yet.');
        return;
      }
      const idx = Math.min(Math.max(startIndex, 0), playlist.videos.length - 1);
      playVideo(playlist.videos[idx], {
        resume: false,
        queue: {
          name: playlist.name,
          playlistId: playlist.id,
          items: playlist.videos,
          index: idx,
        },
      });
    },
    [playVideo, showToast]
  );

  // Next video: advances active queue first, otherwise plays first recommended related video
  const playNextInQueue = useCallback(() => {
    if (activeQueue.items.length > 0) {
      const nextIndex = activeQueue.index + 1;
      if (nextIndex < activeQueue.items.length) {
        const nextItem = activeQueue.items[nextIndex];
        playVideo(nextItem, {
          resume: false,
          queue: { ...activeQueue, index: nextIndex },
        });
        return true;
      }
    }
    if (relatedVideos.length > 0) {
      const nextRelated = relatedVideos.find(
        (v) =>
          v.videoId !== currentVideo?.videoId &&
          !notInterested.includes(v.videoId) &&
          !hiddenChannels.includes(v.channelId || v.channelTitle)
      );
      if (nextRelated) {
        playVideo(nextRelated, { resume: false });
        return true;
      }
    }
    return false;
  }, [activeQueue, relatedVideos, currentVideo?.videoId, notInterested, hiddenChannels, playVideo]);

  const playPrevInQueue = useCallback(() => {
    if (!activeQueue.items.length) return false;
    const prevIndex = activeQueue.index - 1;
    if (prevIndex < 0) return false;
    const prevItem = activeQueue.items[prevIndex];
    playVideo(prevItem, {
      resume: false,
      queue: { ...activeQueue, index: prevIndex },
    });
    return true;
  }, [activeQueue, playVideo]);

  // Timestamped notes
  const addVideoNote = useCallback(
    (videoId, text, timestampSeconds) => {
      const trimmed = text.trim();
      if (!videoId || !trimmed) return;
      setNotes((prev) => {
        const list = prev[videoId] || [];
        return {
          ...prev,
          [videoId]: [
            ...list,
            {
              id: `note_${Date.now()}`,
              text: trimmed,
              timestamp: Math.max(0, Math.floor(timestampSeconds || 0)),
              createdAt: new Date().toISOString(),
            },
          ].sort((a, b) => a.timestamp - b.timestamp),
        };
      });
      showToast('Timestamp note saved', 'success');
    },
    [showToast]
  );

  const deleteVideoNote = useCallback((videoId, noteId) => {
    setNotes((prev) => ({
      ...prev,
      [videoId]: (prev[videoId] || []).filter((n) => n.id !== noteId),
    }));
  }, []);

  // Preferences & backup
  const updatePreferences = useCallback((patch) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const importBackupData = useCallback(
    (data) => {
      if (!data || typeof data !== 'object') {
        showToast('Invalid backup file.', 'error');
        return;
      }
      if (Array.isArray(data.history)) setHistory(data.history);
      if (Array.isArray(data.watchLater)) setWatchLater(data.watchLater);
      if (Array.isArray(data.favorites)) setFavorites(data.favorites);
      if (Array.isArray(data.playlists)) setPlaylists(data.playlists);
      if (Array.isArray(data.subscriptions)) setSubscriptions(data.subscriptions);
      if (data.notes && typeof data.notes === 'object') setNotes(data.notes);
      if (Array.isArray(data.hiddenChannels)) setHiddenChannels(data.hiddenChannels);
      if (Array.isArray(data.notInterested)) setNotInterested(data.notInterested);
      if (Array.isArray(data.analyticsSessions)) setAnalyticsSessions(data.analyticsSessions);
      if (data.preferences && typeof data.preferences === 'object') {
        setPreferences((prev) => ({ ...prev, ...data.preferences }));
      }
      showToast('Library & settings restored from backup', 'success');
    },
    [showToast]
  );

  const clearAllLocalData = useCallback(() => {
    setHistory([]);
    setWatchLater([]);
    setFavorites([]);
    setPlaylists([]);
    setSubscriptions([]);
    setNotes({});
    setHiddenChannels([]);
    setNotInterested([]);
    setAnalyticsSessions([]);
    setPreferences(DEFAULT_PREFERENCES);
    showToast('All local library data cleared');
  }, [showToast]);

  const value = useMemo(
    () => ({
      activeView,
      navigate,
      searchQuery,
      setSearchQuery,
      sidebarOpen,
      setSidebarOpen,
      sidebarCollapsed,
      setSidebarCollapsed,
      theaterMode,
      setTheaterMode,
      cinemaMode,
      setCinemaMode,
      focusMode,
      setFocusMode,
      user,
      authLoading,
      supabaseConfigured: isSupabaseConfigured,
      syncStatus,
      lastSyncedAt,
      authModalOpen,
      setAuthModalOpen,
      pendingMigration,
      signInWithGoogle,
      signInWithMagicLink,
      syncNow,
      signOut,
      migrateLocalToCloud,
      dismissMigration,
      currentVideo,
      setCurrentVideo,
      miniPlayerVisible,
      setMiniPlayerVisible,
      activeQueue,
      relatedVideos,
      setRelatedVideos,
      playerControlRef,
      playerState,
      setPlayerState,
      history,
      watchLater,
      favorites,
      playlists,
      subscriptions,
      notes,
      hiddenChannels,
      notInterested,
      analyticsSessions,
      preferences,
      apiStatus,
      playlistModalVideo,
      setPlaylistModalVideo,
      toast,
      showToast,
      playVideo,
      closePlayer,
      upsertHistory,
      recordWatchPulse,
      enrichVideoMetadata,
      isFavorite,
      toggleFavorite,
      isInWatchLater,
      toggleWatchLater,
      toggleWatchLaterWatched,
      isSubscribed,
      toggleSubscription,
      markNotInterested,
      hideChannel,
      resetFeedFilters,
      removeHistoryItem,
      clearHistory,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addVideoToPlaylist,
      removeVideoFromPlaylist,
      importOrSyncYouTubePlaylist,
      playCustomPlaylist,
      playNextInQueue,
      playPrevInQueue,
      addVideoNote,
      deleteVideoNote,
      updatePreferences,
      importBackupData,
      clearAllLocalData,
    }),
    [
      activeView,
      navigate,
      searchQuery,
      sidebarOpen,
      sidebarCollapsed,
      theaterMode,
      cinemaMode,
      focusMode,
      user,
      authLoading,
      syncStatus,
      lastSyncedAt,
      authModalOpen,
      setAuthModalOpen,
      pendingMigration,
      signInWithGoogle,
      signInWithMagicLink,
      syncNow,
      signOut,
      migrateLocalToCloud,
      dismissMigration,
      currentVideo,
      miniPlayerVisible,
      activeQueue,
      relatedVideos,
      playerState,
      history,
      watchLater,
      favorites,
      playlists,
      subscriptions,
      notes,
      hiddenChannels,
      notInterested,
      analyticsSessions,
      preferences,
      apiStatus,
      playlistModalVideo,
      toast,
      showToast,
      playVideo,
      closePlayer,
      upsertHistory,
      recordWatchPulse,
      enrichVideoMetadata,
      isFavorite,
      toggleFavorite,
      isInWatchLater,
      toggleWatchLater,
      toggleWatchLaterWatched,
      isSubscribed,
      toggleSubscription,
      markNotInterested,
      hideChannel,
      resetFeedFilters,
      removeHistoryItem,
      clearHistory,
      createPlaylist,
      renamePlaylist,
      deletePlaylist,
      addVideoToPlaylist,
      removeVideoFromPlaylist,
      importOrSyncYouTubePlaylist,
      playCustomPlaylist,
      playNextInQueue,
      playPrevInQueue,
      addVideoNote,
      deleteVideoNote,
      updatePreferences,
      importBackupData,
      clearAllLocalData,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
