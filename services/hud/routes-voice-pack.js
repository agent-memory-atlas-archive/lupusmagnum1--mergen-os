// Mergen OS - Voice Pack Evaluation route'lari (YALNIZ GET, salt-okunur).
// Indirme, kurulum, saglayici baglama, onizleme, sentez veya etkinlestirme ucu YOKTUR. Yalniz registry ozetini dondurur.
const path = require('path');
const HUD_DIR = path.resolve(__dirname, '..', '..', 'apps', 'hud');

module.exports = function register(router) {
  const hud = router.hud;
  router
    .add('GET', '/voice-packs', ({ res }) => hud.file(res, path.join(HUD_DIR, 'voice-packs.html')))
    .add('GET', '/api/voice-pack/status', ({ json }) => { try { json(200, require('../voice/pack-registry').status()); } catch (e) { json(400, { error: 'VOICE_PACK_REGISTRY_INVALID' }); } });
};
