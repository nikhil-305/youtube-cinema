/**
 * YouTube URL & ID parser and validator.
 * Supports:
 * - Standard watch URLs: youtube.com/watch?v=ID, m.youtube.com/watch?v=ID, music.youtube.com/watch?v=ID
 * - Short links: youtu.be/ID
 * - Shorts: youtube.com/shorts/ID
 * - Embed / Live / V links: youtube.com/embed/ID, youtube.com/live/ID, youtube.com/v/ID
 * - Playlists: youtube.com/playlist?list=PLAYLIST_ID and watch?v=ID&list=PLAYLIST_ID
 * - Direct 11-character video IDs
 * - Start timestamps: ?t=90, ?t=1m30s, &start=45
 */

const VIDEO_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const PLAYLIST_ID_REGEX = /^[a-zA-Z0-9_-]{10,}$/;

const ALLOWED_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
  'www.youtu.be',
]);

export function parseTimestampToSeconds(raw) {
  if (!raw) return 0;
  const str = String(raw).trim().toLowerCase();
  if (/^\d+$/.test(str)) {
    return parseInt(str, 10);
  }
  const match = str.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (!match) return 0;
  const h = parseInt(match[1] || '0', 10);
  const m = parseInt(match[2] || '0', 10);
  const s = parseInt(match[3] || '0', 10);
  return h * 3600 + m * 60 + s;
}

export function parseYouTubeInput(rawInput) {
  const input = (rawInput || '').trim();
  if (!input) {
    return { valid: false, error: 'Please paste a YouTube video or playlist URL.' };
  }

  // Allow direct 11-character video ID paste
  if (VIDEO_ID_REGEX.test(input)) {
    return {
      valid: true,
      videoId: input,
      playlistId: null,
      startSeconds: 0,
      isShort: false,
      type: 'video',
      canonicalUrl: `https://www.youtube.com/watch?v=${input}`,
    };
  }

  let normalized = input;
  if (!/^https?:\/\//i.test(normalized)) {
    normalized = `https://${normalized}`;
  }

  let url;
  try {
    url = new URL(normalized);
  } catch {
    return {
      valid: false,
      error: 'That does not look like a valid URL. Paste a youtube.com, youtu.be, or Shorts link.',
    };
  }

  const host = url.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    return {
      valid: false,
      error: 'Only official YouTube URLs (youtube.com, youtu.be, Shorts, or playlists) are supported.',
    };
  }

  const pathParts = url.pathname.split('/').filter(Boolean);
  const searchParams = url.searchParams;
  const playlistParam = searchParams.get('list');
  const playlistId = playlistParam && PLAYLIST_ID_REGEX.test(playlistParam) ? playlistParam : null;
  const startSeconds = parseTimestampToSeconds(searchParams.get('t') || searchParams.get('start'));

  let videoId = null;
  let isShort = false;

  if (host === 'youtu.be' || host === 'www.youtu.be') {
    videoId = pathParts[0] || null;
  } else if (pathParts[0] === 'watch') {
    videoId = searchParams.get('v');
  } else if (pathParts[0] === 'shorts' && pathParts[1]) {
    videoId = pathParts[1];
    isShort = true;
  } else if ((pathParts[0] === 'embed' || pathParts[0] === 'live' || pathParts[0] === 'v') && pathParts[1]) {
    videoId = pathParts[1];
  } else if (pathParts[0] === 'playlist' && playlistId) {
    return {
      valid: true,
      videoId: null,
      playlistId,
      startSeconds: 0,
      isShort: false,
      type: 'playlist',
      canonicalUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
    };
  }

  if (videoId && VIDEO_ID_REGEX.test(videoId)) {
    return {
      valid: true,
      videoId,
      playlistId,
      startSeconds,
      isShort,
      type: playlistId ? 'video_in_playlist' : 'video',
      canonicalUrl: `https://www.youtube.com/watch?v=${videoId}${
        playlistId ? `&list=${playlistId}` : ''
      }${startSeconds > 0 ? `&t=${startSeconds}s` : ''}`,
    };
  }

  if (playlistId) {
    return {
      valid: true,
      videoId: null,
      playlistId,
      startSeconds: 0,
      isShort: false,
      type: 'playlist',
      canonicalUrl: `https://www.youtube.com/playlist?list=${playlistId}`,
    };
  }

  return {
    valid: false,
    error: 'Could not find a valid YouTube video ID or playlist ID in this URL.',
  };
}

export function looksLikeYouTubeUrl(text = '') {
  const t = text.trim();
  if (!t) return false;
  return (
    /(?:youtube\.com|youtu\.be|youtube-nocookie\.com)/i.test(t) ||
    VIDEO_ID_REGEX.test(t)
  );
}

export function getThumbnailUrl(videoId, quality = 'hqdefault') {
  if (!videoId) return '';
  return `https://i.ytimg.com/vi/${videoId}/${quality}.jpg`;
}

export function formatSeconds(totalSeconds = 0) {
  const secs = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n) => String(n).padStart(2, '0');
  if (h > 0) return `${h}:${pad(m)}:${pad(s)}`;
  return `${m}:${pad(s)}`;
}

export function formatViewCount(count) {
  if (count === null || count === undefined || Number.isNaN(Number(count))) return '';
  const n = Number(count);
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B views`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M views`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K views`;
  return `${n} views`;
}

export function formatRelativeDate(isoString) {
  if (!isoString) return '';
  const diff = Date.now() - new Date(isoString).getTime();
  if (Number.isNaN(diff)) return '';
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

export function getYouTubeErrorMessage(code) {
  switch (code) {
    case 2:
      return {
        title: 'Invalid Video Request',
        detail: 'The YouTube video ID or URL parameters are invalid. Check the link and try again.',
      };
    case 5:
      return {
        title: 'HTML5 Playback Error',
        detail: 'This video encountered a playback error in your browser. Try reloading or opening it on YouTube.',
      };
    case 100:
      return {
        title: 'Video Unavailable',
        detail: 'This video was not found. It may have been deleted, made private, or removed by the uploader.',
      };
    case 101:
    case 150:
      return {
        title: 'Embedding Restricted by Owner',
        detail:
          'The video owner has disabled playback on external websites, or the video is age-restricted. You can still watch it directly on YouTube.',
      };
    default:
      return {
        title: 'Unable to Play Video',
        detail: 'YouTube could not load this video in the embedded player. You can open it directly on YouTube.',
      };
  }
}
