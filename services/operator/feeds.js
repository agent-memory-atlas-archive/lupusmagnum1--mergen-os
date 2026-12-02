// Mergen OS - Cerezsiz / anahtarsiz genel akis okuyucu (feed_read): HackerNews, Reddit, YouTube RSS, GitHub ve genel RSS/Atom.
// Tum ciktilar dis iceriktir: guard.UNTRUSTED listesinde yer alir ve prompt-injection kalkanindan gecer.
'use strict';
const net = require('net');

function isPrivateHost(host) {
  const h = String(host || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (net.isIP(h)) return /^(127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1|fc|fd|fe80)/.test(h);
  return false;
}

function cleanText(s, max = 240) {
  return String(s == null ? '' : s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
    .replace(/\s+/g, ' ').trim().slice(0, max);
}

// Saf XML (RSS 2.0 <item> ve Atom/YouTube <entry>) ayristirici
function parseXmlFeed(xml, limit = 8) {
  const lim = Math.max(1, Math.min(15, Number(limit) || 8));
  const raw = String(xml || '');
  const blocks = raw.match(/<(?:item|entry)\b[\s\S]*?<\/(?:item|entry)>/gi) || [];
  const items = [];
  for (const b of blocks) {
    if (items.length >= lim) break;
    const tag = name => { const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, 'i').exec(b); return m ? m[1] : ''; };
    const title = cleanText(tag('title'), 200);
    let url = cleanText(tag('link'), 400);
    if (!url) { const m = /<link\b[^>]*\bhref=["']([^"']+)["']/i.exec(b); if (m) url = cleanText(m[1], 400); }
    const date = cleanText(tag('pubDate') || tag('published') || tag('updated'), 40) || null;
    const summary = cleanText(tag('description') || tag('summary') || tag('media:description'), 280) || null;
    if (title || url) items.push({ title: title || '(basliksiz)', url: /^https?:\/\//i.test(url) ? url : null, date, ...(summary ? { summary } : {}) });
  }
  return items;
}

async function fetchJson(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'MergenOS/1.0 (+local-assistant)', Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('FEED_HTTP_' + r.status);
  return r.json();
}

async function fetchText(url) {
  const r = await fetch(url, { headers: { 'User-Agent': 'MergenOS/1.0 (+local-assistant)', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' }, signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw new Error('FEED_HTTP_' + r.status);
  return (await r.text()).slice(0, 250000);
}

async function readFeed({ source, target = '', limit = 8 } = {}) {
  const src = String(source || '').toLowerCase().trim();
  const tgt = String(target || '').trim();
  const lim = Math.max(1, Math.min(15, Number(limit) || 8));
  if (src === 'hackernews') {
    const u = tgt
      ? `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(tgt.slice(0, 80))}&tags=story&hitsPerPage=${lim}`
      : `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=${lim}`;
    const j = await fetchJson(u);
    const items = (Array.isArray(j && j.hits) ? j.hits : []).slice(0, lim).map(h => ({
      title: cleanText(h.title || h.story_title, 200),
      url: h.url || (h.objectID ? `https://news.ycombinator.com/item?id=${encodeURIComponent(String(h.objectID))}` : null),
      points: typeof h.points === 'number' ? h.points : 0,
      comments: typeof h.num_comments === 'number' ? h.num_comments : 0,
      author: cleanText(h.author, 40) || null,
    }));
    return { source: 'hackernews', target: tgt || 'front_page', count: items.length, items };
  }
  if (src === 'reddit') {
    const sub = tgt.replace(/^\/?r\//i, '').trim();
    if (!/^[A-Za-z0-9_]{2,40}$/.test(sub)) throw new Error('FEED_INVALID_TARGET: gecerli bir subreddit adi girin (orn. LocalLLaMA).');
    const j = await fetchJson(`https://www.reddit.com/r/${sub}/hot.json?limit=${lim}`);
    const children = (j && j.data && Array.isArray(j.data.children)) ? j.data.children : [];
    const items = children.map(c => (c && c.data) || {}).filter(d => !d.stickied && d.title).slice(0, lim).map(d => ({
      title: cleanText(d.title, 200),
      url: d.url && /^https?:\/\//i.test(d.url) ? String(d.url).slice(0, 400) : `https://www.reddit.com${String(d.permalink || '').slice(0, 200)}`,
      score: typeof d.ups === 'number' ? d.ups : 0,
      comments: typeof d.num_comments === 'number' ? d.num_comments : 0,
      author: cleanText(d.author, 40) || null,
    }));
    return { source: 'reddit', target: 'r/' + sub, count: items.length, items };
  }
  if (src === 'youtube') {
    if (!/^UC[A-Za-z0-9_-]{16,40}$/.test(tgt)) throw new Error('FEED_INVALID_TARGET: YouTube channel_id UC ile baslamalidir.');
    const xml = await fetchText(`https://www.youtube.com/feeds/videos.xml?channel_id=${encodeURIComponent(tgt)}`);
    const items = parseXmlFeed(xml, lim);
    return { source: 'youtube', target: tgt, count: items.length, items };
  }
  if (src === 'github') {
    const lang = tgt && /^[A-Za-z0-9+#._-]{1,30}$/.test(tgt) ? `language:${tgt} ` : '';
    const since = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
    const j = await fetchJson(`https://api.github.com/search/repositories?q=${encodeURIComponent(lang + 'created:>=' + since)}&sort=stars&order=desc&per_page=${lim}`);
    const items = (Array.isArray(j && j.items) ? j.items : []).slice(0, lim).map(r => ({
      title: cleanText(r.full_name, 120),
      url: r.html_url ? String(r.html_url).slice(0, 300) : null,
      stars: typeof r.stargazers_count === 'number' ? r.stargazers_count : 0,
      language: cleanText(r.language, 30) || null,
      summary: cleanText(r.description, 240) || null,
    }));
    return { source: 'github', target: tgt || 'all', count: items.length, items };
  }
  if (src === 'rss') {
    let u; try { u = new URL(tgt); } catch (e) { throw new Error('FEED_INVALID_URL: gecerli bir https RSS/Atom adresi girin.'); }
    if (u.protocol !== 'https:' || isPrivateHost(u.hostname)) throw new Error('FEED_INVALID_URL: yalniz dis https adresleri okunur.');
    const xml = await fetchText(u.href);
    const items = parseXmlFeed(xml, lim);
    return { source: 'rss', target: u.href, count: items.length, items };
  }
  throw new Error('FEED_UNKNOWN_SOURCE: hackernews, reddit, youtube, github veya rss secin.');
}

const TOOL = {
  name: 'feed_read',
  risk: 'read',
  description: 'Cerez veya API anahtari gerektirmeden genel akislari okur: HackerNews (on sayfa/arama), Reddit (subreddit), YouTube (UC... kanal RSS), GitHub (haftanin yildizlanan repolari) ve genel https RSS/Atom.',
  parameters: {
    type: 'object',
    required: ['source'],
    properties: {
      source: { type: 'string', enum: ['hackernews', 'reddit', 'youtube', 'github', 'rss'], description: 'Akis kaynagi' },
      target: { type: 'string', description: 'Subreddit (LocalLLaMA), YouTube kanal kimligi (UC...), GitHub dili (python) veya https RSS adresi' },
      limit: { type: 'integer', description: 'En fazla kayit sayisi (1-15, varsayilan 8)' },
    },
  },
  run: a => readFeed(a || {}),
};

function extractVideoId(input) {
  const s = String(input || '').trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return s;
  const m = /(?:youtube\.com\/(?:watch\?.*?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(s);
  return m ? m[1] : null;
}

function fmtSec(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function parseTimedText(xml, maxChars = 12000) {
  const raw = String(xml || '');
  const lines = [];
  let chars = 0;
  const re = /<(?:text|p)\b([^>]*)>([\s\S]*?)<\/(?:text|p)>/gi;
  let m;
  while ((m = re.exec(raw))) {
    const attrs = m[1] || '';
    const startM = /\bstart=["']([0-9.]+)["']/i.exec(attrs);
    const tM = /\bt=["']([0-9]+)["']/i.exec(attrs);
    const sec = startM ? parseFloat(startM[1]) : (tM ? parseInt(tM[1], 10) / 1000 : 0);
    const txt = cleanText(m[2], 300);
    if (!txt) continue;
    const line = `[${fmtSec(sec)}] ${txt}`;
    if (chars + line.length > maxChars) break;
    lines.push(line);
    chars += line.length + 1;
  }
  return lines.join('\n');
}

async function youtubeTranscript({ video = '', lang = 'tr', maxChars = 10000 } = {}, { fetchImpl = fetch } = {}) {
  const videoId = extractVideoId(video);
  if (!videoId) throw new Error('YT_INVALID_VIDEO_ID: gecerli bir YouTube video adresi veya 11 haneli kimlik girin.');
  const pref = String(lang || 'tr').toLowerCase().slice(0, 5);
  const res = await fetchImpl(`https://www.youtube.com/watch?v=${videoId}&hl=${encodeURIComponent(pref)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Accept-Language': `${pref},en-US;q=0.8,en;q=0.6`, Cookie: 'CONSENT=YES+1' },
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok) throw new Error('YT_HTTP_' + res.status);
  const html = (await res.text()).slice(0, 900000);
  const titleM = /"videoDetails":\s*\{[\s\S]{0,600}?"title":\s*"((?:[^"\\]|\\.)*)"/.exec(html) || /<title>([^<]+)<\/title>/i.exec(html);
  const authorM = /"videoDetails":\s*\{[\s\S]{0,1200}?"author":\s*"((?:[^"\\]|\\.)*)"/.exec(html);
  const descM = /"shortDescription":\s*"((?:[^"\\]|\\.)*)"/.exec(html);
  const unesc = s => { try { return JSON.parse(`"${s}"`); } catch (e) { return cleanText(s, 400); } };
  const title = titleM ? cleanText(unesc(titleM[1]).replace(/\s*-\s*YouTube$/i, ''), 200) : videoId;
  const author = authorM ? cleanText(unesc(authorM[1]), 100) : null;
  const description = descM ? cleanText(unesc(descM[1]), 1200) : null;
  const capM = /"captionTracks":\s*(\[[\s\S]*?\])/.exec(html);
  let tracks = [];
  if (capM) { try { tracks = JSON.parse(capM[1]); } catch (e) { tracks = []; } }
  if (!Array.isArray(tracks) || !tracks.length) {
    return { videoId, url: `https://www.youtube.com/watch?v=${videoId}`, title, author, hasCaptions: false, description, transcript: '' };
  }
  const pick = tracks.find(t => String(t.languageCode || '').toLowerCase() === pref)
    || tracks.find(t => String(t.languageCode || '').toLowerCase().startsWith(pref.slice(0, 2)))
    || tracks.find(t => /^en/i.test(String(t.languageCode || '')))
    || tracks[0];
  let capUrl = String((pick && pick.baseUrl) || '');
  let u; try { u = new URL(capUrl); } catch (e) { u = null; }
  if (!u || u.protocol !== 'https:' || isPrivateHost(u.hostname)) {
    return { videoId, url: `https://www.youtube.com/watch?v=${videoId}`, title, author, hasCaptions: false, description, transcript: '' };
  }
  const capRes = await fetchImpl(u.href, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' }, signal: AbortSignal.timeout(12000) });
  const xml = capRes.ok ? (await capRes.text()).slice(0, 500000) : '';
  const transcript = parseTimedText(xml, Math.max(1000, Math.min(20000, Number(maxChars) || 10000)));
  return {
    videoId,
    url: `https://www.youtube.com/watch?v=${videoId}`,
    title,
    author,
    language: pick.languageCode || pref,
    hasCaptions: transcript.length > 0,
    description,
    transcript,
  };
}

const YOUTUBE_TRANSCRIPT_TOOL = {
  name: 'youtube_transcript',
  risk: 'read',
  description: 'Cerez veya API anahtari gerektirmeden bir YouTube videosunun basligini, aciklamasini ve zaman damgali altyazi/transkript metnini cikarir (arastirma ve video fikir/ozet cikarma icin).',
  parameters: {
    type: 'object',
    required: ['video'],
    properties: {
      video: { type: 'string', description: 'YouTube video URL adresi (watch?v=..., youtu.be/..., shorts/...) veya 11 haneli video kimligi' },
      lang: { type: 'string', description: 'Tercih edilen altyazi dili (varsayilan tr, bulunamazsa en veya mevcut ilk dil)' },
    },
  },
  run: a => youtubeTranscript(a || {}),
};

module.exports = { TOOL, YOUTUBE_TRANSCRIPT_TOOL, readFeed, youtubeTranscript, extractVideoId, parseTimedText, parseXmlFeed, isPrivateHost, cleanText };
