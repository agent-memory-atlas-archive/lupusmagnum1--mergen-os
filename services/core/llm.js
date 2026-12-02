// Mergen OS - LLM saglayici katmani. Saglayicilar degistirilebilir; Mergen'in beyni bu dosyaya bagli degildir.
// Ortak bicim: chat({ system, messages:[{role:'user'|'assistant'|'tool', content, toolCalls?, toolCallId?, name?}], tools:[{name,description,parameters}] })
//   -> { text, toolCalls:[{id,name,args}], provider, model }

const TIMEOUT = 90000;
try { require('./db').db.exec("CREATE TABLE IF NOT EXISTS llm_usage (day TEXT, provider TEXT, model TEXT, calls INTEGER, tin INTEGER, tout INTEGER, ms INTEGER, PRIMARY KEY(day, provider, model))"); } catch (e) {}

// Gemini/Vertex arac semasi (OpenAPI alt kumesi): JSON Schema'ya ozgu alanlari reddeder (2026-10-31 canli bulgu: Composio/MCP
// araclarindaki "$schema" ve "additionalProperties" yuzunden HTTP 400). Bu alanlar temizlenir; ["string","null"] tipi tek tipe
// + nullable olur, const tek elemanli enum olur. Saf; girdi degistirilmez.
const SCHEMA_DROP = new Set(['$schema', '$id', '$ref', '$defs', '$comment', 'definitions', 'additionalProperties', 'patternProperties', 'unevaluatedProperties', 'examples', 'default', 'const', 'dependentRequired', 'dependentSchemas', 'if', 'then', 'else', 'not', 'contentEncoding', 'contentMediaType', 'readOnly', 'writeOnly', 'deprecated']);
function geminiSchema(s) {
  if (Array.isArray(s)) return s.map(geminiSchema);
  if (!s || typeof s !== 'object') return s;
  const o = {};
  for (const [k, v] of Object.entries(s)) {
    if (SCHEMA_DROP.has(k)) continue;
    if (k === 'properties' && v && typeof v === 'object') { o.properties = {}; for (const [p, ps] of Object.entries(v)) o.properties[p] = geminiSchema(ps); continue; }
    if (k === 'type' && Array.isArray(v)) { const t = v.filter(x => x !== 'null'); o.type = t[0] || 'string'; if (t.length < v.length) o.nullable = true; continue; }
    o[k] = (v && typeof v === 'object') ? geminiSchema(v) : v;
  }
  if (s.const !== undefined && o.enum === undefined && (typeof s.const === 'string')) o.enum = [s.const];
  if (Array.isArray(o.required) && o.properties) { o.required = o.required.filter(r => r in o.properties); if (!o.required.length) delete o.required; }
  return o;
}

// Asistan turu -> Gemini 'model' icerigi (2026-10-31 canli bulgu: kademeli yonlendirmede tur ortasinda saglayici degisince
// Vertex gemini-3.x "Function call is missing a thought_signature" dedi). Yalniz Gemini bicimindeki raw aynen kullanilir;
// baska saglayicinin turu metin + functionCall parcalarindan kurulur. Imzasiz ilk functionCall'a Google'in belgeledigi
// dogrulama-atlama imzasi eklenir (imza yalniz modelin kendi dusunce zinciri icindir; guvenlik denetimi degildir).
const SKIP_SIG = 'skip_thought_signature_validator';
function geminiTurn(m, curModel) {
  let parts;
  if (m.raw && m.raw.role === 'model' && Array.isArray(m.raw.parts)) { parts = m.raw.parts.map(p => ({ ...p }));
    // Imza modele ozeldir: baska Gemini modelinin imzasi "Invalid thought signature" (HTTP 400) verir (2026-11-01 canli bulgu) -> silinir, asagida atlama imzasi eklenir
    if (m.raw._model && curModel && m.raw._model !== curModel) parts = parts.filter(p => !p.thought).map(p => { const q = { ...p }; delete q.thoughtSignature; return q; }); }
  else {
    parts = []; if (m.content) parts.push({ text: m.content });
    for (const c of m.toolCalls || []) parts.push({ functionCall: { name: c.name, args: c.args || {} } });
    if (!parts.length) parts.push({ text: '' });
  }
  const fc = parts.filter(p => p.functionCall);
  if (fc.length && !fc.some(p => p.thoughtSignature)) fc[0].thoughtSignature = SKIP_SIG;
  return { role: 'model', parts };
}

async function postJson(url, body, headers = {}) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT) });
  const txt = await res.text();
  if (!res.ok) { const error = new Error(`HTTP ${res.status}: ${txt.slice(0, 300)}`); error.status = res.status; throw error; }
  return JSON.parse(txt);
}

// Akisli istek (SSE): her "data: {json}" satiri icin onEvent cagirilir. Hata ve zaman asimi postJson ile ayni bicimde firlatilir.
async function postSse(url, body, headers, onEvent) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(TIMEOUT) });
  if (!res.ok) { const txt = await res.text(); const error = new Error(`HTTP ${res.status}: ${txt.slice(0, 300)}`); error.status = res.status; throw error; }   // status: 429 yedegi akista da calissin
  const dec = new TextDecoder(); let buf = '';
  const line = l => { l = l.trim(); if (!l.startsWith('data:')) return; const d = l.slice(5).trim(); if (!d || d === '[DONE]') return; let j = null; try { j = JSON.parse(d); } catch (e) { return; } onEvent(j); };
  for await (const chunk of res.body) { buf += dec.decode(chunk, { stream: true }); let i; while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); } }
  if (buf.trim()) line(buf);
}

const policy = require('./model-policy');
const CreditNotice = require('./credit-notice');
// Anahtari reddedilen saglayici (Mercury 6, kullanici karari 2026-11-05): 401/403 alan aday, anahtari degisene kadar (en cok 6 saat)
// OTOMATIK zincirde atlanir; kullanicinin kendi secimi atlanmaz (sessiz gecis yok). Saglik taramasinda gorunur. Anahtar degeri tutulmaz, yalniz ozet.
const BAD_KEYS = new Map(); const BAD_KEY_TTL = 6 * 3600 * 1000;
const badKeyId = pol => pol.provider + (pol.selectedBy === 'paid_tier' ? ':paid' : '');
const keyFp = pol => { const names = [...((policy.PROVIDERS[pol.provider] || {}).keys || []), policy.VERTEX_ENV.key, policy.VERTEX_ENV.paidKey];
  return require('crypto').createHash('sha256').update(names.map(n => String(process.env[n] || '')).join('|')).digest('hex').slice(0, 12); };
function badKey(pol, now = Date.now()) { const b = BAD_KEYS.get(badKeyId(pol)); if (!b) return null; if (b.fp !== keyFp(pol) || now - b.ts > BAD_KEY_TTL) { BAD_KEYS.delete(badKeyId(pol)); return null; } return b; }
function markBadKey(pol, status, now = Date.now()) { BAD_KEYS.set(badKeyId(pol), { label: policy.label(pol), status, ts: now, at: new Date(now).toISOString(), fp: keyFp(pol) }); }
function badKeys() { return [...BAD_KEYS.entries()].filter(([, b]) => Date.now() - b.ts <= BAD_KEY_TTL).map(([id, b]) => ({ id, label: b.label, status: b.status, at: b.at })); }

