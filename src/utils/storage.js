const STORAGE_PREFIX = 'yt_cinema_v1_';

export const STORAGE_KEYS = {
  HISTORY: `${STORAGE_PREFIX}history`,
  WATCH_LATER: `${STORAGE_PREFIX}watch_later`,
  FAVORITES: `${STORAGE_PREFIX}favorites`,
  PLAYLISTS: `${STORAGE_PREFIX}playlists`,
  SUBSCRIPTIONS: `${STORAGE_PREFIX}subscriptions`,
  PREFERENCES: `${STORAGE_PREFIX}preferences`,
  NOTES: `${STORAGE_PREFIX}notes`,
  HIDDEN_CHANNELS: `${STORAGE_PREFIX}hidden_channels`,
  NOT_INTERESTED: `${STORAGE_PREFIX}not_interested`,
  ANALYTICS: `${STORAGE_PREFIX}analytics_sessions`,
};

export const ACCENT_PRESETS = [
  { id: 'youtube-red', name: 'YouTube Red', rgb: '255 0 51', hex: '#FF0033' },
  { id: 'crimson-rose', name: 'Crimson Rose', rgb: '244 63 94', hex: '#F43F5E' },
  { id: 'electric-blue', name: 'Electric Blue', rgb: '59 130 246', hex: '#3B82F6' },
  { id: 'emerald', name: 'Emerald', rgb: '16 185 129', hex: '#10B981' },
  { id: 'violet', name: 'Cinema Violet', rgb: '139 92 246', hex: '#8B5CF6' },
  { id: 'amber', name: 'Warm Amber', rgb: '245 158 11', hex: '#F59E0B' },
];

export const CATEGORY_LABELS = {
  '1': 'Film & Animation',
  '2': 'Autos & Vehicles',
  '10': 'Music',
  '15': 'Pets & Animals',
  '17': 'Sports',
  '19': 'Travel & Events',
  '20': 'Gaming',
  '22': 'People & Blogs',
  '23': 'Comedy',
  '24': 'Entertainment',
  '25': 'News & Politics',
  '26': 'Howto & Style',
  '27': 'Education',
  '28': 'Science & Tech',
};

export const INTEREST_PRESETS = [
  'Coding & Programming',
  'Web Development',
  'DSA & System Design',
  'AI & Tech',
  'Backend & Cloud',
  'Tech Podcasts',
  'Science & Engineering',
  'Finance & Career',
  'Productivity',
  'Gaming',
  'Music',
];

export const DEFAULT_PREFERENCES = {
  theme: 'dark', // 'dark' | 'light'
  accentId: 'youtube-red',
  density: 'comfortable', // 'comfortable' | 'compact'
  ambientLighting: true,
  autoplayNext: true,
  resumeFromTimestamp: true,
  captionsEnabled: false,
  preferredQuality: 'default', // 'default' | 'hd1080' | 'hd720' | 'large' | 'medium'
  regionCode: 'IN',
  interests: ['Coding & Programming', 'Web Development', 'AI & Tech'],
};

export function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function writeStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function exportAllData() {
  return {
    exportedAt: new Date().toISOString(),
    version: 2,
    history: readStorage(STORAGE_KEYS.HISTORY, []),
    watchLater: readStorage(STORAGE_KEYS.WATCH_LATER, []),
    favorites: readStorage(STORAGE_KEYS.FAVORITES, []),
    playlists: readStorage(STORAGE_KEYS.PLAYLISTS, []),
    subscriptions: readStorage(STORAGE_KEYS.SUBSCRIPTIONS, []),
    notes: readStorage(STORAGE_KEYS.NOTES, {}),
    hiddenChannels: readStorage(STORAGE_KEYS.HIDDEN_CHANNELS, []),
    notInterested: readStorage(STORAGE_KEYS.NOT_INTERESTED, []),
    analyticsSessions: readStorage(STORAGE_KEYS.ANALYTICS, []),
    preferences: readStorage(STORAGE_KEYS.PREFERENCES, DEFAULT_PREFERENCES),
  };
}
