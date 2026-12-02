// Mergen OS - Mergen'in sesi (voice-style/1). Kullanici karari (2026-10-17): kurulumda paketteki yerel seslerden biri secilir;
// sohbet yaniti, "Hey Mergen" ve BUTUN videolar ayni sesi kullanir. Ses paketi: Supertonic 3 (yerel, ag yok), on stil (F1-F5, M1-M5),
// her biri on bir dili konusur. Varsayilan M5 (onceki tek ses). Secim ops_state 'voiceStyle' icindedir; gizli deger yoktur.
// Kurulu olmayan stil secilemez (fail-closed). Cince ve Hintce yanitlar Kokoro'dadir; bu ayar onlari degistirmez.
// Bu modul dosya sistemine dokunmaz (services/voice kurali); kurulu sesler studio-provenance.installedStyles ile okunur.
'use strict';

const VERSION = 'voice-style/1';
const VOICES = Object.freeze(['F1', 'F2', 'F3', 'F4', 'F5', 'M1', 'M2', 'M3', 'M4', 'M5']);
const DEFAULT = 'M5';
const KEY = 'voiceStyle';
const LABELS = Object.freeze({ F: { en: 'Female voice', tr: 'Kadın sesi' }, M: { en: 'Male voice', tr: 'Erkek sesi' } });
const valid = v => VOICES.includes(v);

function db() { return require('../core/db').db; }
function installed() { try { return require('../video/studio-provenance').installedStyles(VOICES); } catch (e) { return []; } }

function get(deps = {}) {
  let v = null; try { const r = (deps.db || db()).prepare('SELECT v FROM ops_state WHERE k=?').get(KEY); v = r ? JSON.parse(r.v) : null; } catch (e) {}
  return valid(v) ? v : DEFAULT;
}
function set(voice, deps = {}) {
  const v = String(voice || '').toUpperCase();
  if (!valid(v)) throw Object.assign(new Error('VOICE_STYLE_INVALID'), { code: 'VOICE_STYLE_INVALID' });
  if (!(deps.installed || installed)().includes(v)) throw Object.assign(new Error('VOICE_STYLE_NOT_INSTALLED'), { code: 'VOICE_STYLE_NOT_INSTALLED' });
  const d = deps.db || db(); d.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)'); d.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v));
  try { require('../core/db').audit('user', 'voice:style', v, true); } catch (e) {}
  return status(deps);
}
function status(deps = {}) {
  const have = (deps.installed || installed)();
  return { version: VERSION, voice: get(deps), default: DEFAULT, voices: VOICES.map(id => ({ id, installed: have.includes(id), label: LABELS[id[0]], n: Number(id.slice(1)) })), languages: 11, engine: 'supertonic_local' };
}

module.exports = { VERSION, VOICES, DEFAULT, KEY, valid, installed, get, set, status };
