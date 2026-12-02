// Mergen OS - Gizli anahtar kasasi. Degerler Windows DPAPI ile (sadece bu Windows kullanicisi cozebilir) sifrelenir.
// Degerler LLM'e hic gosterilmez; araclar sadece anahtar ADLARINI gorur.
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { DATA_DIR } = require('./db');

const FILE = path.join(DATA_DIR, 'vault.json');
const read = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf-8')); } catch (e) { return {}; } };

function psStdin(script, input) {
  return new Promise((resolve, reject) => {
    const p = execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { env: require('./safety').childEnv(), windowsHide: true, maxBuffer: 1 << 22 }, (err, out, errOut) => err ? reject(new Error(String(errOut || err.message).slice(0, 300))) : resolve(String(out).trim()));
    p.stdin.end(input);
  });
}

async function save(name, value) {
  if (!/^[A-Z][A-Z0-9_]{2,63}$/.test(name)) throw new Error('Anahtar adi BUYUK_HARF_ALTCIZGI olmali');
  const enc = await psStdin('$v=[Console]::In.ReadToEnd(); ConvertTo-SecureString $v -AsPlainText -Force | ConvertFrom-SecureString', String(value));
  const v = read(); v[name] = { enc, ts: new Date().toISOString() };
  fs.writeFileSync(FILE, JSON.stringify(v, null, 1));
  process.env[name] = String(value);
  return true;
}

// Baslangicta tum anahtarlari cozup process.env'e yukler (.env'de ayni ad varsa .env kazanir)
async function loadIntoEnv() {
  const v = read(); const names = Object.keys(v).filter(n => process.env[n] === undefined);
  if (!names.length) return 0;
  const payload = JSON.stringify(Object.fromEntries(names.map(n => [n, v[n].enc])));
  const out = await psStdin('$j=[Console]::In.ReadToEnd()|ConvertFrom-Json; $r=@{}; foreach($p in $j.PSObject.Properties){ $s=ConvertTo-SecureString $p.Value; $r[$p.Name]=[System.Net.NetworkCredential]::new("",$s).Password }; $r|ConvertTo-Json -Compress', payload);
  const dec = JSON.parse(out || '{}');
  for (const [k, val] of Object.entries(dec)) process.env[k] = val;
  return Object.keys(dec).length;
}

function list() { return Object.entries(read()).map(([k, x]) => ({ name: k, saved: x.ts, active: process.env[k] !== undefined })); }
module.exports = { save, loadIntoEnv, list };
