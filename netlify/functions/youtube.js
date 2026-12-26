/**
 * Netlify Serverless Function: YouTube Data API v3 Proxy + Server-Side Cache + Public oEmbed & Suggestions
 *
 * Optimizations:
 * - Warm-instance in-memory TTL cache to drastically reduce YouTube API quota consumption.
 * - Stale-cache fallback if YouTube returns quotaExceeded (403/429).
 * - Batched 1-unit videos.list and channels.list enrichment for duration, views, and channel avatars.
 * - Zero API credentials ever exposed to frontend code.
 */

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';

// In-memory cache across warm Netlify Function invocations
const SERVER_CACHE = new Map();
const MAX_CACHE_ENTRIES = 120;

const TTL = {
  FEED: 10 * 60 * 1000, // 10 minutes
  TRENDING: 10 * 60 * 1000, // 10 minutes
  SEARCH: 5 * 60 * 1000, // 5 minutes
  RELATED: 15 * 60 * 1000, // 15 minutes
  VIDEO: 30 * 60 * 1000, // 30 minutes
  CHANNEL: 15 * 60 * 1000, // 15 minutes
  PLAYLIST: 3 * 60 * 1000, // 3 minutes (fresh phone-to-laptop sync)
  FOR_YOU: 25 * 60 * 1000, // 25 minutes (quota-smart personalized feed)
  OEMBED: 60 * 60 * 1000, // 60 minutes
  SUGGEST: 10 * 60 * 1000, // 10 minutes
};

// Map UI category slugs to YouTube videoCategoryId or search keywords
const CATEGORY_MAP = {
  all: { mode: 'popular', categoryId: '' },
  music: { mode: 'popular', categoryId: '10' },
  gaming: { mode: 'popular', categoryId: '20' },
  technology: { mode: 'popular', categoryId: '28' },
  education: { mode: 'popular', categoryId: '27' },
  entertainment: { mode: 'popular', categoryId: '24' },
  news: { mode: 'popular', categoryId: '25' },
  sports: { mode: 'popular', categoryId: '17' },
  coding: { mode: 'search', query: 'programming coding software engineering tutorial' },
  webdev: { mode: 'search', query: 'web development react javascript backend tutorial' },
  aitech: { mode: 'search', query: 'artificial intelligence tech developer news' },
  podcasts: { mode: 'search', query: 'tech coding podcast full episode' },
  live: { mode: 'live', query: '' },
};

function getCached(key, allowStale = false) {
  const entry = SERVER_CACHE.get(key);
  if (!entry) return null;
  if (Date.now() <= entry.expiresAt || allowStale) {
    return entry.data;
  }
  return null;
}

function setCached(key, data, ttlMs) {
  if (SERVER_CACHE.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = SERVER_CACHE.keys().next().value;
    if (oldestKey) SERVER_CACHE.delete(oldestKey);
  }
  SERVER_CACHE.set(key, {
    data,
    expiresAt: Date.now() + ttlMs,
    cachedAt: new Date().toISOString(),
  });
}

function respond(statusCode, payload, maxAge = 180) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': statusCode === 200 ? `public, max-age=${maxAge}` : 'no-store',
    },
    body: JSON.stringify(payload),
  };
}

