// Uzmana devir hizlandirmasi (kullanici istegi 2026-10-16): uzman yaniti kullaniciya dogrudan gider (ana model ikinci kez ozetlemez);
// final:false ise ana model devam eder; uzman icinde salt-okuma araclari ayni anda calisir. Sahte model ve sahte ekip; ag yok.
const { bus } = require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
require('../services/core/llm');
const Agent = require('../services/core/agent');

const scripted = steps => { const calls = []; return { calls, last: 'test', isCloud: () => false, chat: async req => { calls.push(req); const s = steps[Math.min(calls.length - 1, steps.length - 1)]; return { text: s.text || '', toolCalls: s.toolCalls || [] }; } }; };

test('tek devir bitince uzman yaniti dogrudan iletilir: ana model ikinci tur cagrilmaz', async () => {
  const llm = scripted([{ toolCalls: [{ id: '1', name: 'delegate_to', args: { role: 'research', task: 'hava' } }] }, { text: 'GEREKSIZ OZET' }]);
  const crew = { delegate: async (role, task) => '[Atlas] Istanbul 18 derece, parcali bulutlu.' };
  const a = new Agent({ llm, eventBus: bus(), services: { crew } });
  const r = await a.handle('istanbulda hava nasil', { channel: 'fast-a' });
  assert.equal(r.reply, 'Istanbul 18 derece, parcali bulutlu.'); assert.equal(llm.calls.length, 1, 'ozet turu yok');
});

test('final:false, hata ve yarim kalan uzman isi: ana model devam eder', async () => {
  for (const [args, out] of [[{ role: 'research', task: 'x', final: false }, '[Atlas] veri'], [{ role: 'research', task: 'x' }, '[Atlas] Gorev cok adim gerektirdi; ara sonuclar olay akisinda.'], [{ role: 'research', task: 'x' }, '[Atlas] HATA: zaman asimi']]) {
    const llm = scripted([{ toolCalls: [{ id: '1', name: 'delegate_to', args }] }, { text: 'Ana model yaniti' }]);
    const a = new Agent({ llm, eventBus: bus(), services: { crew: { delegate: async () => out } } });
    const r = await a.handle('bir sey yap', { channel: 'fast-b' }); assert.equal(r.reply, 'Ana model yaniti'); assert.equal(llm.calls.length, 2);
  }
});

test('delegate_parallel: yanitlar uzman adiyla dogrudan', async () => {
  const llm = scripted([{ toolCalls: [{ id: '1', name: 'delegate_parallel', args: { jobs: [{ role: 'research', task: 'a' }, { role: 'revenue', task: 'b' }] } }] }]);
  const crew = { parallel: async () => '[Atlas] A sonucu\n\n[Mint] B sonucu' };
  const r = await new Agent({ llm, eventBus: bus(), services: { crew } }).handle('ikisini yap', { channel: 'fast-c' });
  assert.equal(r.reply, 'Atlas: A sonucu\n\nMint: B sonucu'); assert.equal(llm.calls.length, 1);
});

test('uzman icinde: turdaki cagrilarin hepsi salt-okuma ise ayni anda; talimat dogrudan iletmeyi ve verifier kisitini soyler', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'services/crew.js'), 'utf8');
  assert.match(src, /const pre = allRead \? await Promise\.all\(/); assert.match(src, /riskOfCall\(c\) === 'read'/); assert.ok(src.includes("if (pre) out = pre[ci]; else"));
  const P = Agent.ORCH_PROMPT; assert.match(P, /final:false/); assert.match(P, /verifier \(Lens\) yalniz geri alinamaz ya da onemli islerden sonra/);
  const T = require('../services/core/tools').byName; assert.ok(T.delegate_to.parameters.properties.final); assert.ok(T.delegate_parallel.parameters.properties.final);
});

