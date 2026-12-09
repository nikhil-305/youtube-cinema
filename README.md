# YouTube Cinema 2.0 — Netlify-Ready YouTube Streaming Platform

An in-place upgrade of **YouTube Cinema** into a traditional YouTube-style web platform with real homepage recommendations, related videos, Google Sign-In, cross-device cloud sync, Watch Later, Followed Channels, and Personal Viewing Analytics—while preserving every v1 feature (Quick URL Player, zero-reload Persistent Mini Player, Theater/Cinema/Focus modes, Ambient Lighting, Keyboard Shortcuts, Timestamped Notes, and local-only mode).

## What's New in 2.0

- **Traditional YouTube Homepage (`HomeView.jsx`)**: Category bar (`All`, `Music`, `Gaming`, `Technology`, `Education`, `Entertainment`, `News`, `Sports`, `Podcasts`, `Live`), 16:9 thumbnail grid with channel avatars, views, upload date, duration, three-dot context menu, personalized ranking (boosting followed channels and watched categories), on-demand pagination, and a collapsible Quick URL bar.
- **Traditional Watch Experience & Related Videos (`WatchView.jsx`)**: Channel avatar + Follow/Following button, Like, Watch Later, Save to Playlist, timestamped Share, expandable video description, Up Next card, Autoplay toggle, and cached Related Videos with Refresh, Not Interested, and Hide Channel controls.
- **Google Sign-In & Cloud Sync (`supabase.js`, `cloudSync.js`, `supabase/schema.sql`)**: Optional Supabase Google OAuth with persistent sessions, profile dropdown, cross-device synchronization for History, Watch Later, Favorites, Playlists, Followed Channels, Preferences, Notes, and Analytics, plus a deduplicating one-click LocalStorage-to-Cloud migration banner.
- **Smart Watch Later (`WatchLaterView.jsx`)**: Quick URL add, mark watched/unwatched, hide watched, sort newest/oldest, and Play All.
- **Followed Channels (`SubscriptionsView.jsx`)**: Application-level channel following + latest uploads feed (kept separate from native YouTube subscriptions).
- **Personal Viewing Analytics (`AnalyticsView.jsx`)**: Real recorded watch time, Today / 7-Day / 30-Day activity charts, Most Watched Channels, and Favorite Categories.
- **Player Settings (`PersistentPlayer.jsx`)**: Quality preference selector with honest active resolution readout from `getPlaybackQuality()`, Playback Speed (`0.25x`–`2x`), Captions toggle, Cinema Mode, Theater Mode, Focus Mode, and Autoplay Next.
- **API & Quota Optimization (`netlify/functions/youtube.js`, `src/utils/api.js`)**: Server-side warm-instance TTL cache, client-side `sessionStorage` + memory cache, in-flight request deduplication, debounced zero-quota search suggestions, batched 1-unit channel avatar enrichment, and stale-cache fallback on `quotaExceeded`.

## Environment Variables (Netlify)

Configure under **Site configuration → Environment variables** in Netlify:

| Variable | Scope | Required? | Purpose |
| --- | --- | --- | --- |
| `YOUTUBE_API_KEY` | Server-side only | Recommended | Powers Homepage feed, Search, Trending, Related Videos, Video Descriptions, and Channel Uploads via `netlify/functions/youtube.js`. Never prefix with `VITE_`. |
| `YOUTUBE_REGION_CODE` | Server-side | Optional (`IN`) | Default 2-letter region code for Homepage & Trending feeds. |
| `VITE_SUPABASE_URL` | Client-side public | Optional | Enables Google Sign-In & cross-device cloud sync. Leave blank for local-only mode. |
| `VITE_SUPABASE_ANON_KEY` | Client-side public | Optional | Public Supabase anon key (RLS enforces per-user security). |

## Database & Google Auth Setup (Supabase — Free Tier)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in Supabase and run the entire `supabase/schema.sql` file from this repository. This creates all 6 tables (`ytc_history`, `ytc_watch_later`, `ytc_favorites`, `ytc_playlists`, `ytc_subscriptions`, `ytc_user_settings`) with strict Row Level Security (`auth.uid() = user_id`).
3. In **Authentication → Providers → Google**, enable Google and enter your Google Cloud OAuth Client ID and Client Secret.
4. In **Authentication → URL Configuration**, add your Netlify URL (e.g. `https://lighthearted-panda-1ad05f.netlify.app`) to **Site URL** and **Redirect URLs**.
5. Copy your Supabase **Project URL** and **anon public key** into Netlify as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then redeploy.

## Deploying / Updating Your Existing Netlify Site

1. Replace the files in your existing Git repository with this upgraded `youtube-cinema-netlify` folder (or deploy via Netlify CLI: `netlify deploy` for a preview URL first, then `netlify deploy --prod` once verified).
2. Netlify reads `netlify.toml` automatically (`npm run build`, publish `dist`, functions `netlify/functions`, SPA redirects).
3. Local development:
   ```bash
   npm install
   npm run dev
   ```
   Or with serverless functions locally: `netlify dev`.
