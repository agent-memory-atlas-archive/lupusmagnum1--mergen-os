'use strict';
// Mergen OS - OpenAI uyumlu yerel uc (openai-compat/1; vizyon #14, kullanici onayi 2026-11-05; belge docs/OPENAI-COMPAT.md).
// Open WebUI, Raycast, Obsidian eklentileri gibi istemciler Mergen'i "model" gibi kullanir: istek MEVCUT ajan yolundan
// (agent.handle, kanal 'openai') gecer; araclar, onay kuyrugu, kill switch, maliyet tavani, injection kalkani aynen gecerlidir.
// Yeni LLM yonlendiricisi, yeni onay sistemi, yeni sunucu YOKTUR: HUD sunucusuna iki route eklenir (services/hud/routes-openai.js).
// Kimlik: kullanicinin YEREL HUD'dan urettigi anahtar (Bearer). Anahtar yalniz bir kez gosterilir; saklanan SHA-256 ozetidir
// (mevcut api_keys tablosu, kapsam 'openai'); karsilastirma sabit zamanli. Anahtar degeri gunluge/denetime/belgeye yazilmaz.
// Varsayilan KAPALI; acmak yalniz yerel HUD'dan (settings-catalog 'api.openai_compat', can:'hud'). Onay gereken adimda
// yanit "onay bekliyor (#id)" der ve BEKLEMEZ. Uzak istek HUD oturum kurallarina (services/core/session.js) tabidir; dis aga acilmaz.
const crypto = require('crypto');
const { db, audit } = require('./core/db');

const VERSION = 'openai-compat/1';
const SCOPE = 'openai';
const CHANNEL = 'openai';            // guard.AUTONOMOUS_CHANNELS: bilgisayar/tarayici eylemi kendiliginden calismaz, birebir onaya duser
const MODEL_ID = 'mergen';
const STATE_KEY = 'openaiCompat';
const LIMITS = Object.freeze({ LAST_MSG: 8000, PRIOR_MSG: 1500, PRIOR_TURNS: 6, TOTAL: 40000, PER_MIN: 30, CONCURRENT: 2, CHUNK: 160, PING_MS: 10000 });

db.exec(`CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS api_keys (id INTEGER PRIMARY KEY, name TEXT, hash TEXT, scopes TEXT, last_used TEXT, active INTEGER DEFAULT 1, ts TEXT DEFAULT (datetime('now','localtime')));`);

function enabled() {
  try { const r = db.prepare('SELECT v FROM ops_state WHERE k=?').get(STATE_KEY); return !!(r && JSON.parse(r.v) === true); } catch (e) { return false; }
}
function setEnabled(v) {
  db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(STATE_KEY, JSON.stringify(!!v));
  audit('user', 'openai_compat:' + (v ? 'on' : 'off'), VERSION); return enabled();
}

const sha = v => crypto.createHash('sha256').update(String(v)).digest();
// Anahtar uretimi: yalniz yerel HUD route'u cagirir. Ad gunluge yazilir, deger yazilmaz.
function createKey(name = 'openai-client') {
  const raw = 'mgn_' + crypto.randomBytes(24).toString('hex');
  const label = String(name || 'openai-client').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 40) || 'openai-client';
  const r = db.prepare('INSERT INTO api_keys(name,hash,scopes) VALUES (?,?,?)').run(label, sha(raw).toString('hex'), SCOPE);
  audit('user', 'openai_compat:key_create', label);
  return { id: Number(r.lastInsertRowid), name: label, key: raw, note: 'This key is shown only once. / Bu anahtar yalnız bir kez gösterilir.' };
}
function keys() { return db.prepare("SELECT id,name,last_used,active,ts FROM api_keys WHERE (','||scopes||',') LIKE '%,openai,%' ORDER BY id DESC").all(); }
function revokeKey(id) { const r = db.prepare("UPDATE api_keys SET active=0 WHERE id=? AND (','||scopes||',') LIKE '%,openai,%'").run(Number(id)); audit('user', 'openai_compat:key_revoke', '#' + Number(id)); return r.changes > 0; }
// Sabit zamanli dogrulama: tum etkin 'openai' anahtarlarinin ozetleri timingSafeEqual ile karsilastirilir (erken cikis yok)
function verifyKey(raw) {
  const s = String(raw || ''); if (!/^mgn_[0-9a-f]{48}$/.test(s)) return null;
  const h = sha(s); let hit = null;
  for (const row of db.prepare('SELECT id,name,hash,scopes FROM api_keys WHERE active=1').all()) {
    let stored; try { stored = Buffer.from(String(row.hash || ''), 'hex'); } catch (e) { continue; }
    const eq = stored.length === h.length && crypto.timingSafeEqual(stored, h);
    if (eq && String(row.scopes || '').split(',').includes(SCOPE) && !hit) hit = row;
  }
  if (hit) { try { db.prepare("UPDATE api_keys SET last_used=datetime('now','localtime') WHERE id=?").run(hit.id); } catch (e) {} return { id: hit.id, name: hit.name }; }
  return null;
}
const bearer = req => { const m = String((req && req.headers && req.headers.authorization) || '').match(/^Bearer\s+(\S+)\s*$/i); return m ? m[1] : ''; };

