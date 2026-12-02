// Mergen OS - Guvenli Test Modu ve yan etki kapisi.
// MERGEN_TEST_MODE=1 yalnizca calisan surecin ortaminda tanimliysa etkilidir (kalici ayar yazilmaz).
// Test modunda dis yazma, bildirim, trade, workflow, yedek, render ve disk/DB yazimlari engellenir; her engel [TEST-MODE] ile loglanir.

const TEST_MODE = process.env.MERGEN_TEST_MODE === '1';

let bus = null;
const seen = new Map();
function attach(eventBus) { bus = eventBus; }
// Olay yolu (yalniz bildirim icin; ornek: winget yonetici izni uyarisi). Bagli degilse null.
function eventBus() { return bus; }

// Ayni engel mesajini dakikada bir kez loglar (log seli olmasin)
function log(message) {
  const now = Date.now(); const last = seen.get(message) || 0;
  if (now - last < 60e3) return; seen.set(message, now);
  const line = '[TEST-MODE] ' + message;
  try { if (bus) return bus.emit('system:log', { message: line }); } catch (e) {}
  console.log(line);
}

// Test modunda true doner ve engeli loglar. Kullanim: if (blocked('telegram.send')) return;
function blocked(what) {
  if (!TEST_MODE) return false;
  log(`${what} engellendi.`);
  return true;
}

// Test modunda istisna atar (await edilen yan etkili islemler icin)
function assertAllowed(what) {
  if (blocked(what)) throw new Error(`[TEST-MODE] ${what} test modunda engellendi.`);
}

// Kill switch veya test modu: yan etkili isleme izin var mi
function sideEffectAllowed(what) {
  if (blocked(what)) return false;
  try { if (require('./guard').killed()) { if (bus) bus.emit('system:log', { message: `[GUVENLIK] Kill switch aktif: ${what} calistirilmadi.` }); return false; } } catch (e) { return false; }
  return true;
}

// Cocuk surec ortami: process.env tamamen aktarilmaz. Sadece teknik olarak gerekli adlar + acikca istenenler.
// Gerekce listesi: policies/SAFE-MODE-NOTES.md
const BASE_ENV = ['SystemRoot', 'SYSTEMROOT', 'windir', 'WINDIR', 'SystemDrive', 'ComSpec', 'COMSPEC', 'PATH', 'Path', 'PATHEXT', 'TEMP', 'TMP',
  'USERPROFILE', 'HOME', 'HOMEDRIVE', 'HOMEPATH', 'USERNAME', 'USERDOMAIN', 'COMPUTERNAME', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'ProgramData',
  'ProgramFiles', 'ProgramFiles(x86)', 'ProgramW6432', 'CommonProgramFiles', 'CommonProgramFiles(x86)', 'PUBLIC', 'ALLUSERSPROFILE',
  'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'PROCESSOR_IDENTIFIER', 'OS', 'LANG', 'LC_ALL', 'TZ',
  'PYTHONIOENCODING', 'PYTHONUTF8', 'CUDA_VISIBLE_DEVICES', 'NVIDIA_VISIBLE_DEVICES', 'CUDA_DEVICE_ORDER', 'GGML_CUDA_DEVICE', 'GGML_CUDA_FORCE_DEVICE', 'DXGI_GPU_PREFERENCE', 'STUDIO_GPU', 'STUDIO_ENCODER', 'SDCPP_BACKEND', 'HF_HOME', 'HF_HUB_OFFLINE', 'TORCH_HOME', 'PLAYWRIGHT_BROWSERS_PATH',
  'IMAGEIO_FFMPEG_EXE', 'FFMPEG_BINARY', 'MERGEN_HOME', 'MERGEN_TEST_MODE', 'PSModulePath', 'PROCESSOR_LEVEL', 'PROCESSOR_REVISION'];
const SECRET_NAME = /(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|COOKIE|SESSION|PRIVATE|AUTH)/i;

// names: ek izinli degisken adlari; prefixes: ek izinli onekler (yalnizca gizli olmayan adlar);
// secrets: cocugun calismasi icin zorunlu gizli adlar (acikca listelenmeli); extra: dogrudan eklenecek degerler.
function childEnv({ names = [], prefixes = [], secrets = [], extra = {} } = {}) {
  const out = {};
  for (const k of [...BASE_ENV, ...names]) if (process.env[k] !== undefined && !SECRET_NAME.test(k)) out[k] = process.env[k];
  for (const [k, v] of Object.entries(process.env)) if (prefixes.some(p => k.startsWith(p)) && !SECRET_NAME.test(k)) out[k] = v;
  for (const k of secrets) if (process.env[k] !== undefined) out[k] = process.env[k];
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== null) out[k] = String(v);
  return out;
}

module.exports = { TEST_MODE, attach, eventBus, log, blocked, assertAllowed, sideEffectAllowed, childEnv, BASE_ENV, SECRET_NAME };