// ---- Gemini (Google AI Studio & Vertex AI Express) ----
function gemini(model = policy.PRIMARY.model, opts = {}) {
  const key = opts.key || process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
  if (!key) return null;
  const provName = opts.providerName || 'gemini';
  const baseUrl = (opts.baseUrl || 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
  return {
    name: provName, model,
    async chat({ system, messages, tools, onText, _onStepDown }) {
      const contents = [];
      for (const m of messages) {
        if (m.role === 'user') {
          if (Array.isArray(m.parts)) {
            contents.push({ role: 'user', parts: m.parts });
          } else if (m.images && m.images.length) {
            const parts = [{ text: m.content || '' }];
            for (const img of m.images) parts.push({ inlineData: { mimeType: img.mimeType || 'image/jpeg', data: img.data } });
            contents.push({ role: 'user', parts });
          } else {
            contents.push({ role: 'user', parts: [{ text: m.content }] });
          }
        }
        else if (m.role === 'assistant') contents.push(geminiTurn(m, model));
        else if (m.role === 'tool') {
          // Ayni turdaki butun arac yanitlari TEK icerikte (Vertex: "number of function response parts is equal to the number of function call parts", 2026-11-01 canli)
          const part = { functionResponse: { name: m.name, response: { result: m.content } } }; const prev = contents[contents.length - 1];
          if (prev && prev.role === 'user' && prev.parts.length && prev.parts.every(p => p.functionResponse)) prev.parts.push(part); else contents.push({ role: 'user', parts: [part] });
        }
      }
      const body = { contents, generationConfig: { temperature: 0.4 } };
      if (system) body.systemInstruction = { parts: [{ text: system }] };
      if (tools && tools.length) body.tools = [{ functionDeclarations: tools.map(t => ({ name: t.name, description: t.description, parameters: geminiSchema(t.parameters) })) }];
      // Bos yanit: Gemini araclarla calisirken zaman zaman hic parca dondurmuyor (finishReason STOP, metin ve arac cagrisi yok; 2026-10-11'de olculdu).
      // AYNI modele en cok uc kez daha sorulur. Bu baska modele gecis degildir; her deneme kullanim sayacina yazilir (emptyRetries).
      // Ayrica ucretsiz Gemini katmaninda gemini-2.5-flash HTTP 429 (kota/hiz siniri) donerse bir kez otomatik gemini-2.5-flash-lite alt kademesine inilir.
      let activeModel = model, steppedDownFrom = null;
      let data, cand, parts, emptyRetries = 0; const usage = { in: 0, out: 0 };
      for (;;) {
      let any = false;
      try {
        if (typeof onText === 'function') {
          parts = []; data = {};
          await postSse(`${baseUrl}/models/${activeModel}:streamGenerateContent?alt=sse`, body, { 'x-goog-api-key': key }, ev => {
            if (ev.usageMetadata) data.usageMetadata = ev.usageMetadata; const c = ev.candidates && ev.candidates[0]; if (!c) return; any = true;
            for (const p of (c.content && c.content.parts) || []) { parts.push(p); if (p.text && !p.thought) { try { onText(p.text); } catch (e) {} } } });
          cand = any ? { content: { parts } } : null;
        } else {
          data = await postJson(`${baseUrl}/models/${activeModel}:generateContent`, body, { 'x-goog-api-key': key });
          cand = data.candidates && data.candidates[0];
          parts = (cand && cand.content && cand.content.parts) || [];
        }
      } catch (err) {
        if (err && err.status === 429 && provName === 'gemini' && activeModel === 'gemini-2.5-flash' && !steppedDownFrom && !any) {
          steppedDownFrom = activeModel;
          activeModel = policy.GEMINI_FREE_FALLBACK_MODEL || 'gemini-2.5-flash-lite';
          if (typeof _onStepDown === 'function') { try { _onStepDown(steppedDownFrom, activeModel); } catch (e) { require('./swallow')('llm:131', e); } }
          continue;
        }
        throw err;
      }
      { const um = data.usageMetadata || {}; usage.in += um.promptTokenCount || 0; usage.out += (um.candidatesTokenCount || 0) + (um.thoughtsTokenCount || 0); }
      const empty = !parts.some(p => (p.text && !p.thought) || p.functionCall);
      if (!empty || emptyRetries >= 3) break; emptyRetries++;
      // Ayni istek ayni bos yaniti uretebildigi icin (olculdu) yeniden denemede kisa bir hatirlatma eklenir; bu ek kalici gecmise YAZILMAZ.
      if (emptyRetries === 1) body.contents = contents.concat([{ role: 'user', parts: [{ text: '(Sistem notu: onceki yanitin bos geldi. Istegi yerine getirmek icin uygun araci cagir ya da kisa bir yanit yaz.)' }] }]);
      }
      const text = parts.filter(p => p.text && !p.thought).map(p => p.text).join('').trim();
      const toolCalls = parts.filter(p => p.functionCall).map((p, i) => ({ id: `g${Date.now()}${i}`, name: p.functionCall.name, args: p.functionCall.args || {} }));
      return { text, toolCalls, raw: cand && cand.content ? { role: 'model', parts, _model: activeModel } : null, provider: provName, model: activeModel, usage, ...(emptyRetries ? { emptyRetries } : {}), ...(steppedDownFrom ? { steppedDownFrom } : {}) };
    }
  };
}

// Bulut ses tanima (Gemini) talimati ve yanki temizligi. Model talimati dokume ekleyebiliyordu ("What's the weather like today? Bu ses kaydini
// olduğu gibi yazıya dök..."): talimat cumleleri (eski Turkce ve yeni Ingilizce) dokumden cikarilir; yalniz soylenen metin kalir.
const TRANSCRIBE_SYSTEM = 'Transcribe the audio verbatim in the language actually spoken. Do not translate. Output only the spoken words, with no explanations, quotes or timestamps. If there is no speech, output nothing.';
const ECHO = [/bu ses kayd[ıi]n[ıi] olduğu gibi yazıya dök\.?/gi, /dil büyük ihtimalle türkçe\.?/gi, /sadece söylenen metni yaz[^.]*\.?/gi, /konuşma yoksa boş yanıt ver\.?/gi,
  /transcribe the audio verbatim[^.]*\.?/gi, /do not translate\.?/gi, /output only the spoken words[^.]*\.?/gi, /if there is no speech[^.]*\.?/gi];
// Sohbet gecmisi icin: yalniz kirli kayit (talimat yankisi ya da metin <tool_call>) temizlenir; temiz mesajin bicimi korunur
function scrubHistory(t) { const s = String(t == null ? '' : t); if (!s.includes('<tool_call>') && !ECHO.some(rx => s.search(rx) >= 0)) return s; return cleanTranscript(s.replace(TC_RX_ALL, ' ')); }
const TC_RX_ALL = /<tool_call>[\s\S]*?(?:<\/tool_call>|$)/g;
function cleanTranscript(t) { let s = String(t || ''); for (const rx of ECHO) s = s.replace(rx, ' '); s = s.replace(/\s+/g, ' ').trim(); return s.replace(/^["'“”«»]+|["'“”«»]+$/g, '').trim(); }
// Bazi modeller (ozellikle ucretsiz / OpenAI uyumlu) araci yerel arac cagrisi yerine METIN olarak yazar: <tool_call>{"name":..,"arguments":..}</tool_call>
// ya da <tool_call>ad</tool_call> (kullanici bildirdi 2026-10-17). Etiket kullaniciya asla gosterilmez; ad sunulan araclardan biriyse gercek cagriya
// cevrilir (model zaten yerel cagri yapmadiysa), degilse atilir. Saf.
const TC_RX = /<tool_call>\s*([\s\S]*?)\s*<\/tool_call>|<tool_call>\s*([\s\S]*)$/g;
// Ayni sorunun ikinci bicimi (2026-10-17 canli deneme): ```json {"name":"web_search","arguments":{...}} ``` kod blogu. Yalniz "name" sunulan bir
// arac ve "arguments"/"parameters" alani varsa cagriya cevrilir; ornek JSON gosteren ya da bilinmeyen adli bloklar metinde AYNEN kalir.
const FENCE_RX = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/g;
function fencedToolCalls(r, names, calls) {
  return r.replace(FENCE_RX, (m, body) => { let j = null; try { j = JSON.parse(body); } catch (e) { return m; }
    const name = j && typeof j.name === 'string' ? j.name : null; const has = j && (j.arguments !== undefined || j.parameters !== undefined);
    if (!name || !names.has(name) || !has) return m;
    let args = j.arguments !== undefined ? j.arguments : j.parameters; if (typeof args === 'string') { try { args = JSON.parse(args); } catch (e) { args = {}; } }
    calls.push({ id: 'txt_' + (calls.length + 1), name, args: args && typeof args === 'object' && !Array.isArray(args) ? args : {} }); return ' '; });
}
function textToolCalls(r, tools) {
  if (!r || typeof r.text !== 'string' || !(r.text.includes('<tool_call>') || r.text.includes('```'))) return r;
  const names = new Set((tools || []).map(t => t && t.name).filter(Boolean)); const calls = [];
  const native0 = Array.isArray(r.toolCalls) && r.toolCalls.length;
  if (!r.text.includes('<tool_call>')) { if (native0) return r; const t2 = fencedToolCalls(r.text, names, calls); return calls.length ? { ...r, text: t2.replace(/[ \t]+/g, ' ').replace(/\s+$/g, '').trim(), toolCalls: calls } : r; }
  const text = r.text.replace(TC_RX, (m, a, b) => { const body = String(a || b || '').trim(); let name = null, args = {};
    try { const j = JSON.parse(body); name = j.name || (j.function && j.function.name) || null; args = j.arguments || j.args || j.parameters || (j.function && j.function.arguments) || {}; if (typeof args === 'string') { try { args = JSON.parse(args); } catch (e) { args = {}; } } }
    catch (e) { const mm = body.match(/^([A-Za-z_]\w*)/); name = mm ? mm[1] : null; }
    if (name && names.has(name)) calls.push({ id: 'txt_' + (calls.length + 1), name, args: args && typeof args === 'object' && !Array.isArray(args) ? args : {} });
    return ' '; }).replace(/[ \t]+/g, ' ').replace(/\s+$/g, '').trim();
  const native = Array.isArray(r.toolCalls) && r.toolCalls.length; return { ...r, text, toolCalls: native ? r.toolCalls : calls };
}
// Akista <think>...</think> bloklarini ayiklar (etiket parcalar arasinda bolunebilir). Durumlu: her akis icin yeni bir tane.
function thinkFilter() {
  let think = false, pend = '';
  return chunk => {
    let s = pend + chunk, out = ''; pend = '';
    while (s) {
      if (think) { const j = s.indexOf('</think>'); if (j < 0) { pend = s.slice(-7); return out; } s = s.slice(j + 8); think = false; continue; }
      const j = s.indexOf('<think>');
      if (j < 0) { const k = s.lastIndexOf('<'); if (k >= 0 && s.length - k < 7 && '<think>'.startsWith(s.slice(k))) { out += s.slice(0, k); pend = s.slice(k); } else out += s; return out; }
      out += s.slice(0, j); s = s.slice(j + 7); think = true;
    }
    return out;
  };
}

// OpenAI uyumlu akis: metin parcalari onText'e gider, arac cagrilari parca parca birlesir; sonuc bicimi akissiz yolla aynidir.
async function compatStream(name, url, body, headers, onText) {
  const sb = { ...body, stream: true }; if (name === 'openai' || name === 'openai_compat') sb.stream_options = { include_usage: true };
  let full = '', usage = {}, streamed = false; const calls = []; const filt = thinkFilter();
  try {
    await postSse(url, sb, headers, ev => {
      if (ev.error) { const e = new Error('Akis hatasi: ' + String(ev.error.message || JSON.stringify(ev.error)).slice(0, 200)); e.status = Number(ev.error.code) || undefined; throw e; }
      if (ev.usage) usage = ev.usage;
      const ch = ev.choices && ev.choices[0]; if (!ch) return; const d = ch.delta || {};
      if (typeof d.content === 'string' && d.content) { full += d.content; const out = filt(d.content); if (out) { streamed = true; try { onText(out); } catch (e) {} } }
      for (const tc of d.tool_calls || []) { const i = Number.isInteger(tc.index) ? tc.index : calls.length; const c = calls[i] || (calls[i] = { id: '', name: '', args: '' });
        if (tc.id) c.id = tc.id; if (tc.function) { if (tc.function.name && !c.name) c.name = tc.function.name; if (tc.function.arguments) c.args += tc.function.arguments; } }
    });
  } catch (e) { e.streamed = streamed; throw e; }
  const toolCalls = calls.filter(c => c && c.name).map((c, i) => { let a = {}; try { a = JSON.parse(c.args || '{}'); } catch (e) {} return { id: c.id || `s${Date.now()}${i}`, name: c.name, args: a }; });
  return { text: full.replace(/<think>[\s\S]*?<\/think>/g, '').trim(), toolCalls, provider: name, usage: { in: usage.prompt_tokens || 0, out: usage.completion_tokens || 0 } };
}

// ---- OpenAI uyumlu (Ollama /v1, NVIDIA NIM, OpenRouter, OpenAI ...) ----
function openaiCompat(name, baseUrl, key, model) {
  if (!baseUrl || !model) return null;
  return {
    name, model,
    async chat({ system, messages, tools, onText }) {
      const msgs = [];
      if (system) msgs.push({ role: 'system', content: system });
      for (const m of messages) {
        if (m.role === 'assistant') {
          const o = { role: 'assistant', content: m.content || '' };
          if (m.toolCalls && m.toolCalls.length) o.tool_calls = m.toolCalls.map(c => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args || {}) } }));
          msgs.push(o);
        } else if (m.role === 'tool') msgs.push({ role: 'tool', tool_call_id: m.toolCallId, content: String(m.content) });
        else if (m.images && m.images.length) {
          const parts = [{ type: 'text', text: m.content || '' }];
          for (const img of m.images) parts.push({ type: 'image_url', image_url: { url: `data:${img.mimeType || 'image/jpeg'};base64,${img.data}` } });
          msgs.push({ role: 'user', content: parts });
        }
        else msgs.push({ role: 'user', content: m.content });
      }
      const body = { model, messages: msgs, temperature: 0.4, stream: false };
      // OpenRouter ucretsiz yonlendirici istegi Google modeline de verebilir; o zaman ayni sema kurallari gecerli (2026-10-31 canli bulgu)
      const gSchema = /(^|\/)(free|google\/|gemini)/i.test(String(model)) || /openrouter\/free/i.test(String(model));
      if (tools && tools.length) body.tools = tools.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: gSchema ? geminiSchema(t.parameters) : t.parameters } }));
      const url = baseUrl.replace(/\/$/, '') + '/chat/completions', hdr = key ? { Authorization: `Bearer ${key}` } : {};
      // Akis: yalniz cagiran onText verdiyse. Uc akisi desteklemiyorsa (hic metin gelmeden 400/404/415/422/501) AYNI model akissiz denenir; baska modele gecis yok.
      if (typeof onText === 'function') {
        try { return { ...(await compatStream(name, url, body, hdr, onText)), model }; }
        catch (e) { if (e.streamed || ![400, 404, 415, 422, 501].includes(e.status)) throw e; }
      }
      const data = await postJson(url, body, hdr);
      const msg = data.choices && data.choices[0] && data.choices[0].message || {};
      const toolCalls = (msg.tool_calls || []).map(c => { let a = {}; try { a = JSON.parse(c.function.arguments || '{}'); } catch (e) {} return { id: c.id, name: c.function.name, args: a }; });
      const text = String(msg.content || '').replace(/<think>[\s\S]*?<\/think>/g, '').trim();
      const us = data.usage || {};
      return { text, toolCalls, provider: name, model, usage: { in: us.prompt_tokens || 0, out: us.completion_tokens || 0 } };
    }
  };
}

