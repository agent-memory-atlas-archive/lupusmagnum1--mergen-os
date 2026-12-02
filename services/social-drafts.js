// Mergen OS - Sosyal medya taslak ve analitik (F5): Meta/Instagram, TikTok, X, YouTube.
// Yalnizca: analiz (yerel DB'deki salt-okunur senkron verisi), icerik takvimi (PLAN), caption/hashtag/thumbnail brief TASLAGI.
// Otomatik post, DM, yorum, yukleme veya yayin YOK. Mevcut yayin araclari (youtube_publish, instagram_*) onayli kalir.
// Platform API'si cagrilmaz; taslak uretimi Gemini politikasina tabidir.
const { db, audit } = require('./core/db');
const MS = require('./core/module-status');

db.exec(`CREATE TABLE IF NOT EXISTS social_drafts (id INTEGER PRIMARY KEY, platform TEXT, content_id INTEGER, topic TEXT, caption TEXT, hashtags TEXT, thumb_brief TEXT, scheduled_for TEXT, status TEXT DEFAULT 'draft', created TEXT DEFAULT (datetime('now','localtime')), updated TEXT DEFAULT (datetime('now','localtime')))`);

// Platform kurallari (taslak dogrulamasi icin)
const PLATFORMS = {
  youtube: { label: 'YouTube', captionMax: 5000, titleMax: 100, hashtagsMax: 15, keys: ['YOUTUBE_CLIENT_ID', 'YOUTUBE_CLIENT_SECRET'],
    steps: 'Google Cloud > OAuth istemcisi (Desktop) > Kurulum sayfasinda kaydedin > YouTube kanalini baglayin (onay ister). Analitik salt-okunur senkronla gelir.' },
  instagram: { label: 'Meta / Instagram', captionMax: 2200, hashtagsMax: 30, keys: ['META_PAGE_TOKEN', 'INSTAGRAM_USER_ID'],
    steps: 'Meta for Developers uygulamasi + Instagram profesyonel hesap + sayfa token\'i gerekir. Mergen yalnizca taslak hazirlar; yanit/DM onaylidir.' },
  tiktok: { label: 'TikTok', captionMax: 2200, hashtagsMax: 8, keys: ['TIKTOK_CLIENT_KEY', 'TIKTOK_CLIENT_SECRET'],
    steps: 'TikTok for Developers uygulamasi (Content Posting API inceleme sureci) gerekir. Bu surumde TikTok baglantisi YOK; yalnizca taslak.' },
  x: { label: 'X (Twitter)', captionMax: 280, hashtagsMax: 3, keys: ['X_CLIENT_ID', 'X_CLIENT_SECRET'],
    steps: 'X Developer Portal uygulamasi (ucretli API katmani gerekebilir). Bu surumde X baglantisi YOK; yalnizca taslak.' },
  linkedin: { label: 'LinkedIn', captionMax: 3000, hashtagsMax: 5, keys: [],
    steps: 'LinkedIn taslaklari yerel olarak kaydedilir; otomatik paylasim yoktur.' },
};
const NO_DATA = 'veri bagli degil';
const J = s => { try { return JSON.parse(s || 'null'); } catch (e) { return null; } };
const all = (sql, ...a) => { try { return db.prepare(sql).all(...a); } catch (e) { return []; } };

class SocialDrafts {
  constructor({ eventBus, llm, services = {} }) { this.eventBus = eventBus; this.llm = llm; this.services = services; }

