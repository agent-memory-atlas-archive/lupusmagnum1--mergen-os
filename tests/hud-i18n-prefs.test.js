// HUD temeli: i18n (12 dil, Ingilizce varsayilan/fallback, RTL), gorunum tercihleri (yalnizca UI), bildirim izin durumlari,
// ortak durum dili ve saglik halkasi/dock. Tarayici/ag/gercek bildirim yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const I = require('../apps/hud/assets/hud-i18n.js');
const P = require('../apps/hud/assets/hud-prefs.js');
const S = require('../apps/hud/assets/hud-status.js');
const HUD = path.join(__dirname, '..', 'apps', 'hud');
const read = f => fs.readFileSync(path.join(HUD, f), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const mem = () => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, _m: m }; };

test('i18n: 12 dil, her satir eksiksiz; bilinmeyen metin Ingilizce kalir; teknik anahtar gosterilmez', () => {
  assert.deepEqual(I.LANGS, ['en', 'tr', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN']);
  for (const r of [...I.ROWS, ...I.TEMPLATES]) { assert.equal(r.length, 12, r[0]); assert.ok(r.every(x => typeof x === 'string' && x.trim()), r[0]); }
  const keys = I.ROWS.map(r => r[0]); assert.equal(new Set(keys).size, keys.length, 'yinelenen anahtar yok');
  assert.equal(I.t('Daily Briefing', 'en'), 'Daily Briefing');
  assert.equal(I.t('Daily Briefing', 'tr'), 'Günlük Brifing');
  assert.equal(I.t('Daily Briefing', 'zh-CN'), '每日简报'); assert.equal(I.t('Daily Briefing', 'zh'), '每日简报');
  assert.equal(I.t('Totally unknown label', 'de'), 'Totally unknown label', 'fallback Ingilizce');
  assert.equal(I.t('Daily Briefing', 'xx'), 'Daily Briefing', 'bilinmeyen dil -> en');
  assert.equal(I.t('20 videos ready for review', 'tr'), '20 video incelemeye hazır');
  assert.equal(I.t('READY FOR REVIEW · QC 8', 'es'), 'LISTO PARA REVISIÓN · QC 8');
  assert.match(I.t('BLOCKED BY KILL SWITCH · Morning briefing · 09:00 — held / not run', 'tr'), /beklemede \/ çalıştırılmadı$/);
  for (const l of I.LANGS) assert.doesNotMatch(I.t('NEEDS YOU', l), /\{\d\}|undefined/);
});

test('i18n: Turkce korunur, Arapca RTL, saat + yerel tarih tek kaynaktan', () => {
  assert.equal(I.dir('ar'), 'rtl'); for (const l of I.LANGS.filter(x => x !== 'ar')) assert.equal(I.dir(l), 'ltr', l);
  assert.equal(I.t('held / not run', 'tr'), 'beklemede / çalıştırılmadı');
  assert.equal(I.t('Paper engine paused — no orders can be created', 'tr'), 'Kâğıt motoru duraklatıldı — emir oluşturulamaz');
  const d = new Date(2026, 9, 2, 8, 55); assert.equal(I.formatClock(d, 'en'), '08:55 · Fri, 02 Oct 2026');
  assert.match(I.formatClock(d, 'tr'), /^08:55 · .*2026/);
  // Sahte DOM: apply yalnizca lang/dir ozniteliklerini ve metni degistirir
  const attrs = {}; const doc = { documentElement: { setAttribute: (k, v) => { attrs[k] = v; } }, body: { nodeType: 1, hasAttribute: () => false, closest: () => null } };
  assert.equal(I.apply('ar', doc), 'ar'); assert.equal(attrs.dir, 'rtl'); assert.equal(attrs.lang, 'ar');
  I.apply('en', doc); assert.equal(attrs.dir, 'ltr');
});

test('i18n: sohbet dil komutlari yalnizca HUD tercihini ayristirir', () => {
  assert.deepEqual(I.parseLanguageCommand('Set HUD language to English'), { lang: 'en' });
  assert.deepEqual(I.parseLanguageCommand('HUD dilini Türkçe yap'), { lang: 'tr' });
  assert.deepEqual(I.parseLanguageCommand('Change HUD language to Japanese'), { lang: 'ja' });
  assert.deepEqual(I.parseLanguageCommand('set hud language to arabic.'), { lang: 'ar' });
  assert.deepEqual(I.parseLanguageCommand('Set HUD language to Klingon'), { error: 'unknown-language', name: 'klingon' });
  assert.equal(I.parseLanguageCommand('Bugün ne yapmalıyım?'), null, 'normal mesajlar ajana gider');
  assert.equal(I.parseLanguageCommand('set language to english'), null, 'HUD kelimesi olmadan eslesmez');
});

test('tercihler: yalnizca yerel depoda, gecersiz deger varsayilana duser, bilinmeyen anahtar reddedilir', () => {
  const st = mem();
  assert.deepEqual(P.load(st), { lang: 'en', motion: null, density: 'standard', view: 'normal', cards: ['briefing', 'studio', 'timeline', 'team', 'metrics', 'revenue', 'neural', 'sys'], devAuto: true, devView: false, theme: 'dark', notify: 'off', notifyAsked: false, a11yResults: false, a11yNarrate: false, a11yLonger: false, a11yEasy: false, a11yAll: false });
  P.set('lang', 'tr', st); P.set('view', 'review', st); P.set('density', 'dense', st); P.set('motion', 'off', st);
  const p = P.load(st); assert.equal(p.lang, 'tr'); assert.equal(p.view, 'review'); assert.equal(p.density, 'dense'); assert.equal(p.motion, 'off');
  assert.throws(() => P.set('scheduler', 'off', st), /Unknown HUD preference/);
  assert.throws(() => P.set('view', 'autopilot', st), /Invalid value/);
  st.setItem(P.KEY, JSON.stringify({ lang: 'xx', view: 'trade', density: 99, extra: 'x' }));
  assert.deepEqual(P.load(st), { lang: 'en', motion: null, density: 'standard', view: 'normal', cards: ['briefing', 'studio', 'timeline', 'team', 'metrics', 'revenue', 'neural', 'sys'], devAuto: true, devView: false, theme: 'dark', notify: 'off', notifyAsked: false, a11yResults: false, a11yNarrate: false, a11yLonger: false, a11yEasy: false, a11yAll: false });
  st.setItem(P.KEY, JSON.stringify({ layout: 'classic' })); assert.equal('layout' in P.load(st), false, 'eski klasik yerlesim kaydi yok sayilir'); assert.throws(() => P.set('layout', 'classic', st), /Unknown HUD preference/);
  st.setItem(P.KEY, '{bozuk json'); assert.equal(P.load(st).lang, 'en');
  assert.match(P.DISPLAY_ONLY, /does not change scheduler, agents, trading/);
  assert.deepEqual(Object.keys(P.SCHEMA).sort(), ['a11yAll', 'a11yEasy', 'a11yLonger', 'a11yNarrate', 'a11yResults', 'cards', 'density', 'devAuto', 'devView', 'lang', 'motion', 'notify', 'notifyAsked', 'theme', 'view'], 'sistem davranisi anahtari yok');
});

test('hareket ve yogunluk: OS reduced-motion varsayilan, kullanici secimi oncelikli; kucuk ekranda otomatik kompakt', () => {
  assert.equal(P.effectiveMotion({ motion: null }, true), 'reduced'); assert.equal(P.effectiveMotion({ motion: null }, false), 'on');
  assert.equal(P.effectiveMotion({ motion: 'on' }, true), 'on'); assert.equal(P.effectiveMotion({ motion: 'off' }, false), 'off');
  assert.equal(P.effectiveDensity({ density: 'standard' }, 1920, 1080), 'standard');
  assert.equal(P.effectiveDensity({ density: 'standard' }, 1280, 720), 'compact');
  assert.equal(P.effectiveDensity({ density: 'calm' }, 1280, 720), 'calm', 'kullanici tercihi ezilmez');
  assert.equal(P.daypart(7), 'morning'); assert.equal(P.daypart(14), 'day'); assert.equal(P.daypart(19), 'evening'); assert.equal(P.daypart(2), 'night');
});

test('bildirimler: varsayilan kapali, izin yalnizca bir kez ve acik eylemle; reddedilince tekrar sorulmaz; gurultu yok', () => {
  const p = P.sanitize({});
  assert.equal(P.notifyState(p, 'default'), 'off'); assert.equal(P.notifyState(p, 'unsupported'), 'unsupported');
  assert.equal(P.notifyState({ ...p, notify: 'on' }, 'granted'), 'on'); assert.equal(P.notifyState({ ...p, notify: 'on' }, 'default'), 'pending');
  assert.equal(P.notifyState({ ...p, notify: 'on' }, 'denied'), 'blocked');
  assert.equal(P.canAskPermission(p, 'default'), true); assert.equal(P.canAskPermission({ ...p, notifyAsked: true }, 'default'), false);
  assert.equal(P.canAskPermission(p, 'denied'), false); assert.equal(P.canAskPermission(p, 'granted'), false);
  assert.equal(P.notifiable('approval:new', { tool: 'youtube_publish' }).title, 'Approval needed');
  assert.equal(P.notifiable('guard:changed', { killSwitch: true }).title, 'Kill switch ON');
  assert.equal(P.notifiable('system:error', { message: '09:00:01 [WORKFLOW] #20 hata: x' }).title, 'Workflow failed');
  for (const [ev, d] of [['system:hardware', { cpu: 90 }], ['system:log', { message: '[WORKFLOW] #1 calisiyor' }], ['market:data', {}], ['system:log', { message: '[TRADE] SAT' }], ['approval:decided', { status: 'done' }], ['system:error', { message: 'baska hata' }]])
    assert.equal(P.notifiable(ev, d), null, ev);
});

test('ortak durum dili ve dogrulanmamis iddia yok', () => {
  for (const k of ['RUNNING', 'READY', 'WAITING', 'REVIEW', 'BLOCKED', 'ERROR', 'OFFLINE', 'UNVERIFIED', 'PAUSED']) { const s = S.status(k); assert.equal(s.label, k); assert.ok(s.icon && s.tone); }
  assert.equal(S.status('LIVE').key, 'OFFLINE', 'bilinmeyen durum fail-safe');
  assert.equal(S.contentStatus('ready').key, 'REVIEW'); assert.equal(S.contentStatus('published').key, 'UNVERIFIED');
  assert.equal(S.contentStatus('ready', { accountVerified: true, publishApproved: true }).key, 'READY');
  assert.equal(S.integrationStatus('available').key, 'UNVERIFIED'); assert.equal(S.integrationStatus('unconfigured').key, 'OFFLINE'); assert.equal(S.integrationStatus('degraded').key, 'ERROR');
  const tr = S.traderStatus({ mode: 'paper', enabled: false }); assert.equal(tr.key, 'PAUSED'); assert.equal(tr.text, 'Paper engine paused — no orders can be created');
  assert.equal(S.studioStatus({ inQc: true }).key, 'REVIEW'); assert.equal(S.studioStatus({ busy: true }).key, 'RUNNING');
  for (const t of [tr.text, S.readinessText({ ready: 20, pexels: true }), S.contentStatusLabel('published'), S.publishedText(3)]) assert.equal(S.hasPublishClaim(t), false, t);
});

test('saglik halkasi ve NOW/NEXT/NEEDS YOU: yalniz dogrulanabilir girdiler, alarm yokken crimson yok', () => {
  assert.equal(S.systemHealth({ killSwitch: true, pendingApprovals: 3, telemetryOk: true }).label, 'GUARD ACTIVE');
  assert.equal(S.systemHealth({ workflowFailed: true, telemetryOk: true }).tone, 'crimson');
  assert.equal(S.systemHealth({ pendingApprovals: 2, telemetryOk: true }).label, 'ACTION REQUIRED');
  assert.equal(S.systemHealth({ telemetryOk: false }).label, 'TELEMETRY UNAVAILABLE');
  assert.equal(S.systemHealth({ telemetryOk: true }).label, 'SYSTEM STABLE');
  for (const h of [S.systemHealth({ telemetryOk: true }), S.systemHealth({ pendingApprovals: 1, telemetryOk: true }), S.systemHealth({})]) assert.notEqual(h.tone, 'crimson');
  for (const h of [S.systemHealth({ telemetryOk: true }), S.systemHealth({ killSwitch: true })]) assert.ok(!('score' in h) && !/%|confidence|score/i.test(JSON.stringify(h)), 'skor/guven puani yok');
  const now = Date.parse('2026-10-02T09:00:00');
  const nx = S.nextScheduled([{ name: 'A', next_run: '2026-10-02 09:30:00', enabled: 1 }, { name: 'B', next_run: '2026-10-02 09:12:00', enabled: 1 }, { name: 'C', next_run: '2026-10-02 09:05:00', enabled: 0 }], now);
  assert.equal(nx.name, 'B'); assert.equal(nx.minutes, 12);
  assert.equal(S.nextScheduled([], now), null);
  const d = S.dock({ telemetryOk: true, pendingApprovals: 0, next: nx });
  assert.deepEqual(d.map(x => x.label), ['NOW', 'NEXT', 'NEEDS YOU']);
  assert.deepEqual(d.map(x => x.text), ['System stable', 'B in 12m', 'No action needed']);
  assert.ok(d.every(x => x.tone !== 'crimson'));
  const k = S.dock({ killSwitch: true, pendingApprovals: 2, next: nx });
  assert.equal(k[0].text, 'Guard active'); assert.match(k[1].text, /held \/ not run/); assert.equal(k[2].text, '2 approvals'); assert.equal(k[2].tone, 'amber');
});

test('"... in {n}" kalibi yalniz sureyi cevirir; video basligi bozulmaz (2026-10-18)', () => {
  assert.equal(I.t('AI explained in 60 seconds', 'tr'), 'AI explained in 60 seconds');
  assert.equal(I.t('Daily AI video in 5m', 'tr'), 'Daily AI video · 5m sonra');
  assert.equal(I.t('in 1h 20m', 'tr'), '1h 20m sonra');
});