function formatDuration(isoDuration = '') {
  const match = isoDuration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return '';
  const hours = parseInt(match[1] || '0', 10);
  const minutes = parseInt(match[2] || '0', 10);
  const seconds = parseInt(match[3] || '0', 10);
  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${minutes}:${pad(seconds)}`;
}

function parseDurationSeconds(isoDuration = '') {
  const match = isoDuration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  return (
    parseInt(match[1] || '0', 10) * 3600 +
    parseInt(match[2] || '0', 10) * 60 +
    parseInt(match[3] || '0', 10)
  );
}

function mapVideoItem(item, channelAvatars = {}) {
  const id = typeof item.id === 'string' ? item.id : item.id?.videoId || '';
  const snippet = item.snippet || {};
  const stats = item.statistics || {};
  const contentDetails = item.contentDetails || {};
  const channelId = snippet.channelId || '';
  const thumb =
    snippet.thumbnails?.maxres?.url ||
    snippet.thumbnails?.standard?.url ||
    snippet.thumbnails?.high?.url ||
    snippet.thumbnails?.medium?.url ||
    (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '');

  return {
    videoId: id,
    title: snippet.title || 'Untitled Video',
    channelId,
    channelTitle: snippet.channelTitle || '',
    channelAvatar: channelAvatars[channelId] || '',
    categoryId: snippet.categoryId || '',
    publishedAt: snippet.publishedAt || '',
    description: snippet.description || '',
    thumbnail: thumb,
    duration: contentDetails.duration ? formatDuration(contentDetails.duration) : '',
    durationSeconds: contentDetails.duration ? parseDurationSeconds(contentDetails.duration) : 0,
    viewCount: stats.viewCount ? Number(stats.viewCount) : null,
    likeCount: stats.likeCount ? Number(stats.likeCount) : null,
    isLive: snippet.liveBroadcastContent === 'live',
  };
}

async function fetchChannelAvatars(channelIds, apiKey) {
  const unique = [...new Set(channelIds.filter(Boolean))].slice(0, 50);
  if (unique.length === 0) return {};

  const avatars = {};
  const missing = [];
  for (const cid of unique) {
    const cached = getCached(`ch_avatar:${cid}`);
    if (cached !== null) {
      avatars[cid] = cached;
    } else {
      missing.push(cid);
    }
  }

  if (missing.length === 0) return avatars;

  try {
    const url = `${YOUTUBE_API_BASE}/channels?part=snippet&id=${encodeURIComponent(
      missing.join(',')
    )}&key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      for (const ch of data.items || []) {
        const avatar =
          ch.snippet?.thumbnails?.default?.url || ch.snippet?.thumbnails?.medium?.url || '';
        avatars[ch.id] = avatar;
        setCached(`ch_avatar:${ch.id}`, avatar, 60 * 60 * 1000);
      }
    }
  } catch {
    // Non-fatal: cards gracefully render channel initials when avatar is absent
  }

  return avatars;
}

async function enrichSearchItems(rawItems, apiKey) {
  const ids = rawItems.map((i) => i.id?.videoId).filter(Boolean);
  let detailsById = {};
  if (ids.length > 0) {
    try {
      const detailsUrl = `${YOUTUBE_API_BASE}/videos?part=contentDetails,statistics,snippet&id=${encodeURIComponent(
        ids.join(',')
      )}&key=${encodeURIComponent(apiKey)}`;
      const detailsRes = await fetch(detailsUrl);
      if (detailsRes.ok) {
        const detailsData = await detailsRes.json();
        for (const d of detailsData.items || []) {
          detailsById[d.id] = d;
        }
      }
    } catch {
      // Proceed with basic snippet metadata
    }
  }

  const channelIds = rawItems.map((i) => i.snippet?.channelId).filter(Boolean);
  const avatars = await fetchChannelAvatars(channelIds, apiKey);

  return rawItems.map((item) => {
    const vid = item.id?.videoId;
    const extra = detailsById[vid] || {};
    return mapVideoItem(
      {
        ...item,
        snippet: { ...item.snippet, ...(extra.snippet || {}) },
        contentDetails: extra.contentDetails,
        statistics: extra.statistics,
      },
      avatars
    );
  });
}

function isQuotaError(data) {
  const reason = data?.error?.errors?.[0]?.reason || '';
  return reason === 'quotaExceeded' || reason === 'dailyLimitExceeded' || reason === 'rateLimitExceeded';
}

async function handleOEmbed(videoId) {
  if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
    return respond(400, { error: 'Invalid YouTube video ID.' });
  }
  const cacheKey = `oembed:${videoId}`;
  const cached = getCached(cacheKey);
  if (cached) return respond(200, cached, 1800);

  try {
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${videoId}`
    )}&format=json`;
    const res = await fetch(oembedUrl);
    if (!res.ok) {
      return respond(res.status, {
        error:
          res.status === 401 || res.status === 403
            ? 'Embedding is disabled or video is restricted.'
            : 'Video metadata unavailable.',
      });
    }
    const data = await res.json();
    const payload = {
      videoId,
      title: data.title || '',
      channelTitle: data.author_name || '',
      authorUrl: data.author_url || '',
      thumbnail: data.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    };
    setCached(cacheKey, payload, TTL.OEMBED);
    return respond(200, payload, 1800);
  } catch {
    return respond(502, { error: 'Failed to contact YouTube oEmbed service.' });
  }
}

