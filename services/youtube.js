// Mergen OS - YouTube yayincisi (resmi YouTube Data API v3).
// OAuth: Masaustu istemcisi + yerel geri donus adresi (127.0.0.1). Refresh token sifreli kasada tutulur.
const crypto = require('crypto');
const vault = require('./core/vault');
const { audit } = require('./core/db');

const SCOPES = 'https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/youtube.force-ssl';
// Kanal yuvalari: her marka kanali icin ayri refresh token (Google izin ekraninda marka kanali secilir).
const SLOTS = { ai: 'Mergen AI', crypto: 'Mergen Markets', mergen: 'Mergen OS', explains: 'Mergen Explains' };
const tokKey = slot => slot && SLOTS[slot] ? 'YOUTUBE_REFRESH_TOKEN_' + slot.toUpperCase() : 'YOUTUBE_REFRESH_TOKEN';
const refreshFor = slot => process.env[tokKey(slot)] || (slot ? '' : process.env.YOUTUBE_REFRESH_TOKEN);

class YouTube {
  constructor({ eventBus, port = 3000 }) {
    this.eventBus = eventBus; this.port = port;
    this.state = null; this.slot = null; this.tok = {};
  }

  redirect() { return `http://127.0.0.1:${this.port}/oauth/youtube/callback`; }
  configured() { return !!(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET); }
  connected(slot) { return slot ? !!refreshFor(slot) : Object.keys(SLOTS).some(k => !!refreshFor(k)) || !!process.env.YOUTUBE_REFRESH_TOKEN; }
  slots() { return Object.entries(SLOTS).map(([k, name]) => ({ slot: k, name, connected: !!refreshFor(k) })); }

  authUrl(slot, purpose) {
    let enabled = []; try { enabled = require('./activation-tools').enabledPurposes(); } catch (e) {}
    const scope = require('./youtube-contract').scopesFor(purpose, { enabled });   // varsayilan amac: private_upload_only -> yalniz youtube.upload
    this.slot = slot && SLOTS[slot] ? slot : null;
    if (!this.configured()) throw new Error('YouTube OAuth istemcisi yok. Once "YouTube icin OAuth istemcisi olustur" de.');
    this.state = crypto.randomBytes(16).toString('hex');
    const q = new URLSearchParams({
      client_id: process.env.YOUTUBE_CLIENT_ID,
      redirect_uri: this.redirect(),
      response_type: 'code',
      scope,
      access_type: 'offline',
      // Artimli izin: kanal basina tek refresh token saklandigi icin yeni amac (orn. analytics_readonly) eski izni (yukleme) silmesin.
      // Yalniz kullanicinin daha once kendisinin verdigi kapsamlar tasinir; yeni kapsam yine Google izin ekraninda acikca sorulur.
      include_granted_scopes: 'true',
      prompt: 'consent select_account',
      state: this.state,
    });
    return 'https://accounts.google.com/o/oauth2/v2/auth?' + q.toString();
  }

