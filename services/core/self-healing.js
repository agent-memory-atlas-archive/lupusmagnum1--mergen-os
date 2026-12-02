// Mergen OS - Harness² Propose-Probe-Compose Öz-Onarım Motoru (Self-Healing)
// (Ilk yazanin atif verdigi "Harness^2" makalesi dogrulanmadi.) Bir arac argüman BICIMI hatasiyla dusunce (JSON metni, "12" yerine 12)
// argumani duzeltip bir kez yeniden dener ve cozumu Deneyim Bankasi'na yazar.
// 2026-10-23 sinirlari: yalniz salt-okunur ('read') araclarda calisir (agent.js); yan etkili bir araci kendiliginden yeniden calistirmaz.

const experienceBank = require('./experience-bank');
const { audit } = require('./db');

class SelfHealingEngine {
  constructor() {
    this.remedies = new Map();
    this._registerDefaultRemedies();
  }

  _registerDefaultRemedies() {
    // 1. JSON String yerine Object veya tersi durumlar
    this.remedies.set('ARG_FORMAT', {
      detect: (err, args) => /is not valid JSON|Unexpected token|Expected object/i.test(err.message),
      propose: (args) => {
        const fixed = { ...args };
        for (const [k, v] of Object.entries(fixed)) {
          if (typeof v === 'string' && (v.startsWith('{') || v.startsWith('['))) {
            try { fixed[k] = JSON.parse(v); } catch (_) {}
          }
        }
        return fixed;
      },
      lesson: 'Araç parametrelerinde JSON dizgileri gerektiğinde otomatik olarak parse edilmiş nesnelere dönüştürülmelidir.',
      domain: 'core'
    });

    // (2026-10-23) Eski 'PATH_SLASH' onarimi kaldirildi: her metin argumanindaki ters egik cizgiyi degistiriyordu (not/metin icerigini bozabilirdi).

    // 3. Sayı / Metin Tür Uyuşmazlığı
    this.remedies.set('TYPE_COERCION', {
      detect: (err, args) => /must be a number|expected integer|expected string/i.test(err.message),
      propose: (args) => {
        const fixed = { ...args };
        for (const [k, v] of Object.entries(fixed)) {
          if (typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v.trim())) fixed[k] = Number(v);   // yalniz "12" -> 12; sayilar metne cevrilmez
        }
        return fixed;
      },
      lesson: 'Araç çağrılarında sayı ve metin tür dönüşümleri otomatik normalize edilmelidir.',
      domain: 'core'
    });
  }

  /**
   * Başarısız olan bir araç çağrısını analiz eder ve Propose-Probe döngüsü uygular
   */
  async probe({ toolName, args, error, runner, eventBus = null }) {
    if (!toolName || !runner || require('./safety').blocked('self_healing')) {
      return { healed: false, error };
    }

    const errMsg = String((error && error.message) || error || '');

    // Uygun bir iyileştirme varyasyonu ara
    for (const [remedyKey, remedy] of this.remedies.entries()) {
      if (remedy.detect({ message: errMsg }, args)) {
        try {
          const proposedArgs = remedy.propose(args);
          // Parametreler gerçekten değişti mi?
          if (JSON.stringify(proposedArgs) === JSON.stringify(args)) continue;

          if (eventBus) {
            eventBus.emit('system:log', { 
              message: `[HARNESS² PROBE] '${toolName}' hatası tespit edildi (${remedyKey}). Otomatik onarım deneniyor...` 
            });
          }

          // Probe: Düzeltilmiş parametreyle aracı yeniden çalıştır
          const probeResult = await runner(toolName, proposedArgs);

          // Başarılı olduysa: Bu dersi kalıcı hafızaya işle
          experienceBank.record({
            pattern: `${toolName}_${remedyKey.toLowerCase()}`,
            lesson: `${toolName} çağrısında '${errMsg.slice(0, 80)}' hatası alındığında: ${remedy.lesson}`,
            domain: remedy.domain,
            source: 'self_healing',
            confidence: 1.0
          });

          audit('harness2', 'self_healed', `${toolName} [${remedyKey}] basariyla onarildi`, true);

          if (eventBus) {
            eventBus.emit('system:log', { 
              message: `[HARNESS² COMPOSE] '${toolName}' otomatik olarak başarıyla onarıldı ve tecrübe kaydedildi.` 
            });
          }

          return { healed: true, result: probeResult, remedyKey };
        } catch (probeErr) {
          // Probe başarısız olursa bir sonraki varyasyonu dene veya dur
          continue;
        }
      }
    }

    return { healed: false, error };
  }
}

module.exports = new SelfHealingEngine();
