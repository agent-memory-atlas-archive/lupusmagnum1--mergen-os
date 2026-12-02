// Mergen OS - Video render korumasi (render-guard/1).
// Yeniden baslatma veya guvensiz operasyonlardan once suren video render veya ffmpeg surecini denetler.
// Aktif bir video render varsa yeniden baslatmayi durdurur; hicbir veriyi bozmaz.
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..', '..');

function isRenderJob(j) {
  if (!j) return false;
  const state = String(j.state || j.status || '').toLowerCase();
  if (state !== 'running') return false;
  const kind = String(j.kind || '').toLowerCase();
  const tool = String(j.tool || '').toLowerCase();
  if (kind === 'render' || kind === 'edit' || kind === 'video') return true;
  if (/video_studio_render|studio_render|video_edit|video_shorts|render/.test(tool)) return true;
  return false;
}

function checkJobs(jobsInstance) {
  try {
    const jobs = jobsInstance || require('./jobs');
    const running = typeof jobs.running === 'function' ? jobs.running() : [];
    for (const j of running) {
      if (isRenderJob(j)) {
        return { active: true, reason: 'jobs', item: { id: j.id, tool: j.tool, kind: j.kind, state: j.state } };
      }
    }
  } catch (e) {}
  return { active: false };
}

function checkDatabase(dbInstance) {
  try {
    const db = dbInstance || require('./db').db;
    if (db && typeof db.prepare === 'function') {
      try {
        const row = db.prepare("SELECT id, title, status FROM content WHERE status = 'rendering' LIMIT 1").get();
        if (row) {
          return { active: true, reason: 'database_content', item: row };
        }
      } catch (e) {}
      try {
        const row = db.prepare("SELECT id, title, status, stage FROM pipeline_jobs WHERE status IN ('running', 'rendering') LIMIT 1").get();
        if (row) {
          return { active: true, reason: 'database_pipeline', item: row };
        }
      } catch (e) {}
    }
  } catch (e) {}
  return { active: false };
}

function checkProcesses(deps = {}) {
  if (typeof deps.getProcesses === 'function') {
    return deps.getProcesses();
  }
  if (process.platform === 'win32') {
    try {
      const { execSync } = require('child_process');
      const tasklist = execSync('tasklist /FI "IMAGENAME eq ffmpeg.exe" /NH', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
      if (/ffmpeg\.exe/i.test(tasklist)) {
        return { active: true, reason: 'process_ffmpeg', name: 'ffmpeg.exe' };
      }
    } catch (e) {}
    try {
      const { execSync } = require('child_process');
      const wmic = execSync('wmic process where "name like \'python%\'" get commandline /format:list', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true });
      if (/(studio\.py|longform\.py)\s+render/i.test(wmic)) {
        return { active: true, reason: 'process_python_render' };
      }
    } catch (e) {}
  }
  return { active: false };
}

async function checkApi(url = 'http://127.0.0.1:3000/api/jobs', fetchFn = globalThis.fetch) {
  if (typeof fetchFn !== 'function') return { active: false };
  try {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 1500) : null;
    const res = await fetchFn(url, { signal: ctrl ? ctrl.signal : undefined });
    if (timer) clearTimeout(timer);
    if (!res || !res.ok) return { active: false };
    const data = await res.json();
    const running = (data && data.running) || [];
    for (const j of running) {
      if (isRenderJob(j)) {
        return { active: true, reason: 'api_jobs', item: j };
      }
    }
  } catch (e) {}
  return { active: false };
}

// Mergen calisiyor mu: app.js'in kilit dosyasi (data/mergen.lock) + yasayan node sureci.
// Mergen kapaliyken DB'deki 'rendering' satiri bayattir (render'i yuruten surec yok); acilista Studio onu kuyruga geri alir.
function mergenRunning(lockFile, deps = {}) {
  try {
    const pid = Number(JSON.parse(fs.readFileSync(lockFile || path.join(ROOT, 'data', 'mergen.lock'), 'utf8')).pid);
    if (!pid) return false;
    if (typeof deps.pidAlive === 'function') return !!deps.pidAlive(pid);
    process.kill(pid, 0);
    if (process.platform === 'win32') {
      const tl = String(require('child_process').execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { windowsHide: true, timeout: 5000 }));
      if (!/node/i.test(tl)) return false;
    }
    return true;
  } catch (e) { return false; }
}

function checkActiveRenderSync(deps = {}) {
  const jobsRes = checkJobs(deps.jobs);
  if (jobsRes.active) return jobsRes;

  // skipStaleDb: Mergen'in disindan cagrildiginda (yeniden baslatma betigi) Mergen kapaliysa DB satiri surec sayilmaz.
  const stale = deps.skipStaleDb && !mergenRunning(deps.lockFile, deps);
  const dbRes = stale ? { active: false } : checkDatabase(deps.db);
  if (dbRes.active) return dbRes;

  const procRes = checkProcesses(deps);
  if (procRes.active) return procRes;

  return { active: false, reason: null };
}

async function checkActiveRender(deps = {}) {
  const syncRes = checkActiveRenderSync(deps);
  if (syncRes.active) return syncRes;

  if (deps.apiUrl || deps.fetch) {
    const apiRes = await checkApi(deps.apiUrl || 'http://127.0.0.1:3000/api/jobs', deps.fetch);
    if (apiRes.active) return apiRes;
  }

  return { active: false, reason: null };
}

if (require.main === module) {
  const res = checkActiveRenderSync({ skipStaleDb: true });
  if (res.active) {
    console.error('Suren video render isi var; Mergen yeniden baslatilamaz.');
    process.exit(2);
  } else {
    console.log('Render guard: aktif render yok.');
    process.exit(0);
  }
}

module.exports = {
  isRenderJob,
  checkJobs,
  checkDatabase,
  checkProcesses,
  checkApi,
  mergenRunning,
  checkActiveRenderSync,
  checkActiveRender,
};
