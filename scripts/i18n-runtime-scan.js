#!/usr/bin/env node
// Mergen OS - i18n runtime leak scanner (scripts/i18n-runtime-scan.js).
// Ingilizce modda HUD sayfalarini ve dinamik uclari tarar, kod/log bloklari haric Turkce sizintilarini denetler.
// Rapor: data/reports/i18n-runtime-latest.json
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const HUD = path.join(ROOT, 'apps', 'hud');
const ASSETS = path.join(HUD, 'assets');
const REPORT_DIR = path.join(ROOT, 'data', 'reports');
const REPORT_FILE = path.join(REPORT_DIR, 'i18n-runtime-latest.json');

const tryReq = p => { try { return require(p); } catch (e) { return null; } };

const I = require(path.join(ASSETS, 'hud-i18n.js'));
const PAIRS = tryReq(path.join(ASSETS, 'hud-i18n-pages.js')) || [];
I.addPairs(PAIRS);
const TR_ROWS = ((tryReq(path.join(ASSETS, 'hud-i18n-tr.js')) || {}).ROWS) || [];
I.addSource(TR_ROWS);

const OWN = { 'welcome.html': 'welcome-i18n.js' };
function ownTranslate(file, text) {
  if (!OWN[file]) return null;
  const m = tryReq(path.join(ASSETS, OWN[file]));
  const rows = m && (m.ROWS || (Array.isArray(m) ? m : null));
  if (!rows) return null;
  const target = String(text || '').replace(/\s+/g, ' ').trim().toLowerCase();
  for (const r of rows) {
    if (Array.isArray(r) && r[0] && String(r[0]).replace(/\s+/g, ' ').trim().toLowerCase() === target) {
      return r[0]; // English
    }
    if (Array.isArray(r) && r[1] && String(r[1]).replace(/\s+/g, ' ').trim().toLowerCase() === target) {
      return r[0]; // English
    }
  }
  return null;
}