// Anahtar basina dakikalik istek siniri ve ayni anda en cok iki tur (kaba kuvvet ve kacak dongu freni; bellekte)
const hits = new Map(); let running = 0;
function rateOk(keyId, now = Date.now()) {
  const list = (hits.get(keyId) || []).filter(t => now - t < 60e3);
  if (list.length >= LIMITS.PER_MIN) { hits.set(keyId, list); return false; }
  list.push(now); hits.set(keyId, list); return true;
}

// OpenAI mesaj dizisi -> tek ajan istegi. system mesajlari yok sayilir (Mergen'in kendi sistem talimati gecerlidir).
// Son mesaj kullanici olmali. Komut (/goal, /dur, /btw...) yalniz basina baglam eklenmeden gider.
function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.filter(p => p && p.type === 'text' && typeof p.text === 'string').map(p => p.text).join('\n');
  return '';
}
function toRequest(body) {
  const msgs = body && Array.isArray(body.messages) ? body.messages : null;
  if (!msgs || !msgs.length) return { error: 'messages must be a non-empty array' };
  const conv = msgs.filter(m => m && (m.role === 'user' || m.role === 'assistant')).map(m => ({ role: m.role, text: textOf(m.content).trim() })).filter(m => m.text);
  const total = conv.reduce((n, m) => n + m.text.length, 0);
  if (total > LIMITS.TOTAL) return { error: 'conversation too long' };
  const last = conv[conv.length - 1];
  if (!last || last.role !== 'user') return { error: 'last message must be from the user' };
  if (last.text.length > LIMITS.LAST_MSG) return { error: 'message too long (max ' + LIMITS.LAST_MSG + ' characters)' };
  if (/^\s*\//.test(last.text)) return { text: last.text, command: true };
  const prior = conv.slice(0, -1).slice(-LIMITS.PRIOR_TURNS).map(m => (m.role === 'user' ? 'User: ' : 'Mergen: ') + m.text.slice(0, LIMITS.PRIOR_MSG));
  return { text: prior.length ? '[Earlier in this conversation (from the client app)]\n' + prior.join('\n') + '\n[Current request]\n' + last.text : last.text, command: false };
}

const trLike = s => /[çğıöşüÇĞİÖŞÜ]/.test(String(s || ''));
// Onay bekleyen adimlar: yanit bekletilmez; kullaniciya hangi numaranin HUD'da onay bekledigi soylenir
function pendingNote(pending, lang) {
  const ids = (pending || []).map(p => (p && p.id != null ? p : null)).filter(Boolean);
  if (!ids.length) return '';
  const list = ids.map(p => '#' + p.id + (p.tool ? ' ' + p.tool : '')).join(', ');
  return lang === 'tr' ? `Onay bekliyor (${list}). Mergen ekranından onaylayın; sonuç orada görünür.` : `Waiting for approval (${list}). Approve it in the Mergen HUD; the result appears there.`;
}

async function run(agent, body) {
  const q = toRequest(body); if (q.error) return { error: q.error, status: 400 };
  if (!agent || typeof agent.handle !== 'function') return { error: 'agent not ready', status: 503 };
  if (running >= LIMITS.CONCURRENT) return { error: 'Mergen is busy with another API request; retry shortly', status: 429 };
  running++;
  let r;
  try { r = await agent.handle(q.text, { channel: CHANNEL, origin: 'openai', persist: false }); }
  finally { running--; }
  const reply = String((r && r.reply) || '');
  const note = pendingNote(r && r.pending, trLike(q.text) ? 'tr' : 'en');
  const content = note && !reply.includes(note) ? (reply ? reply + '\n\n' + note : note) : reply;
  return { content, pending: ((r && r.pending) || []).map(p => p && p.id).filter(x => x != null) };
}

const newId = () => 'chatcmpl-' + crypto.randomBytes(12).toString('hex');
const now = () => Math.floor(Date.now() / 1000);
function completion(content, extra = {}) {
  return { id: newId(), object: 'chat.completion', created: now(), model: MODEL_ID,
    choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 }, ...extra };
}
function chunk(id, delta, finish = null) { return { id, object: 'chat.completion.chunk', created: now(), model: MODEL_ID, choices: [{ index: 0, delta, finish_reason: finish }] }; }
function splitText(s, n = LIMITS.CHUNK) { const out = []; const t = String(s || ''); for (let i = 0; i < t.length; i += n) out.push(t.slice(i, i + n)); return out; }
function models() { return { object: 'list', data: [{ id: MODEL_ID, object: 'model', created: 1730764800, owned_by: 'mergen' }] }; }
const err = (message, type = 'invalid_request_error', code = null) => ({ error: { message, type, code } });

module.exports = { VERSION, SCOPE, CHANNEL, MODEL_ID, LIMITS, enabled, setEnabled, createKey, keys, revokeKey, verifyKey, bearer, rateOk, toRequest, pendingNote, run, completion, chunk, splitText, models, err,
  _reset() { hits.clear(); running = 0; } };