async function handleSuggestions(query) {
  const q = (query || '').trim();
  if (q.length < 2) return respond(200, { suggestions: [] }, 60);

  const cacheKey = `suggest:${q.toLowerCase()}`;
  const cached = getCached(cacheKey);
  if (cached) return respond(200, { suggestions: cached }, 600);

  try {
    const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(q)}`;
    const res = await fetch(url);
    if (!res.ok) return respond(200, { suggestions: [] }, 60);
    const data = await res.json();
    const suggestions = Array.isArray(data?.[1]) ? data[1].slice(0, 8) : [];
    setCached(cacheKey, suggestions, TTL.SUGGEST);
    return respond(200, { suggestions }, 600);
  } catch {
    return respond(200, { suggestions: [] }, 60);
  }
}

export async function handler(event) {
  if (event.httpMethod !== 'GET') {
    return respond(405, { error: 'Method not allowed.' });
  }

  const params = event.queryStringParameters || {};
  const action = params.action || 'status';
  const apiKey = (process.env.YOUTUBE_API_KEY || '').trim();
  const defaultRegion = (process.env.YOUTUBE_REGION_CODE || 'IN').trim().toUpperCase();

  // Zero-quota public endpoints
  if (action === 'oembed') return handleOEmbed(params.videoId);
  if (action === 'suggestions') return handleSuggestions(params.q);
  if (action === 'status') {
    return respond(200, { configured: Boolean(apiKey), regionCode: defaultRegion }, 300);
  }

  if (!apiKey) {
    return respond(
      200,
      {
        configured: false,
        items: [],
        message:
          'YouTube Data API v3 is not configured. Add YOUTUBE_API_KEY in Netlify Environment Variables to enable Homepage recommendations, Search, Related Videos, and Subscriptions feeds.',
      },
      60
    );
  }

  try {
    // 1. Homepage Feed & Trending (1 quota unit for popular chart + 1 unit for channel avatars)
    if (action === 'feed' || action === 'trending') {
      const regionCode = (params.region || defaultRegion || 'IN').toUpperCase().slice(0, 2);
      const categorySlug = (params.category || 'all').toLowerCase();
      const catConfig = CATEGORY_MAP[categorySlug] || {
        mode: 'popular',
        categoryId: params.categoryId || '',
      };
      const categoryId = params.categoryId || catConfig.categoryId || '';
      const pageToken = params.pageToken || '';
      const maxResults = Math.min(Math.max(parseInt(params.maxResults || '16', 10), 1), 24);

      const cacheKey = `${action}:${regionCode}:${categorySlug}:${categoryId}:${pageToken}:${maxResults}`;
      const cached = getCached(cacheKey);
      if (cached) return respond(200, { ...cached, fromCache: true }, 300);

      let payload;

      if (catConfig.mode === 'live' || catConfig.mode === 'search') {
        const extra =
          catConfig.mode === 'live'
            ? '&eventType=live&order=viewCount'
            : `&q=${encodeURIComponent(catConfig.query)}&order=relevance`;
        const pageParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
        const url = `${YOUTUBE_API_BASE}/search?part=snippet&type=video&videoEmbeddable=true&regionCode=${encodeURIComponent(
          regionCode
        )}&maxResults=${maxResults}${extra}${pageParam}&key=${encodeURIComponent(apiKey)}`;

        const res = await fetch(url);
        const data = await res.json();
        if (!res.ok) {
          const stale = getCached(cacheKey, true);
          if (isQuotaError(data) && stale) {
            return respond(200, { ...stale, fromCache: true, quotaFallback: true }, 120);
          }
          return respond(isQuotaError(data) ? 429 : res.status, {
            configured: true,
            quotaExceeded: isQuotaError(data),
            error: isQuotaError(data)
              ? 'YouTube Data API daily quota exceeded. Cached content and direct URL playback remain available.'
              : data?.error?.message || 'Unable to load YouTube feed.',
          });
        }

        const items = await enrichSearchItems(data.items || [], apiKey);
        payload = {
          configured: true,
          regionCode,
          category: categorySlug,
          nextPageToken: data.nextPageToken || null,
          items,
        };
      } else {
        const catParam = categoryId ? `&videoCategoryId=${encodeURIComponent(categoryId)}` : '';
        const pageParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
        const url = `${YOUTUBE_API_BASE}/videos?part=snippet,contentDetails,statistics&chart=mostPopular&regionCode=${encodeURIComponent(
          regionCode
        )}&maxResults=${maxResults}${catParam}${pageParam}&key=${encodeURIComponent(apiKey)}`;

        const res = await fetch(url);
        const data = await res.json();
        if (!res.ok) {
          const stale = getCached(cacheKey, true);
          if (isQuotaError(data) && stale) {
            return respond(200, { ...stale, fromCache: true, quotaFallback: true }, 120);
          }
          return respond(isQuotaError(data) ? 429 : res.status, {
            configured: true,
            quotaExceeded: isQuotaError(data),
            error: isQuotaError(data)
              ? 'YouTube Data API daily quota exceeded. Cached content and direct URL playback remain available.'
              : data?.error?.message || 'Unable to load popular videos from YouTube.',
          });
        }

        const rawItems = data.items || [];
        const avatars = await fetchChannelAvatars(
          rawItems.map((i) => i.snippet?.channelId),
          apiKey
        );
        payload = {
          configured: true,
          regionCode,
          category: categorySlug,
          nextPageToken: data.nextPageToken || null,
          items: rawItems.map((item) => mapVideoItem(item, avatars)),
        };
      }

      setCached(cacheKey, payload, TTL.FEED);
      return respond(200, payload, 300);
    }

    // 2. Video Search (with pagination & sort order)
    if (action === 'search') {
      const q = (params.q || '').trim();
      if (!q) return respond(400, { configured: true, error: 'Search query is required.' });
      const order = ['relevance', 'date', 'viewCount'].includes(params.order)
        ? params.order
        : 'relevance';
      const pageToken = params.pageToken || '';
      const maxResults = Math.min(Math.max(parseInt(params.maxResults || '16', 10), 1), 24);

      const cacheKey = `search:${q.toLowerCase()}:${order}:${pageToken}:${maxResults}`;
      const cached = getCached(cacheKey);
      if (cached) return respond(200, { ...cached, fromCache: true }, 240);

      const pageParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
      const searchUrl = `${YOUTUBE_API_BASE}/search?part=snippet&type=video&videoEmbeddable=true&order=${order}&maxResults=${maxResults}&q=${encodeURIComponent(
        q
      )}${pageParam}&key=${encodeURIComponent(apiKey)}`;

      const searchRes = await fetch(searchUrl);
      const searchData = await searchRes.json();

      if (!searchRes.ok) {
        const stale = getCached(cacheKey, true);
        if (isQuotaError(searchData) && stale) {
          return respond(200, { ...stale, fromCache: true, quotaFallback: true }, 120);
        }
        return respond(isQuotaError(searchData) ? 429 : searchRes.status, {
          configured: true,
          quotaExceeded: isQuotaError(searchData),
          error: isQuotaError(searchData)
            ? 'YouTube Data API daily quota exceeded. You can still paste any YouTube URL to watch directly.'
            : searchData?.error?.message || 'YouTube search request failed.',
        });
      }

      const items = await enrichSearchItems(searchData.items || [], apiKey);
      const payload = {
        configured: true,
        query: q,
        order,
        nextPageToken: searchData.nextPageToken || null,
        items,
      };
      setCached(cacheKey, payload, TTL.SEARCH);
      return respond(200, payload, 240);
    }

    // 3. Single Video Full Details (1 quota unit)
    if (action === 'video') {
      const videoId = (params.videoId || '').trim();
      if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
        return respond(400, { configured: true, error: 'Valid 11-character videoId is required.' });
      }
      const cacheKey = `video:${videoId}`;
      const cached = getCached(cacheKey);
      if (cached) return respond(200, { ...cached, fromCache: true }, 600);

      const url = `${YOUTUBE_API_BASE}/videos?part=snippet,contentDetails,statistics&id=${encodeURIComponent(
        videoId
      )}&key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url);
      const data = await res.json();
      if (!res.ok) {
        return respond(isQuotaError(data) ? 429 : res.status, {
          configured: true,
          quotaExceeded: isQuotaError(data),
          error: data?.error?.message || 'Unable to load video details.',
        });
      }
      const raw = data.items?.[0];
      let item = null;
      if (raw) {
        const avatars = await fetchChannelAvatars([raw.snippet?.channelId], apiKey);
        item = mapVideoItem(raw, avatars);
      }
      const payload = { configured: true, item };
      setCached(cacheKey, payload, TTL.VIDEO);
      return respond(200, payload, 600);
    }

    // 4. Related Video Recommendations (cached by videoId/query/category)
    if (action === 'related') {
      const videoId = (params.videoId || '').trim();
      const title = (params.title || '').trim();
      const channelTitle = (params.channelTitle || '').trim();
      const categoryId = (params.categoryId || '').trim();
      const regionCode = (params.region || defaultRegion || 'IN').toUpperCase().slice(0, 2);

      // Build concise topic query from title or channel
      const cleanWords = title
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 2)
        .slice(0, 5)
        .join(' ');
      const query = cleanWords || channelTitle;

      const cacheKey = `related:${videoId}:${query.toLowerCase()}:${categoryId}`;
      const cached = getCached(cacheKey);
      if (cached) return respond(200, { ...cached, fromCache: true }, 600);

      let items = [];
      if (query) {
        const catParam = categoryId ? `&videoCategoryId=${encodeURIComponent(categoryId)}` : '';
        const url = `${YOUTUBE_API_BASE}/search?part=snippet&type=video&videoEmbeddable=true&maxResults=12&q=${encodeURIComponent(
          query
        )}${catParam}&key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url);
        const data = await res.json();
        if (!res.ok) {
          const stale = getCached(cacheKey, true);
          if (isQuotaError(data) && stale) {
            return respond(200, { ...stale, fromCache: true, quotaFallback: true }, 120);
          }
          return respond(isQuotaError(data) ? 429 : res.status, {
            configured: true,
            quotaExceeded: isQuotaError(data),
            error: isQuotaError(data)
              ? 'YouTube Data API quota reached — showing local history/queue recommendations.'
              : data?.error?.message || 'Unable to load related videos.',
          });
        }
        items = (await enrichSearchItems(data.items || [], apiKey)).filter(
          (v) => v.videoId && v.videoId !== videoId
        );
      } else {
        // Fallback to popular videos in same category (1 quota unit!)
        const catParam = categoryId ? `&videoCategoryId=${encodeURIComponent(categoryId)}` : '';
        const url = `${YOUTUBE_API_BASE}/videos?part=snippet,contentDetails,statistics&chart=mostPopular&regionCode=${encodeURIComponent(
          regionCode
        )}&maxResults=12${catParam}&key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(url);
        const data = await res.json();
        if (res.ok) {
          const raw = (data.items || []).filter((i) => i.id !== videoId);
          const avatars = await fetchChannelAvatars(
            raw.map((i) => i.snippet?.channelId),
            apiKey
          );
          items = raw.map((i) => mapVideoItem(i, avatars));
        }
      }

      const payload = { configured: true, items };
      setCached(cacheKey, payload, TTL.RELATED);
      return respond(200, payload, 600);
    }

    // Helper: Fetch a channel's full uploads via its built-in UU... Uploads Playlist (2 quota units total!)
    async function fetchUploadsPlaylistPage(channelId, maxResults = 24, pageToken = '') {
      let uploadsPlaylistId =
        channelId.startsWith('UC') && channelId.length >= 20 ? `UU${channelId.slice(2)}` : '';

      if (!uploadsPlaylistId) {
        const chRes = await fetch(
          `${YOUTUBE_API_BASE}/channels?part=contentDetails&id=${encodeURIComponent(
            channelId
          )}&key=${encodeURIComponent(apiKey)}`
        );
        if (chRes.ok) {
          const chData = await chRes.json();
          uploadsPlaylistId = chData?.items?.[0]?.contentDetails?.relatedPlaylists?.uploads || '';
        }
      }
      if (!uploadsPlaylistId) {
        return { ok: false, status: 404, error: 'Could not locate uploads playlist for this channel.' };
      }

      const pageParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
      const res = await fetch(
        `${YOUTUBE_API_BASE}/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(
          uploadsPlaylistId
        )}&maxResults=${maxResults}${pageParam}&key=${encodeURIComponent(apiKey)}`
      );
      const data = await res.json();
      if (!res.ok) {
        return {
          ok: false,
          status: isQuotaError(data) ? 429 : res.status,
          quotaExceeded: isQuotaError(data),
          error: isQuotaError(data)
            ? 'YouTube Data API daily quota exceeded.'
            : data?.error?.message || 'Unable to load channel videos.',
        };
      }

      const rawEntries = (data.items || []).filter((e) => {
        const vid = e?.contentDetails?.videoId || e?.snippet?.resourceId?.videoId;
        const t = e?.snippet?.title || '';
        return vid && t !== 'Private video' && t !== 'Deleted video';
      });

      const ids = rawEntries
        .map((e) => e?.contentDetails?.videoId || e?.snippet?.resourceId?.videoId)
        .filter(Boolean);

      const detailsById = {};
      if (ids.length > 0) {
        try {
          const dRes = await fetch(
            `${YOUTUBE_API_BASE}/videos?part=contentDetails,statistics,snippet&id=${encodeURIComponent(
              ids.join(',')
            )}&key=${encodeURIComponent(apiKey)}`
          );
          if (dRes.ok) {
            const dData = await dRes.json();
            for (const d of dData.items || []) {
              detailsById[d.id] = d;
            }
          }
        } catch {
          // Non-fatal
        }
      }

      const avatars = await fetchChannelAvatars([channelId], apiKey);
      const items = rawEntries.map((entry) => {
        const vid = entry?.contentDetails?.videoId || entry?.snippet?.resourceId?.videoId;
        const extra = detailsById[vid] || {};
        return mapVideoItem(
          {
            id: vid,
            snippet: {
              ...(entry.snippet || {}),
              ...(extra.snippet || {}),
              channelId: extra?.snippet?.channelId || channelId,
            },
            contentDetails: extra.contentDetails,
            statistics: extra.statistics,
          },
          avatars
        );
      });

      return {
        ok: true,
        items,
        nextPageToken: data.nextPageToken || null,
        totalResults: data?.pageInfo?.totalResults ?? items.length,
      };
    }

    // 5. Full Channel Uploads with Pagination (2 quota units via Uploads Playlist UU...)
    if (action === 'channelVideos') {
      const channelId = (params.channelId || '').trim();
      if (!channelId) {
        return respond(400, { configured: true, error: 'channelId is required.' });
      }
      const maxResults = Math.min(Math.max(parseInt(params.maxResults || '24', 10), 1), 50);
      const pageToken = (params.pageToken || '').trim();
      const forceRefresh = params.refresh === '1';
      const cacheKey = `channel_uu:${channelId}:${pageToken}:${maxResults}`;

      if (!forceRefresh) {
        const cached = getCached(cacheKey);
        if (cached) return respond(200, { ...cached, fromCache: true }, 600);
      }

      const result = await fetchUploadsPlaylistPage(channelId, maxResults, pageToken);
      if (!result.ok) {
        const stale = getCached(cacheKey, true);
        if (result.quotaExceeded && stale) {
          return respond(200, { ...stale, fromCache: true, quotaFallback: true }, 120);
        }
        return respond(result.status || 500, {
          configured: true,
          quotaExceeded: Boolean(result.quotaExceeded),
          error: result.error,
        });
      }

      const payload = {
        configured: true,
        channelId,
        items: result.items,
        nextPageToken: result.nextPageToken,
        totalResults: result.totalResults,
      };
      setCached(cacheKey, payload, TTL.CHANNEL);
      return respond(200, payload, 600);
    }

    // 5b. Personalized "For You" Homepage Feed (Interests + Watch History + Followed Channels)
    if (action === 'forYou') {
      const regionCode = (params.region || defaultRegion || 'IN').toUpperCase().slice(0, 2);
      const rawTopics = (params.topics || 'coding programming,web development')
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 5);
      const rawChannels = (params.channels || '')
        .split(',')
        .map((c) => c.trim())
        .filter((c) => c.startsWith('UC'))
        .slice(0, 4);
      const pageToken = (params.pageToken || '').trim();
      const forceRefresh = params.refresh === '1';

      const topicQuery = rawTopics.length > 0 ? rawTopics.slice(0, 3).join(' | ') : 'coding programming tutorial';
      const cacheKey = `foryou:${regionCode}:${topicQuery.toLowerCase()}:${rawChannels.join('|')}:${pageToken}`;

      if (!forceRefresh) {
        const cached = getCached(cacheKey);
        if (cached) return respond(200, { ...cached, fromCache: true }, 600);
      }

      // 1) Fetch fresh uploads from followed channels on page 1 (2 units per channel, very cheap!)
      let channelItems = [];
      if (!pageToken && rawChannels.length > 0) {
        const chResults = await Promise.all(
          rawChannels.map((cid) => fetchUploadsPlaylistPage(cid, 4, ''))
        );
        for (const r of chResults) {
          if (r.ok && r.items?.length) {
            channelItems.push(...r.items);
          }
        }
        channelItems.sort(
          (a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime()
        );
      }

      // 2) Fetch interest-matched videos (cached 25 mins)
      const pageParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
      const searchUrl = `${YOUTUBE_API_BASE}/search?part=snippet&type=video&videoEmbeddable=true&order=relevance&regionCode=${encodeURIComponent(
        regionCode
      )}&maxResults=16&q=${encodeURIComponent(topicQuery)}${pageParam}&key=${encodeURIComponent(apiKey)}`;

      const sRes = await fetch(searchUrl);
      const sData = await sRes.json();

      if (!sRes.ok) {
        const stale = getCached(cacheKey, true);
        if (isQuotaError(sData) && stale) {
          return respond(200, { ...stale, fromCache: true, quotaFallback: true }, 120);
        }
        // If search hit quota but followed-channel uploads succeeded, still serve followed uploads!
        if (channelItems.length > 0) {
          return respond(200, {
            configured: true,
            regionCode,
            items: channelItems,
            nextPageToken: null,
            quotaFallback: true,
          }, 120);
        }
        return respond(isQuotaError(sData) ? 429 : sRes.status, {
          configured: true,
          quotaExceeded: isQuotaError(sData),
          error: isQuotaError(sData)
            ? 'YouTube Data API daily quota exceeded. Direct URL playback and cached items remain available.'
            : sData?.error?.message || 'Unable to load personalized feed.',
        });
      }

      const interestItems = await enrichSearchItems(sData.items || [], apiKey);

      // Interleave followed channel uploads & interest recommendations without duplicates
      const seen = new Set();
      const merged = [];
      const maxLen = Math.max(channelItems.length, interestItems.length);
      for (let i = 0; i < maxLen; i += 1) {
        if (channelItems[i] && !seen.has(channelItems[i].videoId)) {
          seen.add(channelItems[i].videoId);
          merged.push(channelItems[i]);
        }
        if (interestItems[i] && !seen.has(interestItems[i].videoId)) {
          seen.add(interestItems[i].videoId);
          merged.push(interestItems[i]);
        }
      }

      const payload = {
        configured: true,
        regionCode,
        topics: rawTopics,
        nextPageToken: sData.nextPageToken || null,
        items: merged,
      };
      setCached(cacheKey, payload, TTL.FOR_YOU);
      return respond(200, payload, 600);
    }

    // 6. Fetch Public/Unlisted YouTube Playlist & Items (3 quota units total)
    if (action === 'playlist') {
      const playlistId = (params.playlistId || '').trim();
      if (!playlistId || !/^[a-zA-Z0-9_-]{10,}$/.test(playlistId)) {
        return respond(400, { configured: true, error: 'A valid YouTube playlist ID is required.' });
      }
      const maxResults = Math.min(Math.max(parseInt(params.maxResults || '50', 10), 1), 50);
      const pageToken = (params.pageToken || '').trim();
      const forceRefresh = params.refresh === '1';

      const cacheKey = `playlist:${playlistId}:${pageToken}:${maxResults}`;
      if (!forceRefresh) {
        const cached = getCached(cacheKey);
        if (cached) return respond(200, { ...cached, fromCache: true }, 120);
      }

      // Fetch playlist metadata (1 unit) + playlist items (1 unit) in parallel
      const pageParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
      const [metaRes, itemsRes] = await Promise.all([
        fetch(
          `${YOUTUBE_API_BASE}/playlists?part=snippet,contentDetails&id=${encodeURIComponent(
            playlistId
          )}&key=${encodeURIComponent(apiKey)}`
        ),
        fetch(
          `${YOUTUBE_API_BASE}/playlistItems?part=snippet,contentDetails&playlistId=${encodeURIComponent(
            playlistId
          )}&maxResults=${maxResults}${pageParam}&key=${encodeURIComponent(apiKey)}`
        ),
      ]);

      const [metaData, itemsData] = await Promise.all([metaRes.json(), itemsRes.json()]);

      if (!itemsRes.ok) {
        const reason = itemsData?.error?.errors?.[0]?.reason || '';
        const stale = getCached(cacheKey, true);
        if (isQuotaError(itemsData) && stale) {
          return respond(200, { ...stale, fromCache: true, quotaFallback: true }, 120);
        }
        const isPrivateOrMissing =
          reason === 'playlistNotFound' ||
          reason === 'playlistItemsNotAccessible' ||
          itemsRes.status === 404 ||
          itemsRes.status === 403;
        return respond(isQuotaError(itemsData) ? 429 : itemsRes.status, {
          configured: true,
          quotaExceeded: isQuotaError(itemsData),
          error: isQuotaError(itemsData)
            ? 'YouTube Data API daily quota exceeded. Try again later.'
            : isPrivateOrMissing
              ? 'This playlist is Private or unavailable. Change its visibility to Public or Unlisted in the YouTube app and try again.'
              : itemsData?.error?.message || 'Unable to fetch YouTube playlist.',
        });
      }

      const rawPlaylist = metaData?.items?.[0];
      const rawItems = itemsData?.items || [];
      let skippedCount = 0;

      const validItems = [];
      for (const entry of rawItems) {
        const vid = entry?.contentDetails?.videoId || entry?.snippet?.resourceId?.videoId || '';
        const title = entry?.snippet?.title || '';
        if (!vid || title === 'Private video' || title === 'Deleted video') {
          skippedCount += 1;
          continue;
        }
        validItems.push({
          videoId: vid,
          title,
          channelId: entry?.snippet?.videoOwnerChannelId || entry?.snippet?.channelId || '',
          channelTitle: entry?.snippet?.videoOwnerChannelTitle || entry?.snippet?.channelTitle || '',
          publishedAt: entry?.contentDetails?.videoPublishedAt || entry?.snippet?.publishedAt || '',
          thumbnail:
            entry?.snippet?.thumbnails?.high?.url ||
            entry?.snippet?.thumbnails?.medium?.url ||
            `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          position: entry?.snippet?.position ?? 0,
        });
      }

      // Enrich durations & view counts in one batched 1-unit videos.list call
      const ids = validItems.map((v) => v.videoId);
      const detailsById = {};
      if (ids.length > 0) {
        try {
          const dRes = await fetch(
            `${YOUTUBE_API_BASE}/videos?part=contentDetails,statistics,snippet&id=${encodeURIComponent(
              ids.join(',')
            )}&key=${encodeURIComponent(apiKey)}`
          );
          if (dRes.ok) {
            const dData = await dRes.json();
            for (const d of dData.items || []) {
              detailsById[d.id] = d;
            }
          }
        } catch {
          // Non-fatal: proceed with playlistItems snippet data
        }
      }

      const videos = validItems.map((v) => {
        const extra = detailsById[v.videoId] || {};
        const dur = extra?.contentDetails?.duration ? formatDuration(extra.contentDetails.duration) : '';
        return {
          videoId: v.videoId,
          title: extra?.snippet?.title || v.title,
          channelId: extra?.snippet?.channelId || v.channelId,
          channelTitle: extra?.snippet?.channelTitle || v.channelTitle,
          categoryId: extra?.snippet?.categoryId || '',
          publishedAt: extra?.snippet?.publishedAt || v.publishedAt,
          thumbnail: v.thumbnail,
          duration: dur,
          viewCount: extra?.statistics?.viewCount ? Number(extra.statistics.viewCount) : null,
        };
      });

      const payload = {
        configured: true,
        playlistId,
        title: rawPlaylist?.snippet?.title || `YouTube Playlist (${playlistId.slice(0, 10)})`,
        channelTitle: rawPlaylist?.snippet?.channelTitle || '',
        itemCount: rawPlaylist?.contentDetails?.itemCount ?? videos.length,
        skippedCount,
        nextPageToken: itemsData?.nextPageToken || null,
        syncedAt: new Date().toISOString(),
        items: videos,
      };

      setCached(cacheKey, payload, TTL.PLAYLIST);
      return respond(200, payload, forceRefresh ? 0 : 120);
    }

    return respond(400, { configured: true, error: `Unsupported action: ${action}` });
  } catch {
    return respond(502, {
      configured: true,
      error: 'Network error while communicating with YouTube Data API.',
    });
  }
}
