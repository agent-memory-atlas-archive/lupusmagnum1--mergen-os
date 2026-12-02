// Render ve video taslaklari is seridinde (DEVAM-NOTU §5 madde 7): video_studio_render render bitene kadar seritte kalir (gorunur, /dur N,
// Iptal ve kill switch ulasir); onay karari beklemez (detach); studio_create / longform_create iptalde icerik kaydi yazmaz. Gercek render yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const Studio = require('../services/studio');
const LongForm = require('../services/longform');
const SR = require('../services/video/studio-render');
const { Jobs, HEAVY } = require('../services/core/jobs');
const src = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const tick = () => new Promise(r => setImmediate(r));

// Studio kuyrugunun sahte kopyasi: waitFor/_settle/pump gercek; render ve iptal sahte (DB'ye yazmaz).
function fakeStudio() {
  const s = Object.create(Studio.prototype); Object.assign(s, { queue: [], busy: false, current: null, renders: {}, cancelled: [] });
  s.render = id => new Promise(res => { s.renders[id] = res; });
  s.cancel = id => { s.cancelled.push(id); const i = s.queue.indexOf(id); if (i >= 0) { s.queue.splice(i, 1); s._settle(id, { ok: false, error: 'iptal' }); return { id, cancelled: 'queue' }; }
    if (s.current === id && s.renders[id]) { s.renders[id]({ ok: false, error: 'iptal' }); return { id, cancelled: 'running' }; } return { id, cancelled: false }; };
  return s;
}
const renderDeps = () => ({ killed: () => false, renderMode: { enabled: () => true, status: () => ({ remainingToday: 5 }), noteStart() {} },
  contentRow: id => ({ id, title: 'Test video', script: 'A short English script.', storyboard: JSON.stringify({ format: 'short' }), status: 'awaiting_approval' }), markQueued: () => null });

test('studio kuyrugu: waitFor render bitince cozulur; sinyal suren render i ve sira bekleyeni durdurur', async () => {
  const s = fakeStudio(); s.enqueue(1); s.enqueue(2); assert.equal(s.current, 1); assert.deepEqual(s.queue, [2]);
  const w1 = s.waitFor(1); const ac = new AbortController(); const w2 = s.waitFor(2, ac.signal);
  s.renders[1]({ ok: true, video: 'a.mp4' }); assert.deepEqual(await w1, { ok: true, video: 'a.mp4' });
  await tick(); await tick(); assert.equal(s.current, 2, 'sonraki render basladi');
  ac.abort(); assert.deepEqual(await w2, { ok: false, error: 'iptal' }); assert.deepEqual(s.cancelled, [2]);
  const ac3 = new AbortController(); s.busy = true; s.enqueue(3); const w3 = s.waitFor(3, ac3.signal); ac3.abort();
  assert.deepEqual(await w3, { ok: false, error: 'iptal' }); assert.deepEqual(s.queue, [], 'sirada bekleyen cikarildi');
  assert.deepEqual(await s.waitFor(99), { ok: false, error: 'kuyrukta degil' });
});

test('video_studio_render: seritten cagrilinca render sonuna kadar bekler; iptal ve hata kodlu; seritsiz cagri eskisi gibi hemen doner', async () => {
  const s = fakeStudio(); const sync = SR.run({ id: 5 }, { approved: true }, { ...renderDeps(), studio: s });
  assert.equal(sync.state, 'queued', 'sinyal yoksa (HUD/eski yol) bilet doner');
  const s2 = fakeStudio(); const ac = new AbortController();
  const p = SR.run({ id: 6 }, { approved: true, signal: ac.signal }, { ...renderDeps(), studio: s2 }); assert.equal(typeof p.then, 'function');
  s2.renders[6]({ ok: true, video: 'v.mp4', duration: 31 }); const r = await p; assert.equal(r.state, 'rendered'); assert.equal(r.video, 'v.mp4'); assert.equal(r.contentId, 6);
  const s3 = fakeStudio(); const ac3 = new AbortController(); const p3 = SR.run({ id: 7 }, { approved: true, signal: ac3.signal }, { ...renderDeps(), studio: s3 });
  ac3.abort(); await assert.rejects(p3, e => e.code === 'JOB_CANCELLED'); assert.deepEqual(s3.cancelled, [7]);
  const s4 = fakeStudio(); const p4 = SR.run({ id: 8 }, { approved: true, signal: new AbortController().signal }, { ...renderDeps(), studio: s4 });
  s4.renders[8]({ ok: false, error: 'ffmpeg' }); await assert.rejects(p4, e => e.code === 'STUDIO_RENDER_FAILED');
});

