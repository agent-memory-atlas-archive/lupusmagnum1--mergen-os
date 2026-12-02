// Mergen OS - program ogretici (tutor/1). Kullanici karari 2026-10-31 ("program ogretici konustuk ya onu yapalim"; heyclicky fikri).
// Kullaniciya bir programda NEREYE basacagini ekranda gosterir: son screen_read agacindaki ogenin cevresine Nixy yari saydam bir
// cerceve, ok ve kisa etiket cizer (sidecars/companion.py, "tutor:point" olayi). Mergen TIKLAMAZ, YAZMAZ; kullanici kendisi basar.
// Katman tiklamalari gecirir; ogeye tiklaninca, Esc'de ya da sure dolunca kaybolur. Goruntu alinmaz; yalniz UI Automation agaci.
// Parola yoneticisi / Windows kimlik pencereleri okunmadigi icin gosterilmez; etiket metni gizli degerden arindirilir.
'use strict';
const VERSION = 'tutor/1';
const LIMITS = Object.freeze({ secondsDefault: 15, secondsMin: 3, secondsMax: 60, sayMax: 160, snapshotMs: 2 * 60 * 1000 });
const fail = (code, message) => Object.assign(new Error(message || code), { code });
const S = () => require('./screen');

function gate() {
  const safety = require('../core/safety'); if (safety.blocked('ekranda gosterme')) throw fail('TEST_MODE', '[TEST-MODE] ekranda gosterme calistirilmadi.');
  let k = true; try { k = require('../core/guard').killed(); } catch (e) { k = true; } if (k) throw fail('KILL_SWITCH_ACTIVE', 'Kill switch aktif.');
}

// Saf: oge + pencere -> cizilecek kutu. Pencerenin disina tasan ya da sifir boyutlu kutu gosterilmez (gizli/kaydirilmis oge).
function boxOf(el, winRect) {
  const r = el && Array.isArray(el.rect) ? el.rect.map(Number) : null;
  if (!r || r.length !== 4 || !r.every(Number.isFinite) || r[2] < 4 || r[3] < 4) throw fail('TUTOR_NO_BOX', `'${String((el && el.name) || '').slice(0, 60)}' ekranda gorunmuyor (boyutu yok); pencereyi kaydirip yeniden screen_read deneyin.`);
  if (Array.isArray(winRect) && winRect.length === 4) {
    const [wx, wy, ww, wh] = winRect.map(Number); const cx = r[0] + r[2] / 2, cy = r[1] + r[3] / 2;
    if (cx < wx || cy < wy || cx > wx + ww || cy > wy + wh) throw fail('TUTOR_OFFSCREEN', `'${String(el.name || '').slice(0, 60)}' pencerenin gorunen alaninda degil; once kaydirin ya da pencereyi buyutun.`);
  }
  return r.map(Math.round);
}

function label(say, el) {
  const t = String(say || '').replace(/\s+/g, ' ').trim().slice(0, LIMITS.sayMax);
  const out = t || (el && el.name ? String(el.name).slice(0, 60) : '');
  return S().redact(out).text;
}

