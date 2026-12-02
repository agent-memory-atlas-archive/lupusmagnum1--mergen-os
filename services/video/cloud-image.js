// Mergen OS - Bulut gorseli (cloud-image/1, 2026-11-04 kullanici karari: "hepsini yap"). Uzun videonun ACILIS sahnesi icin yerel FLUX/SDXL
// yerine Google'in gorsel modeli (gemini-2.5-flash-image) kullanilabilir. VARSAYILAN KAPALI; yalniz kullanici yerel HUD'dan acar
// (ayar 'studio.cloudImages', can:'hud': ajan, MCP ya da Telegram acamaz). Acikken bile:
//  - buluta YALNIZ sahne tarifi (Ingilizce prompt) gider; anlatim, dosya, kisisel veri gitmez. Gizli deger taramasi gecmeyen tarif gonderilmez.
//  - anahtar sirasi: VERTEX_API_KEY (aylik kredi) -> GOOGLE_PAID_API_KEY -> OpenRouter (OPENROUTER_IMAGE_MODEL). Ucretsiz anahtar kullanilmaz (gorsel modeli ucretli kademededir).
//  - video basina en cok MAX gorsel; maliyet llm_usage'a cikti belirteci olarak yazilir (fiyat tablosu gorseli ~0,04 $ sayar); gunluk sayac egress-log.
//  - hata ya da kapali: sahne dokunulmadan yerel uretime kalir (sessiz yedek yok: gunluge yazilir).
'use strict';
const fs = require('fs');
const path = require('path');

const VERSION = 'cloud-image/1';
const MODEL = String(process.env.CLOUD_IMAGE_MODEL || 'gemini-2.5-flash-image').replace(/[^A-Za-z0-9._-]/g, '');   // saglayici modeli kaldirirsa ayardan degisir
const MAX = 2;                    // acilis sahnesi + bir sonraki en guclu uretim sahnesi
const OUT_TOKENS = 1290;          // Google'in gorsel basina saydigi cikti belirteci
const KEY = 'cloudImages';

function state() { try { const r = require('../core/db').db.prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } }
const enabled = () => state().enabled === true;
function setEnabled(on) { const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify({ enabled: !!on, at: new Date().toISOString() })); return !!on; }