test('is seridi: render isi suresince gorunur, numarali iptal render i durdurur, GPU isi render bitmeden baslamaz', async () => {
  assert.equal(HEAVY.video_studio_render.detach, true); const J = new Jobs({ durations: {} });
  const s = fakeStudio(); const t = J.submit({ tool: 'video_studio_render', args: { id: 9 } }, ctx => SR.run({ id: 9 }, { approved: true, ...ctx }, { ...renderDeps(), studio: s }));
  await tick(); assert.equal(J.status().running[0].tool, 'video_studio_render', 'serit render i gosterir');
  const img = J.submit({ tool: 'image_generate', args: {} }, async () => 'ok'); assert.equal(img.state, 'queued', 'ekran karti tek is');
  assert.deepEqual(J.cancel(t.id), [{ id: t.id, tool: 'video_studio_render', was: 'running' }]); assert.deepEqual(s.cancelled, [9], '/dur N render a ulasti');
  await assert.rejects(t.promise, /iptal/); assert.equal(J.done[0].status, 'cancelled'); assert.equal(await img.promise, 'ok');
  assert.match(J.detachText({ id: 4, state: 'running' }, 'video_studio_render'), /^Render arka planda başladı \(iş #4\).*\/dur 4/);
  const ag = src('services/core/agent.js'); assert.match(ag, /silent: wait === true && !hv\.detach/); assert.match(ag, /if \(wait === true && hv\.detach\) return jobs\.detachText\(t, name\);/);
});

test('studio_create / longform_create: iptal edilen taslak icerik kaydi yazmaz; uzun videoda kalan bolumler icin model cagrisi yapilmaz', async () => {
  assert.throws(() => Studio.cancelled((() => { const a = new AbortController(); a.abort(); return a.signal; })()), e => e.code === 'JOB_CANCELLED');
  assert.doesNotThrow(() => Studio.cancelled(undefined)); assert.doesNotThrow(() => Studio.cancelled(new AbortController().signal));
  const st = src('services/studio.js'); assert.ok(st.indexOf('cancelled(signal);') < st.indexOf("INSERT INTO content(niche,channel,topic,title,description,tags,script,storyboard,status) VALUES (?,?,?,?,?,?,?,?,?)')\n      .run('STUDIO_"), 'kayittan once denetim');
  const lf = src('services/longform.js'); assert.ok(lf.indexOf("minutes, facts, lang: lang === 'tr' ? 'tr' : 'en', signal }); require('./studio').cancelled(signal);") > 0 && lf.indexOf("minutes, facts, lang: lang === 'tr' ? 'tr' : 'en', signal }); require('./studio').cancelled(signal);") < lf.indexOf("INSERT INTO content(niche,channel,topic,title,description,tags,script,storyboard,status) VALUES (?,?,?,?,?,?,?,?,?)')\n      .run('LONG_"));
  const tl = src('services/core/tools.js'); assert.ok(tl.includes('c.services.studio.create(a, { preflight: pf, signal: c.signal })')); assert.ok(tl.includes("visuals: a.visuals || 'auto', script: a.script, images: a.images, audio: a.audio, infill: a.infill || 'flux', facts:") && tl.includes("lang: a.lang }, { preflight: pf, signal: c.signal })"));
  const ac = new AbortController(); let calls = 0;
  const L = Object.create(LongForm.prototype); Object.assign(L, { cfg: { niche: 'ai-automation' }, log() {}, json: async () => { calls++; if (calls === 2) ac.abort(); return calls === 1 ? { title: 'T', chapters: [{ title: 'A', points: [] }, { title: 'B', points: [] }, { title: 'C', points: [] }] } : { scenes: [{ say: 'Hello there.' }] }; } });
  await assert.rejects(L.script({ title: 'T', signal: ac.signal }), e => e.code === 'JOB_CANCELLED'); assert.equal(calls, 2, 'plan + bir bolum; kalan bolumler cagrilmadi');
});
