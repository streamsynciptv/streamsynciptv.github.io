# StreamSync IPTV — Homepage & Web Management Panel

This folder contains the $0/month static website and live **Web Management Panel** for StreamSync IPTV, designed for GitHub Pages at:

- **Homepage:** `https://streamsynciptv.github.io/`
- **Web Management Panel:** `https://streamsynciptv.github.io/panel/`

## Contents
- `index.html` — Public StreamSync IPTV homepage with live GitHub Releases version badge, direct APK download, 6-slide app gallery, feature highlights, and Downloader code box.
- `panel/index.html` & `panel/app.js` — Interactive PC & Phone Web Management Panel connected directly to StreamSync's Supabase backend (`providers` and `channel_preferences`).
  - Manage Xtream & M3U playlists (including v6.4 Custom User-Agent and Failover Host URLs)
  - Drag-and-drop Favorite Channels ordering
  - Categories & EPG tools (One Row per Channel toggle, EPG Time Offset `-12h`..`+12h`, Custom XMLTV feeds, hidden group restore, pinned category ordering)
  - Household Profiles & Parental Controls (4-digit PIN hashed with `SHA-256` matching the Android TV app)
  - Live Sync Status & instant cloud push to all signed-in TVs
- `images/` — High-resolution (2560×1440) provider-free showcase screenshots.

## Test Locally Right Now
You can open `index.html` or `panel/index.html` directly in Chrome or Edge on your PC to preview the site and sign into your real StreamSync IPTV account.

*(Note: Most browsers support `crypto.subtle` on `file://` or `localhost`, and if you want full `https://` / `localhost` testing, run `python -m http.server 8080` inside this folder and visit `http://localhost:8080/panel/`.)*

## Publish to GitHub Pages (Free Forever)
1. Sign in to GitHub under the **`streamsynciptv`** account and create a new **public** repository named exactly:
   ```text
   streamsynciptv.github.io
   ```
2. Upload all files and folders from `StreamSyncIPTV_WebPanel/` (`index.html`, `panel/`, `images/`) to the `main` branch (or push via `git`).
3. Within ~60 seconds, GitHub Pages automatically goes live with HTTPS at:
   - `https://streamsynciptv.github.io/`
   - `https://streamsynciptv.github.io/panel/`