// ---- Anthropic (Claude API; Messages API, ham HTTP - yeni npm paketi eklenmez) ----
// Anahtar: kullanicinin KENDI ANTHROPIC_API_KEY degeri.
// Notlar: guncel modellerde ornekleme parametreleri (temperature vb.) ve zorunlu arac secimi reddedildigi icin GONDERILMEZ; dusunme
// ayari gonderilmez (model varsayilani). Sunucu tarafi yedek (`fallbacks`) BILEREK kullanilmaz: Mergen politikasi sessiz gecise izin vermez.
// Arac sonuclari tek bir kullanici mesajinda toplanir; asistan icerigi (dusunme bloklari dahil) sonraki istekte AYNEN geri gonderilir.
const ANTHROPIC_VERSION = '2023-06-01';
function anthropic(model) {
  const key = process.env.ANTHROPIC_API_KEY; if (!key || !model) return null;
  return {
    name: 'anthropic', model,
    async chat({ system, messages, tools, onText }) {
      const msgs = []; const push = (role, blocks) => { const last = msgs[msgs.length - 1]; if (last && last.role === role && Array.isArray(last.content) && !last.raw) last.content.push(...blocks); else msgs.push({ role, content: blocks }); };
      for (const m of messages) {
        if (m.role === 'assistant') {
          if (m.raw && m.raw.role === 'assistant' && Array.isArray(m.raw.content)) { msgs.push({ role: 'assistant', content: m.raw.content, raw: true }); continue; }   // ayni saglayicidan: aynen
          const blocks = []; if (m.content) blocks.push({ type: 'text', text: String(m.content) });
          for (const c of m.toolCalls || []) blocks.push({ type: 'tool_use', id: c.id, name: c.name, input: c.args || {} });
          if (blocks.length) msgs.push({ role: 'assistant', content: blocks });
        } else if (m.role === 'tool') push('user', [{ type: 'tool_result', tool_use_id: m.toolCallId, content: String(m.content == null ? '' : m.content) }]);
        else if (m.images && m.images.length) {
          const blocks = [{ type: 'text', text: String(m.content == null ? '' : m.content) }];
          for (const img of m.images) blocks.push({ type: 'image', source: { type: 'base64', media_type: img.mimeType || 'image/jpeg', data: img.data } });
          push('user', blocks);
        }
        else push('user', [{ type: 'text', text: String(m.content == null ? '' : m.content) }]);
      }
      const body = { model, max_tokens: 16000, messages: msgs.map(x => ({ role: x.role, content: x.content })) };
      if (system) body.system = system;
      if (tools && tools.length) body.tools = tools.map(t => ({ name: t.name, description: t.description, input_schema: t.parameters || { type: 'object', properties: {} } }));
      const hdr = { 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION };
      // Akis (yalniz onText verildiyse): bloklar (dusunme + imza dahil) parcalardan AYNEN kurulur; sonuc bicimi akissiz yolla aynidir.
      let data;
      if (typeof onText === 'function') {
        const blocks = []; let stop = null; const us = {};
        await postSse('https://api.anthropic.com/v1/messages', { ...body, stream: true }, hdr, ev => {
          if (ev.type === 'error') { const e = new Error('Akis hatasi: ' + String((ev.error && ev.error.message) || '').slice(0, 200)); e.status = ev.error && ev.error.type === 'overloaded_error' ? 529 : undefined; throw e; }
          if (ev.type === 'message_start' && ev.message) Object.assign(us, ev.message.usage || {});
          else if (ev.type === 'content_block_start' && ev.content_block) blocks[ev.index] = { ...ev.content_block, ...(ev.content_block.type === 'tool_use' ? { _json: '' } : {}) };
          else if (ev.type === 'content_block_delta') { const b = blocks[ev.index], d = ev.delta || {}; if (!b) return;
            if (d.type === 'text_delta') { b.text = (b.text || '') + (d.text || ''); try { if (d.text) onText(d.text); } catch (e) {} }
            else if (d.type === 'input_json_delta') b._json += d.partial_json || '';
            else if (d.type === 'thinking_delta') b.thinking = (b.thinking || '') + (d.thinking || '');
            else if (d.type === 'signature_delta') b.signature = (b.signature || '') + (d.signature || ''); }
          else if (ev.type === 'message_delta') { if (ev.delta && ev.delta.stop_reason) stop = ev.delta.stop_reason; if (ev.delta && ev.delta.stop_details) data = { stop_details: ev.delta.stop_details }; if (ev.usage) Object.assign(us, ev.usage); }
        });
        for (const b of blocks) if (b && b.type === 'tool_use') { try { b.input = b._json ? JSON.parse(b._json) : (b.input || {}); } catch (e) { b.input = {}; } delete b._json; }
        data = { ...(data || {}), content: blocks.filter(Boolean), stop_reason: stop, usage: us };
      } else data = await postJson('https://api.anthropic.com/v1/messages', body, hdr);
      const content = Array.isArray(data.content) ? data.content : [];
      if (data.stop_reason === 'refusal') throw new Error('Model istegi reddetti (refusal' + (data.stop_details && data.stop_details.category ? ': ' + data.stop_details.category : '') + ').');
      const text = content.filter(b => b && b.type === 'text' && b.text).map(b => b.text).join('').trim();
      const toolCalls = content.filter(b => b && b.type === 'tool_use').map(b => ({ id: b.id, name: b.name, args: b.input && typeof b.input === 'object' ? b.input : {} }));
      const us = data.usage || {};
      return { text, toolCalls, raw: { role: 'assistant', content }, provider: 'anthropic', model, stopReason: data.stop_reason || null,
        usage: { in: (us.input_tokens || 0) + (us.cache_read_input_tokens || 0) + (us.cache_creation_input_tokens || 0), out: us.output_tokens || 0 } };
    }
  };
}

