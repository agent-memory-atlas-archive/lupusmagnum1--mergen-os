#!/usr/bin/env node
// Mergen OS - Salt-okunur tani ve saglik CLI'i (mergen doctor; J4).
// Kullanim: node scripts/mergen-doctor.js [--json]
// Cikis kodu: 0 = TAMAM, 1 = UYARI, 2 = HATA. Mergen kapaliyken de dosya kontrolleriyle calisir.
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 3000);
const BASE = `http://127.0.0.1:${PORT}`;

function redactLine(line, maxLen = 120) {
  let s = String(line || '').replace(/[\r\n]+/g, ' ').trim();
  try { s = require('../services/core/secret-scanner').redact(s); } catch (e) {}
  return s.slice(0, maxLen);
}

async function fetchJson(pathname, timeoutMs = 2500) {
  try {
    const r = await fetch(BASE + pathname, { signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return { _err: 'HTTP ' + r.status };
    return await r.json();
  } catch (e) {
    return null;
  }
}

function readLatestTestReport(root = ROOT) {
  const f = path.join(root, 'data', 'reports', 'tests-latest.json');
  if (!fs.existsSync(f)) return null;
  try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; }
}

function readLatestBackup(root = ROOT) {
  const dir = path.join(root, 'backups', 'manual');
  if (!fs.existsSync(dir)) return null;
  try {
    const subs = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort().reverse();
    for (const s of subs) {
      const mf = path.join(dir, s, 'manifest.json');
      if (fs.existsSync(mf)) {
        const j = JSON.parse(fs.readFileSync(mf, 'utf8'));
        return { dir: s, ...j };
      }
    }
  } catch (e) {}
  return null;
}

function readRecentLogErrors(root = ROOT, maxLines = 5) {
  const f = path.join(root, 'logs', 'mergen.log');
  if (!fs.existsSync(f)) return [];
  try {
    const lines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
    const tail = lines.slice(-500);
    const errs = tail.filter(l => /\b(HATA|ERROR|Uncaught|FATAL)\b/i.test(l)).slice(-maxLines);
    return errs.map(l => redactLine(l, 120));
  } catch (e) {
    return [];
  }
}

function readFreeDiskGb(root = ROOT) {
  try {
    if (typeof fs.statfsSync === 'function') {
      const st = fs.statfsSync(root);
      return Math.round((Number(st.bavail) * Number(st.bsize)) / (1024 ** 3) * 10) / 10;
    }
  } catch (e) {}
  return null;
}

function readGitDirtyCount(root = ROOT) {
  try {
    const out = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8', timeout: 4000, windowsHide: true });
    return out.split(/\r?\n/).filter(Boolean).length;
  } catch (e) {
    return null;
  }
}

// Saf degerlendirici: snapshot -> { checks: [{id, level, detail}], exitCode }
function evaluateSnapshot(snap = {}, { now = new Date() } = {}) {
  const checks = [];
  const add = (id, level, detail) => checks.push({ id, level, detail });

  // 1. Port / HUD durumu
  if (snap.status && !snap.status._err) {
    add('hud', 'TAMAM', `HUD port ${PORT} açık ve yanıt veriyor.`);
  } else {
    add('hud', 'UYARI', `Mergen HUD (port ${PORT}) yanıt vermiyor (kapalı olabilir); dosya kontrolleri sürüyor.`);
  }

  // 2. Kill / Duraklat
  const g = snap.guard || (snap.status && snap.status.guard) || (snap.remoteSummary ? { killSwitch: snap.remoteSummary.killSwitch, paused: snap.remoteSummary.paused } : null);
  if (g) {
    if (g.killSwitch) add('guard', 'UYARI', 'Kill switch AÇIK (tüm otomasyonlar durdurulmuş).');
    else if (g.paused) add('guard', 'UYARI', 'Sistem DURAKLATILMIŞ (/duraklat); yazan eylemler bekletiliyor.');
    else add('guard', 'TAMAM', 'Kill switch kapalı, sistem aktif.');
  } else if (snap.status && !snap.status._err) {
    add('guard', 'TAMAM', 'Güvenlik özeti API\'den alınamadı (kill switch varsayılan kapalı).');
  } else {
    add('guard', 'TAMAM', 'Güvenlik durumu çevrimdışı (Mergen kapalı).');
  }

  // 3. Calisan / bekleyen isler
  if (snap.jobs && !snap.jobs._err) {
    const runN = (snap.jobs.running || []).length;
    const qN = (snap.jobs.queued || []).length;
    add('jobs', qN > 5 ? 'UYARI' : 'TAMAM', `Çalışan iş: ${runN}, sırada: ${qN}.`);
  }

  // 4. Yarida kalanlar (J1)
  const iw = Array.isArray(snap.interrupted) ? snap.interrupted : [];
  if (iw.length > 0) add('interrupted', 'UYARI', `${iw.length} yarıda kalan iş çözüm bekliyor (/approvals).`);
  else add('interrupted', 'TAMAM', 'Yarıda kalan iş yok.');

  // 5. Son test sonucu
  if (snap.testReport && typeof snap.testReport === 'object' && !Array.isArray(snap.testReport)) {
    const rawFail = Number(snap.testReport.fail ?? 0);
    const failedLen = Array.isArray(snap.testReport.failed) ? snap.testReport.failed.length : 0;
    const fail = Math.max(Number.isFinite(rawFail) ? rawFail : 0, failedLen);
    const rawPass = Number(snap.testReport.pass ?? snap.testReport.passed ?? 0);
    const pass = Number.isFinite(rawPass) ? rawPass : 0;
    const at = snap.testReport.finished || snap.testReport.generatedAt || snap.testReport.ts || snap.testReport.started || 'bilinmiyor';
    add('tests', fail > 0 ? 'HATA' : 'TAMAM', `Son test sonucu (${String(at).slice(0, 16)}): ${pass} geçti, ${fail} başarısız.`);
  } else {
    add('tests', 'UYARI', 'Son test sonucu bulunamadı (npm run test:report çalıştırılabilir).');
  }

  // 6. Son dogrulamali yedek yasi
  if (snap.backup && snap.backup.created) {
    const ageDays = Math.floor((now.getTime() - Date.parse(snap.backup.created)) / (24 * 3600e3));
    const okInt = snap.backup.snapshot ? snap.backup.snapshot.integrity === 'ok' : snap.backup.ok !== false;
    if (!okInt) add('backup', 'HATA', `Son yedek (${snap.backup.dir}) bütünlük kontrolünden geçmemiş.`);
    else if (ageDays > 7) add('backup', 'UYARI', `Son yedek ${ageDays} gün önce (${snap.backup.dir}).`);
    else add('backup', 'TAMAM', `Son yedek ${ageDays} gün önce (${snap.backup.dir}, bütünlük ok).`);
  } else {
    add('backup', 'UYARI', 'Doğrulamalı yedek manifesti bulunamadı.');
  }

  // 7. Dosya dizini
  if (snap.filesIndex && !snap.filesIndex._err) {
    add('files_index', 'TAMAM', `Dosya dizini: ${snap.filesIndex.indexedFiles || 0} belge, sırada ${snap.filesIndex.queued || 0}.`);
  }

  // 8. Business ozeti
  if (snap.business && !snap.business._err) {
    const c = snap.business.counts || {};
    add('business', 'TAMAM', `Business (${snap.business.slug || 'aktif'}): ${c.products || 0} ürün, ${c.certificates || 0} sertifika, ${c.unverifiedPriceItems || 0} doğrulanmamış fiyat.`);
  }

  // 9. Son log hatalari (redakte, <=120 karakter)
  const errs = (Array.isArray(snap.logErrors) ? snap.logErrors : []).map(l => redactLine(l, 120));
  if (errs.length > 0) add('logs', 'UYARI', `Son günlükte ${errs.length} hata satırı: ${errs[errs.length - 1]}`);
  else add('logs', 'TAMAM', 'Son günlükte hata satırı yok.');

  // 10. Bos disk alani
  if (snap.freeDiskGb != null) {
    if (snap.freeDiskGb < 2) add('disk', 'HATA', `Boş disk alanı kritik: ${snap.freeDiskGb} GB.`);
    else if (snap.freeDiskGb < 10) add('disk', 'UYARI', `Boş disk alanı düşük: ${snap.freeDiskGb} GB.`);
    else add('disk', 'TAMAM', `Boş disk alanı: ${snap.freeDiskGb} GB.`);
  }

  // 11. Git durumu
  if (snap.gitDirty != null) {
    add('git', snap.gitDirty > 0 ? 'UYARI' : 'TAMAM', snap.gitDirty > 0 ? `Commit edilmemiş ${snap.gitDirty} dosya var.` : 'Çalışma ağacı temiz.');
  }

  const hasErr = checks.some(c => c.level === 'HATA');
  const hasWarn = checks.some(c => c.level === 'UYARI');
  const exitCode = hasErr ? 2 : hasWarn ? 1 : 0;
  return { generatedAt: now.toISOString(), exitCode, checks };
}

function formatText(report) {
  const lines = [`Mergen Doctor (${report.generatedAt.slice(0, 19)})`];
  for (const c of report.checks) {
    lines.push(`[${c.level.padEnd(5)}] ${c.id.padEnd(12)} ${c.detail}`);
  }
  lines.push(`Sonuç: ${report.exitCode === 0 ? 'TAMAM' : report.exitCode === 1 ? 'UYARI' : 'HATA'} (çıkış=${report.exitCode})`);
  return lines.join('\n');
}

async function runDoctor({ root = ROOT, jsonOut = false } = {}) {
  const status = await fetchJson('/api/status');
  const remoteSummary = status ? await fetchJson('/api/remote/summary') : null;
  const jobs = status ? await fetchJson('/api/jobs') : null;
  const intr = status ? await fetchJson('/api/interrupted') : null;
  const filesIndex = status ? await fetchJson('/api/files-index') : null;
  let business = null;
  if (status) {
    const comps = await fetchJson('/api/business/companies');
    if (comps && Array.isArray(comps.companies) && comps.companies.length) {
      const active = comps.companies.find(x => x.id === comps.activeId) || comps.companies[0];
      const detail = await fetchJson('/api/business/company/' + encodeURIComponent(active.slug));
      if (detail && detail.counts) business = { slug: active.slug, counts: detail.counts };
    }
  }
  const snap = {
    status,
    remoteSummary,
    jobs,
    interrupted: intr && Array.isArray(intr.items) ? intr.items : [],
    filesIndex,
    business,
    testReport: readLatestTestReport(root),
    backup: readLatestBackup(root),
    logErrors: readRecentLogErrors(root),
    freeDiskGb: readFreeDiskGb(root),
    gitDirty: readGitDirtyCount(root),
  };
  const report = evaluateSnapshot(snap);
  if (jsonOut) console.log(JSON.stringify(report, null, 2));
  else console.log(formatText(report));
  return report;
}

if (require.main === module) {
  const jsonOut = process.argv.includes('--json');
  runDoctor({ jsonOut }).then(r => process.exit(r.exitCode)).catch(e => { console.error(e.message); process.exit(2); });
}

module.exports = { redactLine, readLatestTestReport, evaluateSnapshot, formatText, runDoctor };
