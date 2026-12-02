// Mergen OS - yerel ses: konusma tanima (faster-whisper) ve konusma (Supertonic 3, tek ses M5).
// `studio/voice_tr.py` betigini sabit argumanlarla calistirir; kabuk yok, ag yok, yedek saglayici yok.
// Kokoro ses politikasindan AYRIDIR ve onu degistirmez: yalniz kullanicinin HUD'daki acik istegiyle calisir.
// Ses dosyalari gecici dizinde tutulur ve her istekten sonra silinir. Test modunda ve kill switch aciksa calismaz.
// Surekli surec (kullanici karari 2026-10-10): tek ses dilleri icin betik `serve` kipinde acik kalir, model bir kez yuklenir; istekler
// stdin/stdout satirlariyla gider (ag portu YOK). Ilk sesli istekte baslar (acilista degil), bos kalinca kapanir, Mergen kapaninca sonlanir.
// Surec baslatilamaz ya da yanit vermezse AYNI betik tek seferlik kipte calisir (ayni motor, ayni ses; baska saglayiciya gecis degildir).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const safety = require('./core/safety');

const REPO = path.resolve(__dirname, '..');
// Yerel ses dilleri: on biri de tek sesle (Supertonic 3, M5) okunur. Motor kurulu degilse ses uretilmez; yedek motor yoktur (2026-10-11).
const LANGS = Object.freeze(['tr', 'de', 'ru', 'ar', 'ko', 'en', 'es', 'fr', 'it', 'pt', 'ja']);
const LIMITS = Object.freeze({ maxAudioBytes: 8 * 1024 * 1024, maxChars: 1500, timeoutMs: 180000, maxWavBytes: 12 * 1024 * 1024, workerStartMs: 60000, workerReqMs: 60000, workerIdleMs: 10 * 60 * 1000 });
const WORKER_LANGS = Object.freeze(['en', 'tr', 'de', 'ru', 'ar', 'ko', 'ja', 'es', 'fr', 'it', 'pt']);
const fail = code => Object.assign(new Error(code), { code });
// Okunacak metin: emoji, bayrak, ten rengi ve gorunmez birlestiriciler (U+FE0F, U+200D, U+20E3) atilir. "⚠️" icindeki U+FE0F yerel
// ses motorunu bozuyordu (bildirim yanitinda HTTP 400, ses hic calmadi; 2026-10-17). Emoji zaten seslendirilmez.
const speakable = text => String(text == null ? '' : text).replace(/[\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}︎️‍⃣]/gu, '').replace(/[ \t]{2,}/g, ' ').trim();

