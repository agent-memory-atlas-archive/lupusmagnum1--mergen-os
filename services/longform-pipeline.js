// Mergen OS - Uzun YouTube video hatti (F4): kontrollu asama makinesi.
// Asamalar: research -> sources -> outline -> script -> [KULLANICI ONAYI] -> render (ses, sahne plani, telif guvenli medya,
// 16:9 render, altyazi; studio/longform.py) -> qc (studio) -> metadata (baslik/aciklama/etiket/thumbnail TASLAGI) -> done.
// Kurallar: hicbir is kendiliginden baslamaz (kullanici "Baslat" der); render yalnizca acik onayla; YouTube'a yukleme/yayin YOK.
// Kaynaklar yalnizca gercekten alinmis veriden gelir (kullanici URL'leri, YouTube arama sonuclari); LLM kaynak uyduramaz.
// Her video icin provenance.json (kaynaklar, lisanslar, medya manifestosu, model) yazilir.
const fs = require('fs');
const path = require('path');
const { db, audit } = require('./core/db');
const safety = require('./core/safety');

db.exec(`CREATE TABLE IF NOT EXISTS pipeline_jobs (id INTEGER PRIMARY KEY, kind TEXT DEFAULT 'longform', title TEXT, niche TEXT, audience TEXT, lang TEXT DEFAULT 'en', tone TEXT, channel TEXT, minutes REAL DEFAULT 9,
  stage TEXT DEFAULT 'research', status TEXT DEFAULT 'draft', data TEXT DEFAULT '{}', content_id INTEGER, attempts INTEGER DEFAULT 0, error TEXT, created TEXT DEFAULT (datetime('now','localtime')), updated TEXT DEFAULT (datetime('now','localtime')));
CREATE TABLE IF NOT EXISTS pipeline_events (id INTEGER PRIMARY KEY, job_id INTEGER, stage TEXT, event TEXT, detail TEXT, ts TEXT DEFAULT (datetime('now','localtime')));`);

const STAGES = ['research', 'sources', 'outline', 'script', 'approval', 'render', 'qc', 'metadata', 'done'];
const AUTO_STAGES = ['research', 'sources', 'outline', 'script']; // onaydan once, kullanici "Baslat" dedikten sonra calisir
const MAX_ATTEMPTS = 3;
const LANGS = ['en', 'tr'];
const RENDER_LANGS = ['en']; // Studio seslendirmesi su an Ingilizce; diger dillerde render onayi engellenir
const OUT_ROOT = process.env.STUDIO_OUT || path.join(__dirname, '..', 'data', 'videos');
const SOURCE_LICENSE = {
  user_url: 'Bilinmiyor: yalnizca bilgi kaynagi (referans). Metin/gorsel kopyalanmaz.',
  youtube: 'YouTube Standart Lisansi: yalnizca format/konu arastirmasi icin referans. Goruntu/ses kullanilmaz.',
};

const J = s => { try { return JSON.parse(s || '{}'); } catch (e) { return {}; } };

class LongformPipeline {
  constructor({ eventBus, llm, studio, longform }) { this.eventBus = eventBus; this.llm = llm; this.studio = studio; this.longform = longform; this.running = false; }
  log(m) { this.eventBus && this.eventBus.emit('system:log', { message: '[UZUN VIDEO HATTI] ' + m }); }
  event(jobId, stage, ev, detail = '') { try { db.prepare('INSERT INTO pipeline_events(job_id,stage,event,detail) VALUES (?,?,?,?)').run(jobId, stage, ev, String(detail).slice(0, 1000)); } catch (e) {} }
  get(id) { const r = db.prepare('SELECT * FROM pipeline_jobs WHERE id=?').get(Number(id)); if (!r) throw new Error('Is bulunamadi: #' + id); return { ...r, data: J(r.data) }; }
  save(job, fields) { const n = { ...job, ...fields }; db.prepare("UPDATE pipeline_jobs SET stage=?, status=?, data=?, content_id=?, attempts=?, error=?, title=?, updated=datetime('now','localtime') WHERE id=?").run(n.stage, n.status, JSON.stringify(n.data || {}), n.content_id || null, n.attempts || 0, n.error || null, n.title, n.id); return n; }
  list() { return db.prepare('SELECT id,title,niche,lang,stage,status,content_id,attempts,error,created,updated FROM pipeline_jobs ORDER BY id DESC LIMIT 30').all(); }
  detail(id) { const j = this.get(id); return { ...j, events: db.prepare('SELECT stage,event,detail,ts FROM pipeline_events WHERE job_id=? ORDER BY id DESC LIMIT 60').all(j.id), estimates: this.estimate(j) }; }