// Canli bulgu 2026-10-24: es zamanli (Promise dondurmeyen) okuma araclari paralel yolda "runT(...).catch is not a function" veriyordu
test('uzman icinde paralel okuma: es zamanli araclar ve es zamanli hata da calisir', async () => {
  const Crew = require('../services/crew'); const T = require('../services/core/tools').byName;
  T.__sync_a = { name: '__sync_a', risk: 'read', description: 'x', parameters: { type: 'object', properties: {} }, run: () => 'A-OUT' };
  T.__sync_b = { name: '__sync_b', risk: 'read', description: 'x', parameters: { type: 'object', properties: {} }, run: () => { throw new Error('boom'); } };
  try {
    const seen = []; const llm = { chat: async req => { seen.push(req); return seen.length === 1 ? { toolCalls: [{ id: 'a', name: '__sync_a', args: {} }, { id: 'b', name: '__sync_b', args: {} }] } : { text: 'Bitti.' }; } };
    const out = await new Crew({ eventBus: bus(), llm, services: {} }).delegate('research', 'oku', 'fast-sync', { spec: { name: 'Atlas', tools: ['__sync_a', '__sync_b'], brief: '' } });
    assert.match(out, /Bitti\./); const tools = seen[1].messages.filter(m => m.role === 'tool').map(m => m.content);
    assert.ok(tools.some(x => x.includes('A-OUT')), 'es zamanli sonuc'); assert.ok(tools.some(x => /ERROR: boom/.test(x)), 'es zamanli hata yakalanir');
  } finally { delete T.__sync_a; delete T.__sync_b; }
});

