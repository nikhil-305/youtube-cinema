import { supabase } from './supabase.js';

/**
 * Cloud synchronization helpers for authenticated Supabase users.
 * Every operation scopes strictly to `userId` (enforced server-side by RLS).
 * Failures fail softly without interrupting local playback.
 */

export async function fetchCloudLibrary(userId) {
  if (!supabase || !userId) return null;

  const [histRes, wlRes, favRes, plRes, subRes, setRes] = await Promise.all([
    supabase
      .from('ytc_history')
      .select('*')
      .eq('user_id', userId)
      .order('watched_at', { ascending: false })
      .limit(150),
    supabase
      .from('ytc_watch_later')
      .select('*')
      .eq('user_id', userId)
      .order('added_at', { ascending: false }),
    supabase
      .from('ytc_favorites')
      .select('*')
      .eq('user_id', userId)
      .order('saved_at', { ascending: false }),
    supabase
      .from('ytc_playlists')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false }),
    supabase
      .from('ytc_subscriptions')
      .select('*')
      .eq('user_id', userId)
      .order('followed_at', { ascending: false }),
    supabase.from('ytc_user_settings').select('*').eq('user_id', userId).maybeSingle(),
  ]);

  const errors = [histRes.error, wlRes.error, favRes.error, plRes.error, subRes.error, setRes.error].filter(
    Boolean
  );
  if (errors.length > 0) {
    throw new Error(errors[0].message || 'Failed to read cloud library.');
  }

  return {
    history: (histRes.data || []).map((r) => ({
      videoId: r.video_id,
      title: r.title,
      channelId: r.channel_id || '',
      channelTitle: r.channel_title || '',
      channelAvatar: r.channel_avatar || '',
      thumbnail: r.thumbnail || '',
      categoryId: r.category_id || '',
      playlistId: r.playlist_id || null,
      lastPosition: r.last_position || 0,
      duration: r.duration || 0,
      watchedAt: r.watched_at,
    })),
    watchLater: (wlRes.data || []).map((r) => ({
      videoId: r.video_id,
      title: r.title,
      channelId: r.channel_id || '',
      channelTitle: r.channel_title || '',
      channelAvatar: r.channel_avatar || '',
      thumbnail: r.thumbnail || '',
      duration: r.duration || '',
      watched: Boolean(r.watched),
      addedAt: r.added_at,
    })),
    favorites: (favRes.data || []).map((r) => ({
      videoId: r.video_id,
      title: r.title,
      channelId: r.channel_id || '',
      channelTitle: r.channel_title || '',
      channelAvatar: r.channel_avatar || '',
      thumbnail: r.thumbnail || '',
      savedAt: r.saved_at,
    })),
    playlists: (plRes.data || []).map((r) => ({
      id: r.id,
      name: r.name,
      videos: Array.isArray(r.videos) ? r.videos : [],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    })),
    subscriptions: (subRes.data || []).map((r) => ({
      channelId: r.channel_id,
      channelTitle: r.channel_title,
      channelAvatar: r.channel_avatar || '',
      followedAt: r.followed_at,
    })),
    settings: setRes.data
      ? {
          preferences: setRes.data.preferences || {},
          notes: setRes.data.notes || {},
          hiddenChannels: Array.isArray(setRes.data.hidden_channels)
            ? setRes.data.hidden_channels
            : [],
          notInterested: Array.isArray(setRes.data.not_interested)
            ? setRes.data.not_interested
            : [],
          analyticsSessions: Array.isArray(setRes.data.analytics_sessions)
            ? setRes.data.analytics_sessions
            : [],
        }
      : null,
  };
}

export async function syncHistoryItem(userId, item) {
  if (!supabase || !userId || !item?.videoId) return;
  await supabase.from('ytc_history').upsert(
    {
      user_id: userId,
      video_id: item.videoId,
      title: item.title || '',
      channel_id: item.channelId || '',
      channel_title: item.channelTitle || '',
      channel_avatar: item.channelAvatar || '',
      thumbnail: item.thumbnail || '',
      category_id: item.categoryId || '',
      playlist_id: item.playlistId || null,
      last_position: Math.floor(item.lastPosition || 0),
      duration: Math.floor(item.duration || 0),
      watched_at: item.watchedAt || new Date().toISOString(),
    },
    { onConflict: 'user_id,video_id' }
  );
}

export async function deleteCloudHistoryItem(userId, videoId) {
  if (!supabase || !userId) return;
  await supabase.from('ytc_history').delete().eq('user_id', userId).eq('video_id', videoId);
}

export async function clearCloudHistory(userId) {
  if (!supabase || !userId) return;
  await supabase.from('ytc_history').delete().eq('user_id', userId);
}

export async function syncWatchLaterItem(userId, item) {
  if (!supabase || !userId || !item?.videoId) return;
  await supabase.from('ytc_watch_later').upsert(
    {
      user_id: userId,
      video_id: item.videoId,
      title: item.title || '',
      channel_id: item.channelId || '',
      channel_title: item.channelTitle || '',
      channel_avatar: item.channelAvatar || '',
      thumbnail: item.thumbnail || '',
      duration: typeof item.duration === 'string' ? item.duration : '',
      watched: Boolean(item.watched),
      added_at: item.addedAt || new Date().toISOString(),
    },
    { onConflict: 'user_id,video_id' }
  );
}

export async function deleteCloudWatchLaterItem(userId, videoId) {
  if (!supabase || !userId) return;
  await supabase.from('ytc_watch_later').delete().eq('user_id', userId).eq('video_id', videoId);
}

