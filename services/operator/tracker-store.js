// Mergen OS - Kisisel takip listeleri icin ortak JSON deposu yardimcisi (tracker-store/1).
// 2026-10-23: abonelik, mutfak, evcil hayvan, bakim, ozel gun, kargo, ekstre ve randevu modulleri ilk acilista UYDURMA ornek kayit
// yaziyordu (Netflix, "Tarcin" adli kedi, sahte kargo...). Kural artik: dosya yoksa liste BOS baslar; eski surumun yazdigi ornek
// kayitlar (bilinen kimlikler) yuklemede bir kez temizlenir ve temizlikten once dosyanin yedegi `<ad>.seed-bak.json` olarak alinir.
// Kullanicinin kendi ekledigi kayitlara dokunulmaz.
'use strict';
const fs = require('fs');
const path = require('path');

function readJson(file) {
  try { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null; } catch (e) { return null; }
}

function writeJson(file, data) {
  try {
    if (require('../core/safety').TEST_MODE) return false;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, file);
    return true;
  } catch (e) { return false; }
}

// Dizi biciminde liste: eski ornek kimlikleri ayiklar. Ayiklanan varsa once yedek, sonra temiz hali yazilir.
function loadList(file, legacySeedIds = []) {
  const raw = readJson(file);
  if (!Array.isArray(raw)) return [];
  const seeds = new Set(legacySeedIds);
  const clean = raw.filter(x => !(x && seeds.has(x.id)));
  if (clean.length !== raw.length) {
    const bak = file.replace(/\.json$/, '') + '.seed-bak.json';
    if (!fs.existsSync(bak)) writeJson(bak, raw);
    writeJson(file, clean);
    try { require('../core/db').audit('system', 'tracker:seed_cleanup', `${path.basename(file)}: ${raw.length - clean.length} ornek kayit temizlendi (yedek: ${path.basename(bak)})`); } catch (e) {}
  }
  return clean;
}

const newId = prefix => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

module.exports = { readJson, writeJson, loadList, newId };
