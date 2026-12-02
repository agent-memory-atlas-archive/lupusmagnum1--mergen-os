// Mergen OS - Yerel LLM durum modulu (F3). Yalnizca loopback adreslere salt-okunur saglik/model istegi atar.
// Yerel model normal politikada KAPALI; yalnizca MERGEN_LLM_DEV=1 (gelistirici modu) + kullanicinin HUD'den acik secimiyle kullanilir.
// Gemini hata verdiginde yerel modele otomatik gecis YOKTUR.
const LOOPBACK = /^http:\/\/(127\.0\.0\.1|localhost|\[::1\]):\d+(\/|$)/i;

function endpoints() {
  const local = (process.env.LOCAL_LLM_URL || 'http://127.0.0.1:8081/v1').replace(/\/$/, '');
  const ollama = (process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
  return [
    { id: 'local', label: 'Yerel OpenAI-uyumlu sunucu (llama.cpp vb.)', base: local, model: process.env.LOCAL_LLM_MODEL || 'qwen3.5-4b', health: local.replace(/\/v1$/, '') + '/health', models: local + '/models' },
    { id: 'ollama', label: 'Ollama', base: ollama, model: process.env.OLLAMA_MODEL || 'qwen3.5:4b', health: ollama + '/api/version', models: ollama + '/api/tags' },
  ];
}

// Zaman asimi + tek tekrar (kisa geri cekilme) ile salt-okunur GET
async function getJson(url, { timeout = 1500, retries = 1 } = {}) {
  let last;
  for (let i = 0; i <= retries; i++) {
    try { const t0 = Date.now(); const r = await fetch(url, { signal: AbortSignal.timeout(timeout) }); const ms = Date.now() - t0; let j = null; try { j = await r.json(); } catch (e) {} return { ok: r.ok, status: r.status, ms, json: j }; }
    catch (e) { last = e; if (i < retries) await new Promise(r => setTimeout(r, 250 * (i + 1))); }
  }
  return { ok: false, error: last && last.name === 'TimeoutError' ? 'zaman asimi' : 'erisilemiyor' };
}

async function health() {
  const out = [];
  for (const e of endpoints()) {
    if (!LOOPBACK.test(e.base)) { out.push({ ...e, reachable: false, error: 'Guvenlik: yalnizca 127.0.0.1/localhost adresleri desteklenir.' }); continue; }
    const h = await getJson(e.health); const m = h.ok || h.status ? await getJson(e.models, { retries: 0 }) : { ok: false };
    let models = [];
    if (m.ok && m.json) models = (m.json.models || m.json.data || []).map(x => ({ name: x.name || x.id, sizeGB: x.size ? +(x.size / 1e9).toFixed(1) : null })).slice(0, 30);
    out.push({ id: e.id, label: e.label, endpoint: e.base, configuredModel: e.model, reachable: !!(h.ok || (h.status && h.status < 500)), latencyMs: h.ms || null, models,
      capacity: models.length ? `${models.length} model mevcut${models.some(x => x.sizeGB) ? `, en buyugu ~${Math.max(...models.map(x => x.sizeGB || 0))} GB` : ''}` : (h.ok ? 'model listesi alinamadi' : null), error: h.ok ? null : (h.error || (h.status ? 'HTTP ' + h.status : null)) });
  }
  return out;
}

function devMode() { return process.env.MERGEN_LLM_DEV === '1'; }

module.exports = { endpoints, health, devMode, getJson, LOOPBACK };