// Politikadaki TEK saglayiciyi kurar (zincir yok). Saglayicilar esit statudedir; anahtar/model/adres eksikse null doner (cagri yapilmaz).
function buildProvider(p) {
  if (!p) return null;
  if (p.provider === 'vertex') {
    const vKey = process.env.VERTEX_API_KEY ? String(process.env.VERTEX_API_KEY).trim() : '';
    if (!vKey) return null;
    const vBase = (process.env.VERTEX_BASE_URL || 'https://aiplatform.googleapis.com/v1/publishers/google').replace(/\/+$/, '');
    return gemini(p.model || policy.vertexModel(), { key: vKey, providerName: 'vertex', baseUrl: vBase });
  }
  if (!policy.PROVIDERS[p.provider]) return null;
  const model = p.model || policy.modelFor(p.provider); const base = policy.baseFor(p.provider);
  if (p.provider === 'gemini') {
    if (p.selectedBy === 'paid_tier' && process.env.GOOGLE_PAID_API_KEY) {
      return gemini(model || policy.HIGH_REASONING.model, { key: String(process.env.GOOGLE_PAID_API_KEY).trim(), providerName: 'gemini' });
    }
    return gemini(model || policy.PRIMARY.model);
  }
  if (p.provider === 'anthropic') return anthropic(model);
  if (p.provider === 'openai') return process.env.OPENAI_API_KEY ? openaiCompat('openai', base, process.env.OPENAI_API_KEY, model) : null;
  if (p.provider === 'openai_compat') return openaiCompat('openai_compat', base, process.env.OPENAI_COMPAT_API_KEY || '', model);
  if (p.provider === 'local') return openaiCompat('local', base, '', model);
  if (p.provider === 'ollama') return openaiCompat('ollama', String(base || '').replace(/\/$/, '').replace(/\/v1$/, '') + '/v1', '', model);
  return null;
}