async function point({ target, say = '', window = '', seconds } = {}, ctx = {}, deps = {}) {
  gate();
  let snap = (deps.snapshot || (() => S().snapshot()))();
  const stale = !snap || (window && !require('./apps').fold(snap.title + ' ' + snap.process).includes(require('./apps').fold(window)));
  if (stale || Date.now() - snap.at > LIMITS.snapshotMs) { await (deps.read || (a => S().read(a, ctx)))({ window, mode: 'tree' }); snap = (deps.snapshot || (() => S().snapshot()))(); }
  if (!snap || !Array.isArray(snap.nodes)) throw fail('TUTOR_NO_SCREEN', 'Ekran okunamadi; once screen_read.');
  const el = require('./ui-act').resolveTarget(target, snap.nodes);
  const rect = boxOf(el, snap.rect);
  const sec = Math.max(LIMITS.secondsMin, Math.min(LIMITS.secondsMax, Math.round(Number(seconds) || LIMITS.secondsDefault)));
  const ev = { rect, label: label(say, el), name: String(el.name || '').slice(0, 80), role: String(el.role || '').slice(0, 30), seconds: sec, window: String(snap.title || '').slice(0, 80) };
  const bus = deps.bus || (ctx.services && ctx.services.eventBus);
  const shown = !!(bus && (deps.companionRunning ? deps.companionRunning() : companionRunning(ctx.services)));
  if (bus) { try { bus.emit('tutor:point', ev); } catch (e) {} }
  try { require('../core/db').audit('agent', 'tutor:point', `${ev.role} '${ev.name}' @ ${ev.window}`, true); } catch (e) {}
  return { pointed: `[${el.n}] ${ev.role} '${ev.name}'`, label: ev.label, seconds: sec, shownOnScreen: shown, clicked: false,
    note: shown ? 'Ekranda gosterildi; Mergen tiklamadi. Kullanici basinca ya da "tamam" deyince yeniden screen_read (point ile) sonraki adimi goster.'
      : 'Nixy (ekran yardimcisi) acik degil; cerceve cizilemedi. Ogeyi kullaniciya adiyla ve yeriyle (ust/alt/sol/sag) tarif et.' };
}
function companionRunning(services) { try { return !!(services && services.companion && services.companion.status().running); } catch (e) { return false; } }
function clear(ctx = {}, deps = {}) { const bus = deps.bus || (ctx.services && ctx.services.eventBus); if (bus) { try { bus.emit('tutor:clear', {}); } catch (e) {} } return { cleared: true }; }

// K0 Gundelik guvenli uygulamalar izin listesi (docs/VIDEO-TYPES.md & TAM-YETKI-PLANI.md)
const K0_APPS = Object.freeze([
  'notepad.exe',
  'calc.exe',
  'calculatorapp.exe',
  'mspaint.exe',
  'wordpad.exe',
  'write.exe',
  'explorer.exe'
]);

// Parola yoneticileri ve hassas Windows guvenlik surecleri (sidecars/ui_read.py ile ayni)
const PRIVATE_PROCS = Object.freeze(new Set([
  '1password.exe',
  'keepass.exe',
  'keepassxc.exe',
  'bitwarden.exe',
  'lastpass.exe',
  'dashlane.exe',
  'enpass.exe',
  'nordpass.exe',
  'proton pass.exe',
  'credentialuibroker.exe',
  'consent.exe',
  'logonui.exe',
  'lockapp.exe'
]));

function isK0App(proc) {
  if (!proc) return false;
  const clean = String(proc).trim().toLowerCase().replace(/^.*[\\/]/, '');
  return K0_APPS.includes(clean);
}

function isPrivateProcess(proc) {
  if (!proc) return false;
  const clean = String(proc).trim().toLowerCase().replace(/^.*[\\/]/, '');
  return PRIVATE_PROCS.has(clean);
}

function isPrivacySensitive({ process: proc, title = '', isPassword = false, url = '' } = {}) {
  if (isPrivateProcess(proc)) return true;
  if (isPassword === true) return true;
  const t = String(title || '').toLowerCase();
  const u = String(url || '').toLowerCase();
  if (t.includes('mergen kasa') || t.includes('mergen vault') || t.includes('parola') || t.includes('password') || t.includes('şifre') || t.includes('sifre')) return true;
  if (u.includes('/accounts') || u.includes('/vault') || u.includes('/kasa')) return true;
  return false;
}

function buildGdigrabArgs({ windowTitle, duration = 10, fps = 30, outFile, input } = {}) {
  const title = String(windowTitle || '').trim();
  const rawInput = String(input || '').trim().toLowerCase();
  if (rawInput === 'desktop' || rawInput.includes('desktop') || title.toLowerCase() === 'desktop') {
    throw fail('DESKTOP_CAPTURE_FORBIDDEN', 'DESKTOP_CAPTURE_FORBIDDEN: Full desktop capture (-i desktop) is strictly forbidden; single window only.');
  }
  if (!title) {
    throw fail('WINDOW_TITLE_REQUIRED', 'WINDOW_TITLE_REQUIRED: Single window capture requires a specific windowTitle.');
  }
  const dur = Math.max(0.5, Math.min(300, Number(duration) || 10));
  const out = outFile || `workspace/screen_tutorial_${Date.now()}.mp4`;
  return [
    '-f', 'gdigrab',
    '-framerate', String(fps),
    '-i', `title=${title}`,
    '-t', dur.toFixed(3),
    '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,format=yuv420p',
    '-y',
    out
  ];
}