  async callback(params) {
    if (!this.state || params.get('state') !== this.state) throw new Error('Gecersiz oturum durumu');
    this.state = null;
    if (params.get('error')) throw new Error('Izin verilmedi: ' + params.get('error'));
    const body = new URLSearchParams({
      code: params.get('code'),
      client_id: process.env.YOUTUBE_CLIENT_ID,
      client_secret: process.env.YOUTUBE_CLIENT_SECRET,
      redirect_uri: this.redirect(),
      grant_type: 'authorization_code',
    });
    const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body });
    const j = await r.json();
    if (!j.refresh_token) throw new Error('Refresh token alinamadi: ' + (j.error_description || j.error || 'bilinmiyor'));
    const slot = this.slot; this.slot = null;
    await vault.save(tokKey(slot), j.refresh_token); process.env[tokKey(slot)] = j.refresh_token;
    this.tok[slot || '_'] = { a: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
    const ch = await this.channel(slot).catch(() => null);
    audit('user', 'youtube:connect', ch ? ch.title : '');
    this.eventBus.emit('system:log', { message: `[YOUTUBE] Kanal baglandi: ${ch ? ch.title : '?'}` });
    return ch;
  }

  async token(slot) {
    const c = this.tok[slot || '_']; if (c && Date.now() < c.exp) return c.a;
    const rt = refreshFor(slot) || (!slot ? '' : '');
    if (!rt) throw new Error(`YouTube kanali bagli degil${slot ? ' (' + SLOTS[slot] + ')' : ''}. HUD'de "${slot ? SLOTS[slot] + ' kanalini bagla' : 'YouTube kanalimi bagla'}" de.`);
    const body = new URLSearchParams({
      client_id: process.env.YOUTUBE_CLIENT_ID,
      client_secret: process.env.YOUTUBE_CLIENT_SECRET,
      refresh_token: rt,
      grant_type: 'refresh_token',
    });
    const j = await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body })).json();
    if (!j.access_token) throw new Error('YouTube erisim anahtari yenilenemedi: ' + (j.error_description || j.error));
    this.tok[slot || '_'] = { a: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
    return j.access_token;
  }

  async channel(slot) {
    const t = await this.token(slot);
    const j = await (await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true', { headers: { Authorization: 'Bearer ' + t } })).json();
    const c = j.items && j.items[0];
    if (!c) throw new Error('Bu Google hesabinda YouTube kanali yok');
    return { id: c.id, title: c.snippet.title, subscribers: Number(c.statistics.subscriberCount || 0), views: Number(c.statistics.viewCount || 0), videos: Number(c.statistics.videoCount || 0) };
  }

  // privacy: 'private' | 'unlisted' | 'public'
  async upload({ buffer, title, description, tags = [], privacy = 'private', slot, lang = 'en', long = false }) {
    const t = await this.token(slot);
    const meta = {
      snippet: { title: String(title).slice(0, 100), description: String(description || '').slice(0, 4900), tags: tags.slice(0, 15), categoryId: '28', defaultLanguage: lang, defaultAudioLanguage: lang },
      status: { privacyStatus: privacy, selfDeclaredMadeForKids: false, containsSyntheticMedia: true },
    };
    const init = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(buffer.length) },
      body: JSON.stringify(meta),
    });
    if (!init.ok) throw new Error('Yukleme baslatilamadi: ' + (await init.text()).slice(0, 300));
    const loc = init.headers.get('location');
    const up = await fetch(loc, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(buffer.length) }, body: buffer });
    const j = await up.json();
    if (!j.id) throw new Error('Yukleme basarisiz: ' + JSON.stringify(j).slice(0, 300));
    audit('mergen', 'youtube:upload', `${j.id} ${title}`);
    return { id: j.id, url: long ? `https://youtu.be/${j.id}` : `https://youtube.com/shorts/${j.id}`, privacy };
  }

  async setThumbnail(videoId, file, slot) {
    const t = await this.token(slot); const buf = require('fs').readFileSync(file);
    const r = await fetch('https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=' + videoId, { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'image/jpeg' }, body: buf });
    if (!r.ok) throw new Error((await r.text()).slice(0, 200)); return true;
  }
  // lang: BCP-47 kodu (varsayilan 'en'); name: parca adi (verilmezse dilin yerel adi, bilinmiyorsa kodun kendisi). Geriye uyumlu: eski cagri degismez.
  async uploadCaptions(videoId, file, slot, lang = 'en', name = null) {
    lang = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(String(lang || '')) ? String(lang) : 'en';
    const tname = String(name || require('./video/caption-translate').LANGS[lang] || lang).slice(0, 150);
    const t = await this.token(slot); const b = 'mergen' + Date.now(); const meta = JSON.stringify({ snippet: { videoId, language: lang, name: tname } });
    const body = Buffer.concat([Buffer.from(`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: application/octet-stream\r\n\r\n`), require('fs').readFileSync(file), Buffer.from(`\r\n--${b}--`)]);
    const r = await fetch('https://www.googleapis.com/upload/youtube/v3/captions?uploadType=multipart&part=snippet', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'multipart/related; boundary=' + b }, body });
    if (!r.ok) throw new Error((await r.text()).slice(0, 200)); return true;
  }
  async stats(ids, slot) {
    if (!ids.length) return [];
    const t = await this.token(slot);
    const j = await (await fetch('https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=' + ids.slice(0, 50).join(','), { headers: { Authorization: 'Bearer ' + t } })).json();
    return (j.items || []).map(v => ({ id: v.id, title: v.snippet.title, publishedAt: v.snippet.publishedAt || null, views: Number(v.statistics.viewCount || 0), likes: Number(v.statistics.likeCount || 0), comments: Number(v.statistics.commentCount || 0) }));
  }
  // ---- Izleyici tutma egrisi (V2): YouTube Analytics, salt-okunur (analytics_readonly amaci etkin ve kanal bu izinle bagliysa).
  // Doner: [[gecen sure orani 0-1, izleyici orani]]; izin yoksa YT_ANALYTICS_SCOPE hatasi (cagiran sessizce atlar).
  async retention(videoId, slot, { startDate = '2020-01-01', endDate = new Date().toISOString().slice(0, 10) } = {}) {
    const t = await this.token(slot);
    const q = new URLSearchParams({ ids: 'channel==MINE', startDate, endDate, metrics: 'audienceWatchRatio', dimensions: 'elapsedVideoTimeRatio', filters: 'video==' + String(videoId).replace(/[^\w-]/g, '') });
    const r = await fetch('https://youtubeanalytics.googleapis.com/v2/reports?' + q.toString(), { headers: { Authorization: 'Bearer ' + t } });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('YouTube Analytics izni yok'), { code: 'YT_ANALYTICS_SCOPE' });
    if (j.error) throw new Error(String(j.error.message || 'analytics').slice(0, 200));
    return (j.rows || []).map(x => [Number(x[0]), Number(x[1])]).filter(x => Number.isFinite(x[0]) && Number.isFinite(x[1]));
  }
  // ---- Yorumlar: yeni yorumlari getir, taslak yanit uret (gonderim onayla)
  async comments(slot, max = 30) {
    const t = await this.token(slot); const ch = await this.channel(slot);
    const j = await (await fetch(`https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&allThreadsRelatedToChannelId=${ch.id}&maxResults=${max}&order=time&textFormat=plainText`, { headers: { Authorization: 'Bearer ' + t } })).json();
    if (j.error) throw new Error(j.error.message);
    return (j.items || []).map(i => { const c = i.snippet.topLevelComment.snippet; return { threadId: i.id, commentId: i.snippet.topLevelComment.id, videoId: c.videoId, author: c.authorDisplayName, text: c.textDisplay, likes: c.likeCount, replies: i.snippet.totalReplyCount, ts: c.publishedAt }; });
  }
  async reply(slot, parentId, text) {
    const t = await this.token(slot);
    const r = await fetch('https://www.googleapis.com/youtube/v3/comments?part=snippet', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ snippet: { parentId, textOriginal: String(text).slice(0, 1000) } }) });
    const j = await r.json(); if (!j.id) throw new Error('Yanit gonderilemedi: ' + JSON.stringify(j).slice(0, 200));
    audit('mergen', 'youtube:reply', parentId); return { id: j.id };
  }
}
YouTube.SLOTS = SLOTS;
module.exports = YouTube;
