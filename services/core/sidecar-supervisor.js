// Mergen OS — Isolated .venv Resolver & Sidecar Supervisor (max 3 auto-restarts + health status)
'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const REPO = path.resolve(__dirname, '..', '..');
const DEFAULT_MAX_RESTARTS = 3;
const DEFAULT_COOLDOWN_MS = 4000;

function resolvePython({ gui = false, repoDir = REPO } = {}) {
  const envPy = String(process.env.MERGEN_PYTHON || '').trim();
  if (envPy && fs.existsSync(envPy)) return envPy;

  const isWin = process.platform === 'win32';
  const venvDir = path.join(repoDir, '.venv', isWin ? 'Scripts' : 'bin');
  const candidates = isWin
    ? (gui ? [path.join(venvDir, 'pythonw.exe'), path.join(venvDir, 'python.exe')] : [path.join(venvDir, 'python.exe')])
    : [path.join(venvDir, 'python3'), path.join(venvDir, 'python')];

  // Legacy wake .venv fallback
  const wakeVenv = path.join(repoDir, '..', 'skills', 'wake', '.venv', 'Scripts');
  if (isWin) {
    if (gui) candidates.push(path.join(wakeVenv, 'pythonw.exe'));
    candidates.push(path.join(wakeVenv, 'python.exe'));
  }

  for (const c of candidates) {
    try {
      if (fs.existsSync(c)) return c;
    } catch (_) {}
  }
  return isWin ? 'python' : 'python3';
}

function isVenvReady(repoDir = REPO) {
  const py = process.platform === 'win32'
    ? path.join(repoDir, '.venv', 'Scripts', 'python.exe')
    : path.join(repoDir, '.venv', 'bin', 'python');
  return fs.existsSync(py);
}

class SidecarSupervisor {
  constructor({ spawnImpl = spawn, repoDir = REPO } = {}) {
    this.spawnImpl = spawnImpl;
    this.repoDir = repoDir;
    this.entries = new Map();
    process.on('exit', () => this.stopAll());
  }

  start(name, opts = {}) {
    this.stop(name);
    const script = opts.script;
    if (!script || !fs.existsSync(script)) {
      const rec = {
        name,
        status: 'missing',
        pid: null,
        restarts: 0,
        maxRestarts: opts.maxRestarts ?? DEFAULT_MAX_RESTARTS,
        lastError: 'script_missing',
        startedAt: null,
        python: null,
      };
      this.entries.set(name, { rec, proc: null, timer: null, stopping: true, opts });
      return { started: false, reason: 'script_missing' };
    }

    const python = opts.python || resolvePython({ gui: Boolean(opts.gui), repoDir: this.repoDir });
    const maxRestarts = Number.isFinite(opts.maxRestarts) ? opts.maxRestarts : DEFAULT_MAX_RESTARTS;
    const cooldownMs = Number.isFinite(opts.cooldownMs) ? opts.cooldownMs : DEFAULT_COOLDOWN_MS;
    const rec = {
      name,
      status: 'starting',
      pid: null,
      restarts: 0,
      maxRestarts,
      lastError: null,
      startedAt: new Date().toISOString(),
      python,
    };
    const slot = { rec, proc: null, timer: null, stopping: false, opts: { ...opts, python, maxRestarts, cooldownMs } };
    this.entries.set(name, slot);
    return this._launch(slot);
  }

  _launch(slot) {
    const { rec, opts } = slot;
    try {
      const proc = this.spawnImpl(opts.python, [opts.script, ...(opts.args || [])], {
        cwd: opts.cwd || this.repoDir,
        env: opts.env ? { ...process.env, ...opts.env } : process.env,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      slot.proc = proc;
      rec.status = 'running';
      rec.pid = proc.pid || null;
      rec.startedAt = new Date().toISOString();
      rec.lastError = null;

      if (proc.stdout && typeof opts.onStdout === 'function') proc.stdout.on('data', opts.onStdout);
      if (proc.stderr && typeof opts.onStderr === 'function') proc.stderr.on('data', opts.onStderr);
      else if (proc.stderr) {
        proc.stderr.on('data', chunk => {
          const msg = String(chunk || '').trim();
          if (msg) rec.lastError = msg.slice(-240);
        });
      }

      proc.on('error', err => {
        rec.lastError = err && err.message ? err.message : String(err);
      });

      proc.on('exit', (code, signal) => {
        slot.proc = null;
        rec.pid = null;
        if (typeof opts.onExit === 'function') {
          try { opts.onExit(code, signal); } catch (_) {}
        }
        if (slot.stopping || code === 0) {
          rec.status = 'stopped';
          return;
        }
        rec.lastError = rec.lastError || `exit=${code} signal=${signal || ''}`.trim();
        if (rec.restarts < rec.maxRestarts) {
          rec.restarts += 1;
          rec.status = 'restarting';
          slot.timer = setTimeout(() => {
            slot.timer = null;
            if (!slot.stopping) this._launch(slot);
          }, opts.cooldownMs);
          if (slot.timer.unref) slot.timer.unref();
        } else {
          rec.status = 'crashed';
        }
      });

      return { started: true, pid: proc.pid, python: opts.python };
    } catch (e) {
      rec.status = 'crashed';
      rec.lastError = e.message;
      return { started: false, reason: e.message };
    }
  }

  stop(name) {
    const slot = this.entries.get(name);
    if (!slot) return false;
    slot.stopping = true;
    if (slot.timer) {
      clearTimeout(slot.timer);
      slot.timer = null;
    }
    if (slot.proc) {
      try { slot.proc.kill('SIGTERM'); } catch (_) {}
      slot.proc = null;
    }
    slot.rec.pid = null;
    slot.rec.status = 'stopped';
    return true;
  }

  stopAll() {
    for (const name of Array.from(this.entries.keys())) {
      this.stop(name);
    }
  }

  report(name, patch = {}) {
    const existing = this.entries.get(name);
    if (existing) {
      Object.assign(existing.rec, patch);
    } else {
      this.entries.set(name, {
        rec: {
          name,
          status: patch.status || 'stopped',
          pid: patch.pid || null,
          restarts: patch.restarts || 0,
          maxRestarts: patch.maxRestarts || DEFAULT_MAX_RESTARTS,
          lastError: patch.lastError || null,
          startedAt: patch.startedAt || null,
          python: patch.python || null,
        },
        proc: null,
        timer: null,
        stopping: true,
        opts: {},
      });
    }
  }

  isRunning(name) {
    const slot = this.entries.get(name);
    return Boolean(slot && slot.proc && slot.rec.status === 'running');
  }

  status() {
    const sidecars = {};
    let healthy = true;
    for (const [k, slot] of this.entries.entries()) {
      sidecars[k] = { ...slot.rec };
      if (slot.rec.status === 'crashed') healthy = false;
    }
    return {
      ok: healthy,
      venvReady: isVenvReady(this.repoDir),
      python: resolvePython({ repoDir: this.repoDir }),
      sidecars,
    };
  }
}

const supervisor = new SidecarSupervisor();

module.exports = {
  SidecarSupervisor,
  supervisor,
  resolvePython,
  isVenvReady,
};
