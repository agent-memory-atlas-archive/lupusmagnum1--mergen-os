// Mergen OS - Telegram kanali (bagimliliksiz: Bot API'ye dogrudan fetch ile uzun sorgu).
// Sadece eslesmis sohbet (TELEGRAM_ALLOWED_CHAT_ID) ile konusur; onaylari dugmelerle alir.
// Geri alinamaz isler IKI ADIMDA onaylanir (ilk dokunus onay sorar). Sesli mesaj YEREL konusma tanima ile yaziya cevrilir ve komut olarak islenir.
const VOICE = Object.freeze({ maxSeconds: 120, maxBytes: 5 * 1024 * 1024 });
const redact = s => { try { return require('./core/secret-scanner').redact(String(s)); } catch (e) { return '[gizlendi]'; } };
class TelegramBridge {
  constructor({ eventBus, agent, stt = null }) { this.eventBus = eventBus; this.agent = agent; this.stt = stt; this.running = false; this.offset = 0; this.single = new Set(); }
  // Tek dokunusla onaylanabilir mi? Bilinmeyen onay (ornegin yeniden baslatmadan once gelen) iki adimli sayilir.
  needsTwoSteps(id) { return !this.single.has(Number(id)); }
  approvalMessage(a) { const two = a.twoStep !== false; if (!two) { this.single.add(Number(a.id)); if (this.single.size > 500) this.single.delete(this.single.values().next().value); }
    return { text: `🔐 Onay #${a.id}: ${a.tool}${two ? '  (geri alınamaz: iki adım)' : ''}\n${redact(a.reason || '')}\n${redact(JSON.stringify(a.args)).slice(0, 800)}`, markup: { inline_keyboard: [[{ text: '✅ Onayla', callback_data: `ok:${a.id}` }, { text: '❌ Reddet', callback_data: `no:${a.id}` }]] } }; }
  get enabled() { return this.running; }
  // Kurulum durumu (yalniz yerel HUD gosterir): belirtec var mi, calisiyor mu, eslesti mi; eslesme bekleniyorsa 6 haneli kod. Belirtec/sohbet no DONMEZ.
  status() { const paired = !!(this.allowed || String(process.env.TELEGRAM_ALLOWED_CHAT_ID || '').trim());
    return { configured: !!process.env.TELEGRAM_BOT_TOKEN, running: this.running === true, paired, pairCode: this.running && !paired && this.pairCode ? this.pairCode : null, ...(this.tokenRejected ? { tokenRejected: true } : {}) }; }
  api(method, body, timeout = 15000) {
    return fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}), signal: AbortSignal.timeout(timeout) }).then(r => r.json());
  }
  start() {
    if (require('./core/safety').blocked('Telegram baslatma')) return;
    if (this.running) return;
    if (!process.env.TELEGRAM_BOT_TOKEN) { this.eventBus.emit('system:log', { message: '[TELEGRAM] Yapılandırılmamış.' }); return; }
    this.allowed = String(process.env.TELEGRAM_ALLOWED_CHAT_ID || '').trim();
    this.running = true; this.tokenRejected = false;
    if (!this.allowed) {
      this.pairCode = String(Math.floor(100000 + Math.random() * 900000));
      this.eventBus.emit('system:log', { message: `[TELEGRAM] Eşleştirme kodu: ${this.pairCode} — bu kodu botuna gönder.` });
      this.eventBus.emit('system:briefing', { text: `Telegram eşleştirme kodu: **${this.pairCode}** — bu kodu Telegram'da botuna gönder.` });
    }
    if (!this.hooked) {
      this.hooked = true;
      this.eventBus.on('approval:new', a => { const m = this.approvalMessage(a); this.sendCard(a.id, m.text, m.markup); });
      // Onay nereden verilirse verilsin (HUD, centik, telefon) Telegram karti dugmesiz kalir ve sonucu yazar (kullanici karari 2026-10-24)
      this.eventBus.on('approval:decided', d => this.closeCard(d && d.id, d && d.status));
      this.eventBus.on('job:done', j => { if (j && j.notify && j.status !== 'cancelled') this.send(`${j.status === 'done' ? '✅' : '⚠️'} İş #${j.id} ${j.tool} ${j.status === 'done' ? 'bitti' : 'başarısız'} (${Math.round(j.sec / 60)} dk).`); });   // uzun arka plan isi bitince
      this.eventBus.on('video:done', v => this.send(`🎬 Video hazır: ${v.topic}\n${(v.videos || []).join('\n')}`));
    }
    this.poll();
    this.eventBus.emit('system:log', { message: '[TELEGRAM] Aktif.' });
  }
  async poll() {
    while (this.running) {
      try {
        const r = await this.api('getUpdates', { offset: this.offset, timeout: 30, allowed_updates: ['message', 'callback_query'] }, 40000);
        if (!r.ok) { this.eventBus.emit('system:error', { message: '[TELEGRAM] ' + (r.description || 'hata') }); if (r.error_code === 401 || r.error_code === 404) { this.running = false; this.tokenRejected = true;   // kurulum kartinda "belirtec reddedildi" (yeniden baslat degil)
 this.eventBus.emit('system:error', { message: '[TELEGRAM] Token geçersiz; Telegram kapatıldı.' }); return; } await new Promise(s => setTimeout(s, 5000)); continue; }
        for (const u of r.result) { this.offset = u.update_id + 1; this.handle(u).catch(e => this.eventBus.emit('system:error', { message: '[TELEGRAM] ' + e.message })); }
      } catch (e) { await new Promise(s => setTimeout(s, 3000)); }
    }
  }
  async handle(u) {
    if (u.callback_query) {
      const q = u.callback_query; if (String(q.message.chat.id) !== this.allowed) return;
      const [act, id] = String(q.data).split(':'); if (!/^(ok|ok2|no)$/.test(act) || !/^\d{1,12}$/.test(String(id))) return;
      // Geri alinamaz is: ilk dokunus yalniz ikinci onayi sorar; islem ancak 'ok2' ile calisir
      if (act === 'ok' && this.needsTwoSteps(id)) {
        await this.api('answerCallbackQuery', { callback_query_id: q.id, text: 'Geri alınamaz işlem: bir kez daha onaylayın.' });
        return this.api('editMessageReplyMarkup', { chat_id: q.message.chat.id, message_id: q.message.message_id, reply_markup: { inline_keyboard: [[{ text: '⚠️ Evet, eminim: onayla', callback_data: `ok2:${id}` }, { text: '❌ Vazgeç', callback_data: `no:${id}` }]] } });
      }
      const r = await this.agent.decide(Number(id), act !== 'no'); this.single.delete(Number(id));
      await this.api('answerCallbackQuery', { callback_query_id: q.id, text: r.status });
      return this.send(`#${id} → ${r.status}${r.result ? '\n' + String(r.result).slice(0, 1500) : ''}`);
    }
    const m = u.message; if (!m) return;
    if (m.voice && this.allowed && String(m.chat.id) === this.allowed) return this.voice(m);
    if (!m.text) return;
    const chatId = String(m.chat.id);
    if (!this.allowed) {
      if (m.text.trim() === this.pairCode) {
        await require('./core/vault').save('TELEGRAM_ALLOWED_CHAT_ID', chatId); this.allowed = chatId;
        this.eventBus.emit('system:log', { message: '[TELEGRAM] Eşleşme tamamlandı.' });
        return this.api('sendMessage', { chat_id: chatId, text: 'Eşleşme tamam. Artık Mergen ile buradan konuşabilirsin.' });
      }
      return this.api('sendMessage', { chat_id: chatId, text: 'Bu botu Mergen ile eşleştirmek için HUD\'de görünen 6 haneli kodu buraya yaz.' });
    }
    if (chatId !== this.allowed) return;
    this.api('sendChatAction', { chat_id: chatId, action: 'typing' }).catch(() => {});
    const r = await this.agent.handle(m.text, { channel: 'telegram' });
    return this.send(r.reply);
  }
  // Sesli mesaj: dosya Telegram'dan indirilir, YEREL konusma tanima ile yaziya cevrilir, taninan metin kullaniciya gosterilir ve komut olarak islenir.
  async voice(m) {
    const v = m.voice || {}; if (!this.stt) return this.send('Sesli komut için yerel konuşma tanıma hazır değil.');
    if ((v.duration || 0) > VOICE.maxSeconds || (v.file_size || 0) > VOICE.maxBytes) return this.send(`Sesli mesaj çok uzun (en çok ${VOICE.maxSeconds} saniye).`);
    let text = '';
    try { const f = await this.api('getFile', { file_id: v.file_id }); if (!f.ok || !f.result || !/^[A-Za-z0-9_\-./]{1,200}$/.test(String(f.result.file_path || ''))) throw new Error('dosya');
      const r = await fetch(`https://api.telegram.org/file/bot${process.env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`, { signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error('indirme');
      const buf = Buffer.from(await r.arrayBuffer()); if (buf.length > VOICE.maxBytes) throw new Error('boyut');
      text = String(await this.stt(buf, 'audio/ogg') || '').trim(); try { text = require('./voice/stt-corrections').apply(text); } catch (e) {}
    } catch (e) { return this.send('Sesli mesaj anlaşılamadı; yazarak gönderebilirsiniz.'); }
    if (text.length < 2) return this.send('Sesli mesajda konuşma duyamadım.');
    this.send('🎙 ' + text.slice(0, 500));
    const r = await this.agent.handle(text, { channel: 'telegram' }); return this.send(r.reply);
  }
  // Onay karti: mesaj no saklanir (yalniz bellekte, en cok 500) ki baska yerden karar verilince kart kapatilabilsin
  sendCard(id, text, reply_markup) { if (require('./core/safety').blocked('Telegram mesaji') || !(this.running && this.allowed)) return Promise.resolve();
    this.cards = this.cards || new Map();
    return this.api('sendMessage', { chat_id: this.allowed, text: String(text).slice(0, 4000), reply_markup }).then(r => { if (r && r.ok && r.result) { this.cards.set(Number(id), { mid: r.result.message_id, text: String(text).slice(0, 3800) }); if (this.cards.size > 500) this.cards.delete(this.cards.keys().next().value); } }).catch(() => {}); }
  closeCard(id, status) { const c = this.cards && this.cards.get(Number(id)); if (!c || !this.running || !this.allowed) return Promise.resolve(); this.cards.delete(Number(id)); this.single.delete(Number(id));
    const label = { done: '✅ onaylandı', failed: '⚠️ onaylandı, başarısız', rejected: '❌ reddedildi', expired: '⌛ süresi doldu' }[status] || String(status || 'kapandı');
    return this.api('editMessageText', { chat_id: this.allowed, message_id: c.mid, text: c.text + '\n\n— ' + label, reply_markup: { inline_keyboard: [] } }).catch(() => {}); }
  send(text, reply_markup) { if (require('./core/safety').blocked('Telegram mesaji')) return; if (this.running && this.allowed) this.api('sendMessage', { chat_id: this.allowed, text: String(text).slice(0, 4000), reply_markup }).catch(() => {}); }
}
module.exports = TelegramBridge; module.exports.VOICE = VOICE;
