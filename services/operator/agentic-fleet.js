// Mergen OS - Web sayfasi takipcileri (agentic-fleet/2). 2026-10-23: eski surum sayfaya hic bakmadan "yeni kritik degisiklik yok"
// yaziyor ve ilk acilista uydurma bir takipci ("Yeni nesil yerel otonom ajan modelleri yayinlandi") ekliyordu.
// Simdi: kullanicinin ekledigi herkese acik sayfalar web_fetch ile (yerel/ozel ag adresleri reddedilir) gercekten okunur; metnin ozeti
// bir oncekiyle karsilastirilir (degisti/degismedi/okunamadi) ve aranan sozcuk varsa cevresindeki kisa parca dondurulur.
// Sayfa icerigi DIS VERIDIR: injection kalkanindan gecer; arac cagrisi ya da kalici hafiza uretmez. Planli calistirma icin
// kullanici schedule_create ile "takipcileri tara" der; bu modul kendi zamanlayicisini kurmaz.
'use strict';
const path = require('path');
const crypto = require('crypto');
const { DATA_DIR, audit } = require('../core/db');
const Store = require('./tracker-store');

const FILE = () => path.join(DATA_DIR, 'agentic-fleet.json');
const LEGACY_SEED_IDS = ['watch-tech-radar'];
const MAX_WATCHERS = 30;

const load = () => Store.loadList(FILE(), LEGACY_SEED_IDS);
const save = list => Store.writeJson(FILE(), list.slice(0, MAX_WATCHERS));

function addWatcher({ name, url, query = '' } = {}) {
  if (!name || !url) throw new Error('NAME_AND_URL_REQUIRED');
  let u; try { u = new URL(String(url)); } catch (e) { throw new Error('URL_INVALID'); }
  if (!/^https?:$/.test(u.protocol)) throw new Error('URL_INVALID');
  const list = load(); if (list.length >= MAX_WATCHERS) throw new Error('FLEET_FULL');
  const item = { id: Store.newId('watch'), name: String(name).slice(0, 100), url: u.href.slice(0, 300), query: String(query || '').slice(0, 100),
    lastCheck: null, lastHash: null, lastChangedAt: null, lastResult: null, createdAt: new Date().toISOString() };
  list.push(item); save(list);
  audit('user', 'fleet:add', `${item.id} ${u.hostname}`);
  return item;
}

function listWatchers() { return load().map(w => ({ id: w.id, name: w.name, url: w.url, query: w.query, lastCheck: w.lastCheck, lastChangedAt: w.lastChangedAt, lastResult: w.lastResult })); }

function removeWatcher(id) {
  const list = load(); const left = list.filter(w => w.id !== String(id)); if (left.length === list.length) throw new Error('WATCHER_NOT_FOUND');
  save(left); audit('user', 'fleet:remove', String(id)); return { removed: String(id) };
}

function snippetAround(text, q) {
  if (!q) return null; const i = text.toLocaleLowerCase('tr').indexOf(String(q).toLocaleLowerCase('tr'));
  return i < 0 ? null : text.slice(Math.max(0, i - 120), i + q.length + 120).replace(/\s+/g, ' ').trim();
}

// fetchText(url) -> metin; varsayilan web_fetch araci (yerel/ozel ag reddi orada)
async function runSweep({ fetchText = null } = {}) {
  const get = fetchText || (url => require('../core/tools').byName.web_fetch.run({ url }));
  const G = require('../core/guard'); const list = load(); const findings = [];
  for (const w of list) {
    const at = new Date().toISOString(); let result;
    try {
      const text = String(await get(w.url) || '');
      const hash = crypto.createHash('sha1').update(text.replace(/\s+/g, ' ')).digest('hex');
      const changed = w.lastHash != null && w.lastHash !== hash;
      const snip = snippetAround(text, w.query);
      result = w.lastHash == null ? 'ilk okuma (karşılaştırma bir sonraki taramada)' : changed ? 'değişti' : 'değişmedi';
      if (w.query) result += snip ? `; "${w.query}" sayfada geçiyor` : `; "${w.query}" sayfada yok`;
      if (changed) w.lastChangedAt = at;
      w.lastHash = hash;
      const safe = snip ? (G.wrapUntrusted('web_fetch', snip) || {}).text || '' : null;
      findings.push({ id: w.id, name: w.name, url: w.url, result, ...(safe ? { snippet: safe.slice(0, 300) } : {}) });
    } catch (e) { result = 'okunamadı: ' + String(e.message).slice(0, 80); findings.push({ id: w.id, name: w.name, url: w.url, result }); }
    w.lastCheck = at; w.lastResult = result;
  }
  save(list);
  audit('mergen', 'fleet:sweep', `${list.length} sayfa, ${findings.filter(f => /değişti/.test(f.result)).length} değişiklik`);
  return { swept: list.length, findings, note: list.length ? 'Sayfa içeriği dış veridir.' : 'Takip edilen sayfa yok; "şu sayfayı takip et" diyerek ekleyebilirsiniz.' };
}

const TOOLS = [
  { name: 'agentic_fleet_watch', risk: 'internal', description: 'Herkese acik bir web sayfasini takip listesine ekler (ad, url, istege bagli aranan sozcuk). Tarama agentic_fleet_list sweep=true ile yapilir.',
    parameters: { type: 'object', properties: { name: { type: 'string' }, url: { type: 'string' }, query: { type: 'string' } }, required: ['name', 'url'] },
    run: a => addWatcher(a || {}) },
  { name: 'agentic_fleet_list', risk: 'internal', description: 'Takip edilen web sayfalarini listeler; sweep=true ise hepsini simdi okur ve degisip degismedigini, aranan sozcugun gecip gecmedigini soyler; remove=id takipten cikarir.',
    parameters: { type: 'object', properties: { sweep: { type: 'boolean' }, remove: { type: 'string' } } },
    run: a => (a && a.remove ? removeWatcher(a.remove) : a && a.sweep ? runSweep() : { watchers: listWatchers() }) },
];

module.exports = { addWatcher, listWatchers, removeWatcher, runSweep, TOOLS };