export async function syncFavoriteItem(userId, item) {
  if (!supabase || !userId || !item?.videoId) return;
  await supabase.from('ytc_favorites').upsert(
    {
      user_id: userId,
      video_id: item.videoId,
      title: item.title || '',
      channel_id: item.channelId || '',
      channel_title: item.channelTitle || '',
      channel_avatar: item.channelAvatar || '',
      thumbnail: item.thumbnail || '',
      saved_at: item.savedAt || new Date().toISOString(),
    },
    { onConflict: 'user_id,video_id' }
  );
}

export async function deleteCloudFavoriteItem(userId, videoId) {
  if (!supabase || !userId) return;
  await supabase.from('ytc_favorites').delete().eq('user_id', userId).eq('video_id', videoId);
}

export async function syncPlaylist(userId, playlist) {
  if (!supabase || !userId || !playlist?.id) return;
  await supabase.from('ytc_playlists').upsert({
    id: playlist.id,
    user_id: userId,
    name: playlist.name,
    videos: playlist.videos || [],
    created_at: playlist.createdAt || new Date().toISOString(),
    updated_at: playlist.updatedAt || new Date().toISOString(),
  });
}

export async function deleteCloudPlaylist(userId, playlistId) {
  if (!supabase || !userId) return;
  await supabase.from('ytc_playlists').delete().eq('user_id', userId).eq('id', playlistId);
}

export async function syncSubscription(userId, sub) {
  if (!supabase || !userId || !sub?.channelId) return;
  await supabase.from('ytc_subscriptions').upsert(
    {
      user_id: userId,
      channel_id: sub.channelId,
      channel_title: sub.channelTitle || '',
      channel_avatar: sub.channelAvatar || '',
      followed_at: sub.followedAt || new Date().toISOString(),
    },
    { onConflict: 'user_id,channel_id' }
  );
}

export async function deleteCloudSubscription(userId, channelId) {
  if (!supabase || !userId) return;
  await supabase.from('ytc_subscriptions').delete().eq('user_id', userId).eq('channel_id', channelId);
}

export async function syncUserSettings(userId, payload) {
  if (!supabase || !userId) return;
  await supabase.from('ytc_user_settings').upsert({
    user_id: userId,
    preferences: payload.preferences || {},
    notes: payload.notes || {},
    hidden_channels: payload.hiddenChannels || [],
    not_interested: payload.notInterested || [],
    analytics_sessions: (payload.analyticsSessions || []).slice(-500),
    updated_at: new Date().toISOString(),
  });
}

/**
 * Deduplicating migration from LocalStorage into Supabase Cloud account.
 */
export async function migrateLocalLibraryToCloud(userId, localData) {
  if (!supabase || !userId) return;

  const tasks = [];

  if (localData.history?.length) {
    tasks.push(
      supabase.from('ytc_history').upsert(
        localData.history.slice(0, 150).map((item) => ({
          user_id: userId,
          video_id: item.videoId,
          title: item.title || '',
          channel_id: item.channelId || '',
          channel_title: item.channelTitle || '',
          channel_avatar: item.channelAvatar || '',
          thumbnail: item.thumbnail || '',
          category_id: item.categoryId || '',
          playlist_id: item.playlistId || null,
          last_position: Math.floor(item.lastPosition || 0),
          duration: Math.floor(item.duration || 0),
          watched_at: item.watchedAt || new Date().toISOString(),
        })),
        { onConflict: 'user_id,video_id' }
      )
    );
  }

  if (localData.watchLater?.length) {
    tasks.push(
      supabase.from('ytc_watch_later').upsert(
        localData.watchLater.map((item) => ({
          user_id: userId,
          video_id: item.videoId,
          title: item.title || '',
          channel_id: item.channelId || '',
          channel_title: item.channelTitle || '',
          channel_avatar: item.channelAvatar || '',
          thumbnail: item.thumbnail || '',
          duration: typeof item.duration === 'string' ? item.duration : '',
          watched: Boolean(item.watched),
          added_at: item.addedAt || new Date().toISOString(),
        })),
        { onConflict: 'user_id,video_id' }
      )
    );
  }

  if (localData.favorites?.length) {
    tasks.push(
      supabase.from('ytc_favorites').upsert(
        localData.favorites.map((item) => ({
          user_id: userId,
          video_id: item.videoId,
          title: item.title || '',
          channel_id: item.channelId || '',
          channel_title: item.channelTitle || '',
          channel_avatar: item.channelAvatar || '',
          thumbnail: item.thumbnail || '',
          saved_at: item.savedAt || new Date().toISOString(),
        })),
        { onConflict: 'user_id,video_id' }
      )
    );
  }

  if (localData.playlists?.length) {
    tasks.push(
      supabase.from('ytc_playlists').upsert(
        localData.playlists.map((pl) => ({
          id: pl.id,
          user_id: userId,
          name: pl.name,
          videos: pl.videos || [],
          created_at: pl.createdAt || new Date().toISOString(),
          updated_at: pl.updatedAt || new Date().toISOString(),
        }))
      )
    );
  }

  if (localData.subscriptions?.length) {
    tasks.push(
      supabase.from('ytc_subscriptions').upsert(
        localData.subscriptions.map((sub) => ({
          user_id: userId,
          channel_id: sub.channelId,
          channel_title: sub.channelTitle || '',
          channel_avatar: sub.channelAvatar || '',
          followed_at: sub.followedAt || new Date().toISOString(),
        })),
        { onConflict: 'user_id,channel_id' }
      )
    );
  }

  tasks.push(
    syncUserSettings(userId, {
      preferences: localData.preferences,
      notes: localData.notes,
      hiddenChannels: localData.hiddenChannels,
      notInterested: localData.notInterested,
      analyticsSessions: localData.analyticsSessions,
    })
  );

  await Promise.all(tasks);
}
