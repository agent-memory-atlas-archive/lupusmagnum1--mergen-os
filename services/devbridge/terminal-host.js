// Mergen OS - Gomulu terminal alt sureci (terminal-host/1). Kullanici karari 2026-10-25 (node-pty@1.1.0).
// node-pty YALNIZ bu ayri Node surecinde yuklenir: Windows'taki acik hatalar (#983 ikinci kill, #976 olmus pty'ye yazma,
// #951 kapanista cikis geri cagrisi) sureci dusururse Mergen ana sureci etkilenmez. Tek kill; yazmadan once durum denetimi.
// Ana surecle yalniz IPC: open / in / resize / kill gelir; ready / out / exit / error gider. Ust surec koparsa kabuk kapanir.
// Ortam ust surecten zaten suzulmus gelir (safety.childEnv); burada ek degisken eklenmez, cikti saklanmaz.
'use strict';
let term = null, alive = false, ended = false;
const send = m => { try { if (process.connected) process.send(m); } catch (e) {} };
const clamp = (v, lo, hi, d) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
function shutdown(code) {
  if (ended) return; ended = true;
  if (term && alive) { alive = false; try { term.kill(); } catch (e) {} }
  setTimeout(() => process.exit(code || 0), 60);
}
function open(m) {
  let lib; try { lib = require(typeof m.lib === 'string' && m.lib ? m.lib : 'node-pty'); } catch (e) { send({ t: 'error', code: 'TERM_PTY_MISSING' }); return shutdown(1); }
  try { term = lib.spawn(String(m.file), Array.isArray(m.args) ? m.args.map(String) : [], { name: 'xterm-256color', cols: clamp(m.cols, 20, 400, 100), rows: clamp(m.rows, 5, 200, 30), cwd: String(m.cwd), env: process.env, useConpty: true }); }
  catch (e) { send({ t: 'error', code: 'TERM_SPAWN_FAILED' }); return shutdown(1); }
  alive = true;
  term.onData(d => send({ t: 'out', d: String(d) }));
  term.onExit(e => { alive = false; send({ t: 'exit', code: e && Number.isFinite(e.exitCode) ? e.exitCode : null }); shutdown(0); });
  send({ t: 'ready' });
}
process.on('message', m => {
  if (!m || typeof m !== 'object' || ended) return;
  if (m.t === 'open') { if (!term) open(m); }
  else if (m.t === 'in') { if (term && alive && typeof m.d === 'string') { try { term.write(m.d); } catch (e) {} } }
  else if (m.t === 'resize') { if (term && alive) { try { term.resize(clamp(m.cols, 20, 400, 100), clamp(m.rows, 5, 200, 30)); } catch (e) {} } }
  else if (m.t === 'kill') shutdown(0);
});
process.on('disconnect', () => shutdown(0));
process.on('uncaughtException', () => shutdown(1));
