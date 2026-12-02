// Mergen OS - Masaustu ➔ Mobil Devir (handoff/1).
// Bilgisayardan kalkildiginda calisma baglamini, gorevleri ve ses durumunu telefona aktarir.
const { audit } = require('../core/db');

let currentHandoff = {
  activeTask: 'Genel Çalışma',
  lastPrompt: '',
  contextSnippet: '',
  audioPlayback: { isPlaying: false, track: '' },
  deviceSource: 'desktop',
  updatedAt: Date.now()
};

class HandoffManager {
  constructor(deps = {}) {
    this.eventBus = deps.eventBus;
  }

  saveState({ activeTask, lastPrompt, contextSnippet, audioPlayback } = {}) {
    currentHandoff = {
      activeTask: String(activeTask || currentHandoff.activeTask).slice(0, 150),
      lastPrompt: String(lastPrompt || currentHandoff.lastPrompt).slice(0, 500),
      contextSnippet: String(contextSnippet || currentHandoff.contextSnippet).slice(0, 1000),
      audioPlayback: audioPlayback || currentHandoff.audioPlayback,
      deviceSource: 'desktop',
      updatedAt: Date.now()
    };

    try {
      audit('system', 'handoff:state_saved', currentHandoff.activeTask);
      if (this.eventBus) this.eventBus.emit('handoff:updated', currentHandoff);
    } catch (e) {}

    return currentHandoff;
  }

  getState() {
    return {
      ...currentHandoff,
      isFresh: (Date.now() - currentHandoff.updatedAt) < 1000 * 60 * 60 * 2 // son 2 saat icinde taze
    };
  }

  clear() {
    currentHandoff = {
      activeTask: 'Boşta',
      lastPrompt: '',
      contextSnippet: '',
      audioPlayback: { isPlaying: false, track: '' },
      deviceSource: 'desktop',
      updatedAt: Date.now()
    };
    return { cleared: true };
  }
}

const defaultHandoff = new HandoffManager();

module.exports = {
  HandoffManager,
  handoff: defaultHandoff,
  saveState: (...args) => defaultHandoff.saveState(...args),
  getState: () => defaultHandoff.getState(),
  clear: () => defaultHandoff.clear()
};
