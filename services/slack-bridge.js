// Mergen OS - Slack kanali (Socket Mode: disaridan erisim/port acmak gerekmez).
// Gerekli: SLACK_BOT_TOKEN (xoxb-), SLACK_APP_TOKEN (xapp-), SLACK_ALLOWED_USER (Uxxxx). Sadece o kullanicinin DM'lerine yanit verir.
let Bolt = null; try { Bolt = require('@slack/bolt'); } catch (e) {}

class SlackBridge {
  constructor({ eventBus, agent }) { this.eventBus = eventBus; this.agent = agent; this.app = null; this.dm = null; }
  get enabled() { return !!this.app; }
  async start() {
    if (require('./core/safety').blocked('Slack baslatma')) return;
    const bot = process.env.SLACK_BOT_TOKEN, appTok = process.env.SLACK_APP_TOKEN;
    if (this.app) return;
    if (!Bolt || !bot || !appTok) { this.eventBus.emit('system:log', { message: '[SLACK] Yapılandırılmamış.' }); return; }
    const allowed = String(process.env.SLACK_ALLOWED_USER || '').trim();
    const app = new Bolt.App({ token: bot, appToken: appTok, socketMode: true, logLevel: 'error' });
    app.message(async ({ message, say }) => {
      if (message.subtype || message.channel_type !== 'im') return;
      if (!allowed) { await say(`Eşleştirme: .env dosyasına SLACK_ALLOWED_USER=${message.user} ekle ve Mergen'i yeniden başlat.`); return; }
      if (message.user !== allowed) return;
      this.dm = message.channel;
      try { const r = await this.agent.handle(message.text || '', { channel: 'slack' }); await say(r.reply.slice(0, 3900)); }
      catch (e) { await say('Hata: ' + e.message.slice(0, 300)); }
    });
    app.action(/^(ok|no):\d+$/, async ({ ack, action, body, respond }) => {
      await ack();
      if (body.user.id !== allowed) return;
      const [act, id] = action.action_id.split(':');
      const r = await this.agent.decide(Number(id), act === 'ok');
      await respond({ replace_original: true, text: `#${id} → ${r.status}${r.result ? '\n```' + String(r.result).slice(0, 1500) + '```' : ''}` });
    });
    await app.start(); this.app = app;
    if (allowed) { try { const c = await app.client.conversations.open({ users: allowed }); this.dm = c.channel.id; } catch (e) {} }
    // Onay nereden verilirse verilsin Slack karti dugmesiz kalir ve sonucu yazar (kullanici karari 2026-10-24)
    this.eventBus.on('approval:decided', d => { const ts = this.cards && this.cards.get(Number(d && d.id)); if (!ts || !this.app || !this.dm) return; this.cards.delete(Number(d.id));
      const label = { done: '✅ onaylandı', failed: '⚠️ onaylandı, başarısız', rejected: '❌ reddedildi', expired: '⌛ süresi doldu' }[d.status] || String(d.status || 'kapandı');
      this.app.client.chat.update({ channel: this.dm, ts, text: `Onay #${d.id} — ${label}`, blocks: [] }).catch(() => {}); });
    this.eventBus.on('approval:new', a => this.post(`🔐 Onay #${a.id}: ${a.tool}`, [
      { type: 'section', text: { type: 'mrkdwn', text: `*Onay #${a.id}* · \`${a.tool}\`\n${a.reason || ''}\n\`\`\`${JSON.stringify(a.args).slice(0, 700)}\`\`\`` } },
      { type: 'actions', elements: [{ type: 'button', style: 'primary', text: { type: 'plain_text', text: 'Onayla' }, action_id: `ok:${a.id}` }, { type: 'button', style: 'danger', text: { type: 'plain_text', text: 'Reddet' }, action_id: `no:${a.id}` }] }], a.id));
    this.eventBus.emit('system:log', { message: '[SLACK] Aktif.' });
  }
  send(text) { this.post(text); }
  post(text, blocks, approvalId) { if (require('./core/safety').blocked('Slack mesaji')) return; if (this.app && this.dm) this.app.client.chat.postMessage({ channel: this.dm, text: String(text).slice(0, 3900), blocks })
    .then(r => { if (approvalId && r && r.ts) { this.cards = this.cards || new Map(); this.cards.set(Number(approvalId), r.ts); if (this.cards.size > 500) this.cards.delete(this.cards.keys().next().value); } }).catch(() => {}); }
}
module.exports = SlackBridge;