class VoiceTr {
  constructor({ spawnImpl = spawn, python = null, script = path.join(REPO, 'studio', 'voice_tr.py'), tmpDir = path.join(os.tmpdir(), 'mergen-voice-tr'), testMode = safety.TEST_MODE, persistent = spawnImpl === spawn, idleMs = LIMITS.workerIdleMs,
    killed = () => { try { return require('./core/guard').killed(); } catch (e) { return true; } } } = {}) {
    Object.assign(this, { spawnImpl, script, tmpDir, testMode, killed, persistent, idleMs }); this.worker = null; this.workerOff = false; this.python = python || require('./core/paths').venvPy('studio'); this.busy = false; this.calls = { transcribe: 0, speak: 0 };
  }
  _guard() { if (this.testMode) throw fail('TR_VOICE_TEST_MODE'); if (this.killed()) throw fail('KILL_SWITCH_ACTIVE'); if (this.busy) throw fail('TR_VOICE_BUSY'); if (!fs.existsSync(this.python) || !fs.existsSync(this.script)) throw fail('TR_VOICE_NOT_INSTALLED'); }
  _tmp(ext) { fs.mkdirSync(this.tmpDir, { recursive: true }); return path.join(this.tmpDir, crypto.randomBytes(12).toString('hex') + ext); }
  _run(args, stdin, voice) {
    return new Promise((resolve, reject) => {
      const env = safety.childEnv({ names: ['MERGEN_TR_STT_MODEL', 'MERGEN_SUPERTONIC_DIR'], extra: { PYTHONIOENCODING: 'utf-8', HF_HUB_OFFLINE: '1', ...(voice ? { MERGEN_VOICE_STYLE: voice } : {}) } });
      let child; try { child = this.spawnImpl(this.python, ['-u', this.script, ...args], { env, windowsHide: true, cwd: path.dirname(this.script), stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { return reject(fail('TR_VOICE_SPAWN_FAILED')); }
      let out = Buffer.alloc(0), done = false; const t = setTimeout(() => { if (!done) { done = true; try { child.kill(); } catch (e) {} reject(fail('TR_VOICE_TIMEOUT')); } }, LIMITS.timeoutMs);
      child.stdout.on('data', d => { if (out.length < 1e6) out = Buffer.concat([out, d]); }); if (child.stderr) child.stderr.on('data', () => {});
      child.on('error', () => { if (!done) { done = true; clearTimeout(t); reject(fail('TR_VOICE_SPAWN_FAILED')); } });
      child.on('exit', () => { if (done) return; done = true; clearTimeout(t); let j = null; try { j = JSON.parse(out.toString('utf8')); } catch (e) {} if (!j) return reject(fail('TR_VOICE_INVALID_RESPONSE')); if (j.ok !== true) return reject(fail(String(j.error || 'TR_VOICE_FAILED').slice(0, 60))); resolve(j); });
      try { if (stdin !== undefined) child.stdin.write(stdin); child.stdin.end(); } catch (e) {}
    });
  }
  // ---- surekli surec ----
  _env() { return safety.childEnv({ names: ['MERGEN_TR_STT_MODEL', 'MERGEN_SUPERTONIC_DIR'], extra: { PYTHONIOENCODING: 'utf-8', HF_HUB_OFFLINE: '1' } }); }
  _workerStart() {
    if (this.worker) return this.worker.ready;
    const w = { child: null, pending: new Map(), buf: '', seq: 0, idle: null, dead: false }; this.worker = w;
    const kill = () => { if (w.dead) return; w.dead = true; clearTimeout(w.idle); try { w.child.kill(); } catch (e) {} for (const p of w.pending.values()) p.reject(fail('TR_VOICE_WORKER_GONE')); w.pending.clear(); if (this.worker === w) this.worker = null; };
    w.kill = kill;
    w.ready = new Promise((resolve, reject) => {
      try { w.child = this.spawnImpl(this.python, ['-u', this.script, 'serve'], { env: this._env(), windowsHide: true, cwd: path.dirname(this.script), stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { kill(); return reject(fail('TR_VOICE_SPAWN_FAILED')); }
      const t = setTimeout(() => { kill(); reject(fail('TR_VOICE_WORKER_TIMEOUT')); }, LIMITS.workerStartMs);
      w.child.stdout.on('data', d => { w.buf += d.toString('utf8'); if (w.buf.length > 1e6) { kill(); return; } let i; while ((i = w.buf.indexOf('\n')) >= 0) { const line = w.buf.slice(0, i).trim(); w.buf = w.buf.slice(i + 1); if (!line) continue; let j = null; try { j = JSON.parse(line); } catch (e) { continue; }
        if (j.ready !== undefined) { clearTimeout(t); if (j.ready === true) resolve(w); else { kill(); reject(fail(String(j.error || 'TR_VOICE_ENGINE_MISSING').slice(0, 60))); } continue; }
        const p = w.pending.get(j.id); if (p) { w.pending.delete(j.id); p.resolve(j); } } });
      if (w.child.stderr) w.child.stderr.on('data', () => {});
      w.child.on('error', () => { clearTimeout(t); kill(); reject(fail('TR_VOICE_SPAWN_FAILED')); }); w.child.on('exit', () => { clearTimeout(t); kill(); reject(fail('TR_VOICE_WORKER_GONE')); });
    });
    w.ready.catch(() => {});
    if (!VoiceTr._exitHook) { VoiceTr._exitHook = true; process.once('exit', () => { for (const x of VoiceTr._workers) { try { x.stopWorker(); } catch (e) {} } }); } VoiceTr._workers.add(this);
    return w.ready;
  }
  async _workerSpeak(file, lang, text, voice) {
    const w = await this._workerStart(); clearTimeout(w.idle); const id = ++w.seq;
    const res = await new Promise((resolve, reject) => { const t = setTimeout(() => { w.pending.delete(id); w.kill(); reject(fail('TR_VOICE_WORKER_TIMEOUT')); }, LIMITS.workerReqMs);
      w.pending.set(id, { resolve: j => { clearTimeout(t); resolve(j); }, reject: e => { clearTimeout(t); reject(e); } });
      try { w.child.stdin.write(JSON.stringify({ id, out: file, lang, text, ...(voice ? { voice } : {}) }) + '\n'); } catch (e) { w.pending.delete(id); clearTimeout(t); w.kill(); reject(fail('TR_VOICE_WORKER_GONE')); } });
    if (!w.dead) { w.idle = setTimeout(() => w.kill(), this.idleMs); if (w.idle.unref) w.idle.unref(); }
    if (res.ok !== true) throw Object.assign(fail(String(res.error || 'TR_VOICE_FAILED').slice(0, 60)), { fromWorker: true });
    return res;
  }
  async _workerTranscribe(file, ext, lang, opts = {}) {
    const w = await this._workerStart(); clearTimeout(w.idle); const id = ++w.seq;
    const beam_size = opts.beam_size !== undefined ? opts.beam_size : (opts.short === false ? 5 : 1);
    const short = opts.short !== false;
    const res = await new Promise((resolve, reject) => { const t = setTimeout(() => { w.pending.delete(id); w.kill(); reject(fail('TR_VOICE_WORKER_TIMEOUT')); }, LIMITS.workerReqMs);
      w.pending.set(id, { resolve: j => { clearTimeout(t); resolve(j); }, reject: e => { clearTimeout(t); reject(e); } });
      try { w.child.stdin.write(JSON.stringify({ id, cmd: 'transcribe', in: file, lang: lang || 'tr', beam_size, short }) + '\n'); } catch (e) { w.pending.delete(id); clearTimeout(t); w.kill(); reject(fail('TR_VOICE_WORKER_GONE')); } });
    if (!w.dead) { w.idle = setTimeout(() => w.kill(), this.idleMs); if (w.idle.unref) w.idle.unref(); }
    if (res.ok !== true) throw Object.assign(fail(String(res.error || 'TR_VOICE_FAILED').slice(0, 60)), { fromWorker: true });
    return res;
  }
  stopWorker() { if (this.worker) this.worker.kill(); }
  workerStatus() { return { persistent: !!this.persistent && !this.workerOff, running: !!(this.worker && !this.worker.dead), idleMs: this.idleMs }; }
  async health() { if (this.testMode) return { ok: false, reason: 'TR_VOICE_TEST_MODE' }; if (!fs.existsSync(this.python) || !fs.existsSync(this.script)) return { ok: false, reason: 'TR_VOICE_NOT_INSTALLED' }; try { const j = await this._run(['health']); return { ok: j.ok === true, tts: j.tts, stt: j.stt, voice: j.voice, sttModel: j.sttModel, engine: 'supertonic_local', languages: Array.isArray(j.languages) ? j.languages.filter(l => LANGS.includes(l)) : [], network: false }; } catch (e) { return { ok: false, reason: e.code || 'TR_VOICE_FAILED' }; } }
  // audio: Buffer (tarayici kaydi: webm/ogg/wav). Doner: { text }
  async transcribe(audio, ext = '.webm', lang = null, opts = {}) {   // lang: verilmezse Turkce (eski davranis); video dinleme testi 'en' verir
    this._guard(); if (!Buffer.isBuffer(audio) || audio.length < 200) throw fail('TR_VOICE_AUDIO_REQUIRED'); if (audio.length > LIMITS.maxAudioBytes) throw fail('TR_VOICE_AUDIO_TOO_LARGE');
    if (!/^\.(webm|ogg|wav|mp4|m4a)$/.test(ext)) throw fail('TR_VOICE_AUDIO_TYPE'); const f = this._tmp(ext); this.busy = true;
    try {
      fs.writeFileSync(f, audio);
      let j = null;
      if (this.persistent && !this.workerOff) {
        try { j = await this._workerTranscribe(f, ext, lang, opts); }
        catch (e) {
          if (e.fromWorker) throw e;
          if (e.code === 'TR_VOICE_ENGINE_MISSING') this.workerOff = true;
          j = null;
          if (this.killed()) throw fail('KILL_SWITCH_ACTIVE');
        }
      }
      if (!j) j = await this._run(lang && LANGS.includes(lang) && lang !== 'tr' ? ['transcribe', f, lang] : ['transcribe', f]);
      this.calls.transcribe++;
      return { text: String(j.text || '').slice(0, 4000), language: lang && LANGS.includes(lang) ? lang : 'tr', audioSeconds: j.audioSeconds, seconds: j.seconds, provider: j.provider };
    }
    finally { this.busy = false; try { fs.unlinkSync(f); } catch (e) {} }
  }
  // Doner: { wav: Buffer, seconds }. voice: Mergen'in sesi (services/voice/voice-style.js; verilmezse kullanicinin secimi).
  async speak(text, lang = 'tr', opts = {}) {
    let voice = opts && opts.voice; if (!voice) { try { voice = require('./voice/voice-style').get(); } catch (e) { voice = null; } }
    if (voice && !require('./voice/voice-style').valid(voice)) throw fail('TR_VOICE_STYLE_INVALID');
    this._guard(); if (!LANGS.includes(lang)) throw fail('TR_VOICE_LANG_UNSUPPORTED'); const t = speakable(text); if (!t) throw fail('TR_VOICE_TEXT_REQUIRED'); if (t.length > LIMITS.maxChars) throw fail('TR_VOICE_TEXT_TOO_LONG');
    const f = this._tmp('.wav'); this.busy = true;
    try { let j = null;
      if (this.persistent && !this.workerOff && WORKER_LANGS.includes(lang)) { try { j = await this._workerSpeak(f, lang, t, voice); } catch (e) { if (e.fromWorker) throw e; if (e.code === 'TR_VOICE_ENGINE_MISSING') this.workerOff = true; j = null; try { fs.unlinkSync(f); } catch (x) {} if (this.killed()) throw fail('KILL_SWITCH_ACTIVE'); } }
      if (!j) j = await this._run(lang === 'tr' ? ['speak', f] : ['speak', f, lang], Buffer.from(t, 'utf8'), voice); const wav = fs.readFileSync(f); if (wav.length > LIMITS.maxWavBytes || wav.toString('ascii', 0, 4) !== 'RIFF') throw fail('TR_VOICE_INVALID_RESPONSE'); this.calls.speak++; return { wav, seconds: j.seconds, provider: j.provider, voice: j.voice || voice, lang }; }
    finally { this.busy = false; try { fs.unlinkSync(f); } catch (e) {} }
  }
}
VoiceTr._workers = new Set(); VoiceTr._exitHook = false;
module.exports = VoiceTr; module.exports.LIMITS = LIMITS; module.exports.LANGS = LANGS; module.exports.WORKER_LANGS = WORKER_LANGS; module.exports.speakable = speakable;
