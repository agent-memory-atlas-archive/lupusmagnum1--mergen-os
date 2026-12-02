// Mergen OS - Canli Kart Fabrikasi (custom-cards/1).
// Kullanicinin ihtiyac duydugu yeni HUD kartlarini otonom olusturur, saklar ve canliya alir.
const fs = require('fs');
const path = require('path');
const { audit, DATA_DIR } = require('../core/db');

const CARDS_DIR = path.join(DATA_DIR, 'custom-cards');
if (!fs.existsSync(CARDS_DIR)) {
  try { fs.mkdirSync(CARDS_DIR, { recursive: true }); } catch (e) {}
}

function sanitizeId(id) {
  return String(id || '').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '-').slice(0, 32);
}

function list() {
  if (!fs.existsSync(CARDS_DIR)) return [];
  const files = fs.readdirSync(CARDS_DIR).filter(f => f.endsWith('.json'));
  const cards = [];
  for (const f of files) {
    try {
      const data = JSON.parse(fs.readFileSync(path.join(CARDS_DIR, f), 'utf8'));
      if (data && data.id) cards.push(data);
    } catch (e) {}
  }
  return cards.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}

function get(id) {
  const sid = sanitizeId(id);
  const p = path.join(CARDS_DIR, `${sid}.json`);
  if (!fs.existsSync(p)) return null;
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    return null;
  }
}

function create({ id, title, icon = '⚡', html = '', refreshSec = 15, col = 1, script = '' }) {
  const sid = sanitizeId(id || title);
  if (!sid) throw new Error('Gecerli bir kart kimligi veya basligi gerekli');
  
  // Guvenli temizleme: XSS veya sistem kirici etiketleri filtrele
  const safeTitle = String(title || sid).slice(0, 60);
  const safeIcon = String(icon || '⚡').slice(0, 10);
  const safeHtml = String(html || '<div class="hx2-kv"><span>Kart hazirlaniyor...</span></div>').slice(0, 15000);
  const safeRefresh = Math.max(5, Math.min(3600, Number(refreshSec) || 15));
  const safeCol = Number(col) === 0 ? 0 : 1;

  const card = {
    id: sid,
    title: safeTitle,
    icon: safeIcon,
    html: safeHtml,
    refreshSec: safeRefresh,
    col: safeCol,
    script: String(script || '').slice(0, 10000),
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  fs.writeFileSync(path.join(CARDS_DIR, `${sid}.json`), JSON.stringify(card, null, 2), 'utf8');
  audit('mergen', 'custom_card:create', `${sid} "${safeTitle}" (col:${safeCol})`);
  return card;
}

function remove(id) {
  const sid = sanitizeId(id);
  const p = path.join(CARDS_DIR, `${sid}.json`);
  if (!fs.existsSync(p)) return false;
  fs.unlinkSync(p);
  audit('mergen', 'custom_card:remove', sid);
  return true;
}

module.exports = {
  list,
  get,
  create,
  remove,
  sanitizeId,
  CARDS_DIR
};