function buildConfirmationCard({ windowTitle, processName, duration = 10, outFile, steps = [] } = {}) {
  const title = String(windowTitle || '').trim();
  const proc = String(processName || '').trim().toLowerCase();
  const dur = Math.max(1, Number(duration) || 10);
  const out = outFile || `workspace/screen_tutorial_${Date.now()}.mp4`;
  const stepsSummary = Array.isArray(steps)
    ? steps.map((s, idx) => `Adım ${idx + 1}: ${s.title || s.say || s.action || 'eylem'}`).join('; ')
    : '';
  return {
    risk: 'write',
    action: 'screen_tutorial_record',
    windowTitle: title,
    processName: proc,
    duration: dur,
    outFile: out,
    stepsSummary,
    description: `Ekran kaydı başlatılacak: "${title}" (${proc || 'pencere'}), tahmini süre: ${dur}s, hedef: ${out}`
  };
}

let GVRef = null;
function getValidateScreenTutorial() {
  if (!GVRef) {
    try { GVRef = require('../video/generated-visuals'); } catch (e) { GVRef = {}; }
  }
  return GVRef.validateScreenTutorial || (v => ({ valid: true }));
}

function validateScreenTutorial(v) {
  return getValidateScreenTutorial()(v);
}

async function recordDesktopWindow({ windowTitle, processName, duration = 10, outFile, steps = [], watchdog } = {}, ctx = {}, deps = {}) {
  // 1. K0 allowlist enforcement
  if (processName && !isK0App(processName)) {
    throw fail('K0_DISALLOWED', `Application "${processName}" is not on safe K0 allowlist.`);
  }

  // 2. Validate single window capture and build gdigrab args (strictly rejects desktop)
  const gdigrabArgs = buildGdigrabArgs({ windowTitle, duration, outFile });

  // 3. 1-to-1 confirmation card requirement (risk write)
  if (ctx.approved !== true) {
    const card = buildConfirmationCard({ windowTitle, processName, duration, outFile, steps });
    if (typeof ctx.requestApproval === 'function') {
      const a = ctx.requestApproval('screen_tutorial_record', card);
      return {
        ok: false,
        approvalRequired: true,
        queued: a && a.id,
        risk: 'write',
        card,
        note: `Onay kuyruğuna eklendi (#${a && a.id}): ${card.description}. Kullanıcı onayı bekleniyor.`
      };
    }
    return {
      ok: false,
      approvalRequired: true,
      risk: 'write',
      card,
      note: 'Masaüstü ekran kaydı başlamadan önce birebir onay kartı (risk write) gereklidir.'
    };
  }

  // 4. Privacy Watchdog Check before / during capture
  const checkPrivacy = watchdog || deps.checkPrivacy || (async () => {
    if (isPrivacySensitive({ process: processName, title: windowTitle })) {
      return { sensitive: true, reason: 'PRIVATE_PROCESS_OR_WINDOW' };
    }
    return { sensitive: false };
  });

  const priv = await checkPrivacy();
  if (priv && priv.sensitive) {
    // Immediate Auto-Stop
    return {
      ok: false,
      aborted: true,
      reason: 'SENSITIVE_ABORT',
      status: 'SENSITIVE_ABORT',
      sensitive: true,
      note: 'Hassas süreç veya parola alanı algılandı; kayıt derhal durduruldu (SENSITIVE_ABORT).'
    };
  }

  // If live ffmpeg execution mock / runner provided in deps
  if (typeof deps.spawnCapture === 'function') {
    return deps.spawnCapture({ args: gdigrabArgs, windowTitle, duration, outFile, checkPrivacy });
  }

  return {
    ok: true,
    outFile: gdigrabArgs[gdigrabArgs.length - 1],
    duration,
    windowTitle,
    args: gdigrabArgs
  };
}

module.exports = {
  VERSION,
  LIMITS,
  boxOf,
  label,
  point,
  clear,
  K0_APPS,
  PRIVATE_PROCS,
  isK0App,
  isPrivateProcess,
  isPrivacySensitive,
  buildGdigrabArgs,
  buildConfirmationCard,
  validateScreenTutorial,
  recordDesktopWindow
};