class LLM {
  constructor(eventBus) { this.eventBus = eventBus; this.last = null; this.refresh(); }
  async vision(prompt, jpeg) {
    require('./safety').assertAllowed('LLM gorsel analiz (bulut)');
    const key = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
    if (!key) throw new Error('Görsel analiz için Gemini anahtarı gerekli');
    const model = policy.PRIMARY.model;
    const data = await postJson(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: jpeg.toString('base64') } }, { text: prompt + ' Türkçe yanıt ver.' }] }] }, { 'x-goog-api-key': key });
    return ((data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || []).filter(p => p.text && !p.thought).map(p => p.text).join('').trim();
  }
  async transcribe(audio, mime = 'audio/webm') {
    require('./safety').assertAllowed('LLM ses tanima (bulut)');
    const key = process.env.GOOGLE_API_KEY || process.env.GEMINI_API_KEY;
    if (!key) throw new Error('Ses tanıma için Gemini anahtarı gerekli');
    const model = policy.PRIMARY.model;
    // Talimat SISTEM talimatinda (kullanici parcasinda degil): model onu dokume yankilamasin. Dil onyargisi yok: konusulan dilde, cevirmeden
    // (kullanici karari 2026-10-16: soru hangi dildeyse yanit o dilde). Yanki yine de gelirse cleanTranscript temizler.
    const data = await postJson(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { systemInstruction: { parts: [{ text: TRANSCRIBE_SYSTEM }] }, contents: [{ role: 'user', parts: [{ inlineData: { mimeType: mime, data: audio.toString('base64') } }] }], generationConfig: { temperature: 0 } }, { 'x-goog-api-key': key });
    return cleanTranscript(((data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || []).filter(p => p.text && !p.thought).map(p => p.text).join(''));
  }
  async local(prompt, system = '') {
    require('./safety').assertAllowed('LLM yerel cagri');
    // Politika: yerel model yalnizca acik dev secimiyle (MERGEN_LLM_DEV=1, MERGEN_LLM_PROVIDER=local|ollama)
    const p = policy.isLocal(this.policy.provider) ? this.provider : null;
    if (!p) throw new Error('Yerel model secili degil. Dil modelleri sayfasindan yerel bir saglayici (Ollama veya yerel sunucu) secin.');
    const r = await p.chat({ system, messages: [{ role: 'user', content: prompt }] });
    try { const est = x => Math.ceil(String(x || '').length / 4); const u = r.usage && (r.usage.in || r.usage.out) ? r.usage : { in: est(system) + est(prompt), out: est(r.text) };
      require('./db').db.prepare(`INSERT INTO llm_usage(day,provider,model,calls,tin,tout,ms) VALUES (date('now','localtime'),?,?,1,?,?,0) ON CONFLICT(day,provider,model) DO UPDATE SET calls=calls+1, tin=tin+excluded.tin, tout=tout+excluded.tout`).run(p.name, p.model, u.in, u.out); } catch (e) {}
    return r.text;
  }
  // Kullanicinin HUD'den acik model secimi, YALNIZ BU OTURUM icin (bellekte; yeniden baslatmada kalici secime doner). null -> oturum secimini kaldirir.
  select(provider, model) {
    const p = provider ? String(provider) : null;
    if (p && !policy.PROVIDERS[p]) throw new Error('Bilinmeyen saglayici: ' + p);
    if (model && !/^[A-Za-z0-9][A-Za-z0-9._:\/@-]{0,99}$/.test(String(model))) throw new Error('Gecersiz model adi');
    this.override = p ? { provider: p, model: model ? String(model) : null } : null; this.refresh();
    this.eventBus && this.eventBus.emit('system:log', { message: `[LLM] Kullanici secimi (oturum): ${this.describe()}` });
    return this.policySummary();
  }
  // Kalici secim: varsayilan / zor gorev / hassas icerik rolleri ve ACIK yedek sirasi. Yalniz kullanici, yalniz yerel HUD'dan cagrilir.
  configure(sel) {
    if (sel === null) policy.clearSelection(); else policy.setSelection(sel);
    this.override = null; this.refresh();
    this.eventBus && this.eventBus.emit('system:log', { message: `[LLM] Kalici secim: ${this.describe()} | yedek sirasi: ${policy.fallbackChain().map(policy.label).join(' > ') || 'yok'}` });
    return this.policySummary();
  }
  // Yetenek denemesi (kullanici istegiyle): kisa bir yanit ve bir arac cagrisi dener. Ucretli olabilir; maliyet tavani ve gunluk limit gecerlidir.
  async probe({ provider, model } = {}) {
    require('./safety').assertAllowed('LLM yetenek denemesi');
    const cg = require('../operator/cost-guard').check(); if (!cg.allow) throw new Error(cg.reason);
    const u = this.usage(); if (u.calls >= u.limit) throw new Error(`Gunluk AI cagri limiti doldu (${u.limit}).`);
    if (!policy.PROVIDERS[provider]) throw new Error('Bilinmeyen saglayici: ' + provider);
    const pol = { provider, model: model || policy.modelFor(provider), tier: 'probe', dev: false }; const p = buildProvider(pol);
    const out = { provider, model: pol.model, local: policy.isLocal(provider), configured: !!p, text: false, tools: false, ms: null, error: null };
    if (!p) { out.error = 'Yapilandirilmamis: anahtar, model adi veya adres eksik.'; return out; }
    if ((require('./guard').localOnly() || (global.__mergenOps && global.__mergenOps.offline)) && !out.local) { out.error = 'Sadece-yerel/cevrimdisi mod acik; bulut modeli denenmedi.'; return out; }
    const t0 = Date.now(); this.calls++;
    try {
      const r = await p.chat({ system: 'You are a connectivity check. Follow the instruction exactly.', messages: [{ role: 'user', content: 'Call the tool named ping with the argument ok set to true. If you cannot call tools, reply with the single word: pong' }],
        tools: [{ name: 'ping', description: 'Connectivity check. Call it once.', parameters: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] } }] });
      out.ms = Date.now() - t0; out.text = !!(r && (r.text || (r.toolCalls || []).length)); out.tools = !!(r && (r.toolCalls || []).some(c => c.name === 'ping'));
    } catch (e) { out.ms = Date.now() - t0; out.error = String(e.message || e).slice(0, 200); }
    this.eventBus && this.eventBus.emit('system:log', { message: `[LLM] Yetenek denemesi: ${policy.label(pol)} | yanit: ${out.text ? 'var' : 'yok'} | arac cagrisi: ${out.tools ? 'var' : 'yok'}${out.error ? ' | hata' : ''}` });
    return out;
  }
  refresh() {
    this.policy = policy.resolve({ override: this.override }); this.provider = buildProvider(this.policy);
    this.chain = this.provider ? [this.provider] : []; // geriye uyumluluk: tek elemanli, zincir degil
    const ign = policy.ignoredSettings();
    if (this.eventBus) {
      this.eventBus.emit('system:log', { message: `[LLM] Politika: ${this.describe()} | otomatik fallback: kapali` });
      if (ign.length) this.eventBus.emit('system:log', { message: `[LLM] Politika geregi yok sayilan ayarlar: ${ign.join(', ')}` });
    }
  }
  describe() { return policy.label(this.policy) + (this.provider ? '' : ' (anahtar/yapilandirma yok)'); }
  policySummary() { return { ...policy.summary(), primary: policy.label(policy.resolve({})), active: this.describe(), configured: !!this.provider, override: this.override || null, devMode: process.env.MERGEN_LLM_DEV === '1', cloud: this.isCloud(), lastOk: this.lastOk || null, lastError: this.lastError || null, lastFallback: this.lastFallback || null }; }
  isCloud(pol = this.policy) { return !policy.isLocal(pol.provider); }
  usage() { const d = new Date().toDateString(); if (this.day !== d) { this.day = d; this.calls = 0; } return { calls: this.calls, limit: parseInt(process.env.DAILY_AI_LIMIT || '800', 10) }; }
  async chat(req) {
    require('./safety').assertAllowed('LLM cagrisi');
    // Cost Guard (Faz 3): butce doluysa fail-closed; butce tanimli degilse davranis degismez
    const cg = require('../operator/cost-guard').check();
    if (!cg.allow) throw new Error(cg.reason);
    if (cg.warning && this.eventBus) this.eventBus.emit('system:log', { message: '[MALIYET] ' + cg.warning });
    const u = this.usage(); if (u.calls >= u.limit) throw new Error(`Gunluk AI cagri limiti doldu (${u.limit}). .env DAILY_AI_LIMIT ile degistirilebilir.`);
    const guard = require('./guard');
    // Zorluk kullanicinin istegine gore olculur, arac ciktisina gore degil (gece denemesi 2026-11-05: "son bildirimlerimi oku" araç sonucu uzun diye en pahali modele gidiyordu)
    const userMsgs = req && Array.isArray(req.messages) ? req.messages.filter(m => m && m.role === 'user' && typeof m.content === 'string') : [];
    const lastMsg = userMsgs.length ? userMsgs[userMsgs.length - 1].content : (req && Array.isArray(req.messages) && req.messages.length ? String(req.messages[req.messages.length - 1].content || '') : '');
    // Arac ici cagri (kullanici karari 2026-11-11): zorluk aracin kendi isteminden degil kullanicinin turundan (core/turn-context.js)
    const tc = require('./turn-context').inheritFor(req);
    const arb = tc ? policy.arbitrate({ text: tc.text, tier: tc.tier, sensitive: false, override: this.override, taskKind: null, userFacing: tc.userFacing, auto: req.autoArbitrate !== false })
      : policy.arbitrate({ text: lastMsg, tier: req && req.tier, sensitive: Boolean(req && req.sensitive), override: this.override, taskKind: req && req.taskKind, userFacing: !!(req && req.userFacing === true), auto: req ? req.autoArbitrate !== false : true });
    if (this.eventBus && arb && arb.reason) {
      this.eventBus.emit('system:log', { message: `[LLM] ${arb.reason}` });
    }
    const special = req && (arb.tier === 'high_reasoning' || req.sensitive === true);
    const first = (arb && arb.candidate) ? arb.candidate : (special ? policy.resolve({ tier: arb.tier === 'high_reasoning' ? 'high_reasoning' : undefined, sensitive: req.sensitive === true, override: this.override }) : this.policy);
    const offline = guard.localOnly() || (global.__mergenOps && global.__mergenOps.offline);
    const firstLocal = policy.isLocal(first.provider);
    const freeRouter = policy.isOpenRouterFree(first);
    const fallbacks = (arb && arb.fallbacks && arb.fallbacks.length) ? arb.fallbacks : policy.fallbackChain().filter(c => !firstLocal || policy.isLocal(c.provider));
    const primaryCandidate = first;
    const fallbackCandidates = fallbacks;
    const firstKey = `${primaryCandidate.provider}:${primaryCandidate.model || policy.modelFor(primaryCandidate.provider) || ''}:${primaryCandidate.selectedBy || ''}`;
    let chain = [primaryCandidate, ...fallbackCandidates.filter(c => `${c.provider}:${c.model || policy.modelFor(c.provider) || ''}:${c.selectedBy || ''}` !== firstKey)]; let lastErr = null;
    let credit = null;   // kredi bitti (402): { model, url } — bir alt kademeye inilir ve kullaniciya soylenir (kullanici karari 2026-11-01)
    for (let i = 0; i < chain.length; i++) {
      const pol = chain[i]; const p = pol === this.policy ? this.provider : buildProvider(pol); const local = policy.isLocal(pol.provider);
      try {
        if (offline && !local) throw new Error('Sadece-yerel/cevrimdisi mod acik; politika geregi bulut modeline gidilmiyor.');
        if (!p) throw new Error(`LLM yapilandirilmamis: ${policy.label(pol)} (anahtar, model adi veya adres eksik).`);
        const bk = pol !== this.policy && i < chain.length - 1 ? badKey(pol) : null;
        if (bk) { this.eventBus && this.eventBus.emit('system:log', { message: `[LLM] ${policy.label(pol)} atlandi: anahtari reddedildi (${bk.status}, ${bk.at.slice(11, 16)}); anahtar degisene kadar otomatik zincirde atlanir` }); continue; }
        if (i > 0) {
          const fallbackBudget = require('../operator/cost-guard').check();
          if (!fallbackBudget.allow) throw new Error(fallbackBudget.reason);
        }
        if (i > 0) { this.lastFallback = { at: new Date().toISOString(), from: policy.label(chain[i - 1]), to: policy.label(pol) };
          const fbWhy = credit ? `otomatik: ${credit.model} kredisi bitti (402), bir alt kademe` : pol.selectedBy === 'auto_on_429' ? 'otomatik: ucretsiz model 429 dondu' : pol.selectedBy === 'paid_tier' ? 'otomatik: kullandikca ode Google API katmani' : 'sizin tanimladiginiz sira';
          this.eventBus && this.eventBus.emit('system:log', { message: `[LLM] YEDEK MODELE GECILIYOR (${fbWhy}): ${policy.label(chain[i - 1])} -> ${policy.label(pol)}` }); }
        const paid = freeRouter && i === 0 ? this._paidFor(first, arb && arb.complexity) : (i === 0 && first.selectedBy === 'auto_operator_vertex') ? this._paidOperator() : null;   // 2026-11-09: Vertex yavas kalirsa da
        const r = paid ? await this._freeWithDeadline(p, pol, req, paid) : await this._call(p, pol, req); if (i > 0) r.fallbackFrom = policy.label(chain[0]);
        if (credit) { r.creditOut = { ...credit, usedInstead: policy.label(pol) }; this.creditNotice = { at: Date.now(), text: CreditNotice.text(r.creditOut) }; }
        else if (this.lastCreditOut && this.lastCreditOut.model === policy.label(pol)) this.lastCreditOut = null;   // kredi eklenmis: model yine yanit verdi
        return r;
      } catch (e) {
        lastErr = e;
        if ((e.status === 401 || e.status === 403) && !local) markBadKey(pol, e.status);
        if (e.status === 402) {
          // Kredi bitti: ayni saglayicinin kalan adaylari ayni bakiyeyi kullanir, ucretli/ust adaylar alt kademe degildir -> elenir;
          // OpenRouter ucretsiz (en alt kademe) yapilandirilmissa sona eklenir. Gecis gunlukte gorunur, maliyet tavani gecerli.
          if (!credit) { credit = { model: policy.label(pol), url: CreditNotice.billingUrl(pol, e.message) }; this.lastCreditOut = { ...credit, at: Date.now() }; }   // telefon kredi karti okur
          const tail = chain.slice(i + 1).filter(c => c.provider !== pol.provider && c.selectedBy !== 'paid_tier' && c.selectedBy !== 'user_high_reasoning');
          const or = { provider: 'openai_compat', model: 'openrouter/free', tier: 'default', dev: false, selectedBy: 'credit_stepdown' };
          if (pol.provider !== 'openai_compat' && !local && String(process.env.OPENAI_COMPAT_API_KEY || '').trim() && policy.isOpenRouterFree(or) && !tail.some(c => c.provider === 'openai_compat')) tail.push(or);
          chain = chain.slice(0, i + 1).concat(tail);
          this.eventBus && this.eventBus.emit('system:error', { message: `[LLM] ${policy.label(pol)} kredisi bitti (402)` + (tail.length ? `; alt kademe denenecek: ${tail.map(c => policy.label(c)).join(' -> ')}` : '; alt kademe yok') });
          if (tail.length) continue;
        }
        const nextPol = chain[i + 1];
        const nextIsLayered429 = nextPol && (nextPol.selectedBy === 'auto_on_429' || nextPol.selectedBy === 'paid_tier');
        const more = i < chain.length - 1 && (pol.selectedBy === 'vertex_pro_credit' || (nextIsLayered429 && e.status === 429) || (!freeRouter && !nextIsLayered429) || (freeRouter && i === 0 && e.status === 429));
        this.lastError = { at: new Date().toISOString(), model: policy.label(pol), message: String(e.message).slice(0, 160) };
        const reason = more ? 'ucretsiz kota/rate limit; tanimli yedek denenecek' : (freeRouter || nextIsLayered429) && e.status !== 429 ? 'ucretsiz model hatasi 429 degil; ucretli yedek atlandi' : 'otomatik fallback yok';
        this.eventBus && this.eventBus.emit('system:error', { message: `[LLM] ${policy.label(pol)} basarisiz (${reason}): ${String(e.message).slice(0, 160)}` });
        // Bakiye/kredi bitti (402): ham JSON yerine ne yapilacagini soyleyen cumle (2026-11-01 canli: kullaniciya ham hata gidiyordu); ayrinti gunlukte
        if (!more && credit) throw Object.assign(new Error(CreditNotice.text(credit)), { status: 402, creditOut: credit });
        if (!more) throw new Error(`LLM yanit vermedi (${policy.label(pol)}). ${String(e.message).slice(0, 300)}`);
      }
    }
    throw lastErr || new Error('LLM yanit vermedi.');
  }
  // Acik model secimiyle tek cagri (Mergen Code bagimsiz inceleme rolu; kullanici karari 2026-10-23). Yedek YOK: secilen model hata verirse
  // hata doner (sessiz gecis yok). Maliyet tavani, gunluk limit ve cevrimdisi/sadece-yerel kip chat() ile aynidir.
  async chatWith(sel, req) {
    require('./safety').assertAllowed('LLM cagrisi');
    const cg = require('../operator/cost-guard').check(); if (!cg.allow) throw new Error(cg.reason);
    const u = this.usage(); if (u.calls >= u.limit) throw new Error(`Gunluk AI cagri limiti doldu (${u.limit}).`);
    if (!sel || !policy.PROVIDERS[sel.provider]) throw new Error('Bilinmeyen saglayici: ' + (sel && sel.provider));
    const pol = { provider: sel.provider, model: sel.model || policy.modelFor(sel.provider), tier: 'review', dev: false, selectedBy: 'user_selection' };
    const local = policy.isLocal(pol.provider);
    if ((require('./guard').localOnly() || (global.__mergenOps && global.__mergenOps.offline)) && !local) throw new Error('Sadece-yerel/cevrimdisi mod acik; politika geregi bulut modeline gidilmiyor.');
    const p = buildProvider(pol); if (!p) throw new Error(`LLM yapilandirilmamis: ${policy.label(pol)} (anahtar, model adi veya adres eksik).`);
    this.eventBus && this.eventBus.emit('system:log', { message: `[LLM] Acik secimle cagri (yedeksiz): ${policy.label(pol)}` });
    return this._call(p, pol, req);
  }
  // Kullanici karari (2026-10-17): "Ucretsizde kalalim ama gecikmeyi onlemek icin belirli bir bekleme suresi koyalim; bu surede free model
  // calismazsa ucretliye gitsin." Ucretsiz OpenRouter modeli bekleme suresinde yanit vermeye BASLAMAZSA istek bir kez ucretli modele gider.
  // Hedef: zor gorev rolundeki model; o yoksa/ucretsizse kullanicinin tanimladigi ilk ucretli yedek; hicbiri yoksa gecis yok (beklenir).
  // Gecis gunlukte gorunur ("YEDEK MODELE GECILIYOR (otomatik: ucretsiz model N sn icinde yanit vermedi)"); maliyet tavani doluysa gecilmez.
  // Akista "yanit" = ilk metin parcasi (akis basladiysa beklenir); akissiz cagrida tam yanit (sure x2). Gec gelen ucretsiz yanit yok sayilir.
  freeDeadline() { const o = this.freeTimeoutMs; if (o && o.first > 0) return { first: o.first, full: o.full || o.first * 2 };
    const s = Number(process.env.MERGEN_FREE_TIMEOUT_SEC); const sec = Number.isFinite(s) && s >= 5 && s <= 300 ? s : 20; return { first: sec * 1000, full: sec * 2000 }; }
  // Kullanici karari 2026-11-05 (2026-10-17'yi degistirir): hedef isin zorluguna gore. Basit/orta is -> Gemini 2.5 Flash, sonra Vertex kredisi;
  // zor gorev modeli (Pro) yalniz zor iste ya da ikisi de yoksa. level: model-policy.classifyComplexity seviyesi.
  _paidFor(first, level = 'high') {
    const key = c => `${c.provider}:${c.model || policy.modelFor(c.provider) || ''}`;
    let hr = null; try { hr = policy.resolve({ tier: 'high_reasoning' }); } catch (e) {}
    const cheap = level === 'high' ? [] : [policy.configured('gemini') ? { provider: 'gemini', model: 'gemini-2.5-flash' } : null,
      policy.isVertexConfigured() && !require('../operator/cost-guard').vertexCreditStatus().exhausted ? { provider: 'vertex', model: policy.vertexModel() } : null];
    for (const c of [...cheap, hr, ...policy.fallbackChain()]) {
      if (!c || policy.isOpenRouterFree(c) || key(c) === key(first)) continue;
      const pol = { ...c, tier: 'fallback', selectedBy: 'auto_on_timeout' }; const p = buildProvider(pol); if (p) return { pol, p };
    }
    return null;
  }
  // Kullanici karari 2026-11-09: bilgisayar operatoru isi Vertex'te bekleme suresini asarsa kullandikca ode Gemini 2.5 Flash'a bir kez gecer.
  _paidOperator() {
    if (!String(process.env[policy.VERTEX_ENV.paidKey] || '').trim()) return null;
    const pol = { provider: 'gemini', model: 'gemini-2.5-flash', tier: 'fallback', dev: false, selectedBy: 'paid_tier' }; const p = buildProvider(pol); return p ? { pol, p } : null;
  }
  _freeWithDeadline(p, pol, req, paid) {
    const T = this.freeDeadline(), stream = typeof req.onText === 'function'; let started = false, abandoned = false, done = false;
    const req1 = stream ? { ...req, onText: t => { if (abandoned) return; started = true; req.onText(t); } } : req;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(async () => {
        if (done || (stream && started)) return;   // akis basladi: yanit geliyor, bekle
        const budget = require('../operator/cost-guard').check();
        if (!budget.allow) { this.eventBus && this.eventBus.emit('system:log', { message: `[LLM] Ucretsiz model yavas ama butce dolu; ucretli modele gecilmedi (${budget.reason})` }); return; }
        done = true; abandoned = true; const sec = Math.round((stream ? T.first : T.full) / 1000);
        this.lastFallback = { at: new Date().toISOString(), from: policy.label(pol), to: policy.label(paid.pol), reason: 'timeout' };
        this.eventBus && this.eventBus.emit('system:log', { message: `[LLM] YEDEK MODELE GECILIYOR (otomatik: ${pol.provider === 'vertex' ? 'Vertex' : 'ucretsiz model'} ${sec} sn icinde yanit vermedi): ${policy.label(pol)} -> ${policy.label(paid.pol)}` });
        try { const r = await this._call(paid.p, paid.pol, req); r.fallbackFrom = policy.label(pol); resolve(r); } catch (e) { reject(e); }
      }, stream ? T.first : T.full);
      if (timer.unref) timer.unref();
      this._call(p, pol, req1).then(r => { if (done) return; done = true; clearTimeout(timer); resolve(r); }, e => { if (done) return; done = true; clearTimeout(timer); reject(e); });
    });
  }
  // Tek saglayici cagrisi + kullanim kaydi (zincir mantigi chat() icindedir)
  async _call(p, pol, req) {
    this.calls++;
    const t0 = Date.now();
    {
      const r = await p.chat({
        ...req,
        _onStepDown: (fromModel, toModel) => {
          this.lastFallback = { at: new Date().toISOString(), from: `${pol.provider}:${fromModel}`, to: `${pol.provider}:${toModel}`, reason: 'gemini_lite_stepdown' };
          this.eventBus && this.eventBus.emit('system:log', { message: `[LLM] Gemini ucretsiz kota (429): ${fromModel} -> ${toModel} alt kademesine gecildi` });
        },
      });
      const usedProvider = (r && r.provider) || p.name;
      const usedModel = (r && r.model) || p.model;
      const effectivePol = usedModel !== pol.model || usedProvider !== pol.provider ? { ...pol, provider: usedProvider, model: usedModel } : pol;
      // Disari cikan veri sayaci: yalniz bulut saglayicilar; icerik degil, yaklasik boyut kaydedilir
      if (!policy.isLocal(pol.provider)) { try { require('./egress-log').record('llm', p.name, 'chat', String(req.system || '').length + (req.messages || []).reduce((a, m) => a + String(m.content || '').length, 0)); } catch (e) { require('./swallow')('llm:564', e); } }
      this.last = policy.label(effectivePol); this.lastOk = { at: new Date().toISOString(), model: this.last };
      try { const est = s => Math.ceil(String(s || '').length / 4); const u = r.usage && (r.usage.in || r.usage.out) ? r.usage : { in: est(req.system) + (req.messages || []).reduce((a, m) => a + est(m.content), 0), out: est(r.text) + 20 };
        require('./db').db.prepare(`INSERT INTO llm_usage(day,provider,model,calls,tin,tout,ms) VALUES (date('now','localtime'),?,?,1,?,?,?) ON CONFLICT(day,provider,model) DO UPDATE SET calls=calls+1, tin=tin+excluded.tin, tout=tout+excluded.tout, ms=ms+excluded.ms`).run(usedProvider, usedModel, u.in, u.out, Date.now() - t0);
        try { require('../operator/workflow-cost').recordLLM(p.name, p.model, u.in, u.out); } catch (e) {}   // workflow baglami varsa atif (olcum; engelleme yok)
      } catch (e) {}
      return textToolCalls(r, req.tools);
    }
  }
}

module.exports = LLM; module.exports.badKeys = badKeys; module.exports._markBadKey = markBadKey; module.exports._badKey = badKey; module.exports.gemini = gemini; module.exports.geminiSchema = geminiSchema; module.exports.geminiTurn = geminiTurn; module.exports.cleanTranscript = cleanTranscript; module.exports.textToolCalls = textToolCalls; module.exports.scrubHistory = scrubHistory; module.exports.TRANSCRIBE_SYSTEM = TRANSCRIBE_SYSTEM;
