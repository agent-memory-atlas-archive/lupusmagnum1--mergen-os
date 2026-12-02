// Mergen OS - Proaktif Odak Kalkani & Tukenmislik Korumasi (focus-shield/1).
// Surekli ekran suresini izler, derin odak bloklari baslatir ve mola ritmini korur.
const { audit } = require('../core/db');

let activeSession = null;
let sessionHistory = [];
let shieldEnabled = true;

class FocusShield {
  constructor(deps = {}) {
    this.eventBus = deps.eventBus;
  }

  startSession({ durationMin = 25, task = 'Derin Odak Çalışması' } = {}) {
    const min = Math.max(5, Math.min(180, Number(durationMin) || 25));
    const now = Date.now();
    
    activeSession = {
      id: `focus-${now}`,
      task: String(task).slice(0, 100),
      durationMin: min,
      startedAt: now,
      endsAt: now + (min * 60 * 1000),
      status: 'active',
      breaks: []
    };

    try {
      audit('user', 'focus_shield:session_start', `${task} (${min} dk)`);
      if (this.eventBus) this.eventBus.emit('focus:session:started', activeSession);
    } catch (e) {}

    return activeSession;
  }

  stopSession() {
    if (!activeSession) return { stopped: false, message: 'Aktif odak oturumu yok.' };
    activeSession.status = 'completed';
    activeSession.completedAt = Date.now();
    sessionHistory.push(activeSession);
    const stopped = activeSession;
    activeSession = null;

    try {
      audit('user', 'focus_shield:session_stop', `#${stopped.id}`);
      if (this.eventBus) this.eventBus.emit('focus:session:stopped', stopped);
    } catch (e) {}

    return { stopped: true, session: stopped };
  }

  logBreak({ durationMin = 5, note = 'Göz dinlendirme & su molası' } = {}) {
    const b = {
      id: `break-${Date.now()}`,
      durationMin: Math.max(1, Math.min(60, Number(durationMin) || 5)),
      note: String(note).slice(0, 100),
      timestamp: Date.now()
    };

    if (activeSession) {
      activeSession.breaks.push(b);
    }

    try {
      audit('user', 'focus_shield:break', `${b.durationMin} dk - ${b.note}`);
      if (this.eventBus) this.eventBus.emit('focus:break:logged', b);
    } catch (e) {}

    return b;
  }

  getStatus() {
    const now = Date.now();
    let current = null;
    let burnoutRisk = 'low'; // low, moderate, high
    let continuousWorkMinutes = 0;

    if (activeSession && activeSession.status === 'active') {
      const elapsedMs = now - activeSession.startedAt;
      const remainingMs = Math.max(0, activeSession.endsAt - now);
      continuousWorkMinutes = Math.floor(elapsedMs / (60 * 1000));
      current = {
        ...activeSession,
        elapsedMin: continuousWorkMinutes,
        remainingMin: Math.ceil(remainingMs / (60 * 1000)),
        isOvertime: now > activeSession.endsAt
      };

      if (continuousWorkMinutes >= 90) burnoutRisk = 'high';
      else if (continuousWorkMinutes >= 50) burnoutRisk = 'moderate';
    }

    return {
      shieldEnabled,
      activeSession: current,
      continuousWorkMinutes,
      burnoutRisk,
      recommendation: burnoutRisk === 'high' 
        ? '90 dakikadir araliksiz calisiyorsunuz! Lutfen 10 dakika ekrandan uzaklasin ve su icin.'
        : (burnoutRisk === 'moderate' ? 'Kisa bir 5 dakika mola vermek odak kalitenizi artiracaktir.' : 'Odak seviyeniz ideal durumda.'),
      recentHistoryCount: sessionHistory.length
    };
  }

  toggleShield(enabled) {
    shieldEnabled = typeof enabled === 'boolean' ? enabled : !shieldEnabled;
    try { audit('user', 'focus_shield:toggle', `Shield: ${shieldEnabled}`); } catch (e) {}
    return { shieldEnabled };
  }
}

const defaultShield = new FocusShield();

module.exports = {
  FocusShield,
  focusShield: defaultShield,
  startSession: (...args) => defaultShield.startSession(...args),
  stopSession: () => defaultShield.stopSession(),
  logBreak: (...args) => defaultShield.logBreak(...args),
  getStatus: () => defaultShield.getStatus(),
  toggleShield: (...args) => defaultShield.toggleShield(...args)
};