// Kullanilacak uclar, sirayla (anahtar degeri disari verilmez; yalniz saglayici adi). 2026-11-04 kullanici karari: OpenRouter ucuncu kaynak
// (yalniz OPENAI_COMPAT_BASE_URL openrouter.ai ise; gorsel modeli ucretli). Onceki uc HTTP/yanit hatasi verirse siradaki denenir, gunlukte gorunur.
const OR_MODEL = String(process.env.OPENROUTER_IMAGE_MODEL || 'google/gemini-3.1-flash-lite-image').replace(/[^A-Za-z0-9._\/-]/g, '');
function endpoints(env = process.env) {
  const out = [];
  const v = String(env.VERTEX_API_KEY || '').trim(); if (v) out.push({ provider: 'vertex', url: `${(env.VERTEX_BASE_URL || 'https://aiplatform.googleapis.com/v1/publishers/google').replace(/\/+$/, '')}/models/${MODEL}:generateContent`, key: v });
  const g = String(env.GOOGLE_PAID_API_KEY || '').trim(); if (g) out.push({ provider: 'gemini', url: `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, key: g });
  const o = String(env.OPENAI_COMPAT_API_KEY || '').trim(), base = String(env.OPENAI_COMPAT_BASE_URL || '').replace(/\/+$/, '');
  if (o && /^https:\/\/openrouter\.ai\//.test(base)) out.push({ provider: 'openrouter', url: base + '/chat/completions', key: o, model: OR_MODEL });
  return out;
}
const endpoint = (env = process.env) => endpoints(env)[0] || null;

async function callOne(ep, p, fetchImpl) {
  const text = `${p}. Wide cinematic 16:9 frame, photographic lighting, no text, no letters, no watermark, no logos.`;
  const or = ep.provider === 'openrouter';
  const body = or ? { model: ep.model, messages: [{ role: 'user', content: text }], modalities: ['image', 'text'], image_config: { aspect_ratio: '16:9' } }
    : { contents: [{ role: 'user', parts: [{ text }] }], generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '16:9' } } };
  const headers = or ? { 'content-type': 'application/json', authorization: 'Bearer ' + ep.key } : { 'content-type': 'application/json', 'x-goog-api-key': ep.key };
  let r; try { r = await fetchImpl(ep.url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(90000) }); } catch (e) { return { ok: false, code: 'CLOUD_IMAGE_NETWORK' }; }
  try { require('../core/egress-log').record('api', ep.provider, 'image_prompt', p.length); } catch (e) {}
  if (!r.ok) return { ok: false, code: 'CLOUD_IMAGE_HTTP_' + r.status };
  let j; try { j = await r.json(); } catch (e) { return { ok: false, code: 'CLOUD_IMAGE_BAD_JSON' }; }
  if (or) { const u = String(((((((j.choices || [])[0] || {}).message || {}).images || [])[0] || {}).image_url || {}).url || ''); const m = u.match(/^data:image\/[a-z]+;base64,(.+)$/);
    return m ? { ok: true, data: Buffer.from(m[1], 'base64') } : { ok: false, code: 'CLOUD_IMAGE_NO_IMAGE' }; }
  const part = ((((j.candidates || [])[0] || {}).content || {}).parts || []).find(x => x && x.inlineData && x.inlineData.data);
  return part ? { ok: true, data: Buffer.from(part.inlineData.data, 'base64') } : { ok: false, code: 'CLOUD_IMAGE_NO_IMAGE' };
}

// Tek gorsel: tarif -> PNG dosyasi. Donus { ok, file?, code? }
async function generate(prompt, outFile, { fetchImpl = globalThis.fetch, env = process.env } = {}) {
  const p = String(prompt || '').replace(/\s+/g, ' ').trim().slice(0, 400); if (!p) return { ok: false, code: 'CLOUD_IMAGE_EMPTY' };
  if (require('../core/secret-scanner').scanText(p).length) return { ok: false, code: 'CLOUD_IMAGE_SECRET_BLOCKED' };
  const eps = endpoints(env); if (!eps.length) return { ok: false, code: 'CLOUD_IMAGE_NO_KEY' };
  const failed = [];
  for (const ep of eps) {
    const res = await callOne(ep, p, fetchImpl);
    if (!res.ok) { failed.push(`${ep.provider}:${res.code}`); continue; }
    fs.mkdirSync(path.dirname(outFile), { recursive: true }); fs.writeFileSync(outFile, res.data);
    try { require('../core/db').db.prepare(`INSERT INTO llm_usage(day,provider,model,calls,tin,tout,ms) VALUES (date('now','localtime'),?,?,1,?,?,0) ON CONFLICT(day,provider,model) DO UPDATE SET calls=calls+1, tin=tin+excluded.tin, tout=tout+excluded.tout`).run(ep.provider, ep.model || MODEL, Math.ceil(p.length / 4), OUT_TOKENS); } catch (e) {}
    return { ok: true, file: outFile, provider: ep.provider, failed };
  }
  return { ok: false, code: failed[failed.length - 1].split(':')[1], failed };
}

// Uzun video isinde (render'dan hemen once) en cok MAX uretim sahnesini bulut gorseline cevirir. Sahne {type:'image', path} olur;
// studio/longform.py kullanici gorseli yolundan gecirir. Kapaliysa hicbir sey yapmaz.
async function applyToLongJob(job, dir, { log = () => {}, gen = generate, isOn = enabled } = {}) {
  if (!isOn() || !job || !Array.isArray(job.chapters)) return { used: 0 };
  if (!endpoint()) { log('bulut gorseli acik ama ucretli anahtar yok (VERTEX_API_KEY / GOOGLE_PAID_API_KEY / OpenRouter): yerel uretim kullaniliyor'); return { used: 0, code: 'CLOUD_IMAGE_NO_KEY' }; }
  let used = 0; const media = [];
  for (const [ci, c] of job.chapters.entries()) for (const [si, s] of (c.scenes || []).entries()) {
    if (used >= MAX) break; const v = s && s.visual; if (!v || v.type !== 'ai_image' || !v.prompt) continue;
    const res = await gen(v.prompt, path.join(dir, `cloud_${ci}_${si}.png`));
    if (res.failed && res.failed.length) log(`bulut gorseli: ${res.failed.join(', ')} olmadi${res.ok ? `, siradaki kaynak (${res.provider}) kullanildi` : ''}`);
    if (res.ok) { s.visual = { type: 'image', path: res.file, source: 'cloud_' + res.provider }; used++; media.push({ chapter: ci, scene: si, provider: res.provider }); }
    else { log(`bulut gorseli olmadi (${res.code}): sahne yerel uretimle devam ediyor`); if (/NO_KEY|SECRET/.test(res.code)) return { used, media, code: res.code }; }
  }
  if (used) log(`bulut gorseli: ${used} sahne (${MODEL}); yalniz sahne tarifi gonderildi`);
  return { used, media };
}

module.exports = { VERSION, MODEL, OR_MODEL, MAX, enabled, setEnabled, endpoint, endpoints, generate, applyToLongJob };
