// Mergen OS - Onayli, kisisel veri icermeyen hata raporu (bug-report/1). Aşama (2) madde 3.
// Kullanici istediginde YEREL bir JSON dosyasi hazirlar: surum, calisma ortami (isletim sistemi ailesi/surumu; makine ve kullanici adi YOK),
// secili dil modeli saglayicisinin ADI (anahtar degeri yok), son deneme motoru ozeti ve son 7 gunun basarisiz islemleri (temizlenmis).
// Sohbet icerigi, dosya icerigi, ortam degiskeni degerleri, e-posta, adres, tam yol ve gizli degerler rapora GIRMEZ.
// GONDERMEZ: dosya yalniz data/reports/bug-reports altina yazilir. Gonderim ayri onay ister; su an bir hedef tanimli degil (kullanici
// dosyayi kendisi paylasir). Ag, LLM, arac calistirma yok. Eski raporlar silinmez.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');

const VERSION = 'bug-report/1';
const LIMITS = Object.freeze({ errors: 20, days: 7, detail: 160, note: 500 });
const ROOT = path.resolve(__dirname, '..', '..');
const dirOf = (env = process.env) => path.join(path.resolve(env.MERGEN_DATA_DIR || path.join(ROOT, 'data')), 'reports', 'bug-reports');

// Kisisel/gizli olabilecek parcalari temizler (saf). names: kullanicinin adi gibi ayrica gizlenecek sozcukler.
function clean(text, { names = [], max = LIMITS.detail } = {}) {
  let s = String(text == null ? '' : text);
  try { s = require('../core/secret-scanner').redact(s); } catch (e) {}
  s = s.replace(/\b(?:https?|ftp|file):\/\/[^\s'"`<>]+/gi, '<url>')
    .replace(/(?<![A-Za-z0-9])[A-Za-z]:[\\/][^\s'"`<>|]*/g, '<path>').replace(/(?:\/(?:home|Users|root)\/)[^\s'"`<>]*/g, '<path>').replace(/\\\\[^\s'"`<>]+/g, '<path>')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>')
    .replace(/\b\d{7,}\b/g, '<num>').replace(/\+?\d[\d ()-]{8,}\d/g, '<num>');
  for (const n of names) { const w = String(n || '').trim(); if (w.length >= 2) s = s.split(w).join('<name>'); }
  s = s.replace(/\s+/g, ' ').trim(); return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

// Yoklama (hata firlatmaz; olculemeyen alan null). deps yalniz testte.
function collect(deps = {}) {
  const t = fn => { try { return fn(); } catch (e) { return null; } };
  const pkg = t(() => JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))) || {};
  const names = [t(() => require('../onboarding').profile().name), process.env.MERGEN_OWNER, t(() => os.userInfo().username)].filter(Boolean);
  const sel = t(() => require('../core/model-policy').selection()) || {};
  const prov = r => (sel[r] && sel[r].provider) || null;
  const st = deps.selfTest !== undefined ? deps.selfTest : t(() => require('./health-scan').selfTestReport());
  const last = st && st.last ? st.last : null;
  const errors = deps.errors !== undefined ? deps.errors : t(() => require('../core/db').db.prepare(`SELECT ts, actor, action, detail FROM audit WHERE ok=0 AND ts >= datetime('now','localtime','-${LIMITS.days} days') ORDER BY id DESC LIMIT ${LIMITS.errors}`).all()) || [];
  return { names,
    app: { version: pkg.version || null, edition: t(() => require('../core/edition').publicInfo().name) || null },
    runtime: { node: process.version, platform: process.platform, release: os.release(), arch: process.arch, memoryGB: Math.round(os.totalmem() / 2 ** 30) },
    llm: { defaultProvider: prov('default'), hardTaskProvider: prov('highReasoning') },
    selfTest: last ? { at: last.at || null, ok: last.ok || 0, warn: last.warn || 0, bad: last.bad || 0, rows: (last.rows || []).map(r => ({ id: r.id, state: r.state })) } : null,
    manualFails: st && Array.isArray(st.manual) ? st.manual.filter(u => u.mark && u.mark.result === 'fail').map(u => u.id) : [],
    errors };
}

// Saf: yoklama + kullanici notu -> rapor nesnesi.
function build(c = {}, { note = '', now = new Date() } = {}) {
  const names = c.names || [];
  return { version: VERSION, createdAt: now.toISOString(), app: c.app || {}, runtime: c.runtime || {}, llm: c.llm || {}, selfTest: c.selfTest || null, manualFails: c.manualFails || [],
    recentErrors: (c.errors || []).slice(0, LIMITS.errors).map(e => ({ ts: String(e.ts || '').slice(0, 19), actor: clean(e.actor, { names, max: 30 }), action: clean(e.action, { names, max: 40 }), detail: clean(e.detail, { names }) })),
    userNote: clean(note, { names, max: LIMITS.note }) || null,
    privacy: { chatContent: false, fileContent: false, envValues: false, keyValues: false, machineName: false, userName: false, redacted: ['secrets', 'paths', 'emails', 'urls', 'long numbers', 'your name'] },
    sent: false, sending: 'Not sent. Sharing needs your separate approval; no destination is configured — share the file yourself if you want.' };
}

// Raporu yazar. Donus: { file (yalniz dosya adi), report }. Tam yol dondurulmez.
function create({ note = '' } = {}, deps = {}) {
  if (require('../core/guard').killed && require('../core/guard').killed()) throw Object.assign(new Error('KILL_SWITCH_ACTIVE'), { code: 'KILL_SWITCH_ACTIVE' });
  const report = build(collect(deps), { note, now: deps.now || new Date() });
  const dir = deps.dir || dirOf(); fs.mkdirSync(dir, { recursive: true });
  const name = 'bug-' + report.createdAt.replace(/[-:]/g, '').replace('T', '-').slice(0, 15) + '.json';
  fs.writeFileSync(path.join(dir, name), JSON.stringify(report, null, 2), { flag: 'wx' });
  try { require('../core/db').audit('user', 'bug_report:create', name, true); } catch (e) {}
  return { file: name, folder: 'data/reports/bug-reports', report };
}

function latest(deps = {}) {
  const dir = deps.dir || dirOf(); let files = []; try { files = fs.readdirSync(dir).filter(f => /^bug-\d{8}-\d{6}\.json$/.test(f)).sort(); } catch (e) { return null; }
  const f = files.pop(); if (!f) return null; try { return { file: f, folder: 'data/reports/bug-reports', report: JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }; } catch (e) { return null; }
}

module.exports = { VERSION, LIMITS, clean, collect, build, create, latest, dirOf };