  status(platform) {
    const P = PLATFORMS[platform]; const has = P.keys.every(k => !!process.env[k]);
    const lastSync = (all('SELECT MAX(day) d FROM social_snap WHERE platform=?', platform)[0] || {}).d || (platform === 'youtube' ? (all('SELECT MAX(ts) d FROM video_perf')[0] || {}).d : null) || null;
    const base = { lastSync, detail: 'Mergen bu platformda yalnizca analiz ve taslak uretir; otomatik paylasim yoktur.' };
    let st;
    if (platform === 'youtube') {
      const yt = this.services.youtube; const conn = !!(yt && yt.connected && yt.connected());
      st = conn ? MS.status(platform, P.label, 'approval-required', { ...base, detail: 'Analitik salt-okunur; yukleme/yayin/yorum yaniti her seferinde onayli.' })
        : MS.status(platform, P.label, 'unconfigured', { ...base, nextStep: P.steps });
    } else if (platform === 'instagram' && has) st = MS.status(platform, P.label, 'approval-required', { ...base, detail: 'Yorum yaniti ve DM yalnizca onayla; paylasim yok.' });
    else st = MS.status(platform, P.label, 'unconfigured', { ...base, nextStep: P.steps });
    return { ...st, perms: { read: platform === 'youtube' ? 'Kanal/video istatistikleri (salt-okunur)' : 'Bu surumde yok', draft: 'Caption, hashtag, thumbnail brief, takvim plani', approval: platform === 'youtube' ? 'Yukleme, yayin, yorum yaniti' : platform === 'instagram' ? 'Yorum yaniti, DM' : 'Yok (entegrasyon yok)' }, limits: { captionMax: P.captionMax, hashtagsMax: P.hashtagsMax } };
  }
  platforms() { return Object.keys(PLATFORMS).map(p => this.status(p)); }

  // Analiz: yalnizca yerel DB'deki senkron verisi, hesap/kaynak bazinda
  analytics() {
    const yt = this.services.youtube; let slots = []; try { slots = yt && yt.slots ? yt.slots() : []; } catch (e) {}
    const vids = all('SELECT channel, COUNT(*) n, SUM(views) v, SUM(likes) l, SUM(comments) c, MAX(ts) last FROM video_perf GROUP BY channel');
    const top = all('SELECT yt_id, channel, title, views, likes, comments FROM video_perf ORDER BY views DESC LIMIT 5');
    const snaps = all('SELECT platform, day, followers, views, engagement FROM social_snap ORDER BY day DESC LIMIT 60');
    return {
      youtube: vids.length ? { source: 'YouTube Data API (salt-okunur, video_perf)', accounts: vids.map(x => ({ channel: x.channel, slot: (slots.find(s => s.slot === x.channel) || {}).name || x.channel, videos: x.n, views: x.v, likes: x.l, comments: x.c, lastSync: x.last })), top } : { data: NO_DATA },
      snapshots: snaps.length ? { source: 'social_snap (gunluk ozet)', rows: snaps } : { data: NO_DATA },
      instagram: { data: NO_DATA }, tiktok: { data: NO_DATA }, x: { data: NO_DATA },
    };
  }

