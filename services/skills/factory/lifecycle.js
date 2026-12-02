// Mergen OS - Skill Factory v2 yasam dongusu (Faz 4). DOSYA TABANLI: workspace/skill-drafts/<ad>/.factory-state.json.
// DB tablosu yok, migration yok, yeniden baslatma gerekmez. Gecersiz gecis fail-closed reddedilir. Bu fazda uretim
// terfisi (released_passive, active_read_internal), kayda etkinlestirme, workflow ve schedule gecisleri YOKTUR.
'use strict';
const fs = require('fs');
const path = require('path');

const FACTORY_VERSION = '2.0.0';
const STATES = ['gap_detected', 'research_planned', 'drafted', 'sandboxed', 'evaluated', 'gate_passed', 'awaiting_approval', 'released_passive', 'active_read_internal', 'deprecated', 'revoked'];
// Bu fazda izinli gecisler (deprecated/revoked ayrica: herhangi durumdan, yalniz acik insan eylemiyle)
const ALLOWED = {
  gap_detected: ['research_planned'],
  research_planned: ['drafted'],
  drafted: ['sandboxed'],
  sandboxed: ['evaluated'],
  evaluated: ['gate_passed', 'drafted'],
  gate_passed: ['awaiting_approval'],
  awaiting_approval: [],
};
const HUMAN_ONLY = ['deprecated', 'revoked'];
const PROMOTION = ['released_passive', 'active_read_internal'];
const TERMINAL = ['deprecated', 'revoked'];
const NAME = /^[a-z][a-z0-9-]{1,48}$/;
const FLAGS = Object.freeze({ draft_only: true, disabled: true, sandbox_only: true, production_runnable: false, registered: false });

// Kokler: test/izole ortamda MERGEN_WORKSPACE; canli ortamda repo/workspace
const workspaceRoot = () => path.resolve(process.env.MERGEN_WORKSPACE || path.join(__dirname, '..', '..', '..', 'workspace'));
const draftsRoot = () => path.join(workspaceRoot(), 'skill-drafts');
const intakeRoot = () => path.join(workspaceRoot(), 'skill-intake');
const stamp = (d = new Date()) => { const p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };

// Guvenli taslak yolu: ad izin listesi; kok disina, mutlak/surucu/UNC yola ve sembolik baglantiyla kacisa izin yok
function draftDir(name, root = draftsRoot()) {
  if (typeof name !== 'string' || !NAME.test(name)) throw new Error('Gecersiz taslak adi');
  const base = path.resolve(root); const dir = path.resolve(base, name);
  if (path.dirname(dir) !== base) throw new Error('Taslak koku disina cikis reddedildi');
  try {
    if (fs.existsSync(base)) { const rb = fs.realpathSync(base); if (fs.existsSync(dir)) { const rd = fs.realpathSync(dir); if (path.dirname(rd) !== rb) throw new Error('Sembolik baglanti ile kacis reddedildi'); if (fs.lstatSync(dir).isSymbolicLink()) throw new Error('Sembolik baglanti ile kacis reddedildi'); } }
  } catch (e) { if (/reddedildi/.test(e.message)) throw e; }
  return dir;
}
// Taslak icinde goreli dosya yolu (kacis yok)
function inDraft(dir, rel) {
  if (typeof rel !== 'string' || !rel || rel.includes('\0') || path.isAbsolute(rel) || path.win32.isAbsolute(rel) || /^[a-zA-Z]:/.test(rel) || rel.startsWith('\\\\') || rel.startsWith('//') || rel.split(/[\\/]+/).includes('..')) throw new Error('Gecersiz taslak ici yol');
  const full = path.resolve(dir, rel); if (!full.startsWith(path.resolve(dir) + path.sep)) throw new Error('Taslak disina cikis reddedildi');
  return full;
}

function newState(name, { now = new Date(), approvalRef = null } = {}) {
  const t = stamp(now);
  return { schema: 'mergen.skill-factory.state/1', name, state: 'gap_detected', history: [{ from: null, to: 'gap_detected', at: t, by: 'skill-factory', note: 'Draft request received' }], created_at: t, updated_at: t, factory_version: FACTORY_VERSION, approval_ref: approvalRef, flags: { ...FLAGS }, evaluation: null, gate: null };
}
function read(dir) {
  const s = JSON.parse(fs.readFileSync(inDraft(dir, '.factory-state.json'), 'utf8'));
  if (s.schema !== 'mergen.skill-factory.state/1' || !STATES.includes(s.state)) throw new Error('Gecersiz durum dosyasi');
  return s;
}
function write(dir, s) {
  // Bayraklar her yazimda sabitlenir: taslak hicbir durumda uretimde calisabilir/kayitli olamaz
  s.flags = { ...FLAGS };
  const f = inDraft(dir, '.factory-state.json'), tmp = inDraft(dir, '.factory-state.json.tmp');
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2) + '\n'); fs.renameSync(tmp, f); return s;
}

// Saf gecis kontrolu (DOM/FS yok)
function canTransition(from, to, { human = false } = {}) {
  if (!STATES.includes(to)) return { ok: false, reason: 'Bilinmeyen durum: ' + to };
  if (PROMOTION.includes(to)) return { ok: false, reason: 'Uretim terfisi bu fazda yok: insan incelemesi, git commit, Release Gate ve ayri terfi fazi gerekir' };
  if (TERMINAL.includes(from)) return { ok: false, reason: `'${from}' son durumdur` };
  if (HUMAN_ONLY.includes(to)) return human ? { ok: true } : { ok: false, reason: `${to} yalniz acik insan eylemiyle` };
  return (ALLOWED[from] || []).includes(to) ? { ok: true } : { ok: false, reason: `Gecersiz gecis: ${from} -> ${to}` };
}
function transition(dir, to, { by = 'skill-factory', note = '', human = false, now = new Date(), patch = null } = {}) {
  const s = read(dir); const c = canTransition(s.state, to, { human });
  if (!c.ok) throw new Error(c.reason);
  s.history.push({ from: s.state, to, at: stamp(now), by: String(by).slice(0, 40), note: String(note).slice(0, 200) });
  s.state = to; s.updated_at = stamp(now); if (patch) Object.assign(s, patch);
  return write(dir, s);
}

module.exports = { FACTORY_VERSION, STATES, ALLOWED, HUMAN_ONLY, PROMOTION, FLAGS, NAME, workspaceRoot, draftsRoot, intakeRoot, stamp, draftDir, inDraft, newState, read, write, canTransition, transition };
