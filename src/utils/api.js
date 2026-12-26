/**
 * Frontend API client for Netlify Function (/api/youtube).
 * Features:
 * - Client-side memory + sessionStorage TTL caching (zero duplicate API calls on tab switches).
 * - In-flight request deduplication.
 * - Stale-cache fallback if YouTube Data API quota is exceeded.
 */

const API_ENDPOINT = '/api/youtube';
const SESSION_CACHE_PREFIX = 'ytc_apicache_v2_';

const memoryCache = new Map();
const inFlight = new Map();

function readClientCache(key, allowStale = false) {
  const mem = memoryCache.get(key);
  if (mem && (Date.now() <= mem.expiresAt || allowStale)) {
    return mem.data;
  }
  try {
    const raw = window.sessionStorage.getItem(SESSION_CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Date.now() <= parsed.expiresAt || allowStale) {
      memoryCache.set(key, parsed);
      return parsed.data;
    }
  } catch {
    // Ignore storage quota errors
  }
  return null;
}

function writeClientCache(key, data, ttlMs) {
  const entry = { data, expiresAt: Date.now() + ttlMs };
  memoryCache.set(key, entry);
  try {
    window.sessionStorage.setItem(SESSION_CACHE_PREFIX + key, JSON.stringify(entry));
  } catch {
    // Ignore sessionStorage full errors
  }
}

