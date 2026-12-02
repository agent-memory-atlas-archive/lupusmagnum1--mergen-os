// Mergen OS - Kalici zamanlayici: workflowlari zamani gelince beyne talimat olarak verir.
const { db, audit } = require('./db');
const { computeNextRun, fmt } = require('./schedule-utils');

class Scheduler {
  constructor({ agent, eventBus, notify }) { this.agent = agent; this.eventBus = eventBus; this.notify = notify; this.busy = false; }
  start() {
    if (require('./safety').blocked('zamanlayici (workflow calistirma)')) return;
    this.timer = setInterval(() => this.tick(), 30000); setTimeout(() => this.tick(), 5000);
  }
  stop() { clearInterval(this.timer); }
  mailWarming(pre) {
    try { const c = this.agent && this.agent.services && this.agent.services.composio; return !!(pre && pre.code === 'NEEDS_MAIL' && c && typeof c.warming === 'function' && c.warming() && process.uptime() < 240); } catch (e) { return false; }
  }
  // On kosul bagimliliklari: bagli YouTube kanali ve e-posta (crew.mailAvailable). Okunamazsa "bagli degil" (fail-closed: is atlanir).
  preDeps() {
    const sv = (this.agent && this.agent.services) || {};
    return { now: new Date(), fmt,
      youtube: () => { const yt = sv.youtube; return !!(yt && typeof yt.slots === 'function' && yt.slots().some(x => x.connected)); },
      // Araclarin yuklu olmasi yetmez: Google hesap izni de verilmis olmali (2026-10-17: izinsiz her sabah calisip yeniden izin baglantisi uretiyordu)
      // Tek kaynak: crew.mailAvailable (yerel Google izinli gw_ ya da Composio Gmail; 2026-10-18 borc haritasi 1)
      mail: () => { try { return require('../crew').mailAvailable(sv); } catch (e) { return false; } } };
  }
  async tick() {
    // Test modu: hicbir workflow calismaz, next_run/last_run guncellenmez. Kill switch: ayni sekilde.
    if (require('./safety').blocked('workflow tetikleme')) return;
    if (require('./guard').killed() || require('./guard').paused()) return;
    if (this.busy) return; this.busy = true;
    try {
      const due = db.prepare("SELECT * FROM schedules WHERE enabled=1 AND next_run <= ?").all(fmt(new Date()));
      let quiet = false; try { quiet = require('../operator/quiet-hours').isQuiet(new Date()); } catch (e) { quiet = false; }
      const all = due.length ? db.prepare('SELECT id, name, prompt, last_run FROM schedules WHERE enabled=1').all() : [];
      for (const s of due) {
        // Sessiz saatler: is calistirilmaz (model cagrisi yok); yalniz next_run ilerler, last_run degismez. Sessiz saat bitince birikmis isler topluca calismaz.
        if (quiet) { db.prepare('UPDATE schedules SET next_run=? WHERE id=?').run(computeNextRun(s), s.id); audit('scheduler', 'quiet-skip', `#${s.id} ${s.name}`, true); this.eventBus.emit('system:log', { message: `[WORKFLOW] #${s.id} "${s.name}" sessiz saatte atlandi` }); continue; }
        // On kosul: gerekli hesap bagli degil ya da kopyasi bugun calisti -> model cagrisi yok; next_run ilerler, last_run degismez
        let pre = null; try { pre = require('../operator/workflow-health').preflight(s, all, this.preDeps()); } catch (e) { pre = null; }
        // Acilis penceresi (2026-11-12): e-posta Composio'dan geliyor ve oturum hala yukleniyorsa isi ATLAMA (next_run ilerlemez), sonraki turda (30 sn) yeniden dene.
        // 2026-11-11 09:42 "Inbox triage: NEEDS_MAIL" boyle bir yaris yuzunden o gunluk atlanmisti. Sinir: surec 4 dakikadan eskiyse ya da Composio hata verdiyse eski davranis.
        if (pre && this.mailWarming(pre)) { this.eventBus.emit('system:log', { message: `[WORKFLOW] #${s.id} "${s.name}" e-posta baglantisi yukleniyor, sonraki turda yeniden denenecek` }); continue; }
        if (pre) { db.prepare('UPDATE schedules SET next_run=? WHERE id=?').run(computeNextRun(s), s.id); audit('scheduler', 'precondition-skip', `#${s.id} ${s.name}: ${pre.code}`, true); this.eventBus.emit('system:log', { message: `[WORKFLOW] #${s.id} "${s.name}" atlandi: ${pre.reason}` }); continue; }
        db.prepare('UPDATE schedules SET last_run=?, next_run=? WHERE id=?').run(fmt(new Date()), computeNextRun(s), s.id);
        const self = all.find(x => x.id === s.id); if (self) self.last_run = fmt(new Date());
        this.eventBus.emit('system:log', { message: `[WORKFLOW] #${s.id} "${s.name}" calisiyor` });
        // Fiyat alarmi (vizyon #5, 2026-11-05; operator/price-watch.js): model cagrilmaz; urun sayfalari salt-okunur okunur, esik gecilince notify
        const PW = require('../operator/price-watch');
        if (PW.isPriceSchedule(s)) { try { await PW.checkAll({ notify: this.notify }); } catch (e) { audit('scheduler', 'price_watch', `#${s.id} ${e.message}`, false); } continue; }
        // Rutin (2026-10-19): model cagrilmaz; yalniz K0 adimlari (operator/routines.js)
        const R = require('../operator/routines');
        if (R.isRoutine(s)) {
          try { const { byName } = require('./tools'); const lines = await R.run(s, { byName, runTool: (n, a, c) => this.agent.runTool(n, a, c), risk: (t, a) => t.risk(this.agent.services || {}, a || {}) }); this.notify && this.notify(`🕘 ${s.name}\n\n${lines.join('\n')}`); }
          catch (e) { audit('scheduler', 'routine', `#${s.id} ${e.message}`, false); }
          continue;
        }
        // Modelsiz zamanlanmis is (Ö1, 2026-11-11, operator/schedule-fast.js): bilinen istem sabit adimlarla; eslesmez ya da null donerse asagidaki model yolu
        try {
          const { byName } = require('./tools'); const sv = (this.agent && this.agent.services) || {};
          const fast = await require('../operator/schedule-fast').run(s, { byName, db, runTool: (n, a, c) => this.agent.runTool(n, a, c), risk: (t, a) => (typeof t.risk === 'function' ? t.risk(sv, a || {}) : t.risk) });
          if (fast) { audit('scheduler', 'fast', `#${s.id} ${s.name} (${fast.id})`, true); if (fast.silent) this.eventBus.emit('system:log', { message: `[WORKFLOW] #${s.id} "${s.name}" modelsiz, sessiz bitti` }); else this.notify && this.notify(`🕘 ${s.name}\n\n${fast.text}`); continue; }
        } catch (e) { audit('scheduler', 'fast', `#${s.id} ${String(e.message).slice(0, 160)}`, false); }
        // Sabit adimli workflow (2026-10-24, operator/flows.js): sohbet modeli cagrilmaz; ai adimlari modele gider, onay duraklari kuyruga
        const F = require('../operator/flows');
        if (F.isFlowSchedule(s)) {
          try { const ag = this.agent; const out = await F.start(F.flowOf(s), { kind: 'schedule' }, { runTool: (n, a, c) => ag.runTool(n, a, { ...(c || {}), wait: true }), requestApproval: (n, a) => ag.requestApproval(n, a, 'workflow'), llm: ag.llm, services: ag.services, ops: ag.services && ag.services.ops, notify: this.notify });
            if (out && out.status === 'paused') this.notify && this.notify(`🧩 ${s.name}: onay bekliyor (Onaylar #${out.approvalId || '?'})`); }
          catch (e) { audit('scheduler', 'flow', `#${s.id} ${e.message}`, false); this.eventBus.emit('system:error', { message: `[WORKFLOW] #${s.id} sabit workflow: ${e.message}` }); }
          continue;
        }
        try {
          const r = await require('../operator/workflow-cost').run({ id: s.id, name: s.name }, () => this.agent.handle(`[Zamanlanmis workflow "${s.name}"] ${s.prompt} (Onemli bir degisiklik ya da yeni bulgu yoksa yalnizca [SESSIZ] yaz.)`, { channel: 'workflow' }));   // olcum: LLM cagrisi + sure bu workflow'a yazilir
          audit('scheduler', 'run', `#${s.id} ${s.name}`, true);
          const reply = String((r && r.reply) || '').trim();
          if (/^\[?SESSIZ\]?\s*$/i.test(reply)) {
            this.eventBus.emit('system:log', { message: `[WORKFLOW] #${s.id} "${s.name}" sessiz bitti (degisiklik yok)` });
          } else {
            this.notify && this.notify(`🕘 ${s.name}\n\n${reply}`);
          }
        } catch (e) {
          audit('scheduler', 'run', `#${s.id} ${e.message}`, false);
          this.eventBus.emit('system:error', { message: `[WORKFLOW] #${s.id} hata: ${e.message}` });
        }
      }
      // Kalici hedefler (/goal, vizyon #12): ayni zamanlayici turunda sirasi gelen tek hedef adimi (operator/goals.js kendi sinirlarini uygular)
      try { await require('../operator/goals').tick({ agent: this.agent, notify: this.notify }); } catch (e) { this.eventBus.emit('system:error', { message: '[HEDEF] ' + String(e.message).slice(0, 160) }); }
    } finally { this.busy = false; }
  }
}
module.exports = Scheduler;
