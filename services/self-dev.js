// Mergen OS - Kendini gelistirme. Degisiklikler ayri bir git calisma agacinda (worktree) ve branch'te yapilir,
// sozdizimi + TAM test paketi calistirilir, sonuc kullaniciya sunulur. Ana koda ancak onayla (self_merge) gecer.
// self-dev/2 (kullanici karari 2026-10-11):
//  - Korunan cekirdek (guvenlik, onay, politika, kimlik, bu dosya) DEGISTIRILEMEZ: Mergen yalniz oneri metni yazabilir; uygulamayi insan yapar.
//  - Birlestirmeden once: sinanan surumle ayni olmali, degisen dosyalar yeniden denetlenir, veritabani yedegi ve geri donus etiketi alinir.
//  - Yeni kod aciliste cokerse self-dev-boot.js onceki surume kendiliginden doner.
//  - self_merge kalici izinle CALISMAZ (standing-approvals EXACT_BOUND): her birlestirme ayri insan onayi ister.
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { audit } = require('./core/db');

const ROOT = path.resolve(__dirname, '..');
const WT = path.resolve(ROOT, '..', 'mergen-os-selfdev');
const ALLOWED = [/^services\/[\w\-/]+\.js$/, /^apps\/hud\/[\w\-/.]+\.(html|js|css)$/, /^playbooks\/[\w\-]+\.md$/, /^sidecars\/[\w\-]+\.py$/, /^tests\/[\w\-]+\.test\.js$/, /^skills\/[\w\-]+\/[\w\-.]+\.(js|json|md)$/];
// Korunan cekirdek: guvenlik duzlemi, onay ve politika, kimlik/oturum, veri katmani, acilis, kendini gelistirme ve PC kullanimi.
const PROTECTED = [/^services\/core\//, /^services\/self-dev(-boot)?\.js$/, /^services\/app-update-boot\.js$/, /^services\/operator\/app-update\.js$/, /^config\/release-pubkey\.pem$/, /^services\/pcuse\.js$/, /^services\/ops\.js$/, /^services\/hud-server\.js$/, /^services\/hud\/router\.js$/, /^services\/hud\/routes-(pcuse|permissions|ops)\.js$/,
  /^services\/(integrations|composio|connectors|workspace|trader|crew)\.js$/, /^services\/voice\/policy\.js$/, /^services\/video\/(render-|canary-|studio-render)/, /^services\/skills\/(release-gate|registry|compiler|live)\.js$/, /^services\/skills\/factory\//, /^services\/devbridge\//, /^services\/privacy\//,
  /^tests\/helpers\//, /^apps\/hud\/(login|permissions|approvals|pcuse)\.html$/];
const isProtected = f => PROTECTED.some(r => r.test(f)); const isAllowed = f => ALLOWED.some(r => r.test(f)) && !isProtected(f);
const STATE_DIR = path.join(ROOT, 'data', 'selfdev');
const TEST_MS = 12 * 60 * 1000;
// Iptal: is seridinin sinyali SUREN alt sureci (cogunlukla kum havuzundaki test kosusu) durdurur. Bayrak tutulmaz: adim basarisiz sayilir ve
// mevcut hata yolu (kum havuzunu temizleme dahil) aynen calisir.
const live = new Set();
function stopAll() { let n = 0; for (const c of live) { try { c.kill(); n++; } catch (e) {} } return n; }
function cancellable(ctx, fn) { const s = ctx && ctx.signal; if (!s || typeof s.addEventListener !== 'function') return fn(); const h = () => stopAll(); s.addEventListener('abort', h, { once: true }); return Promise.resolve().then(fn).finally(() => s.removeEventListener('abort', h)); }
const run = (cmd, args, cwd = ROOT, timeout = 120000, extraEnv = null) => new Promise(res => { const child = execFile(cmd, args, { cwd, timeout, windowsHide: true, maxBuffer: 8 << 20, env: require('./core/safety').childEnv({ prefixes: ['GIT_'], ...(extraEnv ? { extra: extraEnv } : {}) }) }, (e, o, er) => { live.delete(child); res({ ok: !e, out: String(o || '') + String(er || '') }); }); if (child) live.add(child); });

class SelfDev {
  constructor({ llm, eventBus }) { this.llm = llm; this.eventBus = eventBus; this.last = null; }

  async propose({ goal, files = [] }) {
    if (!goal) throw new Error('Hedef gerekli');
    files = files.map(f => String(f).replace(/\\/g, '/'));
    const guarded = files.filter(isProtected); if (guarded.length) throw new Error('SELF_PROTECTED: ' + guarded.join(', ') + ' korunan cekirdekte (guvenlik, onay, politika, kimlik). Bu dosyalari ben degistiremem; degisiklik onerisini metin olarak yazabilirim, uygulamayi kullanici yapar.');
    files = files.filter(isAllowed).slice(0, 4);
    if (!files.length) throw new Error('Degistirilecek dosya(lar) gerekli; izinli: services/*.js, apps/hud/*, playbooks/*.md, sidecars/*.py, tests/*.test.js, skills/<ad>/* (korunan cekirdek haric)');
    const missing = files.filter(f => !fs.existsSync(path.join(ROOT, f)) || !fs.statSync(path.join(ROOT, f)).isFile());
    if (missing.length) throw new Error('SELF_FILE_NOT_FOUND: var olmayan dosya: ' + missing.join(', '));
    const cur = files.map(f => ({ f, src: fs.readFileSync(path.join(ROOT, f), 'utf-8') }));
    if (cur.some(c => c.src.length > 60000)) throw new Error('Dosya cok buyuk; daha kucuk bir dosya sec');
    const prompt = `Mergen OS kod tabanindasin (Node.js CommonJS, Windows). Hedef: ${goal}
Asagidaki dosyalarin TAM yeni icerigini uret. Mevcut davranisi bozma, gizli bilgi ekleme, yeni npm paketi ekleme.
${cur.map(c => `===== ${c.f} =====\n${c.src || '(yeni dosya)'}`).join('\n')}
Yanit bicimi (baska hicbir sey yazma):
===== dosya/yolu =====
<tam icerik>
===== OZET =====
<2-4 madde degisiklik ozeti>`;
    const r = await this.llm.chat({ system: 'Sen dikkatli bir kidemli yazilim muhendisisin. Sadece istenen bicimde yanit ver.', messages: [{ role: 'user', content: prompt }] });
    const parts = r.text.split(/^===== (.+?) =====\s*$/m); const out = {}; let summary = '';
    for (let i = 1; i < parts.length; i += 2) { const name = parts[i].trim(); const body = (parts[i + 1] || '').replace(/^\n/, '').replace(/^```\w*\n|```\s*$/g, ''); if (name === 'OZET') summary = body.trim(); else if (files.includes(name)) out[name] = body; }
    if (!Object.keys(out).length) throw new Error('Model gecerli bir degisiklik uretmedi');

    const branch = 'mergen/self-' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12);
    await run('git', ['worktree', 'remove', '--force', WT]); await run('git', ['worktree', 'prune']);
    // Satir sonu donusumu KAPALI: testler kaynak metnini sabitler; donusum acikken yeni calisma agacinda hepsi basarisiz olur (2026-10-11'de olculdu)
    const add = await run('git', ['-c', 'core.autocrlf=false', 'worktree', 'add', '-b', branch, WT, 'HEAD']); if (!add.ok) throw new Error('Calisma agaci olusturulamadi: ' + add.out.slice(0, 200));
    for (const [f, body] of Object.entries(out)) { fs.mkdirSync(path.dirname(path.join(WT, f)), { recursive: true }); fs.writeFileSync(path.join(WT, f), body, 'utf-8'); }
    const checks = [];
    for (const f of Object.keys(out).filter(f => f.endsWith('.js'))) { const c = await run(process.execPath, ['--check', f], WT); checks.push(`${f}: ${c.ok ? 'sozdizimi OK' : 'HATA ' + c.out.slice(0, 200)}`); }
    const diff = await run('git', ['diff', '--stat'], WT);
    await run('git', ['add', '-A'], WT); await run('git', ['-c', 'user.name=Mergen', '-c', 'user.email=mergen@local', 'commit', '-q', '-m', 'self: ' + goal.slice(0, 60)], WT);
    const syntaxOk = checks.every(c => c.includes('OK'));
    // Tam test paketi, ayri calisma agacinda (kum havuzu): ana kod ve canli veritabani etkilenmez. Bagimliliklar ana kopyadan okunur (NODE_PATH).
    let tests = { ran: false, pass: 0, fail: null, total: 0 };
    if (syntaxOk) { const t = await run(process.execPath, ['--test', '--test-timeout=120000', 'tests/**/*.test.js'], WT, TEST_MS, { NODE_PATH: path.join(ROOT, 'node_modules'), MERGEN_SELFDEV_SANDBOX: '1' }); const num = k => { const m = t.out.match(new RegExp('^. ' + k + ' (\\d+)', 'm')); return m ? Number(m[1]) : null; };
      tests = { ran: true, pass: num('pass') || 0, fail: num('fail'), total: num('tests') || 0, failing: (t.out.match(/^. failing tests:[\s\S]*/m) || [''])[0].split('\n').slice(1, 8).map(x => x.trim()).filter(Boolean) }; }
    const ok = syntaxOk && tests.ran && tests.fail === 0 && tests.total > 0;
    const head = (await run('git', ['rev-parse', 'HEAD'], WT)).out.trim(); const base = (await run('git', ['rev-parse', 'HEAD'])).out.trim();
    this.last = { branch, goal, files: Object.keys(out), ok };
    try { fs.mkdirSync(STATE_DIR, { recursive: true }); fs.writeFileSync(path.join(STATE_DIR, branch.replace(/\//g, '_') + '.json'), JSON.stringify({ branch, head, base, ok, tests: { pass: tests.pass, fail: tests.fail, total: tests.total }, files: Object.keys(out), goal: String(goal).slice(0, 300), at: new Date().toISOString() }, null, 1), 'utf8'); } catch (e) {}
    audit('mergen', 'self:propose', `${branch} ${ok ? 'ok' : 'hata'} test=${tests.pass}/${tests.total}`);
    return { branch, ok, summary, checks, tests, diffstat: diff.out.trim(), next: ok ? `Kum havuzunda ${tests.total} testin tamami gecti. Onaylarsan self_merge ile "${branch}" ana koda alinir: once yedek ve geri donus noktasi alinir, sonra Mergen yeniden baslar; acilis basarisiz olursa onceki surume kendiliginden donulur.` : 'Sinama gecmedi; birlestirme yapilamaz.' };
  }

  async merge({ branch }) {
    if (!/^mergen\/self-\d+$/.test(branch || '')) throw new Error('Gecersiz branch');
    // 1) Yalniz kum havuzunda TAM testi gecmis ve o gunden beri degismemis surum birlestirilir
    let rec = null; try { rec = JSON.parse(fs.readFileSync(path.join(STATE_DIR, branch.replace(/\//g, '_') + '.json'), 'utf8')); } catch (e) {}
    if (!rec || rec.ok !== true || !(rec.tests && rec.tests.fail === 0 && rec.tests.total > 0)) throw new Error('SELF_NOT_TESTED: bu dal kum havuzunda tam testi gecmedi; birlestirilmez.');
    const headNow = (await run('git', ['rev-parse', branch])).out.trim(); if (!headNow || headNow !== rec.head) throw new Error('SELF_CHANGED_AFTER_TEST: dal sinandiktan sonra degismis; yeniden self_improve gerekir.');
    // 2) Degisen dosyalar yeniden denetlenir (korunan cekirdek ya da izin disi yol varsa durur)
    const changed = (await run('git', ['diff', '--name-only', 'HEAD...' + branch])).out.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const bad = changed.filter(f => !isAllowed(f)); if (!changed.length || bad.length) throw new Error('SELF_PROTECTED: birlestirme durduruldu; izin disi ya da korunan dosya: ' + (bad.join(', ') || '(degisiklik yok)'));
    // 3) Geri donulebilir yedek: veritabani yedegi + bugunku surume etiket. Yedek alinamazsa birlestirme YAPILMAZ.
    const label = 'self-' + branch.replace(/\D/g, '').slice(0, 12); const bk = await run(process.execPath, [path.join(ROOT, 'scripts', 'db-backup.js'), label], ROOT, 180000);
    if (!bk.ok || !/"ok": true/.test(bk.out)) throw new Error('SELF_BACKUP_FAILED: veritabani yedegi alinamadi; birlestirme yapilmadi. ' + bk.out.slice(-200));
    const preTag = 'mergen/pre-' + label + '-' + Date.now().toString(36); const tg = await run('git', ['tag', preTag, 'HEAD']); if (!tg.ok) throw new Error('SELF_BACKUP_FAILED: geri donus etiketi olusturulamadi.');
    const st = await run('git', ['status', '--porcelain']); if (st.out.trim()) { await run('git', ['add', '-A']); await run('git', ['commit', '-q', '-m', 'otomatik kayit (self_merge oncesi)']); }
    const m = await run('git', ['merge', '--no-ff', '-m', 'self merge ' + branch, branch]); if (!m.ok) { await run('git', ['merge', '--abort']); throw new Error('Birlestirme basarisiz: ' + m.out.slice(0, 300)); }
    const mergeCommit = (await run('git', ['rev-parse', 'HEAD'])).out.trim();
    require('./self-dev-boot').recordMerge({ branch, mergeCommit, preTag });   // acilis korumasi: yeni kod acilamazsa onceki surume donulur
    await run('git', ['worktree', 'remove', '--force', WT]);
    audit('user', 'self:merge', branch + ' ' + mergeCommit.slice(0, 10) + ' once=' + preTag);
    setTimeout(() => process.exit(75), 1500); // cikis kodu != 0: zamanlanmis gorev Mergen'i yeni kodla yeniden baslatir
    return `Birlestirildi (${changed.length} dosya). Yedek alindi, geri donus noktasi: ${preTag}. Mergen 2 saniye icinde yeni kodla yeniden basliyor; acilis basarisiz olursa onceki surume kendiliginden doner. Elle geri almak icin: git revert -m 1 ${mergeCommit.slice(0, 10)}`;
  }
}
SelfDev.ALLOWED = ALLOWED; SelfDev.PROTECTED = PROTECTED; SelfDev.isProtected = isProtected; SelfDev.isAllowed = isAllowed;
SelfDev.cancellable = cancellable; SelfDev.stopAll = stopAll;

// X6: Otonom Gece Vardiyasi (Nightly Self-Dev Digest). Kullanicinin selftest:marks icinde 'fail' isaretledigi maddeleri ve son 24 saatteki
// basarisiz arac kanitlarini (proofs) okuyup korunan cekirdek DISINDAKI izinli aday dosyalara esler; ana koda dokunmadan sabah PR/iyilestirme paketi hazirlar.
const MARK_FILE_MAP = Object.freeze({
  voice_wake: ['services/voice/stt-corrections.js'],
  voice_tts: ['services/voice/voice-style.js'],
  companion_notch: ['sidecars/companion.py'],
  companion_look: ['sidecars/companion.py'],
  daily_brief: ['services/operator/briefing.js'],
  studio_short: ['services/studio.js'],
  files_search: ['services/files-index.js'],
});
const TOOL_FILE_MAP = Object.freeze({
  feed_read: ['services/operator/feeds.js'],
  youtube_transcript: ['services/operator/feeds.js'],
  studio_create: ['services/studio.js'],
  files_ask: ['services/files-index.js'],
  routine_create: ['services/operator/routines.js'],
  daily_briefing: ['services/operator/briefing.js'],
});

function nightlyDigest({ customMarks = null, customFailures = null } = {}) {
  const { db } = require('./core/db');
  const redact = s => { try { return require('./core/secret-scanner').redact(String(s || '')); } catch (e) { return String(s || ''); } };
  let marks = customMarks;
  if (!marks) {
    try {
      const r = db.prepare("SELECT v FROM ops_state WHERE k='selftest:marks'").get();
      marks = r && r.v ? JSON.parse(r.v) : {};
    } catch (e) { marks = {}; }
  }
  let failures = customFailures;
  if (!failures) {
    try {
      failures = db.prepare("SELECT tool, COUNT(*) n, MAX(result) lastErr FROM proofs WHERE ok=0 AND ts >= datetime('now','localtime','-24 hours') GROUP BY tool ORDER BY n DESC LIMIT 8").all();
    } catch (e) { failures = []; }
  }
  const candidates = [];
  for (const [id, m] of Object.entries(marks || {})) {
    if (!m || m.result !== 'fail') continue;
    const files = (MARK_FILE_MAP[id] || ['apps/hud/assets/hud-vnext.js']).filter(f => isAllowed(f) && fs.existsSync(path.join(ROOT, f)));
    if (!files.length) continue;
    const note = redact(String(m.note || id).slice(0, 200));
    candidates.push({
      id: 'mark:' + id,
      source: 'selftest_mark',
      title: `Canlı deneme bulgusu (${id})`,
      goal: `Kullanıcının canlı denemede bildirdiği sorunu düzelt (${id}): ${note}`,
      files,
      allowed: true,
    });
  }
  for (const f of (failures || [])) {
    const tool = String(f.tool || '');
    const files = (TOOL_FILE_MAP[tool] || []).filter(p => isAllowed(p) && fs.existsSync(path.join(ROOT, p)));
    if (!files.length) continue;
    const err = redact(String(f.lastErr || '').slice(0, 180));
    candidates.push({
      id: 'tool:' + tool,
      source: 'proof_failure',
      title: `Araç hatası (${tool} · ${f.n} kez)`,
      goal: `${tool} aracında son 24 saatte oluşan hatayı gider: ${err}`,
      files,
      allowed: true,
    });
  }
  const digest = {
    version: 'nightly-selfdev/1',
    at: new Date().toISOString(),
    totalCandidates: candidates.length,
    candidates: candidates.slice(0, 6),
    summary: candidates.length
      ? `Gece vardiyası ${candidates.length} iyileştirme adayı belirledi (korunan çekirdek dışı, kum havuzunda self_improve ile sınanmaya hazır).`
      : 'Son 24 saatte düzeltme gerektiren canlı deneme hatası veya araç arızası bulunmadı.',
  };
  try {
    db.prepare("INSERT INTO ops_state(k,v) VALUES ('selfdev:nightly:last',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(JSON.stringify(digest));
  } catch (e) {}
  return digest;
}

SelfDev.nightlyDigest = nightlyDigest;
SelfDev.prototype.nightlyDigest = nightlyDigest;
module.exports = SelfDev;
