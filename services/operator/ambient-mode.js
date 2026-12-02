// Mergen OS - Ortam Refakatcisi (ambient-mode/1).
// Aktif on plan uygulamasini ve kullanici modunu algilar, HUD ve Nixy davranisini ortama uyarlar.
const { audit } = require('../core/db');

// Uygulama kaliplari ve modlari
const PATTERNS = [
  { mode: 'coding', label: 'Kodlama / Derin Odak', apps: ['code', 'cursor', 'windsurf', 'visual studio', 'pycharm', 'intellij', 'sublime', 'neovim', 'powershell', 'cmd', 'windowsterminal'] },
  { mode: 'media', label: 'Medya / İzleme', apps: ['vlc', 'spotify', 'netflix', 'youtube', 'mpv', 'prime video', 'disney'] },
  { mode: 'gaming', label: 'Tam Ekran / Oyun', apps: ['steam', 'epicgames', 'valorant', 'cs2', 'gta', 'cyberpunk', 'league'] },
  { mode: 'reading', label: 'Araştırma / Okuma', apps: ['acrobat', 'reader', 'notion', 'obsidian', 'onenote'] }
];

let lastContext = {
  mode: 'standard',
  label: 'Normal Calisma',
  activeApp: 'desktop',
  updatedAt: Date.now()
};

function detectMode(appOrTitle = '') {
  const t = String(appOrTitle || '').toLowerCase();
  for (const p of PATTERNS) {
    if (p.apps.some(a => t.includes(a))) {
      return { mode: p.mode, label: p.label };
    }
  }
  return { mode: 'standard', label: 'Normal Calisma' };
}

function updateContext(activeAppTitle = '') {
  const detected = detectMode(activeAppTitle);
  lastContext = {
    mode: detected.mode,
    label: detected.label,
    activeApp: String(activeAppTitle || 'desktop').slice(0, 100),
    updatedAt: Date.now()
  };
  return lastContext;
}

function getContext() {
  return {
    ...lastContext,
    reflexes: {
      muteAudio: ['coding', 'media', 'gaming'].includes(lastContext.mode),
      suppressPopups: ['gaming'].includes(lastContext.mode),
      batchNotifications: ['coding', 'gaming'].includes(lastContext.mode),
      hudTheme: lastContext.mode === 'coding' ? 'matrix_dark' : 'cyberpunk_glow'
    }
  };
}

module.exports = {
  detectMode,
  updateContext,
  getContext,
  PATTERNS
};
