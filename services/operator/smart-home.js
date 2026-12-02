// Mergen OS - Yerel Akilli Ev & Egemen Edge Baglantisi (smart-home/1).
// Home Assistant veya yerel IoT dugumlerine guvenli, cevrimdisi sahneler gonderir.
const http = require('http');
const https = require('https');
const { audit } = require('../core/db');

const SCENES = {
  focus: {
    id: 'focus',
    name: 'Derin Odak',
    lights: { brightness: 80, color_temp: 'cool_white', state: 'on' },
    audio: { ambient: 'binaural_beats', volume: 20 },
    display: { night_mode: false, dnd: true }
  },
  sleep: {
    id: 'sleep',
    name: 'Gece & Uyku',
    lights: { brightness: 0, state: 'off' },
    audio: { ambient: 'off', volume: 0 },
    display: { night_mode: true, dnd: true }
  },
  wake: {
    id: 'wake',
    name: 'Güne Başlama',
    lights: { brightness: 70, color_temp: 'warm_white', state: 'on' },
    audio: { ambient: 'morning_news', volume: 30 },
    display: { night_mode: false, dnd: false }
  },
  media: {
    id: 'media',
    name: 'Sinema & Medya',
    lights: { brightness: 15, color_temp: 'warm', state: 'on' },
    audio: { ambient: 'off', volume: 50 },
    display: { night_mode: true, dnd: true }
  },
  away: {
    id: 'away',
    name: 'Dışarıda / Güvenlik',
    lights: { brightness: 0, state: 'off' },
    audio: { ambient: 'off', volume: 0 },
    display: { night_mode: true, dnd: true }
  }
};

let currentScene = null;   // bilinmiyor: yalniz kopru onaylarsa guncellenir

class SmartHomeEdge {
  constructor(deps = {}) {
    this.eventBus = deps.eventBus;
    this.webhookUrl = deps.webhookUrl || process.env.MERGEN_HA_WEBHOOK || '';
  }

  getScenes() {
    return Object.values(SCENES).map(s => ({
      ...s,
      isActive: s.id === currentScene
    }));
  }

  getCurrentScene() {
    return currentScene ? SCENES[currentScene] : null;
  }

  async activateScene(sceneId, { customParams = {} } = {}) {
    const sId = String(sceneId || '').toLowerCase().trim();
    const targetScene = SCENES[sId];
    if (!targetScene) throw new Error(`Gecersiz sahne: ${sceneId}. Mevcut sahneler: ${Object.keys(SCENES).join(', ')}`);

    const payload = {
      scene: sId,
      name: targetScene.name,
      state: targetScene,
      customParams,
      timestamp: Date.now()
    };

    // 2026-10-23: kopru yoksa ya da yanit vermezse "aktif edildi" denmez (eski surum "Sanal uçta sahne aktif edildi" diyordu)
    if (!this.webhookUrl || !/^https?:\/\//i.test(this.webhookUrl)) {
      return { ok: false, error: 'SMART_HOME_NOT_CONFIGURED', note: 'Akıllı ev bağlı değil: Home Assistant webhook adresi (MERGEN_HA_WEBHOOK) ayarlanmadı; hiçbir cihaza komut gitmedi.' };
    }
    let webhookDispatched = false;
    try { webhookDispatched = await this._postWebhook(this.webhookUrl, payload); } catch (e) { webhookDispatched = false; }
    try { audit('user', 'smart_home:scene_activate', `${targetScene.name} (${sId}) ${webhookDispatched ? 'iletildi' : 'iletilemedi'}`, webhookDispatched); } catch (e) {}
    if (!webhookDispatched) return { ok: false, error: 'SMART_HOME_UNREACHABLE', note: 'Akıllı ev köprüsü yanıt vermedi; sahne uygulanmadı.' };
    currentScene = sId;
    try { if (this.eventBus) this.eventBus.emit('smarthome:scene:activated', payload); } catch (e) {}
    return { ok: true, activeScene: targetScene, webhookDispatched, note: 'Home Assistant köprüsüne iletildi (cihazların uyguladığı ayrıca doğrulanmaz).' };
  }

  setWebhook(url) {
    if (url && !/^https?:\/\//i.test(url)) throw new Error('Gecersiz webhook URL');
    this.webhookUrl = url || '';
    return { ok: true, webhookUrl: this.webhookUrl };
  }

  getWebhook() {
    return { webhookUrl: this.webhookUrl };
  }

  _postWebhook(urlStr, data) {
    return new Promise(resolve => {
      try {
        const u = new URL(urlStr);
        const mod = u.protocol === 'https:' ? https : http;
        const postData = JSON.stringify(data);
        const req = mod.request(u, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(postData)
          },
          timeout: 1500
        }, res => {
          resolve(res.statusCode >= 200 && res.statusCode < 300);
        });
        req.on('error', () => resolve(false));
        req.on('timeout', () => { req.destroy(); resolve(false); });
        req.write(postData);
        req.end();
      } catch (e) {
        resolve(false);
      }
    });
  }
}

const defaultSmartHome = new SmartHomeEdge();

module.exports = {
  SmartHomeEdge,
  smartHome: defaultSmartHome,
  getScenes: () => defaultSmartHome.getScenes(),
  getCurrentScene: () => defaultSmartHome.getCurrentScene(),
  activateScene: (...args) => defaultSmartHome.activateScene(...args),
  setWebhook: (...args) => defaultSmartHome.setWebhook(...args),
  getWebhook: () => defaultSmartHome.getWebhook()
};
