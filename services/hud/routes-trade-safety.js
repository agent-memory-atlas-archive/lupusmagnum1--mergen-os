// Mergen OS - Trader ACIL DURDURMA (tek yonlu guvenlik kapatmasi). Genel trade ayari DEGILDIR.
// - Yalnizca POST, yalnizca yerel HUD (uzak/Tailscale oturumu reddedilir: router local=true).
// - Istek govdesi OKUNMAZ: sunucu her zaman enabled=false uygular. enabled=true, mode, strategy, symbol, risk vb. hicbir alan kabul edilmez.
// - Kill switch acikken de calisir (riski yalnizca azaltir). Trader'i ACMANIN bir yolu yoktur.
// - Mevcut resmi trader.configure({ enabled: false }) mantigini kullanir (audit: mergen / trade:config) ve ayrica
//   user / trade:emergency-disable kaydi yazar (kaynak, onceki ve yeni deger, sonuc). Zaten kapaliysa config'e dokunmaz.
// - Yanit yalnizca durum ozetidir; config, portfoy, emir veya kimlik bilgisi dondurmez.
const { audit } = require('../core/db');

const PATH = '/api/trade/emergency-disable';

function emergencyDisable(trader, source = 'hud-local') {
  if (!trader || !trader.cfg || typeof trader.configure !== 'function') throw new Error('Trader motoru yuklenmedi.');
  const before = trader.cfg.enabled === true;
  if (before) trader.configure({ enabled: false }); // tek alan; sabit deger
  const after = trader.cfg.enabled === true;
  if (after) throw new Error('Trader kapatilamadi.'); // fail-closed: basarisizlik gizlenmez
  const result = before ? 'disabled' : 'already-disabled';
  try { audit('user', 'trade:emergency-disable', JSON.stringify({ source, previousEnabled: before, enabled: false, result })); } catch (e) {}
  return { ok: true, enabled: false, previousEnabled: before, changed: before, mode: trader.cfg.mode, result };
}

module.exports = function register(router) {
  const hud = router.hud;
  router.add('POST', PATH, ({ json }) => {
    try {
      const r = emergencyDisable(hud.services && hud.services.trader);
      try { hud.eventBus && hud.eventBus.emit('system:log', { message: `[TRADE] Acil durdurma: ${r.result} (mod ${r.mode}).` }); } catch (e) {}
      json(200, r);
    } catch (e) { json(500, { ok: false, error: e.message }); }
  }, { local: true });
};
module.exports.emergencyDisable = emergencyDisable;
module.exports.PATH = PATH;
