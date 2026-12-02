#!/usr/bin/env node
'use strict';
// Mergen hiz raporu (urun plani H1): logs/mergen.log icindeki "[HIZ]" satirlarini ozetler. Yalniz okur.
// Kullanim: node scripts/speed-report.js [gunluk-dosyasi] [--son N]
const fs = require('fs'); const path = require('path');

function toolTokens(deps = {}) {
  const byName = deps.byName || require('../services/core/tools').byName;
  const Crew = deps.Crew || require('../services/crew');
  const Catalog = deps.Catalog || require('../services/core/tool-catalog');
  const { APPROVAL_RISKS } = deps.risk || require('../services/core/risk');
  const spec = t => ({ name: t.name, description: t.description + (typeof t.risk === 'string' && APPROVAL_RISKS.has(t.risk) ? ' [ONAY GEREKIR]' : ''), parameters: t.parameters });

  const coreNames = Crew.ORCHESTRATOR_CORE.filter(n => byName[n]);
  const coreTools = coreNames.map(n => ({ name: n, spec: spec(byName[n]) }));
  const tok = s => Math.round(JSON.stringify(s).length / 3.5);

  const byTool = coreTools.map(t => ({ name: t.name, tok: tok(t.spec) })).sort((a, b) => b.tok - a.tok);
  const coreTotal = tok(coreTools.map(t => t.spec));

  const catalogNames = Crew.ORCHESTRATOR_TOOLS.filter(n => !Crew.ORCHESTRATOR_CORE.includes(n) && byName[n] && !byName[n].internalOnly);
  const catSpecs = Catalog.specs(catalogNames, byName, t => (typeof t.risk === 'string' && APPROVAL_RISKS.has(t.risk) ? ' [ONAY GEREKIR]' : ''));
  const catalogTotal = tok(catSpecs);

  return {
    coreTotal,
    catalogTotal,
    total: coreTotal + catalogTotal,
    coreCount: coreNames.length,
    catalogCount: catalogNames.length,
    byTool
  };
}

function reportTools(data = toolTokens()) {
  const lines = [];
  lines.push(`Arac tanimlari token tahmini: toplam ~${data.total} tok (cekirdek ${data.coreCount} arac ~${data.coreTotal} tok, katalog ${data.catalogCount} arac ~${data.catalogTotal} tok)`);
  lines.push('Cekirdek araclar (buyukten kucuge):');
  for (const t of data.byTool) {
    lines.push(`  ${t.name.padEnd(22)} ~${t.tok} tok`);
  }
  return lines.join('\n');
}

function parse(lineText) {
  const m = /\[HIZ\] toplam ([\d.]+) sn \| (.*)$/.exec(lineText); if (!m) return null;
  const rec = { total: Number(m[1]), fast: null, prep: null, tools: 0, calls: [], noTools: false }; const rest = m[2];
  if (/ara[cç]s[iı]z/.test(rest)) rec.noTools = true;
  const f = /^hizli yol: ([^|]+)/.exec(rest); if (f) { rec.fast = f[1].trim(); return rec; }
  const p = /hazirlik ([\d.-]+)/.exec(rest); if (p && p[1] !== '-') rec.prep = Number(p[1]);
  const t = /\| arac ([\d.]+)/.exec(rest); if (t) rec.tools = Number(t[1]);
  for (const c of rest.matchAll(/model#\d+ ([\d.]+)(?: \(ilk parca ([\d.]+)\))? (\S+) ~(\d+) tok/g)) rec.calls.push({ ms: Number(c[1]), first: c[2] != null ? Number(c[2]) : null, model: c[3], inTok: Number(c[4]) });
  return rec;
}

function parseVoice(lineText) {
  const m = /\[HIZ-SES\] uyandirma→kayit ([^|]+) \| stt ([^|]+) \| ajan ([^|]+) \| ses ilk parca ([^|]+) \| soguk:(evet|hayir) \| toplam ([\d.]+) sn/.exec(lineText);
  if (!m) return null;
  const parseSec = s => {
    s = s.trim();
    if (s === '-' || !s) return null;
    const sm = /^([\d.]+) sn/.exec(s);
    return sm ? Number(sm[1]) : null;
  };
  const parseStt = s => {
    s = s.trim();
    const sm = /^([\d.]+) sn \(([^)]+)\)/.exec(s);
    if (sm) return { sec: Number(sm[1]), model: sm[2] };
    const num = parseSec(s);
    return { sec: num, model: '?' };
  };
  const stt = parseStt(m[2]);
  return {
    wakeToRec: parseSec(m[1]),
    stt: stt.sec,
    sttModel: stt.model,
    agent: parseSec(m[3]),
    firstAudio: parseSec(m[4]),
    cold: m[5] === 'evet',
    total: Number(m[6])
  };
}

const med = a => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.floor((b.length - 1) / 2)]; };
const p90 = a => { if (!a.length) return null; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.ceil(b.length * 0.9) - 1)]; };
const f = x => (x == null ? '-' : x.toFixed(1));

