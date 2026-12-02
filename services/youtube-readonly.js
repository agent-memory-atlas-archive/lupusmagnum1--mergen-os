// Mergen OS - YouTube SALT-OKUNUR adaptorleri: analitik raporu ve yorum listesi. Yalniz GET; yazma, yanit, silme YOK.
// Fail-closed: ilgili amac (analytics_readonly / comments_readonly) ayri onayla etkinlestirilmemisse veya erisim anahtari yoksa ag cagrisi YAPILMAZ.
// Erisim anahtari mevcut YouTube servisinden (yenileme + sure kontrolu orada) alinir; bu modul anahtari saklamaz, loglamaz, dondurmez.
// Bu modul hicbir araca veya zamanlayiciya bagli degildir: cagrilmadikca calismaz.
'use strict';
const HOSTS = Object.freeze({ analytics: 'https://youtubeanalytics.googleapis.com/v2/reports', comments: 'https://www.googleapis.com/youtube/v3/commentThreads' });
const RANGES = Object.freeze([7, 30, 90]);
const METRICS = Object.freeze(['views', 'estimatedMinutesWatched', 'subscribersGained', 'estimatedRevenue']);
const DIMENSIONS = Object.freeze(['day', 'video']);
const LIMITS = Object.freeze({ maxRetries: 2, baseDelayMs: 1000, timeoutMs: 15000, perMinute: 30, maxResults: 100, defaultResults: 20 });
const fail = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });
const day = d => d.toISOString().slice(0, 10);

function createClient({ fetchImpl = (...a) => fetch(...a), getToken, enabledPurposes = () => [], sleep = ms => new Promise(r => setTimeout(r, ms)), now = () => Date.now(), limits = {} } = {}) {
  const L = { ...LIMITS, ...limits }; const calls = [];
  async function get(purpose, base, params) {
    if (!enabledPurposes().includes(purpose)) throw fail('YT_PURPOSE_NOT_ENABLED', { purpose });
    let token = null; try { token = typeof getToken === 'function' ? await getToken() : null; } catch (e) { token = null; }
    if (!token || typeof token !== 'string') throw fail('YOUTUBE_NOT_CONNECTED');
    const url = base + '?' + new URLSearchParams(params).toString();   // anahtar URL'ye KONMAZ; yalniz Authorization basliginda
    for (let attempt = 0; ; attempt++) {
      const t = now(); while (calls.length && t - calls[0] > 60000) calls.shift(); if (calls.length >= L.perMinute) throw fail('YT_LOCAL_RATE_LIMIT');
      calls.push(t); let r;
      try { r = await fetchImpl(url, { method: 'GET', headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' }, signal: AbortSignal.timeout(L.timeoutMs) }); } catch (e) { throw fail('YT_TRANSPORT_FAILED'); }
      if (r.ok) { try { return await r.json(); } catch (e) { throw fail('YT_INVALID_RESPONSE'); } }
      if (r.status === 401) throw fail('YT_SCOPE_MISSING_OR_TOKEN_INVALID', { status: 401 });
      if (r.status === 403) throw fail('YT_API_NOT_ENABLED_OR_FORBIDDEN', { status: 403 });
      if (r.status === 429) throw fail('YT_QUOTA_EXCEEDED', { status: 429 });
      if (r.status >= 500 && attempt < L.maxRetries) { await sleep(L.baseDelayMs * 2 ** attempt); continue; }
      throw fail(r.status >= 500 ? 'YT_SERVER_ERROR' : 'YT_REQUEST_REJECTED', { status: r.status });
    }
  }
  // Analitik: son 7/30/90 gun; boyut 'day' veya 'video'. Yalniz sayilar doner.
  async function analytics({ range = 7, dimension = 'day', today = new Date() } = {}) {
    if (!RANGES.includes(range)) throw fail('YT_RANGE_INVALID'); if (!DIMENSIONS.includes(dimension)) throw fail('YT_DIMENSION_INVALID');
    const end = new Date(today), start = new Date(today); start.setUTCDate(start.getUTCDate() - range);
    const j = await get('analytics_readonly', HOSTS.analytics, { ids: 'channel==MINE', startDate: day(start), endDate: day(end), metrics: METRICS.join(','), dimensions: dimension, ...(dimension === 'video' ? { sort: '-views', maxResults: '25' } : { sort: 'day' }) });
    const heads = (j.columnHeaders || []).map(h => h.name); const rows = (j.rows || []).map(r => Object.fromEntries(heads.map((h, i) => [h, r[i]])));
    return { range, dimension, startDate: day(start), endDate: day(end), rows, readOnly: true };
  }
  // Yorumlar: bir videonun ust duzey yorumlari, sayfali. Yalniz okuma.
  async function comments({ videoId, pageToken = null, maxResults = L.defaultResults } = {}) {
    if (!/^[\w-]{6,20}$/.test(String(videoId || ''))) throw fail('YT_VIDEO_ID_INVALID');
    const n = Math.max(1, Math.min(L.maxResults, Number(maxResults) || L.defaultResults));
    const j = await get('comments_readonly', HOSTS.comments, { part: 'snippet', videoId, maxResults: String(n), order: 'time', textFormat: 'plainText', ...(pageToken ? { pageToken: String(pageToken).slice(0, 200) } : {}) });
    const items = (j.items || []).map(it => { const s = ((it.snippet || {}).topLevelComment || {}).snippet || {}; return { id: it.id, videoId, textDisplay: String(s.textDisplay || '').slice(0, 2000), authorDisplayName: String(s.authorDisplayName || '').slice(0, 120), publishedAt: s.publishedAt || null, likeCount: Number(s.likeCount) || 0 }; });
    return { videoId, items, nextPageToken: j.nextPageToken || null, untrusted: true, readOnly: true };   // yorum metni DIS icerik: karantina/injection kurallari gecerli
  }
  return { analytics, comments };
}
// Uretim baglamasi: mevcut YouTube servisi + onayla etkinlestirilmis amaclar. Cagrilmadikca hicbir sey yapmaz.
function forServices(services, slot = 'mergen') {
  return createClient({ getToken: () => (services && services.youtube && services.youtube.connected(slot) ? services.youtube.token(slot) : null), enabledPurposes: () => require('./activation-tools').enabledPurposes() });
}
module.exports = { createClient, forServices, HOSTS, RANGES, METRICS, DIMENSIONS, LIMITS };