  // Taslak uretimi (LLM, Gemini politikasi). Platform sinirlari burada dogrulanir.
  async generate({ platform, topic = '', contentId = null, tone = '', lang = 'tr' }) {
    const P = PLATFORMS[platform]; if (!P) throw new Error('Platform: ' + Object.keys(PLATFORMS).join(', '));
    let ctx = String(topic || '').trim();
    if (contentId) { const c = all('SELECT id, title, description, tags FROM content WHERE id=?', Number(contentId))[0]; if (!c) throw new Error('Icerik bulunamadi: #' + contentId); ctx = `${c.title}. ${String(c.description || '').slice(0, 600)}`; }
    if (!ctx) throw new Error('Konu veya icerik gerekli.');
    const r = await this.llm.chat({ system: 'You write honest social media drafts. No fake claims, no invented numbers, no engagement bait. Output ONE JSON object only.',
      messages: [{ role: 'user', content: `Platform: ${P.label}. Language: ${lang === 'en' ? 'English' : 'Turkish'}. Tone: ${tone || 'clear, friendly'}.
Topic/content: ${ctx}
Limits: caption max ${P.captionMax} characters${platform === 'youtube' ? `, title max ${P.titleMax}` : ''}, at most ${P.hashtagsMax} hashtags.
Return {"title":"${platform === 'youtube' ? 'video title' : ''}","caption":"...","hashtags":["#..."],"thumbnail_brief":{"text":"max 5 words","visual":"...","style":"..."},"best_time_note":"general guidance, no guarantees"}` }] });
    let j = null; try { j = JSON.parse((String(r.text).match(/\{[\s\S]*\}/) || ['{}'])[0]); } catch (e) {}
    if (!j || !j.caption) throw new Error('Taslak uretilemedi (gecersiz yanit). Tekrar deneyin.');
    return this.saveDraft({ platform, contentId, topic: ctx.slice(0, 300), title: j.title, caption: j.caption, hashtags: j.hashtags, thumbBrief: j.thumbnail_brief, note: j.best_time_note });
  }
  saveDraft({ platform, contentId = null, topic = '', title = '', caption, hashtags = [], thumbBrief = null, note = '' }) {
    const P = PLATFORMS[platform]; if (!P) throw new Error('Bilinmeyen platform');
    const tags = [...new Set((Array.isArray(hashtags) ? hashtags : []).map(h => '#' + String(h).replace(/^#+/, '').replace(/\s+/g, '')).filter(h => h.length > 1))].slice(0, P.hashtagsMax);
    let cap = String(caption || '').trim(); const warnings = [];
    if (cap.length > P.captionMax) { cap = cap.slice(0, P.captionMax - 1) + '…'; warnings.push(`Metin ${P.captionMax} karaktere kisaltildi.`); }
    const brief = { ...(thumbBrief || {}), ...(title ? { title: String(title).slice(0, P.titleMax || 100) } : {}), ...(note ? { note: String(note).slice(0, 300) } : {}) };
    const id = Number(db.prepare('INSERT INTO social_drafts(platform,content_id,topic,caption,hashtags,thumb_brief) VALUES (?,?,?,?,?,?)').run(platform, contentId ? Number(contentId) : null, topic, cap, JSON.stringify(tags), JSON.stringify(brief)).lastInsertRowid);
    audit('mergen', 'social:draft', `#${id} ${platform}`);
    return { ...this.draft(id), warnings, note: 'Taslak kaydedildi. Mergen bu taslagi PAYLASMAZ; yayinlamak icin platformda kendiniz paylasin veya onayli yayin aracini kullanin.' };
  }
  draft(id) { const r = all('SELECT * FROM social_drafts WHERE id=?', Number(id))[0]; if (!r) throw new Error('Taslak yok: #' + id); return { ...r, hashtags: J(r.hashtags) || [], thumb_brief: J(r.thumb_brief) || {} }; }
  drafts({ platform, status } = {}) { const w = []; const a = []; if (platform) { w.push('platform=?'); a.push(platform); } if (status) { w.push('status=?'); a.push(status); } return all(`SELECT * FROM social_drafts ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY COALESCE(scheduled_for, created) DESC LIMIT 100`, ...a).map(r => ({ ...r, hashtags: J(r.hashtags) || [], thumb_brief: J(r.thumb_brief) || {} })); }

  // Takvim: yalnizca PLAN. Zamani gelince hicbir sey otomatik paylasilmaz.
  schedule(id, when) {
    const d = this.draft(id); if (when && isNaN(Date.parse(when))) throw new Error('Gecersiz tarih/saat');
    db.prepare("UPDATE social_drafts SET scheduled_for=?, status=?, updated=datetime('now','localtime') WHERE id=?").run(when || null, when ? 'planned' : 'draft', d.id);
    return { ...this.draft(id), note: 'Takvim yalnizca plandir; zamani gelince otomatik paylasim YAPILMAZ.' };
  }
  archive(id) { const d = this.draft(id); db.prepare("UPDATE social_drafts SET status='archived', updated=datetime('now','localtime') WHERE id=?").run(d.id); return this.draft(id); }
  calendar(from, to) { const a = from || new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10); const b = to || new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
    return all("SELECT id, platform, topic, scheduled_for, status FROM social_drafts WHERE scheduled_for IS NOT NULL AND substr(scheduled_for,1,10) BETWEEN ? AND ? AND status!='archived' ORDER BY scheduled_for", a, b); }
}

SocialDrafts.PLATFORMS = PLATFORMS;
module.exports = SocialDrafts;
