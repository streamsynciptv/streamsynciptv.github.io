// StreamSync IPTV — Web Management Panel
// Connects directly to Supabase Auth + Postgrest (providers & channel_preferences tables).

const SUPABASE_URL = "https://szkeolmolnajpcazxuwp.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN6a2VvbG1vbG5hanBjYXp4dXdwIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU2NTQ3ODgsImV4cCI6MjExMTIzMDc4OH0.irrxIUT0f6DMZIc1_w4z7dtHQieSKOLmE1p1bFUjKe4";
const PIN_SALT = "StreamSyncIPTV::ParentalPin::v1::";
const PROVIDER_DEFAULT_EPG_ID = "provider_default";
const BUILTIN_EPG_PW_US_ID = "builtin_epg_pw_us";

const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

let currentUser = null;
let providerRow = null;
let favoriteChannels = [];
let favoriteChannelOrder = [];
let hiddenGroups = [];
let liveCategoryOrder = [];
let mediaPrefs = {};
let isDirty = false;
let dragFavIndex = null;

function showToast(msg, isError = false) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.className = isError ? "error" : "";
  el.style.display = "block";
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => { el.style.display = "none"; }, 3200);
}

function markDirty(dirty = true) {
  isDirty = dirty;
  document.getElementById("dirtyBar").classList.toggle("hidden", !dirty);
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  if (window.crypto && window.crypto.subtle) {
    const hash = await crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  // Pure-JS SHA-256 fallback when opened via file:// in Chromium
  const K = [
    0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
    0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
    0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
    0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
    0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
    0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
    0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
    0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
  ];
  let H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const msg = new Uint8Array(paddedLen);
  msg.set(bytes);
  msg[bytes.length] = 0x80;
  const view = new DataView(msg.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  const w = new Uint32Array(64);
  const r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(i + t * 4, false);
    for (let t = 16; t < 64; t++) {
      const s0 = r(w[t-15], 7) ^ r(w[t-15], 18) ^ (w[t-15] >>> 3);
      const s1 = r(w[t-2], 17) ^ r(w[t-2], 19) ^ (w[t-2] >>> 10);
      w[t] = (w[t-16] + s0 + w[t-7] + s1) >>> 0;
    }
    let [a,b,c,d,e,f,g,h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = r(e, 6) ^ r(e, 11) ^ r(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = r(a, 2) ^ r(a, 13) ^ r(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H = [(H[0]+a)>>>0,(H[1]+b)>>>0,(H[2]+c)>>>0,(H[3]+d)>>>0,(H[4]+e)>>>0,(H[5]+f)>>>0,(H[6]+g)>>>0,(H[7]+h)>>>0];
  }
  return H.map(x => x.toString(16).padStart(8, "0")).join("");
}

function ensureMediaDefaults(raw) {
  const m = (raw && typeof raw === "object") ? { ...raw } : {};
  m.savedPlaylists = Array.isArray(m.savedPlaylists) ? m.savedPlaylists : [];
  m.activePlaylistId = typeof m.activePlaylistId === "string" ? m.activePlaylistId : "";
  m.customEpgSources = Array.isArray(m.customEpgSources) ? m.customEpgSources : [];
  m.selectedEpgSourceId = typeof m.selectedEpgSourceId === "string" && m.selectedEpgSourceId ? m.selectedEpgSourceId : PROVIDER_DEFAULT_EPG_ID;
  m.pinnedLiveCategories = Array.isArray(m.pinnedLiveCategories) ? m.pinnedLiveCategories : [];
  m.favoriteChannelNames = (m.favoriteChannelNames && typeof m.favoriteChannelNames === "object") ? m.favoriteChannelNames : {};
  m.profiles = Array.isArray(m.profiles) ? m.profiles : [];
  m.activeProfileId = typeof m.activeProfileId === "string" && m.activeProfileId ? m.activeProfileId : "default";
  m.parentalControlsEnabled = Boolean(m.parentalControlsEnabled);
  m.parentalPinHash = typeof m.parentalPinHash === "string" ? m.parentalPinHash : "";
  m.parentalAutoLockAdult = m.parentalAutoLockAdult !== undefined ? Boolean(m.parentalAutoLockAdult) : true;
  m.groupChannelVariantsEnabled = Boolean(m.groupChannelVariantsEnabled);
  m.epgTimeOffsetMinutes = Number.isFinite(m.epgTimeOffsetMinutes) ? m.epgTimeOffsetMinutes : 0;
  m.movieWatchLaterIds = Array.isArray(m.movieWatchLaterIds) ? m.movieWatchLaterIds : [];
  m.seriesWatchLaterIds = Array.isArray(m.seriesWatchLaterIds) ? m.seriesWatchLaterIds : [];
  m.watchedMovieIds = Array.isArray(m.watchedMovieIds) ? m.watchedMovieIds : [];
  m.watchedEpisodeIds = Array.isArray(m.watchedEpisodeIds) ? m.watchedEpisodeIds : [];
  m.watchedSeriesIds = Array.isArray(m.watchedSeriesIds) ? m.watchedSeriesIds : [];
  m.watchedTitleKeys = Array.isArray(m.watchedTitleKeys) ? m.watchedTitleKeys : [];
  m.userMediaRatings = (m.userMediaRatings && typeof m.userMediaRatings === "object") ? m.userMediaRatings : {};
  m.familySetupPresets = Array.isArray(m.familySetupPresets) ? m.familySetupPresets : [];
  m.movieProgress = (m.movieProgress && typeof m.movieProgress === "object") ? m.movieProgress : {};
  m.seriesProgress = (m.seriesProgress && typeof m.seriesProgress === "object") ? m.seriesProgress : {};
  return m;
}

// ---------------- Auth ----------------
async function init() {
  const { data: { session } } = await sb.auth.getSession();
  if (session?.user) {
    onSignedIn(session.user);
  }
  sb.auth.onAuthStateChange((_ev, session) => {
    if (session?.user) {
      if (!currentUser || currentUser.id !== session.user.id) {
        onSignedIn(session.user);
      }
    } else {
      onSignedOut();
    }
  });
}

async function handleAuth(isSignUp) {
  const email = document.getElementById("authEmail").value.trim();
  const password = document.getElementById("authPassword").value;
  const errEl = document.getElementById("authError");
  errEl.textContent = "";
  if (!email || !password) {
    errEl.textContent = "Please enter both email and password.";
    return;
  }
  const btn = document.getElementById(isSignUp ? "btnSignUp" : "btnSignIn");
  btn.disabled = true;
  try {
    const res = isSignUp
      ? await sb.auth.signUp({ email, password })
      : await sb.auth.signInWithPassword({ email, password });
    if (res.error) throw res.error;
    if (res.data?.user) {
      showToast(isSignUp ? "Account created! 7-day trial active." : "Signed in!");
      onSignedIn(res.data.user);
    } else {
      errEl.textContent = "Check your email to confirm your account, then sign in.";
    }
  } catch (e) {
    errEl.textContent = e.message || String(e);
  } finally {
    btn.disabled = false;
  }
}

async function signOut() {
  await sb.auth.signOut();
  onSignedOut();
}

function onSignedIn(user) {
  currentUser = user;
  document.getElementById("userEmailTag").textContent = user.email || "";
  document.getElementById("authView").classList.add("hidden");
  document.getElementById("dashView").classList.remove("hidden");
  document.getElementById("btnRefreshCloud").classList.remove("hidden");
  document.getElementById("btnPushTop").classList.remove("hidden");
  document.getElementById("btnSignOut").classList.remove("hidden");
  loadFromCloud(false);
}

function onSignedOut() {
  currentUser = null;
  document.getElementById("userEmailTag").textContent = "";
  document.getElementById("authView").classList.remove("hidden");
  document.getElementById("dashView").classList.add("hidden");
  document.getElementById("btnRefreshCloud").classList.add("hidden");
  document.getElementById("btnPushTop").classList.add("hidden");
  document.getElementById("btnSignOut").classList.add("hidden");
  markDirty(false);
}

function switchTab(tabId) {
  document.querySelectorAll(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === tabId));
  document.querySelectorAll(".tab-section").forEach(s => s.classList.toggle("hidden", s.id !== `tab-${tabId}`));
}

// ---------------- Load & Save Supabase ----------------
async function upsertOrUpdateByUserId(table, payload) {
  const { error } = await sb.from(table).upsert(payload, { onConflict: "user_id" });
  if (!error) return;
  const { data: existingRows, error: selErr } = await sb
    .from(table)
    .select("user_id")
    .eq("user_id", payload.user_id)
    .limit(1);
  if (selErr) throw selErr;
  if (existingRows && existingRows.length > 0) {
    const { error: updErr } = await sb.from(table).update(payload).eq("user_id", payload.user_id);
    if (updErr) throw updErr;
  } else {
    const { error: insErr } = await sb.from(table).insert(payload);
    if (insErr) throw insErr;
  }
}

async function loadFromCloud(announce) {
  if (!currentUser) return;
  try {
    const [provRes, prefRes] = await Promise.all([
      sb.from("providers").select("*").eq("user_id", currentUser.id).limit(1).maybeSingle(),
      sb.from("channel_preferences").select("*").eq("user_id", currentUser.id).limit(1).maybeSingle()
    ]);

    providerRow = provRes.data || null;
    const pref = prefRes.data || {};
    favoriteChannels = Array.isArray(pref.favorite_channels) ? [...pref.favorite_channels] : [];
    favoriteChannelOrder = Array.isArray(pref.favorite_channel_order) ? [...pref.favorite_channel_order] : [];
    hiddenGroups = Array.isArray(pref.hidden_groups) ? [...pref.hidden_groups] : [];
    liveCategoryOrder = Array.isArray(pref.live_category_order) ? [...pref.live_category_order] : [];
    mediaPrefs = ensureMediaDefaults(pref.media_prefs_json);

    // Ensure active provider from `providers` table is represented in savedPlaylists
    if (providerRow && providerRow.server_url) {
      const match = mediaPrefs.savedPlaylists.find(p =>
        (p.serverUrl || "").replace(/\/+$/, "").toLowerCase() === (providerRow.server_url || "").replace(/\/+$/, "").toLowerCase() &&
        (p.username || "").toLowerCase() === (providerRow.username || "").toLowerCase()
      );
      if (!match) {
        const id = "pl_primary";
        mediaPrefs.savedPlaylists.unshift({
          id,
          name: providerRow.name || "My IPTV",
          providerType: providerRow.provider_type || "xtream",
          serverUrl: providerRow.server_url,
          username: providerRow.username || null,
          passwordEncrypted: providerRow.password_encrypted || null,
          customUserAgent: "",
          failoverServerUrl: ""
        });
        if (!mediaPrefs.activePlaylistId) mediaPrefs.activePlaylistId = id;
      } else if (!mediaPrefs.activePlaylistId) {
        mediaPrefs.activePlaylistId = match.id;
      }
    }

    // Ensure at least a default Main profile exists for display
    if (mediaPrefs.profiles.length === 0) {
      mediaPrefs.profiles = [{
        id: "default",
        name: "Main",
        avatarEmoji: "📺",
        isKidsProfile: false,
        isSimpleTvMode: false
      }];
      mediaPrefs.activeProfileId = "default";
    }

    markDirty(false);
    renderAll();
    if (announce) showToast("Reloaded latest settings from Supabase!");
  } catch (e) {
    showToast("Failed to load cloud settings: " + (e.message || e), true);
  }
}

async function pushAllToCloud() {
  if (!currentUser) return;
  try {
    mediaPrefs.updatedAtMs = Date.now();

    // 1. Update active provider row if we have an active playlist
    const activePl = mediaPrefs.savedPlaylists.find(p => p.id === mediaPrefs.activePlaylistId) || mediaPrefs.savedPlaylists[0];
    if (activePl) {
      const provPayload = {
        user_id: currentUser.id,
        name: activePl.name || "My IPTV",
        provider_type: activePl.providerType || "xtream",
        server_url: activePl.serverUrl,
        username: activePl.providerType === "m3u" ? null : (activePl.username || null),
        password_encrypted: activePl.providerType === "m3u" ? null : (activePl.passwordEncrypted || null)
      };
      await upsertOrUpdateByUserId("providers", provPayload);
      providerRow = provPayload;
    }

    // 2. Save channel_preferences + media_prefs_json
    const prefPayload = {
      user_id: currentUser.id,
      favorite_channels: favoriteChannels,
      hidden_groups: hiddenGroups,
      favorite_channel_order: favoriteChannelOrder,
      live_category_order: liveCategoryOrder,
      media_prefs_json: mediaPrefs
    };
    await upsertOrUpdateByUserId("channel_preferences", prefPayload);

    markDirty(false);
    renderSyncTab();
    showToast("☁ Pushed to Supabase! Your TVs will sync automatically.");
  } catch (e) {
    showToast("Save failed: " + (e.message || e), true);
  }
}

// ---------------- Render All ----------------
function renderAll() {
  renderPlaylists();
  renderFavorites();
  renderEpgAndCategories();
  renderProfilesAndParental();
  renderFamilyPresets();
  renderSyncTab();
}

// ---------------- Tab 1: Playlists ----------------
function togglePlTypeFields() {
  const isM3u = document.getElementById("plType").value === "m3u";
  document.getElementById("plXtreamFields").classList.toggle("hidden", isM3u);
  document.getElementById("plUrlLabel").textContent = isM3u ? "Full M3U URL" : "Server URL (e.g. http://provider.com:8080)";
}

function renderPlaylists() {
  const box = document.getElementById("playlistList");
  const list = mediaPrefs.savedPlaylists;
  if (!list.length) {
    box.innerHTML = `<div class="row-sub">No playlists saved yet. Add your Xtream Codes or M3U playlist below.</div>`;
    return;
  }
  box.innerHTML = list.map(pl => {
    const isActive = pl.id === mediaPrefs.activePlaylistId;
    const extras = [];
    if (pl.customUserAgent) extras.push("UA: " + pl.customUserAgent);
    if (pl.failoverServerUrl) extras.push("Failover: " + pl.failoverServerUrl);
    return `
      <div class="row-item ${isActive ? "active" : ""}">
        <div>
          <div class="row-title">
            ${esc(pl.name || "My IPTV")}
            <span class="badge ${isActive ? "badge-green" : "badge-blue"}">${isActive ? "ACTIVE" : (pl.providerType || "xtream").toUpperCase()}</span>
          </div>
          <div class="row-sub">${esc(pl.serverUrl)}${pl.username ? " • User: " + esc(pl.username) : ""}${extras.length ? " • " + esc(extras.join(" • ")) : ""}</div>
        </div>
        <div class="row-actions">
          ${!isActive ? `<button class="btn btn-green btn-sm" onclick="activatePlaylist('${esc(pl.id)}')">Set Active</button>` : ""}
          <button class="btn btn-sm" onclick="editPlaylist('${esc(pl.id)}')">✎ Edit</button>
          <button class="btn btn-danger btn-sm" onclick="deletePlaylist('${esc(pl.id)}')">🗑</button>
        </div>
      </div>
    `;
  }).join("");
}

function activatePlaylist(id) {
  mediaPrefs.activePlaylistId = id;
  markDirty(true);
  renderPlaylists();
  showToast("Playlist selected — click Push to All TVs to apply.");
}

function editPlaylist(id) {
  const pl = mediaPrefs.savedPlaylists.find(p => p.id === id);
  if (!pl) return;
  document.getElementById("plFormTitle").textContent = "Edit Playlist: " + (pl.name || "My IPTV");
  document.getElementById("plEditId").value = pl.id;
  document.getElementById("plType").value = pl.providerType === "m3u" ? "m3u" : "xtream";
  document.getElementById("plName").value = pl.name || "";
  document.getElementById("plUrl").value = pl.serverUrl || "";
  document.getElementById("plUser").value = pl.username || "";
  document.getElementById("plPass").value = pl.passwordEncrypted || "";
  document.getElementById("plUa").value = pl.customUserAgent || "";
  document.getElementById("plFailover").value = pl.failoverServerUrl || "";
  togglePlTypeFields();
}

function resetPlaylistForm() {
  document.getElementById("plFormTitle").textContent = "Add New Playlist";
  document.getElementById("plEditId").value = "";
  document.getElementById("plType").value = "xtream";
  document.getElementById("plName").value = "";
  document.getElementById("plUrl").value = "";
  document.getElementById("plUser").value = "";
  document.getElementById("plPass").value = "";
  document.getElementById("plUa").value = "";
  document.getElementById("plFailover").value = "";
  togglePlTypeFields();
}

function savePlaylistForm() {
  const providerType = document.getElementById("plType").value;
  const name = document.getElementById("plName").value.trim() || "My IPTV";
  let serverUrl = document.getElementById("plUrl").value.trim();
  const username = document.getElementById("plUser").value.trim();
  const password = document.getElementById("plPass").value.trim();
  const customUserAgent = document.getElementById("plUa").value.trim();
  const failoverServerUrl = document.getElementById("plFailover").value.trim();
  if (!serverUrl) return showToast("Please enter a Server / M3U URL.", true);
  if (!/^https?:\/\//i.test(serverUrl)) serverUrl = "http://" + serverUrl;

  const editId = document.getElementById("plEditId").value;
  const id = editId || ("pl_" + Date.now());
  const entry = {
    id,
    name,
    providerType,
    serverUrl,
    username: providerType === "m3u" ? null : (username || null),
    passwordEncrypted: providerType === "m3u" ? null : (password || null),
    customUserAgent,
    failoverServerUrl
  };

  const idx = mediaPrefs.savedPlaylists.findIndex(p => p.id === id);
  if (idx >= 0) mediaPrefs.savedPlaylists[idx] = entry;
  else mediaPrefs.savedPlaylists.push(entry);
  mediaPrefs.activePlaylistId = id;

  resetPlaylistForm();
  markDirty(true);
  renderPlaylists();
  pushAllToCloud();
}

function deletePlaylist(id) {
  mediaPrefs.savedPlaylists = mediaPrefs.savedPlaylists.filter(p => p.id !== id);
  if (mediaPrefs.activePlaylistId === id) {
    mediaPrefs.activePlaylistId = mediaPrefs.savedPlaylists[0]?.id || "";
  }
  markDirty(true);
  renderPlaylists();
}

// ---------------- Tab 2: Favorites Drag & Drop ----------------
function getOrderedFavoriteIds() {
  const favSet = new Set(favoriteChannels);
  const out = [];
  const seen = new Set();
  for (const id of favoriteChannelOrder) {
    if (favSet.has(id) && !seen.has(id)) { out.push(id); seen.add(id); }
  }
  for (const id of favoriteChannels) {
    if (!seen.has(id)) { out.push(id); seen.add(id); }
  }
  return out;
}

function renderFavorites() {
  const box = document.getElementById("favoritesList");
  const ordered = getOrderedFavoriteIds();
  if (!ordered.length) {
    box.innerHTML = `<div class="row-sub">No favorite channels synced yet. Star channels on your TV and they will appear here for drag-and-drop sorting.</div>`;
    return;
  }
  box.innerHTML = ordered.map((id, i) => {
    const label = mediaPrefs.favoriteChannelNames[id] || ("Channel ID: " + id);
    return `
      <div class="row-item" draggable="true" data-idx="${i}"
           ondragstart="onFavDragStart(event, ${i})"
           ondragover="onFavDragOver(event)"
           ondrop="onFavDrop(event, ${i})"
           ondragend="onFavDragEnd(event)">
        <div style="display:flex;align-items:center;gap:10px;">
          <span class="drag-handle" title="Drag to reorder">☰</span>
          <div>
            <div class="row-title">#${i + 1}  ${esc(label)}</div>
            <div class="row-sub">ID: ${esc(id)}</div>
          </div>
        </div>
        <div class="row-actions">
          <button class="btn btn-sm" ${i === 0 ? "disabled" : ""} onclick="moveFav(${i}, -1)">▲</button>
          <button class="btn btn-sm" ${i === ordered.length - 1 ? "disabled" : ""} onclick="moveFav(${i}, 1)">▼</button>
          <button class="btn btn-danger btn-sm" onclick="removeFav('${esc(id)}')">🗑</button>
        </div>
      </div>
    `;
  }).join("");
}

function onFavDragStart(e, idx) {
  dragFavIndex = idx;
  e.currentTarget.classList.add("dragging");
  e.dataTransfer.effectAllowed = "move";
}
function onFavDragOver(e) { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }
function onFavDrop(e, targetIdx) {
  e.preventDefault();
  if (dragFavIndex === null || dragFavIndex === targetIdx) return;
  const ordered = getOrderedFavoriteIds();
  const [moved] = ordered.splice(dragFavIndex, 1);
  ordered.splice(targetIdx, 0, moved);
  favoriteChannelOrder = ordered;
  dragFavIndex = null;
  markDirty(true);
  renderFavorites();
}
function onFavDragEnd(e) { e.currentTarget.classList.remove("dragging"); dragFavIndex = null; }

function moveFav(idx, delta) {
  const ordered = getOrderedFavoriteIds();
  const target = idx + delta;
  if (target < 0 || target >= ordered.length) return;
  const [item] = ordered.splice(idx, 1);
  ordered.splice(target, 0, item);
  favoriteChannelOrder = ordered;
  markDirty(true);
  renderFavorites();
}

function removeFav(id) {
  favoriteChannels = favoriteChannels.filter(x => x !== id);
  favoriteChannelOrder = favoriteChannelOrder.filter(x => x !== id);
  delete mediaPrefs.favoriteChannelNames[id];
  markDirty(true);
  renderFavorites();
}

function sortFavoritesAlpha() {
  const ordered = getOrderedFavoriteIds();
  ordered.sort((a, b) => (mediaPrefs.favoriteChannelNames[a] || a).localeCompare(mediaPrefs.favoriteChannelNames[b] || b));
  favoriteChannelOrder = ordered;
  markDirty(true);
  renderFavorites();
  showToast("Sorted favorites A → Z!");
}

// ---------------- Tab 3: Categories & EPG ----------------
function formatOffset(mins) {
  if (!mins) return "0h (Default)";
  const sign = mins > 0 ? "+" : "-";
  const abs = Math.abs(mins);
  const h = Math.floor(abs / 60), m = abs % 60;
  if (m === 0) return `${sign}${h}h`;
  if (h === 0) return `${sign}${m}m`;
  return `${sign}${h}h ${m}m`;
}

function toggleGroupVariants() {
  mediaPrefs.groupChannelVariantsEnabled = !mediaPrefs.groupChannelVariantsEnabled;
  markDirty(true);
  renderEpgAndCategories();
}

function adjustEpgOffset(delta, reset = false) {
  const next = reset ? 0 : Math.max(-720, Math.min(720, (mediaPrefs.epgTimeOffsetMinutes || 0) + delta));
  mediaPrefs.epgTimeOffsetMinutes = next;
  markDirty(true);
  renderEpgAndCategories();
}

function renderEpgAndCategories() {
  const btnVar = document.getElementById("btnToggleVariants");
  btnVar.textContent = mediaPrefs.groupChannelVariantsEnabled ? "ON" : "OFF";
  btnVar.className = "btn btn-sm " + (mediaPrefs.groupChannelVariantsEnabled ? "btn-green" : "");
  document.getElementById("epgOffsetLabel").textContent = formatOffset(mediaPrefs.epgTimeOffsetMinutes);

  // EPG Sources
  const builtins = [
    { id: PROVIDER_DEFAULT_EPG_ID, name: "Provider Default XMLTV", url: "Uses active playlist EPG", isBuiltIn: true },
    { id: BUILTIN_EPG_PW_US_ID, name: "Built-In EPG.pw (US)", url: "https://epg.pw/xmltv/epg_US.xml.gz", isBuiltIn: true }
  ];
  const allSources = [...builtins, ...mediaPrefs.customEpgSources];
  document.getElementById("epgSourcesList").innerHTML = allSources.map(s => {
    const active = mediaPrefs.selectedEpgSourceId === s.id;
    return `
      <div class="row-item ${active ? "active" : ""}">
        <div>
          <div class="row-title">${esc(s.name)} ${active ? `<span class="badge badge-green">ACTIVE</span>` : ""}</div>
          <div class="row-sub">${esc(s.url)}</div>
        </div>
        <div class="row-actions">
          ${!active ? `<button class="btn btn-sm" onclick="selectEpgSource('${esc(s.id)}')">Use Source</button>` : ""}
          ${!s.isBuiltIn ? `<button class="btn btn-danger btn-sm" onclick="removeCustomEpg('${esc(s.id)}')">🗑</button>` : ""}
        </div>
      </div>
    `;
  }).join("");

  // Category Order + Pinned
  const catBox = document.getElementById("categoryOrderList");
  if (!liveCategoryOrder.length) {
    catBox.innerHTML = `<div class="row-sub">No custom category order saved yet. Reorder or pin categories on your TV to see them here.</div>`;
  } else {
    catBox.innerHTML = liveCategoryOrder.map((cat, idx) => {
      const pinned = mediaPrefs.pinnedLiveCategories.includes(cat);
      return `
        <div class="row-item">
          <div class="row-title">${pinned ? "📌 " : ""}${esc(cat)}</div>
          <div class="row-actions">
            <button class="btn btn-sm ${pinned ? "btn-gold" : ""}" onclick="togglePinCategory('${esc(cat)}')">${pinned ? "Unpin" : "Pin"}</button>
            <button class="btn btn-sm" ${idx === 0 ? "disabled" : ""} onclick="moveCategory(${idx}, -1)">▲</button>
            <button class="btn btn-sm" ${idx === liveCategoryOrder.length - 1 ? "disabled" : ""} onclick="moveCategory(${idx}, 1)">▼</button>
          </div>
        </div>
      `;
    }).join("");
  }

  // Hidden Groups
  const hidBox = document.getElementById("hiddenGroupsList");
  if (!hiddenGroups.length) {
    hidBox.innerHTML = `<div class="row-sub">No hidden live categories.</div>`;
  } else {
    hidBox.innerHTML = hiddenGroups.map(g => `
      <div class="row-item">
        <div class="row-title">🙈 ${esc(g)}</div>
        <button class="btn btn-sm" onclick="unhideGroup('${esc(g)}')">Show in Guide</button>
      </div>
    `).join("");
  }
}

function selectEpgSource(id) {
  mediaPrefs.selectedEpgSourceId = id;
  markDirty(true);
  renderEpgAndCategories();
}

function addCustomEpg() {
  const name = document.getElementById("epgName").value.trim() || "Custom XMLTV";
  let url = document.getElementById("epgUrl").value.trim();
  if (!url) return showToast("Please enter an XMLTV URL.", true);
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  const id = "epg_" + Date.now();
  mediaPrefs.customEpgSources.push({ id, name, url, isBuiltIn: false });
  mediaPrefs.selectedEpgSourceId = id;
  document.getElementById("epgName").value = "";
  document.getElementById("epgUrl").value = "";
  markDirty(true);
  renderEpgAndCategories();
}

function removeCustomEpg(id) {
  mediaPrefs.customEpgSources = mediaPrefs.customEpgSources.filter(s => s.id !== id);
  if (mediaPrefs.selectedEpgSourceId === id) mediaPrefs.selectedEpgSourceId = PROVIDER_DEFAULT_EPG_ID;
  markDirty(true);
  renderEpgAndCategories();
}

function togglePinCategory(cat) {
  if (mediaPrefs.pinnedLiveCategories.includes(cat)) {
    mediaPrefs.pinnedLiveCategories = mediaPrefs.pinnedLiveCategories.filter(c => c !== cat);
  } else {
    mediaPrefs.pinnedLiveCategories.push(cat);
  }
  markDirty(true);
  renderEpgAndCategories();
}

function moveCategory(idx, delta) {
  const target = idx + delta;
  if (target < 0 || target >= liveCategoryOrder.length) return;
  const [item] = liveCategoryOrder.splice(idx, 1);
  liveCategoryOrder.splice(target, 0, item);
  markDirty(true);
  renderEpgAndCategories();
}

function unhideGroup(g) {
  hiddenGroups = hiddenGroups.filter(x => x !== g);
  markDirty(true);
  renderEpgAndCategories();
}

// ---------------- Tab 4: Profiles & Parental ----------------
function renderProfilesAndParental() {
  const pBox = document.getElementById("profilesList");
  pBox.innerHTML = mediaPrefs.profiles.map(p => {
    const isCurrent = p.id === mediaPrefs.activeProfileId;
    return `
      <div class="row-item ${isCurrent ? "active" : ""}">
        <div>
          <div class="row-title">
            ${esc(p.avatarEmoji || "📺")} ${esc(p.name)}
            ${isCurrent ? `<span class="badge badge-green">ACTIVE</span>` : ""}
            ${p.isKidsProfile ? `<span class="badge badge-gold">KIDS PIN</span>` : ""}
            ${p.isSimpleTvMode ? `<span class="badge badge-blue">SIMPLE TV</span>` : ""}
          </div>
        </div>
        <div class="row-actions">
          <button class="btn btn-sm" onclick="toggleProfileSimpleTv('${esc(p.id)}')">${p.isSimpleTvMode ? "Disable Simple TV" : "Enable Simple TV"}</button>
          ${p.id !== "default" ? `<button class="btn btn-danger btn-sm" onclick="deleteProfile('${esc(p.id)}')">🗑</button>` : ""}
        </div>
      </div>
    `;
  }).join("");

  document.getElementById("pinStatusText").textContent = mediaPrefs.parentalPinHash
    ? "4-digit PIN is configured (salted SHA-256)"
    : "No PIN configured yet — set a 4-digit PIN below";
  const btnPar = document.getElementById("btnToggleParental");
  btnPar.textContent = mediaPrefs.parentalControlsEnabled ? "ON" : "OFF";
  btnPar.className = "btn btn-sm " + (mediaPrefs.parentalControlsEnabled ? "btn-green" : "");
  const btnAd = document.getElementById("btnToggleAutoAdult");
  btnAd.textContent = mediaPrefs.parentalAutoLockAdult ? "ON" : "OFF";
  btnAd.className = "btn btn-sm " + (mediaPrefs.parentalAutoLockAdult ? "btn-green" : "");
}

function addPresetProfile(name, avatarEmoji, isKidsProfile, isSimpleTvMode) {
  mediaPrefs.profiles.push({
    id: "prof_" + Math.random().toString(36).slice(2, 10),
    name,
    avatarEmoji,
    isKidsProfile,
    isSimpleTvMode
  });
  markDirty(true);
  renderProfilesAndParental();
}

function addCustomProfile() {
  const name = document.getElementById("customProfName").value.trim();
  if (!name) return;
  addPresetProfile(name, "👤", false, false);
  document.getElementById("customProfName").value = "";
}

function toggleProfileSimpleTv(id) {
  mediaPrefs.profiles = mediaPrefs.profiles.map(p => p.id === id ? { ...p, isSimpleTvMode: !p.isSimpleTvMode } : p);
  markDirty(true);
  renderProfilesAndParental();
}

function deleteProfile(id) {
  if (id === "default") return;
  mediaPrefs.profiles = mediaPrefs.profiles.filter(p => p.id !== id);
  if (mediaPrefs.activeProfileId === id) mediaPrefs.activeProfileId = "default";
  markDirty(true);
  renderProfilesAndParental();
}

function toggleParentalEnabled() {
  if (!mediaPrefs.parentalControlsEnabled && !mediaPrefs.parentalPinHash) {
    return showToast("Set a 4-digit PIN first before enabling Parental Controls.", true);
  }
  mediaPrefs.parentalControlsEnabled = !mediaPrefs.parentalControlsEnabled;
  markDirty(true);
  renderProfilesAndParental();
}

function toggleAutoAdult() {
  mediaPrefs.parentalAutoLockAdult = !mediaPrefs.parentalAutoLockAdult;
  markDirty(true);
  renderProfilesAndParental();
}

async function setParentalPin() {
  const pin = document.getElementById("newPinInput").value.trim();
  if (!/^\d{4}$/.test(pin)) {
    return showToast("PIN must be exactly 4 digits (0-9).", true);
  }
  mediaPrefs.parentalPinHash = await sha256Hex(PIN_SALT + pin);
  mediaPrefs.parentalControlsEnabled = true;
  document.getElementById("newPinInput").value = "";
  markDirty(true);
  renderProfilesAndParental();
  showToast("4-digit PIN updated & Parental Controls enabled! Click Push to All TVs.");
}

// ---------------- Tab 5: Headless Family Setup ----------------
function genFamilyCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function renderFamilyPresets() {
  const el = document.getElementById("familyPresetsList");
  if (!el) return;
  const list = mediaPrefs.familySetupPresets || [];
  if (list.length === 0) {
    el.innerHTML = `<div class="hint">No Family Setup presets yet. Create one above and click Push to All TVs!</div>`;
    return;
  }
  el.innerHTML = list.map(p => `
    <div class="row-item">
      <div>
        <div class="row-title">🎁 ${esc(p.name)} <span class="badge badge-green">${esc(p.code)}</span> <span class="badge badge-blue">${p.simpleTvMode ? "Simple TV" : "Full Hub"}</span></div>
        <div class="row-sub">Idle: ${p.idleReturnMinutes || 0}m • Channels: ${esc((p.favoriteChannelNames || []).join(", ") || "All existing favorites")}</div>
      </div>
      <div class="row-actions">
        <button class="btn btn-danger btn-sm" onclick="deleteFamilyPreset('${esc(p.code)}')">Delete</button>
      </div>
    </div>
  `).join("");
}

function saveFamilyPreset() {
  const name = (document.getElementById("famName").value || "").trim() || "Family TV";
  const rawCode = (document.getElementById("famCode").value || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const code = rawCode || genFamilyCode();
  const simpleTvMode = document.getElementById("famSimple").value === "true";
  const idleReturnMinutes = parseInt(document.getElementById("famIdle").value, 10) || 0;
  const favs = (document.getElementById("famFavs").value || "").split(",").map(s => s.trim()).filter(Boolean);
  const preset = {
    code,
    name,
    roomName: name,
    simpleTvMode,
    idleReturnMinutes,
    useHlsForLive: false,
    favoriteChannelNames: favs,
    providerType: "",
    serverUrl: "",
    username: "",
    password: "",
    m3uUrl: "",
    macAddress: "",
    createdAtMs: Date.now()
  };
  mediaPrefs.familySetupPresets = (mediaPrefs.familySetupPresets || []).filter(x => (x.code || "").toUpperCase() !== code);
  mediaPrefs.familySetupPresets.push(preset);
  document.getElementById("famName").value = "";
  document.getElementById("famCode").value = "";
  document.getElementById("famFavs").value = "";
  markDirty(true);
  renderFamilyPresets();
  showToast("🎁 Saved Family Preset (" + code + ")! Click Push to All TVs.");
}

function deleteFamilyPreset(code) {
  mediaPrefs.familySetupPresets = (mediaPrefs.familySetupPresets || []).filter(x => x.code !== code);
  markDirty(true);
  renderFamilyPresets();
}

// ---------------- Tab 6: Sync Overview ----------------
function renderSyncTab() {
  const lastSync = mediaPrefs.updatedAtMs
    ? new Date(mediaPrefs.updatedAtMs).toLocaleString()
    : "Not synced yet";
  const stats = [
    ["Saved Playlists", mediaPrefs.savedPlaylists.length],
    ["Favorite Channels", favoriteChannels.length],
    ["Household Profiles", mediaPrefs.profiles.length],
    ["Family Setup Presets", (mediaPrefs.familySetupPresets || []).length],
    ["Movies in My List", mediaPrefs.movieWatchLaterIds.length],
    ["Shows in My List", mediaPrefs.seriesWatchLaterIds.length],
    ["Watched Movies", mediaPrefs.watchedMovieIds.length],
    ["Rated Titles", Object.keys(mediaPrefs.userMediaRatings || {}).filter(k => !k.startsWith("m:") && !k.startsWith("s:")).length],
    ["Continue Watching", Object.keys(mediaPrefs.movieProgress).length + Object.keys(mediaPrefs.seriesProgress).length],
    ["Last Cloud Update", lastSync]
  ];
  document.getElementById("syncStatsGrid").innerHTML = stats.map(([lbl, val]) => `
    <div class="stat">
      <div class="stat-val" style="${typeof val === "string" ? "font-size:14px;color:var(--green)" : ""}">${esc(val)}</div>
      <div class="stat-lbl">${esc(lbl)}</div>
    </div>
  `).join("");
}

init();
