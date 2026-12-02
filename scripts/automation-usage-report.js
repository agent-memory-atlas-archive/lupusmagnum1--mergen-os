#!/usr/bin/env node
'use strict';
// Modelsiz otomasyon icin kullanim haritasi (salt-okunur; kullanici karari 2026-11-10: "50-100 is belirleyelim, ortak isleri ayir").
// Kullanici mesajlarini (messages) ve ardindan gelen arac kayitlarini (audit 'tool:'/'crew:') zamanla eslestirir;
// hangi isteklerin modele gidip tek aracla bittigini, hangi zamanlanmis islerin her gun modele gittigini sayar.
// Icerik disari gitmez; cikti yalniz ozet. Kullanim: node scripts/automation-usage-report.js [db yolu] [--json]
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const dbPath = process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(__dirname, '..', 'data', 'mergen.db');
const asJson = process.argv.includes('--json');
const d = new DatabaseSync(dbPath, { readOnly: true });

const ts = s => Date.parse(String(s).replace(' ', 'T') + 'Z');
const norm = s => String(s || '').toLocaleLowerCase('tr').replace(/\d+([.,]\d+)?/g, '#').replace(/[^\p{L}#\s]/gu, ' ').replace(/\s+/g, ' ').trim();
const key = s => norm(s).split(' ').slice(0, 4).join(' ');

const msgs = d.prepare("select channel, role, content, ts, provider from messages where role in ('user','assistant') order by ts, id").all();
const tools = d.prepare("select actor, action, ts from audit where (actor in ('mergen','crew') and (action like 'tool:%' or action like 'crew:%')) order by ts, id").all()
  .map(r => ({ t: ts(r.ts), name: r.action.replace(/^(tool|crew):/, (m, p) => p === 'crew' ? 'devir:' : '') }));

function turns(channels) {
  const users = msgs.filter(m => m.role === 'user' && channels.includes(m.channel));
  return users.map((u, i) => {
    const a = ts(u.ts), b = i + 1 < users.length ? Math.min(ts(users[i + 1].ts), a + 180000) : a + 180000;
    const reply = msgs.find(m => m.role === 'assistant' && m.channel === u.channel && ts(m.ts) >= a && ts(m.ts) <= b);
    return { text: u.content, day: String(u.ts).slice(0, 10), tools: tools.filter(t => t.t >= a && t.t < b).map(t => t.name), provider: reply && reply.provider };
  });
}

function summarize(list) {
  const by = new Map();
  for (const t of list) {
    const uniq = [...new Set(t.tools)];
    const shape = !uniq.length ? 'aracsiz' : uniq.length === 1 ? 'tek:' + uniq[0] : 'cok:' + uniq.slice(0, 3).join('+');
    const k = shape + ' | ' + key(t.text);
    const e = by.get(k) || { shape, pattern: key(t.text), n: 0, days: new Set(), example: norm(t.text).slice(0, 70), providers: {} };
    e.n++; e.days.add(t.day); e.providers[t.provider || '?'] = (e.providers[t.provider || '?'] || 0) + 1; by.set(k, e);
  }
  return [...by.values()].map(e => ({ ...e, days: e.days.size })).sort((x, y) => y.n - x.n);
}

const live = turns(['hud', 'telegram']);
const wf = turns(['workflow', 'autopilot']);
const toolTotals = {};
for (const t of live) for (const n of new Set(t.tools)) toolTotals[n] = (toolTotals[n] || 0) + 1;
const shapes = { aracsiz: 0, tek: 0, cok: 0 };
for (const t of live) { const u = new Set(t.tools).size; shapes[!u ? 'aracsiz' : u === 1 ? 'tek' : 'cok']++; }

const out = {
  db: dbPath, liveTurns: live.length, shapes,
  topTools: Object.entries(toolTotals).sort((a, b) => b[1] - a[1]).slice(0, 40),
  livePatterns: summarize(live).slice(0, 120),
  scheduledPatterns: summarize(wf).slice(0, 40),
};
if (asJson) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
console.log(`Canli tur: ${out.liveTurns} | aracsiz ${shapes.aracsiz} | tek aracli ${shapes.tek} | cok aracli ${shapes.cok}`);
console.log('\nEn cok kullanilan araclar (canli tur sayisi):\n  ' + out.topTools.map(([n, c]) => `${n}:${c}`).join('  '));
const row = e => `  ${String(e.n).padStart(4)}x ${String(e.days).padStart(3)}g  ${e.shape.padEnd(28)} "${e.example}"`;
console.log('\nCanli istek kaliplari (ilk 120):'); out.livePatterns.forEach(e => console.log(row(e)));
console.log('\nZamanlanmis / workflow kaliplari (ilk 40):'); out.scheduledPatterns.forEach(e => console.log(row(e)));
