// Mergen OS - arac katalogu (mcptoon deseni: manifest -> inspect -> call; borc haritasi 6, kullanici karari 2026-10-19).
// Ana Mergen'e her turda butun araclarin tam semasi gitmez: sik kullanilan "cekirdek" araclar tam semayla, seyrek olanlar
// tek satirlik katalog olarak tool_call aracinin aciklamasinda durur. Model gerekirse tool_inspect ile tam semayi ister.
// Guvenlik: tool_call yalniz katalogdaki adlari cozer; cozulen cagri ajan dongusunde GERCEK arac adiyla risk, politika, onay
// kuyrugu, kalici izin, denetim ve kanit yolundan gecer (sarmalayici hicbir kapiyi atlamaz). Bilinmeyen ad -> 'Bilinmeyen arac.'
// Kapatma: MERGEN_TOOL_CATALOG=0 (eski davranis: butun araclar tam semayla).
'use strict';

const CALL = 'tool_call', INSPECT = 'tool_inspect';

function enabled(env = process.env) { return env.MERGEN_TOOL_CATALOG !== '0'; }

// Katalog satiri: ad(zorunlu, istege?) - aciklamanin ilk cumlesi (kisa)
function signature(t, mark = '') {
  const p = (t.parameters && t.parameters.properties) || {}; const req = new Set((t.parameters && t.parameters.required) || []);
  const args = Object.keys(p).map(k => req.has(k) ? k : k + '?').join(', ');
  const first = String(t.description || '').split(/(?<=[.!?])\s/)[0].replace(/\s+/g, ' ').trim();
  // catalogHint: ic ice semali araclarda (office_create) modelin ilk cagrida bicimi tutturmasi icin kisa ornek (canli 2026-11-11: 3 hatali deneme)
  const hint = typeof t.catalogHint === 'string' && t.catalogHint.trim() ? ' — ' + t.catalogHint.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  return `${t.name}(${args}): ${first.length > 70 ? first.slice(0, 69) + '…' : first}${hint}${mark}`;
}

// Iki meta aracin semasi. names: katalogdaki arac adlari; byName: arac kaydi; mark(t): satir sonu isareti (or. ' [ONAY GEREKIR]').
function specs(names, byName, mark = () => '') {
  const list = names.filter(n => byName[n]);
  if (!list.length) return [];
  return [
    { name: CALL, description: 'Tam semasi listede olmayan araclari calistirir: name = asagidaki katalogdan bir ad, args = o aracin parametreleri. Parametreden emin degilsen once tool_inspect. args yalniz o aracin KENDI parametrelerini tasir; aracin "name" adli bir parametresi varsa (ornek dosya adi) o args.name alanidir, aracin adi oraya yazilmaz. Onay gereken araclar yine onay kuyruguna gider.\nKATALOG:\n' + list.map(n => signature(byName[n], mark(byName[n]))).join('\n'),
      parameters: { type: 'object', required: ['name'], properties: { name: { type: 'string', enum: list }, args: { type: 'object', description: 'Aracin parametreleri' } } } },
    { name: INSPECT, description: 'Katalogdaki bir aracin tam aciklamasini ve parametre semasini getirir (calistirmaz).',
      parameters: { type: 'object', required: ['name'], properties: { name: { type: 'string', enum: list } } } },
  ];
}

// Cozulemeyen tool_call icin modele donen yonerge (arac CALISMAZ; fail-closed). "Izin yok" demek modeli vazgeciriyordu.
function usageHint(badName, names, byName) {
  const list = (names || []).filter(n => byName && byName[n]); const ex = list[0];
  const req = ex ? ((byName[ex].parameters && byName[ex].parameters.required) || []) : [];
  const given = String(badName || '').replace(/^katalog_disi:/, '').slice(0, 60);
  return 'tool_call did not run: "name" must be one of the catalog tool names' + (given ? ` (got "${given}")` : ' (it was missing)') + ', and "args" must hold that tool\'s own parameters.'
    + (ex ? ` Example: tool_call({"name":"${ex}","args":{${req.map(k => `"${k}":"..."`).join(',')}}}).` : '') + ' Catalog: ' + list.join(', ').slice(0, 900) + '. Call again in this form.';
}

// Modelin cagrisini cozer. Donus: { call } (gercek arac cagrisi; meta degilse aynen) ya da { inspect: metin }.
// Katalog disi ad cozulmez: { call: { name: '<bilinmeyen>' } } -> dongu 'Bilinmeyen arac.' der (fail-closed).
function resolve(raw, names, byName) {
  if (!raw || (raw.name !== CALL && raw.name !== INSPECT)) return { call: raw };
  const a = raw.args || {}; let n = String(a.name || '');
  // 2026-11-11 canli olcum ("gorsel uret"): uzman tool_call'i name alani olmadan cagirdi, iki kez "izin yok" alip vazgecti.
  // Ad yalniz KATALOGDAKI bir adsa bilinen es anlamli alanlardan (tool, tool_name, function) alinir; katalog disi ad yine cozulmez.
  if (!names.includes(n)) { const alt = [a.tool, a.tool_name, a.function].find(v => typeof v === 'string' && names.includes(v)); if (alt) n = alt; }
  const ok = names.includes(n) && byName[n];
  if (raw.name === INSPECT) {
    if (!ok) return { inspect: 'Katalogda yok: ' + n.slice(0, 60) };
    const t = byName[n]; return { inspect: JSON.stringify({ name: t.name, description: t.description, risk: typeof t.risk === 'string' ? t.risk : 'degisken', parameters: t.parameters }) };
  }
  let args = a.args; if (typeof args === 'string') { try { args = JSON.parse(args); } catch (e) { args = {}; } }
  if (!args || typeof args !== 'object' || Array.isArray(args)) args = {};
  // Duz bicim: args nesnesi yok, parametreler ust duzeyde (tool_call({name, prompt, reason})). Yalniz aracin KENDI parametreleri alinir.
  if (ok && !Object.keys(args).length) { const props = (byName[n].parameters && byName[n].parameters.properties) || {};
    for (const k of Object.keys(a)) if (k !== 'args' && k !== 'tool' && k !== 'tool_name' && k !== 'function' && !(k === 'name' && a.name === n) && Object.prototype.hasOwnProperty.call(props, k)) args[k] = a[k]; }
  // 2026-11-12 canli deneme: model argumanlari bir kat fazla sardi (tool_call({name, args:{args:{...}}})): office_create uc kez
  // OFFICE_SPEC_REQUIRED, plan_run iki kez "Plan bos". Aracin kendi "args" parametresi yoksa tek anahtarli sarmalayici acilir.
  for (let i = 0; i < 2 && ok; i++) { const props = (byName[n].parameters && byName[n].parameters.properties) || {}; const ks = Object.keys(args);
    if (ks.length === 1 && ks[0] === 'args' && !Object.prototype.hasOwnProperty.call(props, 'args') && args.args && typeof args.args === 'object' && !Array.isArray(args.args)) args = args.args; else break; }
  // 2026-11-11 canli deneme: model aracin adini aracin kendi "name" parametresine de yazdi (office_create -> office_create.docx).
  // Bir aracin name parametresi kendi adina esitse karisikliktir; alan dusurulur, arac varsayilanini kullanir.
  if (ok && args.name === n) { args = { ...args }; delete args.name; }
  return { call: { id: raw.id, name: ok ? n : 'katalog_disi:' + n.slice(0, 60), args, via: CALL } };
}

module.exports = { CALL, INSPECT, enabled, signature, specs, resolve, usageHint };
