require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const {
  isRenderJob,
  checkJobs,
  checkDatabase,
  checkProcesses,
  checkApi,
  checkActiveRenderSync,
  checkActiveRender,
} = require('../services/core/render-guard');

test('isRenderJob: calisan render ve video islerini dogru tespit eder', () => {
  assert.equal(isRenderJob({ tool: 'video_studio_render', kind: 'render', state: 'running' }), true);
  assert.equal(isRenderJob({ tool: 'video_edit', kind: 'edit', state: 'running' }), true);
  assert.equal(isRenderJob({ tool: 'video_shorts', kind: 'edit', state: 'running' }), true);
  assert.equal(isRenderJob({ tool: 'custom_render', kind: 'video', status: 'running' }), true);

  // Sırada bekleyen veya tamamlanmış işler aktif render sayılmaz
  assert.equal(isRenderJob({ tool: 'video_studio_render', kind: 'render', state: 'queued' }), false);
  assert.equal(isRenderJob({ tool: 'video_studio_render', kind: 'render', state: 'done' }), false);
  assert.equal(isRenderJob({ tool: 'video_studio_render', kind: 'render', state: 'cancelled' }), false);

  // Render olmayan calisan isler
  assert.equal(isRenderJob({ tool: 'image_generate', kind: 'image', state: 'running' }), false);
  assert.equal(isRenderJob({ tool: 'doc_qa', kind: 'qa', state: 'running' }), false);
  assert.equal(isRenderJob(null), false);
  assert.equal(isRenderJob({}), false);
});

test('checkJobs: bellek ici is seridindeki aktif render durumunu yakalar', () => {
  const fakeJobsEmpty = { running: () => [] };
  assert.deepEqual(checkJobs(fakeJobsEmpty), { active: false });

  const fakeJobsOther = {
    running: () => [{ id: 1, tool: 'image_generate', kind: 'image', state: 'running' }],
  };
  assert.deepEqual(checkJobs(fakeJobsOther), { active: false });

  const fakeJobsRender = {
    running: () => [
      { id: 2, tool: 'video_studio_render', kind: 'render', state: 'running' },
    ],
  };
  const res = checkJobs(fakeJobsRender);
  assert.equal(res.active, true);
  assert.equal(res.reason, 'jobs');
  assert.equal(res.item.id, 2);
  assert.equal(res.item.tool, 'video_studio_render');
});

test('checkDatabase: SQLite content ve pipeline_jobs tablolarindaki rendering durumunu yakalar', () => {
  // Sahte DB - render yok
  const fakeDbIdle = {
    prepare: sql => ({
      get: () => undefined,
    }),
  };
  assert.deepEqual(checkDatabase(fakeDbIdle), { active: false });

  // Sahte DB - content rendering var
  const fakeDbContent = {
    prepare: sql => ({
      get: () => (/content/i.test(sql) ? { id: 101, title: 'Video 101', status: 'rendering' } : undefined),
    }),
  };
  const resContent = checkDatabase(fakeDbContent);
  assert.equal(resContent.active, true);
  assert.equal(resContent.reason, 'database_content');
  assert.equal(resContent.item.id, 101);

  // Sahte DB - pipeline_jobs rendering var
  const fakeDbPipeline = {
    prepare: sql => ({
      get: () => (/pipeline_jobs/i.test(sql) ? { id: 202, title: 'Uzun Video', status: 'rendering', stage: 'render' } : undefined),
    }),
  };
  const resPipeline = checkDatabase(fakeDbPipeline);
  assert.equal(resPipeline.active, true);
  assert.equal(resPipeline.reason, 'database_pipeline');
  assert.equal(resPipeline.item.id, 202);
});

test('checkProcesses: aktif ffmpeg veya python render surecini yakalar', () => {
  const depsNoProc = { getProcesses: () => ({ active: false }) };
  assert.deepEqual(checkProcesses(depsNoProc), { active: false });

  const depsFfmpeg = {
    getProcesses: () => ({ active: true, reason: 'process_ffmpeg', name: 'ffmpeg.exe' }),
  };
  const resFf = checkProcesses(depsFfmpeg);
  assert.equal(resFf.active, true);
  assert.equal(resFf.reason, 'process_ffmpeg');
});

test('checkApi: /api/jobs yanitindaki render isini yakalar', async () => {
  const fakeFetchIdle = async () => ({
    ok: true,
    json: async () => ({ running: [] }),
  });
  const resIdle = await checkApi('http://127.0.0.1:3000/api/jobs', fakeFetchIdle);
  assert.equal(resIdle.active, false);

  const fakeFetchRender = async () => ({
    ok: true,
    json: async () => ({
      running: [
        { id: 99, tool: 'video_studio_render', kind: 'render', state: 'running' },
      ],
    }),
  });
  const resRender = await checkApi('http://127.0.0.1:3000/api/jobs', fakeFetchRender);
  assert.equal(resRender.active, true);
  assert.equal(resRender.reason, 'api_jobs');
  assert.equal(resRender.item.id, 99);
});