// "Yaptim" yanilgisi (kullanici notu 2026-10-17): uzman metni ne derse desin, arac sonucu basarisiz/onayda ise olgu satiri eklenir ve hizli yol kapanir
test('arac onaya dustu ya da hata verdi: uzman "yazdim" dese de olgu satiri eklenir; sonra basari gelirse satir kalkar', async () => {
  const Crew = require('../services/crew'); const T = require('../services/core/tools').byName;
  assert.equal(Crew.outcomeOf({ done: 'typed' }), null); assert.match(Crew.outcomeOf({ done: null, queued: 7 }), /onay bekliyor \(#7\)/);
  assert.match(Crew.outcomeOf('Queued for user approval (#9). Tell the user.'), /#9/); assert.ok(Crew.outcomeOf('ERROR: UI_FAILED')); assert.equal(Crew.outcomeOf('Notepad acildi'), null);
  let n = 0; T.__test_type = { name: '__test_type', risk: 'internal', description: 'x', parameters: { type: 'object', properties: {} }, run: async () => (++n === 1 ? { done: null, queued: 7, note: 'Onay kuyruguna eklendi' } : { done: 'typed' }) };
  try {
    const mk = calls => ({ chat: async () => calls.shift() });
    const spec = { name: 'Hex', tools: ['__test_type'], brief: '' };
    const one = await new Crew({ eventBus: bus(), llm: mk([{ toolCalls: [{ id: 'a', name: '__test_type', args: {} }] }, { text: 'Not Defterine yazdim.' }]), services: {} }).delegate('operator', 'yaz', 'fast-d', { spec });
    assert.match(one, /\n\(Onay bekleyen: #7 __test_type\)/); assert.match(one, /\n\(Yapilamayan: __test_type: onay bekliyor \(#7\)\)/);
    const two = await new Crew({ eventBus: bus(), llm: mk([{ toolCalls: [{ id: 'b', name: '__test_type', args: {} }] }, { text: 'Yazdim.' }]), services: {} }).delegate('operator', 'yaz', 'fast-d', { spec });
    assert.equal(two, '[Hex] Yazdim.');
  } finally { delete T.__test_type; }
  // Ajan: olgu satiri olan uzman yaniti dogrudan gitmez, ana model devam eder
  const llm = scripted([{ toolCalls: [{ id: '1', name: 'delegate_to', args: { role: 'operator', task: 'yaz' } }] }, { text: 'Yazma onay bekliyor (#7).' }]);
  const r = await new Agent({ llm, eventBus: bus(), services: { crew: { delegate: async () => '[Hex] Yazdim.\n(Yapilamayan: ui_type: onay bekliyor (#7))' } } }).handle('not defterine yaz', { channel: 'fast-e' });
  assert.equal(r.reply, 'Yazma onay bekliyor (#7).'); assert.equal(llm.calls.length, 2);
  assert.match(Agent.ORCH_PROMPT, /"Yapilamayan" satiri varsa o isi yapildi deme/);
});

test('eylem uzmani arac cagirmadan "yaptim" derse bir kez hatirlatilir; yine cagirmazsa olgu satiri eklenir (arastirma uzmani haric)', async () => {
  const Crew = require('../services/crew'); const seen = [];
  const llm = { chat: async req => { seen.push(req.messages.length); return { text: 'Not Defterine yazdim.', toolCalls: [] }; } };
  const out = await new Crew({ eventBus: bus(), llm, services: {} }).delegate('operator', 'not defterine merhaba yaz', 'fast-f');
  assert.equal(seen.length, 2, 'bir hatirlatma turu'); assert.match(out, /\n\(Yapilamayan: hicbir arac cagrilmadi; eylem yapilmadi\)(\n\n🔍 \[Lens · Verifier\] ❌ [^\n]*)?$/u);   // 2026-10-23: kanita dayali Lens rozeti sona eklenir
  const seen2 = []; const res = await new Crew({ eventBus: bus(), llm: { chat: async () => (seen2.push(1), { text: 'Ozet', toolCalls: [] }) }, services: {} }).delegate('research', 'bilgi ver', 'fast-f');
  assert.equal(seen2.length, 1); assert.equal(res.split('\n\n🔍')[0], `[${res.slice(1, res.indexOf(']'))}] Ozet`);   // arastirmaya hatirlatma yok; Lens rozeti ayri paragraf
  const src = fs.readFileSync(path.join(__dirname, '..', 'services/crew.js'), 'utf8'); assert.ok(src.includes('never a scheduled task'));
  assert.match(require('../services/core/tools').byName.schedule_create.description, /serbest calis" icin KULLANMA/);
});

test('uzman adiyla cagri ("Atlas a ... arastir"): devir icin model turu harcanmaz; gundelik sozcukler devretmez', async () => {
  const D = Agent.directRole; assert.equal(D("Atlas'a yapay zeka haberlerini araştır."), 'research'); assert.equal(D('Hey Mergen, Atlasa hava bak'), 'research'); assert.equal(D('Atlas, find news'), 'research');
  assert.equal(D("Iris'e mail yaz"), 'mail'); assert.equal(D('Atlas nedir?'), null); assert.equal(D('Karaya çıktık'), null); assert.equal(D('Echoes are fun'), null); assert.equal(D("Hex'e"), null);
  const llm = scripted([{ text: 'MODEL CAGRILMAMALI' }]); let got = null;
  const crew = { delegate: async (role, task) => { got = [role, task]; return '[Atlas] Haberler: ...'; } };
  const r = await new Agent({ llm, eventBus: bus(), services: { crew } }).handle("Atlas'a yapay zeka haberlerini araştır.", { channel: 'fast-g' });
  assert.equal(r.reply, 'Haberler: ...'); assert.equal(llm.calls.length, 0, 'ana model cagrilmadi'); assert.deepEqual(got, ['research', "Atlas'a yapay zeka haberlerini araştır.\n(Reply to the user in Turkish.)"]);
});

test('yanit dili (kullanici notu 2026-10-17): sezilen dil tura not olarak eklenir, hafizadaki dil satiri varsayilan sayilir, uzmana yanit dili gider', async () => {
  assert.match(Agent.langHint('What is the weather like today?'), /Ingilizce \(English\) yazdi: yanitin tamamini bu dilde ver/);
  assert.equal(Agent.langHint('Bildirimleri oku.'), ''); assert.equal(Agent.langHint('Bugün hava nasıl?'), ''); assert.equal(Agent.langHint('ok'), '');
  assert.match(Agent.langHint('Wie ist das Wetter heute?'), /Almanca/);
  assert.equal(Agent.memoryLang('Bilinenler:\n- Kullaniciyla Turkce konus.'), 'Bilinenler:\n- Varsayilan konusma dili Turkce; kullanici baska dilde yazar ya da konusursa o dilde yanit ver.');
  assert.match(Agent.systemPrompt(''), /bu kural hafizadaki dil tercihinden once gelir/);
  const ob = fs.readFileSync(path.join(__dirname, '..', 'services/onboarding.js'), 'utf8'); assert.ok(ob.includes('kullanici baska dilde yazar ya da konusursa o dilde yanit ver') && !ob.includes('} konus.`'));
  const llm = scripted([{ toolCalls: [{ id: '1', name: 'delegate_to', args: { role: 'operator', task: 'Open Notepad' } }] }]); let got = null;
  await new Agent({ llm, eventBus: bus(), services: { crew: { delegate: async (role, task) => { got = task; return '[Hex] ok'; } } } }).handle('Not defterini açıp içine merhaba yaz', { channel: 'fast-h' });
  assert.equal(got, 'Not defterini açıp içine merhaba yaz\n(Reply to the user in Turkish.)');   // 2026-11-18: gündelik uygulama + eylem fiili doğrudan Hex'e gider
  const sys = []; const llm2 = { last: 't', isCloud: () => false, chat: async req => { sys.push(req.system); return { text: 'Hi', toolCalls: [] }; } };
  await new Agent({ llm: llm2, eventBus: bus(), services: {} }).handle('What can you do for me today?', { channel: 'fast-i' }); assert.match(sys[0], /English\) yazdi/);
});
