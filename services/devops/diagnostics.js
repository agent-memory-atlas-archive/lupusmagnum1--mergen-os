// Mergen OS - Salt-okunur Terminal/WSL/Docker/arac tanisi (Faz 6). Kabuk komutu CALISTIRMAZ:
// araclarin varligini PATH taramasi ve bilinen kurulum yollariyla, surumleri dosyalardan okur. Tek istisna: `git --version` (salt-okunur).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const EXT = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
function which(bin) {
  for (const d of String(process.env.PATH || process.env.Path || '').split(path.delimiter).filter(Boolean)) for (const e of EXT) { const p = path.join(d, bin + e); try { if (fs.statSync(p).isFile()) return p; } catch (e2) {} }
  return null;
}
const readVer = (f, rx) => { try { const m = fs.readFileSync(f, 'utf8').match(rx); return m ? m[1] : null; } catch (e) { return null; } };

function report() {
  const sys32 = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
  let gitVer = null; try { gitVer = execFileSync('git', ['--version'], { encoding: 'utf8', timeout: 5000, windowsHide: true, env: require('../core/safety').childEnv() }).trim(); } catch (e) {}
  let studioPy = null; try { studioPy = require('../core/paths').venvPy('studio'); } catch (e) {}
  const npmDir = path.join(path.dirname(process.execPath), 'node_modules', 'npm', 'package.json');
  const tools = [
    { tool: 'node', present: true, version: process.version, path: process.execPath },
    { tool: 'npm', present: fs.existsSync(npmDir), version: readVer(npmDir, /"version":\s*"([^"]+)"/) },
    { tool: 'git', present: !!gitVer, version: gitVer },
    { tool: 'studio python (venv)', present: !!(studioPy && fs.existsSync(studioPy)), version: studioPy ? readVer(path.join(path.dirname(path.dirname(studioPy)), 'pyvenv.cfg'), /version\s*=\s*([\d.]+)/i) : null },
    { tool: 'ffmpeg', present: !!which('ffmpeg'), path: which('ffmpeg') },
    { tool: 'docker', present: !!which('docker'), path: which('docker'), note: 'Yalnizca varlik kontrolu; docker komutu calistirilmadi.' },
    { tool: 'wsl', present: fs.existsSync(path.join(sys32, 'wsl.exe')), note: 'Yalnizca varlik kontrolu; wsl calistirilmadi.' },
    { tool: 'tailscale', present: !!(which('tailscale') || fs.existsSync('C:\\Program Files\\Tailscale\\tailscale.exe')) },
    { tool: 'powershell', present: fs.existsSync(path.join(sys32, 'WindowsPowerShell', 'v1.0', 'powershell.exe')), note: 'Mergen PowerShell\'i yalnizca onayli araclarla kullanir.' },
  ];
  let freeGB = null; try { const s = fs.statfsSync(ROOT); freeGB = +(s.bavail * s.bsize / 1e9).toFixed(1); } catch (e) {}
  return { platform: `${process.platform} ${process.arch}`, cwd: path.basename(ROOT), diskFreeGB: freeGB, memoryMB: Math.round(process.memoryUsage().rss / 1e6), tools, commandsExecuted: gitVer ? 1 : 0, note: 'Salt-okunur tani; yalnizca `git --version` calistirildi.' };
}
module.exports = { report, which };
