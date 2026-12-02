// Kurulumda dil modeli secimi (kullanici paketi 2026-10-16, madde 2): saglayicilar esit; anahtari kullanici girer; secim kalici politikaya
// onay basligiyla yazilir ve /llm sayfasindan degistirilebilir. Eski LLM_CHAIN yolu kalkti; anahtar adimi onay basligi gonderir (428 aliyordu).
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('fs'); const path = require('path');
const w = fs.readFileSync(path.join(__dirname, '..', 'apps/hud/welcome.html'), 'utf8');

test('alti saglayici esit secenek; varsayilan "sonra karar ver" (Gemini)', () => {
  for (const v of ['gemini', 'openai_compat', 'openai', 'anthropic', 'ollama', 'local']) assert.ok(w.includes(`<option value="${v}">`), v);
  assert.ok(w.includes('<option value="">Decide later (default: Google Gemini)</option>'));
  const P = require('../services/core/model-policy').PROVIDERS; for (const v of ['gemini', 'openai_compat', 'openai', 'anthropic', 'ollama', 'local']) assert.ok(P[v], v + ' politikada var');
});

test('secim /api/llm/configure (SELECT_MODEL) ile; anahtar SAVE_SECRET ile; ikisi de acik onay; /llm baglantisi; LLM_CHAIN yok', () => {
  assert.ok(w.includes("postC('/api/llm/configure',sel,'SELECT_MODEL')")); assert.ok(w.includes("postC('/api/setup/key',{name,value},'SAVE_SECRET')"));
  assert.equal((w.match(/if\(!\(await MergenDialog\.confirm\(/g) || []).length, 2, 'anahtar ve model secimi icin ayri onay (HUD diyalogu)');
  assert.ok(w.includes('href="/llm"')); assert.ok(!w.includes('LLM_CHAIN'));
  assert.ok(w.includes('highReasoning:CUR&&CUR.highReasoning'), 'mevcut zor gorev ve hassas rolleri korunur');
  assert.match(w, /\$\('next'\)\.onclick=async\(\)=>\{ collect\(\); if\(steps\[i\]\.dataset\.s==='6k' && !\(await saveKeys\(\)\)\) return;/);
});
