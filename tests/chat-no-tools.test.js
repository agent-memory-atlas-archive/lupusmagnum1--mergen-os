'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert');
const CE = require('../services/core/complexity-engine');
const TM = require('../services/core/turn-timing');
const SR = require('../scripts/speed-report');

test('isPureChat: saf selamlasma vs arac gerektiren istekler', () => {
  assert.strictEqual(CE.isPureChat('selam'), true);
  assert.strictEqual(CE.isPureChat('merhaba'), true);
  assert.strictEqual(CE.isPureChat('nasılsın'), true);
  assert.strictEqual(CE.isPureChat('teşekkürler'), true);

  // Arac gerektiren ipucu icerenler (soru isareti, sayi, tarih, eylem)
  assert.strictEqual(CE.isPureChat('yarın hava?'), false);
  assert.strictEqual(CE.isPureChat('not al süt'), false);
  assert.strictEqual(CE.isPureChat('5 dolar kaç TL'), false);
  assert.strictEqual(CE.isPureChat('merhaba, yarın hava nasıl'), false);

  // D1 denetimi: Onay/yanit sozleri hicbir zaman aracsiz olamaz (aracli kalmali)
  for (const w of ['evet', 'tamam', 'olur', 'ok', 'yes', 'hayır', 'peki', 'anladım', 'no']) {
    assert.strictEqual(CE.isPureChat(w), false, `${w} aracsiz olamaz`);
  }

  // Anahtar MERGEN_CHAT_NO_TOOLS=0 eski davranis
  assert.strictEqual(CE.isPureChat('selam', { MERGEN_CHAT_NO_TOOLS: '0' }), false);
  assert.strictEqual(CE.isPureChat('merhaba', { MERGEN_CHAT_NO_TOOLS: '0' }), false);
});

test('turn-timing ve speed-report: aracsiz etiketi ve ayri sayim', () => {
  TM._reset();
  const t = TM.start('hud');
  t.setNoTools(true);
  const a = t.beforeModel();
  t.model(a - 500, a - 300, 'vertex:flash-lite', 120);
  const rec = t.finish({ reply: 'Merhaba! Nasıl yardımcı olabilirim?' });
  assert.strictEqual(rec.noTools, true);

  const ln = TM.line(rec);
  assert.match(ln, /\| araçsız/);

  const p = SR.parse('12:00:00 ' + ln);
  assert.strictEqual(p.noTools, true);

  const rep = SR.report([p]);
  assert.match(rep, /1 aracsiz/);
  assert.match(rep, /Aracsiz tur: 1 cagri/);
});

test('agent entegrasyonu: selam -> aracsiz, ipuclu istek -> aracli, anahtar 0 -> hep aracli', async () => {
  const Agent = require('../services/core/agent');
  const calls = [];
  const fakeLlm = {
    last: 'fake:test',
    async chat(req) {
      calls.push({ toolsCount: (req.tools || []).length, userFacing: req.userFacing });
      return { text: 'Merhaba!', toolCalls: [] };
    }
  };

  const agent = new Agent({ llm: fakeLlm, eventBus: { emit() {} }, services: {} });

  // 1. Selam -> aracsiz cagri (toolsCount === 0)
  calls.length = 0;
  await agent.handle('selam', { channel: 'hud', persist: false });
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].toolsCount, 0, 'selam icin arac listesi gonderilmemeli');

  // 2. "yarın hava?" -> aracli cagri (toolsCount > 0)
  calls.length = 0;
  await agent.handle('yarın hava?', { channel: 'hud', persist: false });
  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].toolsCount > 0, 'yarın hava? icin arac listesi gonderilmeli');

  // 3. "not al süt" -> isPureChat false (aracli sinifinda, modelsiz veya modelli aracli)
  assert.strictEqual(CE.isPureChat('not al süt'), false);
  calls.length = 0;
  await agent.handle('not al süt', { channel: 'hud', persist: false });
  if (calls.length > 0) {
    assert.ok(calls[0].toolsCount > 0, 'not al süt icin arac listesi gonderilmeli');
  }

  // 3b. Modelli komut -> LLM'e kesinlikle aracli gider
  calls.length = 0;
  await agent.handle('bana bir python fonksiyonu yaz', { channel: 'hud', persist: false });
  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].toolsCount > 0, 'komut icin arac listesi gonderilmeli');

  // 4. "5 dolar kaç TL" -> isPureChat false (aracli sinifinda)
  assert.strictEqual(CE.isPureChat('5 dolar kaç TL'), false, '5 dolar kac TL aracsiz olamaz (araclidir)');
  calls.length = 0;
  await agent.handle('5 dolar kaç TL', { channel: 'hud', persist: false });
  if (calls.length > 0) {
    assert.ok(calls[0].toolsCount > 0, 'modelli gittiyse arac listesi gonderilmeli');
  }

  // 4b. Modelli doviz sorusu -> LLM'e kesinlikle aracli gider
  calls.length = 0;
  await agent.handle('döviz kurları nasıl', { channel: 'hud', persist: false });
  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].toolsCount > 0, 'döviz sorusu icin arac listesi gonderilmeli');

  // 5. "merhaba, yarın hava nasıl" -> aracli cagri
  calls.length = 0;
  await agent.handle('merhaba, yarın hava nasıl', { channel: 'hud', persist: false });
  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].toolsCount > 0, 'merhaba, yarın hava nasıl icin arac listesi gonderilmeli');

  // 6. Anahtar 0 -> hep aracli
  const oldEnv = process.env.MERGEN_CHAT_NO_TOOLS;
  try {
    process.env.MERGEN_CHAT_NO_TOOLS = '0';
    calls.length = 0;
    await agent.handle('selam', { channel: 'hud', persist: false });
    assert.strictEqual(calls.length, 1);
    assert.ok(calls[0].toolsCount > 0, 'MERGEN_CHAT_NO_TOOLS=0 iken selam da aracli olmali');
  } finally {
    if (oldEnv === undefined) delete process.env.MERGEN_CHAT_NO_TOOLS;
    else process.env.MERGEN_CHAT_NO_TOOLS = oldEnv;
  }
});