  // 1) Yeni is: yalnizca taslak olusturur, hicbir sey calistirmaz
  create({ title, niche, audience = '', lang = 'en', tone = '', minutes = 9, sourceUrls = [] }) {
    if (!String(title || '').trim()) throw new Error('Video basligi/konusu gerekli.');
    const N = require('./longform').NICHES; const nk = N[niche] ? niche : Object.keys(N)[0];
    if (!LANGS.includes(lang)) throw new Error('Dil: ' + LANGS.join(', '));
    const m = Math.min(12, Math.max(6, Number(minutes) || 9));
    const urls = (Array.isArray(sourceUrls) ? sourceUrls : String(sourceUrls || '').split(/\s+/)).map(s => String(s).trim()).filter(u => /^https?:\/\/[^\s]+$/i.test(u)).slice(0, 15);
    const r = db.prepare('INSERT INTO pipeline_jobs(title,niche,audience,lang,tone,channel,minutes,stage,status,data) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(String(title).slice(0, 120), nk, String(audience).slice(0, 200), lang, String(tone).slice(0, 120), N[nk].channel, m, 'research', 'draft', JSON.stringify({ sourceUrls: urls }));
    const id = Number(r.lastInsertRowid); this.event(id, 'research', 'created'); audit('user', 'pipeline:create', `#${id} ${title}`);
    return this.get(id);
  }

  // 2) Kullanici "Baslat" -> kuyruga alinir; onaya kadar calisir
  start(id, { preflight } = {}) {
    safety.assertAllowed('uzun video hatti (LLM arastirma/senaryo)');
    // Icerik on kontrolu: video seslendirme icin onayli saglayici yokken LLM arastirma/senaryo asamalari baslatilmaz.
    require('./core/content-preflight').requireVideo(preflight, 'storyboard');
    require('./video/render-gate').assertFromArgs('longform_pipeline.start', arguments);   // onayli video seslendirme istegi olmadan ilerlemez
    const j = this.get(id); if (!['draft', 'failed', 'cancelled'].includes(j.status)) throw new Error(`Bu is baslatilamaz (durum: ${j.status}).`);
    if (!AUTO_STAGES.includes(j.stage)) throw new Error('Bu asama icin "Render\'i onayla" veya "Tekrar dene" kullanin.');
    this.save(j, { status: 'queued', error: null }); this.event(j.id, j.stage, 'queued'); this.pump(); return this.get(id);
  }

  async pump() {
    if (this.running || safety.TEST_MODE) return; this.running = true;
    try {
      for (;;) {
        if (require('./core/guard').killed()) break;
        const r = db.prepare("SELECT id FROM pipeline_jobs WHERE status='queued' ORDER BY id LIMIT 1").get(); if (!r) break;
        await this.runAuto(this.get(r.id));
      }
    } finally { this.running = false; }
  }

  async runAuto(job) {
    let j = this.save(job, { status: 'running' });
    while (AUTO_STAGES.includes(j.stage)) {
      const cur = this.get(j.id); if (cur.status === 'cancelled') return;
      try {
        this.event(j.id, j.stage, 'start');
        const data = await this['stage_' + j.stage](j);
        const next = STAGES[STAGES.indexOf(j.stage) + 1];
        j = this.save(j, { data: { ...j.data, ...data }, stage: next, attempts: 0 }); this.event(j.id, j.stage, 'enter');
      } catch (e) {
        const attempts = (j.attempts || 0) + 1; this.event(j.id, j.stage, 'error', e.message);
        j = this.save(j, { attempts, status: 'failed', error: `${j.stage}: ${String(e.message).slice(0, 300)}` });
        this.log(`#${j.id} ${j.stage} asamasinda hata: ${String(e.message).slice(0, 160)}`); return;
      }
    }
    if (j.stage === 'approval') { this.save(j, { status: 'awaiting_approval' }); this.log(`#${j.id} senaryo hazir; render icin kullanici onayi bekleniyor.`); this.eventBus && this.eventBus.emit('pipeline:awaiting', { id: j.id, title: j.title }); }
  }

  // ---- otomatik asamalar
  async stage_research(j) {
    const r = await this.longform.json('You are a careful research lead. Do not invent facts, numbers or sources.',
      `Plan research for an original ${j.minutes}-minute faceless YouTube video. Topic: "${j.title}". Niche: ${j.niche}. Audience: ${j.audience || 'general'}. Tone: ${j.tone || 'calm, clear'}.
Return {"angle":"one-sentence unique angle","questions":["5-8 questions the video must answer"],"claims_to_verify":["facts that MUST be checked against sources before publishing"],"search_queries":["3 short English YouTube search queries"]}`);
    return { research: { angle: String(r.angle || '').slice(0, 300), questions: (r.questions || []).slice(0, 8), claimsToVerify: (r.claims_to_verify || []).slice(0, 10), searchQueries: (r.search_queries || []).slice(0, 3) } };
  }
  async stage_sources(j) {
    const sources = []; const now = new Date().toISOString();
    for (const u of j.data.sourceUrls || []) sources.push({ id: 's' + (sources.length + 1), kind: 'user_url', url: u, title: u.replace(/^https?:\/\//, '').slice(0, 120), license: SOURCE_LICENSE.user_url, usage: 'reference-only', addedBy: 'kullanici', retrieved: null });
    const qs = (j.data.research && j.data.research.searchQueries) || [];
    for (const q of qs) {
      let vids = []; try { vids = await this.search(q); } catch (e) { this.event(j.id, 'sources', 'search-error', e.message); }
      for (const v of vids.slice(0, 4)) if (!sources.some(s => s.url.endsWith(v.id))) sources.push({ id: 's' + (sources.length + 1), kind: 'youtube', url: 'https://www.youtube.com/watch?v=' + v.id, title: `${v.title} — ${v.channel || ''}`.slice(0, 160), license: SOURCE_LICENSE.youtube, usage: 'reference-only', addedBy: 'arama', retrieved: now });
    }
    if (!sources.length) throw new Error('Kaynak bulunamadi. En az bir kaynak URL ekleyin veya arama erisimini kontrol edin; kaynaksiz senaryo yazilmaz.');
    return { sources, sourcesNote: 'Kaynaklar yalnizca arastirma referansidir; metin, goruntu veya ses kopyalanmaz. Iddialar yayin oncesi kaynaklarla dogrulanmalidir.' };
  }
  async search(q) { const lf = require('./longform'); return lf.ytSearch ? lf.ytSearch(q) : []; }
  async stage_outline(j) {
    const r = await this.longform.json('You are a head writer. Use only the given sources for facts; mark anything uncertain.',
      `Topic: "${j.title}". Angle: ${(j.data.research || {}).angle || '-'}. Audience: ${j.audience || 'general'}. Length: ${j.minutes} min.
Sources (titles only): ${(j.data.sources || []).map(s => `[${s.id}] ${s.title}`).join(' | ').slice(0, 2000)}
Return {"title":"max 70 chars, no clickbait lies","chapters":[{"title":"max 6 words","points":["3-5 points"],"source_ids":["s1"]}],"open_questions":["what sources do not settle"]}`);
    return { outline: { title: String(r.title || j.title).slice(0, 100), chapters: (r.chapters || []).slice(0, 7), openQuestions: (r.open_questions || []).slice(0, 6) } };
  }
  async stage_script(j) {
    const sb = await this.longform.script({ title: (j.data.outline && j.data.outline.title) || j.title, angle: (j.data.research || {}).angle || '', niche: j.niche, minutes: j.minutes,
      lang: j.lang, audience: j.audience, tone: j.tone, outline: j.data.outline, sources: j.data.sources || [] });
    if (!sb.chapters || !sb.chapters.length) throw new Error('Senaryo uretilemedi (bolum yok).');
    return { script: sb, scriptSummary: { words: sb.words, estMinutes: sb.est_minutes, chapters: sb.chapters.length, scenes: sb.chapters.reduce((a, c) => a + c.scenes.length, 0) } };
  }

  // ---- kaynak tahmini (render oncesi gosterilir)
  estimate(j) {
    const minutes = (j.data.scriptSummary && j.data.scriptSummary.estMinutes) || j.minutes;
    let freeGB = null; try { fs.mkdirSync(OUT_ROOT, { recursive: true }); const s = fs.statfsSync(OUT_ROOT); freeGB = +(s.bavail * s.bsize / 1e9).toFixed(1); } catch (e) {}
    const ratios = [];
    try { for (const r of db.prepare("SELECT id FROM content WHERE niche LIKE 'LONG_%' AND video_url IS NOT NULL ORDER BY id DESC LIMIT 10").all()) {
      const f = path.join(OUT_ROOT, String(r.id), 'result.json'); if (fs.existsSync(f)) { const x = J(fs.readFileSync(f, 'utf-8')); if (x.render_s && x.duration) ratios.push(x.render_s / x.duration); } } } catch (e) {}
    ratios.sort((a, b) => a - b); const med = ratios.length ? ratios[Math.floor(ratios.length / 2)] : null;
    const finalMB = Math.round(minutes * 60), tempMB = finalMB * 3;
    return { minutes: +(+minutes).toFixed(1), finalMB, tempMB, needGB: +((finalMB + tempMB) / 1000).toFixed(1), freeGB, diskOk: freeGB == null ? null : freeGB > (finalMB + tempMB) / 1000 * 2,
      renderMinutes: med ? Math.round(minutes * med) : null, renderBasis: med ? `gecmis ${ratios.length} uzun renderin medyani (x${med.toFixed(1)} gercek zaman)` : 'gecmis veri yok; CPU ile genellikle video suresinin 2-4 kati (kaba tahmin)',
      cpuNote: 'Render sirasinda CPU yogun calisir; ffmpeg ve TTS paralel calismaz.', langOk: RENDER_LANGS.includes(j.lang) };
  }

  // 3) KULLANICI ONAYI -> render
  approveRender(id, { preflight } = {}) {
    safety.assertAllowed('uzun video render');
    require('./core/content-preflight').requireVideo(preflight, 'render');   // gecerli + 'allowed' bilet olmadan icerik kaydi/render kuyrugu yok
    require('./video/render-gate').assertFromArgs('longform_pipeline.approve_render', arguments);   // onayli video seslendirme istegi olmadan ilerlemez
    const j = this.get(id); if (j.status !== 'awaiting_approval' || j.stage !== 'approval') throw new Error(`Bu is render onayi beklemiyor (durum: ${j.status}).`);
    const est = this.estimate(j);
    if (!est.langOk) throw new Error(`Render seslendirmesi su an yalnizca ${RENDER_LANGS.join(', ')} dilinde. Bu is (${j.lang}) render edilemez.`);
    if (est.diskOk === false) throw new Error(`Yetersiz disk alani: ~${est.needGB} GB gerekli, ${est.freeGB} GB bos.`);
    // Content Quality Gate (Faz 5): "block" karari render'i durdurur (kaynaksiz sayisal iddia, yatirim tavsiyesi/garanti vb.)
    const qg = require('./creator/quality-gate').forPipelineJob(j);
    if (qg.verdict === 'block') throw new Error('Kalite kapisi render\'i engelledi: ' + qg.checks.filter(c => c.level === 'block').map(c => c.msg).join(' '));
    const SR = require('./video/studio-render'); const ticketed = SR.modeOn();   // yerel render modu: bu acik onay tek seferlik render bileti verir
    if (ticketed && !(require('./video/render-mode').status().remainingToday > 0)) throw new Error('STUDIO_RENDER_DAILY_LIMIT: ' + SR.REASONS.STUDIO_RENDER_DAILY_LIMIT);
    const sb = { ...j.data.script, _pipeline: j.id };
    const id2 = Number(db.prepare('INSERT INTO content(niche,channel,topic,title,description,tags,script,storyboard,status) VALUES (?,?,?,?,?,?,?,?,?)')
      .run('LONG_' + String(sb.channel || j.channel).toUpperCase(), sb.channel || j.channel, j.title, sb.title, sb.description || '', JSON.stringify(sb.tags || []), sb.chapters.map(c => c.scenes.map(s => s.say).join(' ')).join('\n\n'), JSON.stringify(sb), ticketed ? 'awaiting_approval' : 'queued').lastInsertRowid);
    if (ticketed) SR.authorize(id2, { by: 'hud', enqueue: () => {} });   // bilet + gunluk sayac; kuyruga asagida alinir
    const n = this.save(j, { stage: 'render', status: 'rendering', content_id: id2, error: null });
    this.writeProvenance(n); this.event(j.id, 'render', 'approved', `icerik #${id2}`); audit('user', 'pipeline:approve-render', `#${j.id} -> icerik #${id2}`);
    this.log(`#${j.id} kullanici onayiyla render kuyruguna alindi (icerik #${id2}).`);
    this.studio.enqueue(id2); return this.get(j.id);
  }

  cancel(id) {
    const j = this.get(id); if (['done', 'cancelled'].includes(j.status)) return j;
    if (j.content_id && ['render', 'qc'].includes(j.stage) && this.studio && this.studio.cancel) this.studio.cancel(j.content_id);
    this.event(j.id, j.stage, 'cancelled'); audit('user', 'pipeline:cancel', '#' + j.id); return this.save(j, { status: 'cancelled' });
  }
  retry(id, { preflight } = {}) {
    safety.assertAllowed('uzun video hatti tekrar deneme');
    require('./core/content-preflight').requireVideo(preflight, 'storyboard');   // gecerli + 'allowed' bilet olmadan icerik kaydi/render kuyrugu yok
    require('./video/render-gate').assertFromArgs('longform_pipeline.retry', arguments);   // onayli video seslendirme istegi olmadan ilerlemez
    const j = this.get(id); if (!['failed', 'cancelled'].includes(j.status)) throw new Error('Yalnizca hatali veya iptal edilmis is tekrar denenebilir.');
    if ((j.attempts || 0) >= MAX_ATTEMPTS) throw new Error(`En fazla ${MAX_ATTEMPTS} deneme; yeni bir is olusturun.`);
    if (AUTO_STAGES.includes(j.stage)) return this.start(id);
    if (j.stage === 'approval') return this.save(j, { status: 'awaiting_approval', error: null });
    if (j.stage === 'render' || j.stage === 'qc') { // yeniden render: tekrar acik onay ister
      this.event(j.id, j.stage, 'retry'); return this.save(j, { stage: 'approval', status: 'awaiting_approval', attempts: (j.attempts || 0) + 1, error: null });
    }
    if (j.stage === 'metadata') { this.save(j, { status: 'rendering', error: null }); this.sync(); return this.get(id); }
    throw new Error('Bu asama tekrar denenemez.');
  }

  // Render/QC durumunu icerik kaydindan izler; hazir olunca metadata taslagi uretir (yukleme YOK)
  async sync() {
    if (safety.TEST_MODE) return;
    for (const j0 of db.prepare("SELECT id FROM pipeline_jobs WHERE status='rendering'").all()) {
      const j = this.get(j0.id); const c = j.content_id ? db.prepare('SELECT id,status,error,video_url,qc FROM content WHERE id=?').get(j.content_id) : null;
      if (!c) { this.save(j, { status: 'failed', error: 'Icerik kaydi bulunamadi.' }); continue; }
      if (c.status === 'failed') { this.event(j.id, 'render', 'error', c.error); this.save(j, { status: 'failed', error: 'render: ' + String(c.error || '').slice(0, 300) }); continue; }
      if (c.status === 'cancelled') { this.save(j, { status: 'cancelled' }); continue; }
      if (c.status === 'qc' && j.stage !== 'qc') { this.save(j, { stage: 'qc' }); this.event(j.id, 'qc', 'enter'); continue; }
      if (c.status === 'ready') {
        try {
          const meta = await this.metadata(j, c); const qc = J(c.qc);
          const n = this.save(j, { stage: 'done', status: 'done', data: { ...j.data, metadata: meta, qc: { score: qc.score ?? null, verdict: qc.verdict || null, minutes: qc.minutes || null, issues: (qc.issues || []).length } } });
          this.writeProvenance(n); this.event(j.id, 'metadata', 'done'); this.log(`#${j.id} tamamlandi: video ve taslak meta veri hazir (YouTube'a yuklenmedi).`);
        } catch (e) { this.event(j.id, 'metadata', 'error', e.message); this.save(j, { stage: 'metadata', status: 'failed', error: 'metadata: ' + String(e.message).slice(0, 300) }); }
      }
    }
  }
  async metadata(j, c) {
    const sb = j.data.script || {};
    const r = await this.longform.json('You write honest YouTube metadata drafts. No clickbait lies, no invented numbers.',
      `Video: "${sb.title || j.title}" (${(j.data.scriptSummary || {}).estMinutes || j.minutes} min, ${j.lang}). Chapters: ${(sb.chapters || []).map(x => x.title).join(' | ')}.
Return {"titles":["3 title options max 70 chars"],"description":"YouTube description draft (5-8 sentences) ending with a Sources section placeholder","tags":["10-15 tags"],"thumbnail_brief":{"text":"max 5 words","visual":"what the image should show","style":"colors/composition"}}`);
    const srcBlock = require('./video/source-credits').sourcesBlock(j.data.sources || []);   // yayinda da ayni bolum (youtube_publish)
    return { draft: true, uploaded: false, titles: (r.titles || []).slice(0, 3), description: String(r.description || '').slice(0, 4500) + (srcBlock ? '\n\n' + srcBlock : ''), tags: (r.tags || []).slice(0, 15), thumbnailBrief: r.thumbnail_brief || null, chapters: J(c.qc).chapters || null, note: 'Taslak. YouTube\'a yukleme/yayin yalnizca ayri kullanici onayiyla.' };
  }

  // provenance.json: icerik ciktisi klasorune (data/videos/<icerik>/) yazilir; secret icermez
  writeProvenance(j) {
    if (!j.content_id) return null;
    try {
      const dir = path.join(OUT_ROOT, String(j.content_id)); fs.mkdirSync(dir, { recursive: true });
      let media = null; const mf = path.join(dir, 'media_manifest.json'); if (fs.existsSync(mf)) media = J(fs.readFileSync(mf, 'utf-8'));
      const p = { pipelineJob: j.id, contentId: j.content_id, title: j.title, niche: j.niche, lang: j.lang, audience: j.audience, created: j.created, updated: new Date().toISOString(),
        model: this.llm && this.llm.describe ? this.llm.describe() : null, research: j.data.research || null, sources: j.data.sources || [], sourcesNote: j.data.sourcesNote || null,
        media: media || { note: 'Medya manifestosu render sonunda eklenir.' }, metadata: j.data.metadata || null, upload: { done: false, note: 'Mergen yukleme/yayin yapmaz; ayri kullanici onayi gerekir.' } };
      fs.writeFileSync(path.join(dir, 'provenance.json'), JSON.stringify(p, null, 2)); return p;
    } catch (e) { this.log('provenance yazilamadi: ' + e.message); return null; }
  }

  startTimers() {
    if (safety.blocked('uzun video hatti zamanlayicisi')) return;
    this.timer = setInterval(() => this.sync().catch(e => this.log('senkron: ' + e.message)), 15000);
    if (this.eventBus) this.eventBus.on('content:ready', () => this.sync().catch(() => {}));
    // Yeniden baslatmada yarim kalan otomatik asamalar kendiliginden DEVAM ETMEZ; kullanici "Tekrar dene" der
    try { db.prepare("UPDATE pipeline_jobs SET status='failed', error='Mergen yeniden basladi; isi Tekrar dene ile surdurun.' WHERE status IN ('queued','running')").run(); } catch (e) {}
  }
}

LongformPipeline.STAGES = STAGES; LongformPipeline.RENDER_LANGS = RENDER_LANGS;
module.exports = LongformPipeline;