const SKIP_RE = /^[\s\d.,:;!?%/+\-–—()·•→←↺✓✗×#@*'"`|<>=/{}\[\]&$^~_]+$/;

const NATIVE_LANG_NAMES = new Set([
  'english', 'türkçe', 'español', 'français', 'deutsch', 'italiano',
  'português', 'русский', 'العربية', '日本語', '한국어', '简体中文'
]);

const ALLOWED_TOKENS = new Set([
  'mergen', 'nixy', 'denizli', 'gemini', 'openai', 'anthropic', 'claude', 'openrouter',
  'vertex', 'groq', 'ollama', 'deepseek', 'codex', 'gumroad', 'youtube', 'tiktok',
  'instagram', 'x', 'twitter', 'github', 'discord', 'telegram', 'slack', 'notion',
  'obsidian', 'anki', 'tombstone', 'purge', 'esc', 'ctrl', 'alt', 'shift', 'space',
  'enter', 'tab', 'api', 'url', 'uri', 'id', 'json', 'yaml', 'toml', 'css', 'html',
  'js', 'py', 'sh', 'ps1', 'usd', 'gbp', 'eur', 'try', 'llm', 'tts', 'stt', 'vad',
  'ocr', 'gui', 'hud', 'os', 'pc', 'qr', 'iso', 'sha256', 'md5', 'gpu', 'cpu', 'ram'
]);

const TR_CHARS = /[ğĞışŞçÇöÖüÜİ]/;
const TR_WORDS = /\b(yok|var|ve|ile|icin|once|kalici|silme|gonderilmez|asla|yalnizca|yalniz|aktif|bulut|yerel|katman|karantina|saklama|gun|ozet|manuel|dosya|kanit)\b/i;
const ENGLISH_STOP_WORDS = /\b(the|a|an|is|are|was|were|in|on|at|to|for|with|by|from|of|and|or|not|it|its|this|that|you|your|we|our|all|can|will|has|have|had|any|each|per|when|then|after|before)\b/i;

function hasLeak(str) {
  const s = String(str || '').trim();
  if (s.length < 2 || SKIP_RE.test(s)) return false;
  if (/^https?:\/\//i.test(s)) return false;

  const lower = s.toLowerCase();
  if (ALLOWED_TOKENS.has(lower) || NATIVE_LANG_NAMES.has(lower)) return false;

  // Check Turkish specific characters
  if (TR_CHARS.test(s)) {
    // If it's a known language selector option like "Türkçe" or "Français"
    if (NATIVE_LANG_NAMES.has(lower)) return false;
    return true;
  }

  // Remove English contractions (e.g. "I've", "we've", "don't", "it's") before word checking
  const cleanStr = s.replace(/'[a-zA-Z]+/g, ' ');

  // Word level check for ASCII keywords
  const words = cleanStr.split(/[^A-Za-z0-9_]+/).filter(Boolean);
  for (const w of words) {
    const lw = w.toLowerCase();
    if (ALLOWED_TOKENS.has(lw) || NATIVE_LANG_NAMES.has(lw)) continue;

    // "once" in English means "one time". If the sentence contains standard English stop words, it's English "once".
    if (lw === 'once') {
      if (ENGLISH_STOP_WORDS.test(cleanStr)) continue;
    }

    // "ve" in Turkish is "and". If isolated ", ve " inside a translated English block:
    if (lw === 've') {
      if (ENGLISH_STOP_WORDS.test(cleanStr) && cleanStr.split(/\s+/).length > 10) continue;
    }

    if (TR_WORDS.test(w)) return true;
  }
  return false;
}

function extractStrings(html) {
  const out = new Set();

  // Strip non-translatable / code / style / skip blocks
  let body = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<pre[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<code[\s\S]*?<\/code>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*\bdata-i18n-skip\b[^>]*>[\s\S]*?<\/[^>]+>/gi, ' ')
    .replace(/<div[^>]*\bid=["']thread["'][^>]*>[\s\S]*?<\/div>/gi, ' ')
    .replace(/<div[^>]*\bclass=["'][^"']*?\bmsg\b[^"']*?["'][^>]*>[\s\S]*?<\/div>/gi, ' ')
    .replace(/<div[^>]*\bid=["']log["'][^>]*>[\s\S]*?<\/div>/gi, ' ');

  // Extract attributes
  for (const m of body.matchAll(/\s(?:title|placeholder|aria-label|alt)="([^"]{2,})"/g)) {
    out.add(m[1]);
  }

  // Extract text nodes
  const nodes = body.replace(/<[^>]+>/g, '\n').split('\n');
  for (const raw of nodes) {
    const s = raw
      .replace(/&nbsp;/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&[a-z]+;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (s.length >= 2 && !SKIP_RE.test(s) && /\p{L}{2}/u.test(s)) {
      out.add(s);
    }
  }

  // Simple string literals in inline scripts
  const inlineScripts = [...html.matchAll(/<script(?![^>]*src)[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m => m[1])
    .join('\n');
  for (const m of inlineScripts.matchAll(/(?:textContent|innerText|placeholder|title)\s*=\s*(['"])([^'"\n]{3,120})\1/g)) {
    if (/\p{L}{3}/u.test(m[2]) && !/[${}]/.test(m[2])) {
      out.add(m[2]);
    }
  }

  return [...out];
}

function scanPages() {
  const files = fs.readdirSync(HUD).filter(f => f.endsWith('.html')).sort();
  const results = [];
  let totalLeaks = 0;

  for (const file of files) {
    const filePath = path.join(HUD, file);
    const html = fs.readFileSync(filePath, 'utf8');
    const strings = extractStrings(html);
    const fileLeaks = [];

    for (const raw of strings) {
      const own = ownTranslate(file, raw);
      const en = own || I.t(raw, 'en');

      if (hasLeak(en)) {
        fileLeaks.push({
          source: raw,
          runtime_en: en
        });
      }
    }

    if (fileLeaks.length > 0) {
      totalLeaks += fileLeaks.length;
    }

    results.push({
      file,
      stringsCount: strings.length,
      leaksCount: fileLeaks.length,
      leaks: fileLeaks
    });
  }

  return { filesCount: files.length, totalLeaks, results };
}

function scanDynamicEndpoints() {
  const dynamicLeaks = [];

  // 1. Model Policy (services/core/model-policy.js)
  try {
    const mp = tryReq(path.join(ROOT, 'services', 'core', 'model-policy.js'));
    if (mp && typeof mp.layeredStatus === 'function') {
      const st = mp.layeredStatus();
      for (const tier of (st.tiers || [])) {
        const lbl = I.t(tier.labelKey || tier.label, 'en');
        const role = I.t(tier.roleKey || tier.role, 'en');
        if (hasLeak(lbl)) dynamicLeaks.push({ context: 'model-policy:tier.label', text: lbl });
        if (hasLeak(role)) dynamicLeaks.push({ context: 'model-policy:tier.role', text: role });
      }
    }
  } catch (e) {
    dynamicLeaks.push({ context: 'model-policy:error', error: e.message });
  }

  // 2. Data Policy (services/privacy/data-policy.js)
  try {
    const dp = tryReq(path.join(ROOT, 'services', 'privacy', 'data-policy.js'));
    if (dp && typeof dp.policy === 'function') {
      const pol = dp.policy();
      for (const r of (pol.rules || [])) {
        const en = I.t(r, 'en');
        if (hasLeak(en)) dynamicLeaks.push({ context: 'data-policy:rule', text: en });
      }
      for (const c of (pol.classes || [])) {
        for (const k of ['export', 'forget', 'retention', 'cloud']) {
          if (c[k] && typeof c[k] === 'string') {
            const en = I.t(c[k], 'en');
            if (hasLeak(en)) dynamicLeaks.push({ context: `data-policy:class.${k}`, text: en });
          }
        }
      }
    }
  } catch (e) {
    dynamicLeaks.push({ context: 'data-policy:error', error: e.message });
  }

  // 3. Companion Right-click Menu (config/companion-i18n.json)
  try {
    const comp = tryReq(path.join(ROOT, 'config', 'companion-i18n.json'));
    if (comp && comp.s) {
      const keys = ['m_hud', 'm_approvals', 'm_phone', 'm_notch_hide', 'm_notch_pin', 'm_close'];
      for (const k of keys) {
        const row = comp.s[k];
        if (row && row[0]) {
          const en = row[0];
          if (hasLeak(en)) dynamicLeaks.push({ context: `companion-i18n:${k}`, text: en });
        }
      }
    }
  } catch (e) {
    dynamicLeaks.push({ context: 'companion-i18n:error', error: e.message });
  }

  return dynamicLeaks;
}

function run() {
  const pageScan = scanPages();
  const dynamicLeaks = scanDynamicEndpoints();
  const allLeaks = pageScan.totalLeaks + dynamicLeaks.length;

  const report = {
    version: 'i18n-runtime-scan/1',
    timestamp: new Date().toISOString(),
    pagesScanned: pageScan.filesCount,
    pageLeaks: pageScan.totalLeaks,
    dynamicLeaks: dynamicLeaks.length,
    totalLeaks: allLeaks,
    pages: pageScan.results.filter(p => p.leaksCount > 0),
    dynamic: dynamicLeaks
  };

  try {
    fs.mkdirSync(REPORT_DIR, { recursive: true });
    fs.writeFileSync(REPORT_FILE, JSON.stringify(report, null, 2), 'utf8');
  } catch (e) {}

  if (allLeaks === 0) {
    console.log(`✓ i18n-runtime-scan: ${pageScan.filesCount} HUD sayfası + dinamik uçlar tarandı · 0 Türkçe sızıntı (TEMİZ)`);
    return 0;
  } else {
    console.error(`✗ i18n-runtime-scan: Toplam ${allLeaks} sızıntı tespit edildi!`);
    for (const p of report.pages) {
      console.error(`  Sayfa: ${p.file} (${p.leaksCount} sızıntı):`);
      for (const l of p.leaks.slice(0, 10)) {
        console.error(`    - Kaynak: "${l.source}" -> EN: "${l.runtime_en}"`);
      }
    }
    for (const d of report.dynamic) {
      console.error(`  Dinamik uç: ${d.context} -> "${d.text || d.error}"`);
    }
    return 1;
  }
}

if (require.main === module) {
  process.exit(run());
}

module.exports = { run, scanPages, scanDynamicEndpoints, hasLeak };
