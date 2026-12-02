// P0 raporlama temeli: FEATURE-STATUS canli envanteri, faz raporu sablonu, tarihli raporlar ve sandbox/fixture politikasi.
// Yalnizca belge yapisi; calisma zamani davranisi yok.
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const DOCS = path.join(__dirname, '..', 'docs');
const read = f => fs.readFileSync(path.join(DOCS, f), 'utf8');
const TAXONOMY = ['ACTIVE — Production Ready', 'ACTIVE — Sandbox / Local Only', 'IN PROGRESS', 'PLANNED — Not Implemented', 'EXPLICITLY EXCLUDED'];
const SECTIONS = ['Report header', ...TAXONOMY, 'Tests', 'Secret scan', 'License state', 'Risk', 'Approval requirements', 'Known limitations', 'Rollback', 'No-change guarantees', 'Next safe phase'];
const HEADER_FIELDS = ['Timestamp', 'Phase', 'Commit hashes', 'Baseline and final system state', 'Kill switch', 'Trader', 'Scheduler/workflow state', 'External action count'];
const headings = s => [...s.matchAll(/^## (.+)$/gm)].map(m => m[1].trim());

function assertReport(name, s) {
  const h = headings(s);
  for (const sec of SECTIONS) assert.ok(h.includes(sec), name + ': eksik bolum ' + sec);
  // Taksonomi sirasi sabit
  const idx = TAXONOMY.map(t => h.indexOf(t)); assert.deepEqual([...idx].sort((a, b) => a - b), idx, name + ': taksonomi sirasi');
  const head = s.slice(s.indexOf('## Report header'), s.indexOf('\n## ', s.indexOf('## Report header') + 5));
  for (const f of HEADER_FIELDS) assert.match(head, new RegExp('\\*\\*' + f.replace(/[/]/g, '\\/') + ':\\*\\*'), name + ': baslik alani ' + f);
  // Gizli deger / e-posta / alan adi yok
  assert.doesNotMatch(s, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[a-z]{2,}/, name + ': e-posta');
  assert.doesNotMatch(s, /(sk-|ghp_|AIza|xox[bap]-)[A-Za-z0-9_-]{10,}/, name + ': token');
}

test('FEATURE-STATUS.md: zorunlu bolumler, taksonomi ve baslik alanlari', () => {
  const s = read('FEATURE-STATUS.md'); assertReport('FEATURE-STATUS', s);
  assert.match(s, /Tek kanonik güncel durum belgesi/);
  assert.match(s, /PHASE-REPORTS/);
});

test('faz raporu sablonu: tum zorunlu bolumler ve tablo basliklari', require('./helpers/edition').needDoc('docs/PHASE-REPORTS'), () => {
  const s = read('PHASE-REPORTS/PHASE-REPORT-TEMPLATE.md'); assertReport('template', s);
  assert.match(s, /immutable/i);
  assert.match(s, /\| Feature \| Evidence \/ test \| Risk level \| Approval requirement \| Known limitations \|/);
  assert.match(s, /\| Feature \| Allowed scope \| Prohibited scope \| Promotion criteria \|/);
  assert.match(s, /\| Feature \| Completed work \| Remaining work \| Blocker \/ dependency \|/);
  assert.match(s, /\| Feature \| Target phase \| Prerequisite \| Risk and license notes \|/);
  assert.match(s, /\| Feature or capability \| Reason \| Security \/ license \/ cost \/ policy rationale \|/);
});

test('tarihli faz raporlari: ad bicimi ve zorunlu yapi', require('./helpers/edition').needDoc('docs/PHASE-REPORTS'), () => {
  const files = fs.readdirSync(path.join(DOCS, 'PHASE-REPORTS')).filter(f => f !== 'PHASE-REPORT-TEMPLATE.md');
  assert.ok(files.includes('2026-10-02-discovery-pre-phase-1.md'));
  for (const f of files) { assert.match(f, /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+\.md$/, f); assertReport(f, read('PHASE-REPORTS/' + f)); }
  const d = read('PHASE-REPORTS/2026-10-02-discovery-pre-phase-1.md');
  assert.match(d, /\*\*External action count:\*\* 0/);
  assert.match(d, /Hiçbir dosya, kod, paket, model, servis, workflow, skill, endpoint, veritabanı, politika veya dış eylem değiştirilmedi/);
});

test('sandbox ve fixture politikasi: zorunlu kurallar belgelenmis', () => {
  const s = read('SANDBOX-AND-FIXTURE-POLICY.md');
  for (const k of ['sentetik', 'salt-okunur', 'workspace/<tür>-sandbox/<job-id>/', 'Silme, taşıma, bulut senkronu, yükleme', 'İş izolasyonu', 'Yol güvenliği',
    'provenance.json', 'sha256', 'Ağsız testler', 'READY FOR REVIEW', 'indirilmez']) assert.ok(s.includes(k), k);
  for (const k of ['workspace/voice-sandbox/', 'workspace/image-sandbox/', 'workspace/doc-sandbox/', 'tests/fixtures/voice/', 'tests/fixtures/image/', 'tests/fixtures/docs/']) assert.ok(s.includes(k), k);
});