async function fetchJsonCached(cacheKey, url, ttlMs = 5 * 60 * 1000, forceRefresh = false) {
  if (!forceRefresh) {
    const cached = readClientCache(cacheKey);
    if (cached) return { ...cached, fromClientCache: true };
  }

  if (inFlight.has(cacheKey)) {
    return inFlight.get(cacheKey);
  }

  const promise = (async () => {
    try {
      const res = await fetch(url);
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return {
          ok: false,
          status: res.status,
          configured: false,
          unavailable: true,
          error: 'Serverless API endpoint is not active in this environment.',
        };
      }
      const data = await res.json();
      const result = { ok: res.ok, status: res.status, ...data };

      if (res.ok && !data.error) {
        writeClientCache(cacheKey, result, ttlMs);
        return result;
      }

      // Quota fallback to stale client cache when available
      if (res.status === 429 || data.quotaExceeded) {
        const stale = readClientCache(cacheKey, true);
        if (stale) {
          return { ...stale, quotaFallback: true };
        }
      }

      return result;
    } catch {
      const stale = readClientCache(cacheKey, true);
      if (stale) return { ...stale, fromClientCache: true };
      return {
        ok: false,
        status: 0,
        configured: false,
        unavailable: true,
        error: 'Could not reach the YouTube API proxy.',
      };
    } finally {
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, promise);
  return promise;
}

export async function checkApiStatus() {
  return fetchJsonCached('status', `${API_ENDPOINT}?action=status`, 10 * 60 * 1000);
}

export async function fetchHomeFeed({
  region = 'IN',
  category = 'all',
  pageToken = '',
  forceRefresh = false,
} = {}) {
  const params = new URLSearchParams({
    action: 'feed',
    region,
    category,
    maxResults: '16',
  });
  if (pageToken) params.set('pageToken', pageToken);
  const key = `feed:${region}:${category}:${pageToken}`;
  return fetchJsonCached(key, `${API_ENDPOINT}?${params.toString()}`, 10 * 60 * 1000, forceRefresh);
}

export async function fetchTrendingVideos(region = 'IN', categoryId = '', pageToken = '') {
  const params = new URLSearchParams({
    action: 'trending',
    region,
    maxResults: '16',
  });
  if (categoryId) params.set('categoryId', categoryId);
  if (pageToken) params.set('pageToken', pageToken);
  const key = `trending:${region}:${categoryId}:${pageToken}`;
  return fetchJsonCached(key, `${API_ENDPOINT}?${params.toString()}`, 10 * 60 * 1000);
}

export async function searchYouTubeVideos(query, { order = 'relevance', pageToken = '' } = {}) {
  const params = new URLSearchParams({
    action: 'search',
    q: query,
    order,
    maxResults: '16',
  });
  if (pageToken) params.set('pageToken', pageToken);
  const key = `search:${query.trim().toLowerCase()}:${order}:${pageToken}`;
  return fetchJsonCached(key, `${API_ENDPOINT}?${params.toString()}`, 5 * 60 * 1000);
}

export async function fetchSearchSuggestions(query) {
  const q = (query || '').trim();
  if (q.length < 2) return [];
  const key = `suggest:${q.toLowerCase()}`;
  const res = await fetchJsonCached(
    key,
    `${API_ENDPOINT}?action=suggestions&q=${encodeURIComponent(q)}`,
    10 * 60 * 1000
  );
  return Array.isArray(res?.suggestions) ? res.suggestions : [];
}

export async function fetchVideoDetails(videoId) {
  if (!videoId) return null;
  const key = `video:${videoId}`;
  const res = await fetchJsonCached(
    key,
    `${API_ENDPOINT}?action=video&videoId=${encodeURIComponent(videoId)}`,
    30 * 60 * 1000
  );
  return res?.ok && res.item ? res.item : null;
}

export async function fetchRelatedVideos(
  { videoId, title = '', channelTitle = '', categoryId = '', region = 'IN' },
  forceRefresh = false
) {
  if (!videoId) return { ok: true, configured: false, items: [] };
  const params = new URLSearchParams({
    action: 'related',
    videoId,
    region,
  });
  if (title) params.set('title', title);
  if (channelTitle) params.set('channelTitle', channelTitle);
  if (categoryId) params.set('categoryId', categoryId);
  const key = `related:${videoId}:${categoryId}`;
  return fetchJsonCached(key, `${API_ENDPOINT}?${params.toString()}`, 15 * 60 * 1000, forceRefresh);
}

export async function fetchForYouFeed({
  topics = [],
  channels = [],
  region = 'IN',
  pageToken = '',
  forceRefresh = false,
} = {}) {
  const params = new URLSearchParams({
    action: 'forYou',
    region,
  });
  if (topics.length > 0) params.set('topics', topics.slice(0, 5).join(','));
  if (channels.length > 0) params.set('channels', channels.slice(0, 4).join(','));
  if (pageToken) params.set('pageToken', pageToken);
  if (forceRefresh) params.set('refresh', '1');
  const key = `foryou:${region}:${topics.slice(0, 5).join('|').toLowerCase()}:${channels
    .slice(0, 4)
    .join('|')}:${pageToken}`;
  return fetchJsonCached(key, `${API_ENDPOINT}?${params.toString()}`, 25 * 60 * 1000, forceRefresh);
}

export async function fetchChannelUploads(
  channelId,
  options = {}
) {
  if (!channelId) return { ok: false, items: [] };
  const opts = typeof options === 'number' ? { maxResults: options } : options;
  const maxResults = opts.maxResults || 24;
  const pageToken = opts.pageToken || '';
  const forceRefresh = Boolean(opts.forceRefresh);
  const params = new URLSearchParams({
    action: 'channelVideos',
    channelId,
    maxResults: String(maxResults),
  });
  if (pageToken) params.set('pageToken', pageToken);
  if (forceRefresh) params.set('refresh', '1');
  const key = `channel_uu:${channelId}:${pageToken}:${maxResults}`;
  return fetchJsonCached(
    key,
    `${API_ENDPOINT}?${params.toString()}`,
    15 * 60 * 1000,
    forceRefresh
  );
}

export async function fetchVideoOEmbed(videoId) {
  if (!videoId) return null;
  const key = `oembed:${videoId}`;
  const proxyRes = await fetchJsonCached(
    key,
    `${API_ENDPOINT}?action=oembed&videoId=${encodeURIComponent(videoId)}`,
    60 * 60 * 1000
  );
  if (proxyRes.ok && proxyRes.title) {
    return {
      videoId,
      title: proxyRes.title,
      channelTitle: proxyRes.channelTitle || '',
      thumbnail: proxyRes.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    };
  }

  try {
    const directRes = await fetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(
        `https://www.youtube.com/watch?v=${videoId}`
      )}&format=json`
    );
    if (directRes.ok) {
      const data = await directRes.json();
      return {
        videoId,
        title: data.title || '',
        channelTitle: data.author_name || '',
        thumbnail: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      };
    }
  } catch {
    // Fallback handled by YT.Player getVideoData()
  }
  return null;
}

export async function fetchYouTubePlaylist(playlistId, { pageToken = '', forceRefresh = false } = {}) {
  if (!playlistId) return { ok: false, configured: false, error: 'Playlist ID is required.' };
  const params = new URLSearchParams({
    action: 'playlist',
    playlistId,
    maxResults: '50',
  });
  if (pageToken) params.set('pageToken', pageToken);
  if (forceRefresh) params.set('refresh', '1');
  const key = `playlist:${playlistId}:${pageToken}`;
  return fetchJsonCached(key, `${API_ENDPOINT}?${params.toString()}`, 3 * 60 * 1000, forceRefresh);
}