function report(recs) {
  const out = []; const fast = recs.filter(r => r.fast && r.fast !== 'uzman'), model = recs.filter(r => !r.fast), crewOnly = recs.filter(r => r.fast === 'uzman');   // uzman devri modelsiz degil (model cagrilari uzman turunda)
  const noTools = model.filter(r => r.noTools), withTools = model.filter(r => !r.noTools);
  const ntCount = noTools.length ? ` [${noTools.length} aracsiz, ${withTools.length} aracli]` : '';
  out.push(`Tur sayisi: ${recs.length} (modelsiz ${fast.length}, modelli ${model.length}${ntCount})`);
  if (crewOnly.length) out.push(`Uzman devri (dogrudan): ${crewOnly.length} tur, medyan ${f(med(crewOnly.map(r => r.total)))} sn`);
  if (fast.length) out.push(`Modelsiz: medyan ${f(med(fast.map(r => r.total)))} sn, p90 ${f(p90(fast.map(r => r.total)))} sn`);
  if (model.length) {
    out.push(`Modelli tur toplam: medyan ${f(med(model.map(r => r.total)))} sn, p90 ${f(p90(model.map(r => r.total)))} sn`);
    if (noTools.length) {
      out.push(`  Aracsiz tur: ${noTools.length} cagri, medyan ${f(med(noTools.map(r => r.total)))} sn, p90 ${f(p90(noTools.map(r => r.total)))} sn`);
    }
    out.push(`  hazirlik medyan ${f(med(model.map(r => r.prep).filter(x => x != null)))} sn | arac medyan ${f(med(model.map(r => r.tools)))} sn | tur basina model cagrisi medyan ${med(model.map(r => r.calls.length))}`);
    const by = {}; for (const r of model) for (const c of r.calls) (by[c.model] = by[c.model] || []).push(c);
    for (const [m, cs] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) {
      const firsts = cs.map(c => c.first).filter(x => x != null);
      out.push(`  ${m}: ${cs.length} cagri, medyan ${f(med(cs.map(c => c.ms)))} sn, p90 ${f(p90(cs.map(c => c.ms)))} sn, ilk parca medyan ${f(med(firsts))} sn, girdi medyan ~${med(cs.map(c => c.inTok))} tok`);
    }
  }
  return out.join('\n');
}

function reportVoice(recs) {
  if (!recs || !recs.length) return '';
  const out = [];
  const cold = recs.filter(r => r.cold);
  const warm = recs.filter(r => !r.cold);
  out.push(`Sesli yol tur sayisi: ${recs.length} (soguk ${cold.length}, ilik ${warm.length})`);
  out.push(`  Toplam ses suresi: medyan ${f(med(recs.map(r => r.total)))} sn, p90 ${f(p90(recs.map(r => r.total)))} sn`);
  const wakes = recs.map(r => r.wakeToRec).filter(x => x != null);
  if (wakes.length) out.push(`  Uyandirma->kayit: medyan ${f(med(wakes))} sn`);
  const stts = recs.map(r => r.stt).filter(x => x != null);
  if (stts.length) {
    out.push(`  Konusma tanima (STT): medyan ${f(med(stts))} sn, p90 ${f(p90(stts))} sn`);
    const by = {};
    for (const r of recs) {
      if (r.stt != null) {
        (by[r.sttModel] = by[r.sttModel] || []).push(r.stt);
      }
    }
    for (const [m, vals] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) {
      out.push(`    ${m}: ${vals.length} cagri, medyan ${f(med(vals))} sn`);
    }
  }
  const agents = recs.map(r => r.agent).filter(x => x != null);
  if (agents.length) out.push(`  Ajan: medyan ${f(med(agents))} sn, p90 ${f(p90(agents))} sn`);
  const audios = recs.map(r => r.firstAudio).filter(x => x != null);
  if (audios.length) out.push(`  Ses ilk parca: medyan ${f(med(audios))} sn`);
  return out.join('\n');
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--tools')) {
    console.log(reportTools());
    process.exit(0);
  }
  const i = args.indexOf('--son'); const n = i >= 0 ? Number(args[i + 1]) || 0 : 0;
  const file = args.find((a, k) => !a.startsWith('--') && args[k - 1] !== '--son') || path.join(__dirname, '..', 'logs', 'mergen.log');
  if (!fs.existsSync(file)) { console.log('Gunluk bulunamadi: ' + file); process.exit(0); }
  const allLines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  let recs = allLines.map(parse).filter(Boolean); if (n > 0) recs = recs.slice(-n);
  let voiceRecs = allLines.map(parseVoice).filter(Boolean); if (n > 0) voiceRecs = voiceRecs.slice(-n);
  if (!recs.length && !voiceRecs.length) {
    console.log('Henuz [HIZ] veya [HIZ-SES] satiri yok: Mergen yeni kodla yeniden baslatilip birkac istek yapilmali.');
    process.exit(0);
  }
  if (recs.length) console.log(report(recs));
  if (voiceRecs.length) {
    if (recs.length) console.log('\n=== Sesli Yol (HIZ-SES) ===');
    console.log(reportVoice(voiceRecs));
  }
}

module.exports = { parse, report, toolTokens, reportTools, parseVoice, reportVoice };