test('agent: aracsiz turda tool_call donerse tam arac listesiyle yeniden denenir (arac kacagi yok)', async () => {
  const Agent = require('../services/core/agent');
  let attempt = 0;
  const calls = [];
  const fakeLlm = {
    last: 'fake:test',
    async chat(req) {
      attempt++;
      calls.push({ attempt, toolsCount: (req.tools || []).length });
      if (attempt === 1) {
        // Ilk cagri (aracsiz): model beklenmedik sekilde tool_call donduruyor
        return { text: '', toolCalls: [{ id: 'c1', name: 'capabilities', args: {} }] };
      }
      // Ikinci cagri (aracli yeniden deneme)
      return { text: 'Yetenekler kontrol edildi.', toolCalls: [] };
    }
  };

  const logs = [];
  const agent = new Agent({ llm: fakeLlm, eventBus: { emit() {} }, services: {} });
  agent.log = msg => logs.push(msg);

  await agent.handle('selam', { channel: 'hud', persist: false });

  assert.strictEqual(calls.length, 2, 'Iki kez cagrilmali: ilki aracsiz, ikincisi yeniden deneme');
  assert.strictEqual(calls[0].toolsCount, 0, 'Ilk cagri aracsiz');
  assert.ok(calls[1].toolsCount > 0, 'Yeniden deneme tam arac listesiyle');
  assert.ok(logs.some(l => l.includes('aracsiz turda arac istendi')), 'Gunlukte yeniden deneme gorunmeli');
});

test('D2: reminder_set ve todo_add text parametresi VERBATIM aciklamasina esittir', () => {
  const DT = require('../services/operator/daily-tools');
  const reminder = DT.TOOLS.find(t => t.name === 'reminder_set');
  const todo = DT.TOOLS.find(t => t.name === 'todo_add');
  assert.ok(reminder, 'reminder_set bulunmali');
  assert.ok(todo, 'todo_add bulunmali');
  assert.strictEqual(reminder.parameters.properties.text.description, DT.VERBATIM);
  assert.strictEqual(todo.parameters.properties.text.description, DT.VERBATIM);
});

test('D3: aracsiz turda model Turkce "Bakayım…" derse tam arac listesiyle yeniden denenir', async () => {
  const Agent = require('../services/core/agent');
  let attempt = 0;
  const calls = [];
  const fakeLlm = {
    last: 'fake:test',
    async chat(req) {
      attempt++;
      calls.push({ attempt, toolsCount: (req.tools || []).length });
      if (attempt === 1) {
        return { text: 'Bakayım…', toolCalls: [] };
      }
      return { text: 'Kontrol ettim, her şey yolunda.', toolCalls: [] };
    }
  };

  const logs = [];
  const agent = new Agent({ llm: fakeLlm, eventBus: { emit() {} }, services: {} });
  agent.log = msg => logs.push(msg);

  await agent.handle('selam', { channel: 'hud', persist: false });

  assert.strictEqual(calls.length, 2, 'Iki kez cagrilmali: ilki aracsiz, ikincisi yeniden deneme');
  assert.strictEqual(calls[0].toolsCount, 0, 'Ilk cagri aracsiz');
  assert.ok(calls[1].toolsCount > 0, 'Yeniden deneme tam arac listesiyle');
  assert.ok(logs.some(l => l.includes('aracsiz turda arac istendi')), 'Gunlukte yeniden deneme gorunmeli');
});

test('D1 ajan testi: asistanin sorusundan sonra kullanici "evet" derse tur aracli gider', async () => {
  const Agent = require('../services/core/agent');
  const calls = [];
  const fakeLlm = {
    last: 'fake:test',
    async chat(req) {
      calls.push({ toolsCount: (req.tools || []).length });
      return { text: 'Tamamdır, yapıyorum.', toolCalls: [] };
    }
  };

  const agent = new Agent({ llm: fakeLlm, eventBus: { emit() {} }, services: {} });
  await agent.handle('evet', { channel: 'hud', persist: false });

  assert.strictEqual(calls.length, 1);
  assert.ok(calls[0].toolsCount > 0, '"evet" yaniti aracli gitmeli, asla aracsiz gitmemeli');
});
