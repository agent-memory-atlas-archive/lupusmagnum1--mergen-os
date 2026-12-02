// Mergen OS - Modular Profile & Feature Toggle Manager
// Local overrides live in config/modules.json (gitignored); template is config/modules.example.json.
'use strict';

const fs = require('fs');
const path = require('path');

const REPO = path.resolve(__dirname, '..', '..');
const LOCAL_FILE = path.join(REPO, 'config', 'modules.json');
const EXAMPLE_FILE = path.join(REPO, 'config', 'modules.example.json');

const MODULE_META = {
  personal: {
    id: 'personal',
    label: 'Personal OS',
    label_tr: 'Kişisel Asistan',
    desc: 'Asistan, Notlar, Takvim, Günlük Brifing ve Nixy Masaüstü Eşlikçisi',
    routes: ['/operator', '/mind', '/review', '/receipt', '/timeline'],
  },
  b2b_export: {
    id: 'b2b_export',
    label: 'B2B Export & Sales',
    label_tr: 'B2B İhracat & Satış',
    desc: 'Business Hub CRM, Teklif/Proforma, Canlı Toplantı Fısıldama ve Müşteri Kiti',
    routes: ['/business', '/meeting', '/operations'],
  },
  creator: {
    id: 'creator',
    label: 'Creator Studio',
    label_tr: 'İçerik Stüdyosu',
    desc: 'Video/Shorts Üretimi, Galeri, Sosyal Medya Taslakları ve Ürün Fabrikası',
    routes: ['/longform', '/gallery', '/social', '/products', '/creator', '/performance'],
  },
  developer: {
    id: 'developer',
    label: 'Developer Tools',
    label_tr: 'Geliştirici Araçları',
    desc: 'Terminal, DevBridge, Git, Skill Atölyesi ve Bilgisayar Kullanımı',
    routes: ['/devops', '/factory', '/pcuse', '/tools', '/self-test'],
  },
};

const PROFILES = {
  personal: {
    id: 'personal',
    label: 'Personal',
    label_tr: 'Kişisel',
    desc: 'Asistan + Notlar + Takvim + Nixy',
    modules: { personal: true, b2b_export: false, creator: false, developer: false },
  },
  b2b_export: {
    id: 'b2b_export',
    label: 'B2B Export',
    label_tr: 'B2B İhracat',
    desc: 'Business Hub + Live Meeting + Nixy',
    modules: { personal: true, b2b_export: true, creator: false, developer: false },
  },
  creator: {
    id: 'creator',
    label: 'Creator',
    label_tr: 'İçerik Üretici',
    desc: 'Video/Shorts + Sosyal + Nixy',
    modules: { personal: true, b2b_export: false, creator: true, developer: false },
  },
  developer: {
    id: 'developer',
    label: 'Developer',
    label_tr: 'Geliştirici',
    desc: 'Terminal + DevBridge + Git',
    modules: { personal: true, b2b_export: false, creator: false, developer: true },
  },
  all: {
    id: 'all',
    label: 'All Modules',
    label_tr: 'Tüm Modüller',
    desc: 'Tüm Mergen OS modülleri açık',
    modules: { personal: true, b2b_export: true, creator: true, developer: true },
  },
};

function readJsonSafe(file) {
  try {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (_) {}
  return null;
}

function normalize(raw) {
  const base = {
    onboarded: false,
    profile: 'personal',
    modules: { personal: true, b2b_export: false, creator: false, developer: false },
  };
  if (!raw || typeof raw !== 'object') return base;
  const prof = PROFILES[raw.profile] ? raw.profile : base.profile;
  const mods = { ...base.modules };
  if (raw.modules && typeof raw.modules === 'object') {
    for (const k of Object.keys(MODULE_META)) {
      if (raw.modules[k] !== undefined) mods[k] = Boolean(raw.modules[k]);
    }
  }
  return {
    onboarded: Boolean(raw.onboarded),
    profile: prof,
    modules: mods,
  };
}

function getConfig() {
  const local = readJsonSafe(LOCAL_FILE);
  if (local) return normalize(local);
  const example = readJsonSafe(EXAMPLE_FILE);
  return normalize(example);
}

function saveConfig(patch = {}) {
  const cur = getConfig();
  let next = { ...cur, modules: { ...cur.modules } };

  if (patch.profile && PROFILES[patch.profile]) {
    next.profile = patch.profile;
    next.modules = { ...PROFILES[patch.profile].modules };
  }
  if (patch.modules && typeof patch.modules === 'object') {
    for (const k of Object.keys(MODULE_META)) {
      if (patch.modules[k] !== undefined) next.modules[k] = Boolean(patch.modules[k]);
    }
  }
  if (patch.onboarded !== undefined) {
    next.onboarded = Boolean(patch.onboarded);
  } else {
    next.onboarded = true;
  }

  fs.mkdirSync(path.dirname(LOCAL_FILE), { recursive: true });
  fs.writeFileSync(LOCAL_FILE, JSON.stringify(next, null, 2) + '\n', 'utf8');
  return next;
}

function isEnabled(moduleId) {
  const cfg = getConfig();
  return Boolean(cfg.modules && cfg.modules[moduleId]);
}

module.exports = {
  MODULE_META,
  PROFILES,
  LOCAL_FILE,
  EXAMPLE_FILE,
  getConfig,
  saveConfig,
  isEnabled,
};
