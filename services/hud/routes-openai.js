// Mergen OS - OpenAI uyumlu yerel uc route'lari (openai-compat/1; docs/OPENAI-COMPAT.md).
// /v1/models ve /v1/chat/completions: Bearer anahtar ister, ayar kapaliyken 404. Istek HUD sunucusunun ortak kapilarindan gecer
// (Host denetimi, uzak istekte oturum + CSRF, test modunda POST yok, yabanci Origin ve OPTIONS reddi); burada ek kapi yoktur.
// Anahtar uretme/iptal ve durum uclari yalniz bilgisayardaki HUD'den (local:true).
const OC = require('../openai-compat');

module.exports = function register(router) {
  const hud = router.hud;
  // Ortak kapi: ayar acik mi, anahtar gecerli mi, dakika siniri. Basarisizlikta OpenAI bicimli hata.
  const gate = (req, json) => {
    if (!OC.enabled()) { json(404, OC.err('Mergen OpenAI-compatible endpoint is off. Turn it on in Mergen Settings (on this computer).', 'not_found_error', 'endpoint_disabled')); return null; }
    const k = OC.verifyKey(OC.bearer(req));
    if (!k) { json(401, OC.err('Invalid or missing API key. Create one in Mergen Settings.', 'invalid_request_error', 'invalid_api_key')); return null; }
    if (!OC.rateOk(k.id)) { json(429, OC.err('Too many requests; slow down.', 'rate_limit_error', 'rate_limited')); return null; }
    return k;
  };
  router
    .add('GET', '/v1/models', ({ req, json }) => { if (gate(req, json)) json(200, OC.models()); })
    .add('POST', '/v1/chat/completions', async ({ req, res, body, json }) => {
      const k = gate(req, json); if (!k) return;
      let b; try { b = await body(); } catch (e) { return json(400, OC.err('Invalid JSON body')); }
      const pre = OC.toRequest(b); if (pre.error) return json(400, OC.err(pre.error));
      try { require('../core/db').audit('user:api', 'openai_compat:chat', `anahtar #${k.id} ${pre.text.length} karakter${b.stream ? ' akisli' : ''}`); } catch (e) {}   // icerik degil, yalniz uzunluk
      if (b.stream !== true) {
        let r; try { r = await OC.run(hud.agent, b); } catch (e) { return json(500, OC.err('Mergen could not answer: ' + String(e.message || e).slice(0, 160), 'server_error')); }
        if (r.error) return json(r.status || 400, OC.err(r.error, r.status === 429 ? 'rate_limit_error' : 'invalid_request_error'));
        return json(200, OC.completion(r.content, r.pending.length ? { mergen: { pending_approvals: r.pending } } : {}));
      }
      // SSE: once rol parcasi, ajan calisirken yorum satiri (baglanti canli kalir), sonra metin parcalari ve [DONE].
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Content-Type-Options': 'nosniff' });
      let closed = false; req.on('close', () => { closed = true; });
      const send = o => { if (!closed) res.write('data: ' + JSON.stringify(o) + '\n\n'); };
      const id = 'chatcmpl-' + require('crypto').randomBytes(12).toString('hex');
      send(OC.chunk(id, { role: 'assistant', content: '' }));
      const ping = setInterval(() => { if (!closed) res.write(': mergen working\n\n'); }, OC.LIMITS.PING_MS);
      let r; try { r = await OC.run(hud.agent, b); } catch (e) { r = { content: 'Mergen could not answer: ' + String(e.message || e).slice(0, 160) }; } finally { clearInterval(ping); }
      const text = r.error ? 'Error: ' + r.error : r.content;
      for (const part of OC.splitText(text)) send(OC.chunk(id, { content: part }));
      send(OC.chunk(id, {}, 'stop'));
      if (!closed) res.write('data: [DONE]\n\n');
      res.end();
    })
    // Yerel yonetim: durum, anahtar uret (yalniz bir kez gosterilir), iptal. Ac/kapat Ayarlar katalogundan ('api.openai_compat').
    .add('GET', '/api/openai-compat/status', ({ json }) => json(200, { version: OC.VERSION, enabled: OC.enabled(), model: OC.MODEL_ID, baseUrl: `http://127.0.0.1:${hud.port}/v1`, keys: OC.keys() }), { local: true })
    .add('POST', '/api/openai-compat/key', async ({ body, json }) => {
      let b = {}; try { b = (await body()) || {}; } catch (e) {}
      if (b.revoke != null) return json(200, { ok: OC.revokeKey(b.revoke) });
      json(200, OC.createKey(b.name));
    }, { local: true });
};
