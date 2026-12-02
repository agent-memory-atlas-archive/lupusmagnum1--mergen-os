// Mergen OS - Mergen Code icin proje klasoru yardimcilari (devbridge-project/1). Uc saf-a-yakin islev: klasor dogrulama, proje
// ozeti ve duzenleme oncesi ayri git dali. Claude Code koprusu 2026-10-11'de kaldirildi; bu islevler oradan buraya tasindi
// (Mergen Code ve onayli test calistirma ikisini de kullanir). Git yalniz sabit argumanlarla, kabuksuz ve gizli degersiz ortamda calisir;
// birlestirme, commit veya push YAPILMAZ.
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const MAIN_BRANCHES = Object.freeze(['main', 'master']);
const fail = (code, extra = {}) => Object.assign(new Error(code), { code, ...extra });
const sha = v => crypto.createHash('sha256').update(String(v), 'utf8').digest('hex');

// Proje klasoru: mutlak, var olan, gercek bir klasor; surucu koku veya kullanici profili koku olamaz.
function validProject(dir) {
  if (typeof dir !== 'string' || !dir.trim() || dir.length > 400 || !path.isAbsolute(dir)) throw fail('PROJECT_INVALID');
  let real; try { real = fs.realpathSync(dir); if (!fs.statSync(real).isDirectory()) throw new Error('dir'); } catch (e) { throw fail('PROJECT_INVALID'); }
  const home = process.env.USERPROFILE || process.env.HOME || '';
  if (path.parse(real).root === real || (home && path.resolve(home) === path.resolve(real))) throw fail('PROJECT_INVALID', { detail: 'too_broad' });
  return real;
}
const projectRef = dir => ({ name: path.basename(dir), hash: sha(path.resolve(dir).toLowerCase()).slice(0, 16) });
// Alt surec ortami: yalniz temel degiskenler. Gizli deger adlari (KEY/TOKEN/AUTH/SESSION...) safety.childEnv tarafindan elenir.
function childEnv() { return require('../core/safety').childEnv({ extra: { NO_COLOR: '1' } }); }
// K9: cikti satiri. line: duz, redakte metin (gunluk, ozet ve Mergen Code baglami yalniz bunu gorur). ansi: yalniz renk (SGR, ESC[..m)
// kodlari korunmus hali, yalniz HUD gorunumu icin; imlec/baslik/diger kacislar silinir. Redaksiyon bir sey degistirdiyse ya da satir
// kesildiyse renk birakilir (null): gizli deger renk kodlarinin arasindan sizamaz.
const SGR = /\u001b\[[0-9;]*m/g;
function termLine(raw, redact, max) {
  const clean = String(raw).replace(/\r$/, '').replace(/\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g, '').replace(/\u001b\[[0-9;?]*[A-Za-ln-z@`~]/g, '').replace(/\u001b(?!\[[0-9;]*m)/g, '');
  const plain = clean.replace(SGR, ''), line = redact(plain).slice(0, max);
  return { line, ansi: clean !== plain && line === plain && clean.length <= max * 4 ? clean : null };
}

// Duzenleme: git deposu sart; ana daldaysa once ayri dal acilir.
function ensureBranch(dir, { exec = require('child_process').execFileSync, now = new Date(), prefix = 'mergen/code-' } = {}) {
  const git = args => String(exec('git', args, { cwd: dir, env: childEnv(), encoding: 'utf8', windowsHide: true, timeout: 15000 })).trim();
  let branch; try { if (git(['rev-parse', '--is-inside-work-tree']) !== 'true') throw new Error('x'); branch = git(['rev-parse', '--abbrev-ref', 'HEAD']); } catch (e) { throw fail('EDIT_REQUIRES_GIT'); }
  if (!MAIN_BRANCHES.includes(branch)) return { branch, created: false };
  const p = n => String(n).padStart(2, '0'); const name = `${prefix}${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  try { git(['switch', '-c', name]); } catch (e) { throw fail('BRANCH_FAILED'); }
  return { branch: name, created: true, from: branch };
}

module.exports = { VERSION: 'devbridge-project/1', MAIN_BRANCHES, validProject, projectRef, ensureBranch, childEnv, termLine };