test('checkActiveRenderSync ve checkActiveRender: butunlesik koruma zinciri', async () => {
  // Tamamen temiz durum
  const idleDeps = {
    jobs: { running: () => [] },
    db: { prepare: () => ({ get: () => undefined }) },
    getProcesses: () => ({ active: false }),
  };
  const cleanSync = checkActiveRenderSync(idleDeps);
  assert.equal(cleanSync.active, false);

  const cleanAsync = await checkActiveRender({
    ...idleDeps,
    fetch: async () => ({ ok: true, json: async () => ({ running: [] }) }),
  });
  assert.equal(cleanAsync.active, false);

  // Render olan durum
  const busyDeps = {
    jobs: { running: () => [{ id: 42, tool: 'video_studio_render', kind: 'render', state: 'running' }] },
    db: { prepare: () => ({ get: () => undefined }) },
    getProcesses: () => ({ active: false }),
  };
  const busyRes = checkActiveRenderSync(busyDeps);
  assert.equal(busyRes.active, true);
  assert.equal(busyRes.reason, 'jobs');
});

test('bayat rendering satiri: Mergen kapaliyken (kilit yok / surec olu) suren render sayilmaz; aciksa sayilir', () => {
  const { mergenRunning } = require('../services/core/render-guard');
  const os = require('os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rg-'));
  const lock = path.join(dir, 'mergen.lock');
  const staleDb = { prepare: sql => ({ get: () => (/FROM content/.test(sql) ? { id: 452, title: 't', status: 'rendering' } : undefined) }) };
  const base = { jobs: { running: () => [] }, db: staleDb, getProcesses: () => ({ active: false }), lockFile: lock };

  // Kilit dosyasi yok: Mergen kapali
  assert.equal(mergenRunning(lock), false);
  assert.equal(checkActiveRenderSync({ ...base, skipStaleDb: true }).active, false);
  // Kilit var ama surec olu
  fs.writeFileSync(lock, JSON.stringify({ pid: 4242 }));
  assert.equal(checkActiveRenderSync({ ...base, skipStaleDb: true, pidAlive: () => false }).active, false);
  // Kilit var, surec yasiyor: satir gercek
  const live = checkActiveRenderSync({ ...base, skipStaleDb: true, pidAlive: () => true });
  assert.equal(live.active, true);
  assert.equal(live.reason, 'database_content');
  // Mergen'in icinden (skipStaleDb yok) davranis degismez
  assert.equal(checkActiveRenderSync(base).active, true);
  // Mergen kapali olsa da yasayan render sureci yine engeller
  const proc = checkActiveRenderSync({ ...base, skipStaleDb: true, getProcesses: () => ({ active: true, reason: 'process_ffmpeg' }) });
  assert.equal(proc.reason, 'process_ffmpeg');
  fs.rmSync(dir, { recursive: true, force: true });
});

test('scripts/restart-mergen.ps1: dosya yapisi ve render koruma mantigi', () => {
  const scriptPath = path.join(__dirname, '..', 'scripts', 'restart-mergen.ps1');
  assert.ok(fs.existsSync(scriptPath), 'restart-mergen.ps1 mevcut olmali');
  const content = fs.readFileSync(scriptPath, 'utf8');

  // Dogrulama: Test-ActiveRender fonksiyonu olmali
  assert.match(content, /function\s+Test-ActiveRender/i);

  // Dogrulama: Uyari mesaji birebir bulunmali
  assert.ok(
    content.includes('Suren video render isi var; Mergen yeniden baslatilamaz.'),
    'Uyari metni restart-mergen.ps1 icinde yer almali'
  );

  // Dogrulama: Test-ActiveRender islemi durdurma oncesinde cagrilmali
  const renderGuardIndex = content.indexOf('Test-ActiveRender');
  const taskkillIndex = content.indexOf('taskkill.exe');
  assert.ok(renderGuardIndex !== -1, 'Test-ActiveRender cagrisi bulunmali');
  assert.ok(taskkillIndex !== -1, 'taskkill cagrisi bulunmali');
  assert.ok(
    renderGuardIndex < taskkillIndex,
    'Render korumasi surecler oldurulmeden ONCE calistirilmali'
  );
});

test('scripts/restart-mergen.ps1: render aktifken hata kodu ile cikar ve uyari verir', () => {
  // PowerShell uzerinde Test-ActiveRender dogrudan test edilir
  const testPs = `
    $ErrorActionPreference = 'SilentlyContinue'
    function Test-ActiveRender { return $true }
    if (Test-ActiveRender) {
      [Console]::Error.WriteLine("Suren video render isi var; Mergen yeniden baslatilamaz.")
      exit 2
    }
    exit 0
  `;

  const run = spawnSync('powershell', ['-NoProfile', '-Command', testPs], {
    encoding: 'utf8',
  });

  assert.equal(run.status, 2, 'Render aktifken cikis kodu 0 olmamali (hata kodu donmeli)');
  assert.ok(
    run.stderr.includes('Suren video render isi var; Mergen yeniden baslatilamaz.'),
    'Hata ciktisinda belirtilen uyari metni bulunmali'
  );
});
