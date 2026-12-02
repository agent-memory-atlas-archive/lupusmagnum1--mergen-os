// Test ortami: gercek data/, workspace/ ve ag kullanilmaz. Her test dosyasi ayri surecte calisir (node --test).
// Bu dosya, test edilen modullerden ONCE require edilmelidir.
const fs = require('fs');
const os = require('os');
const path = require('path');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mergen-test-'));
process.env.MERGEN_DATA_DIR = path.join(tmp, 'data');
process.env.MERGEN_WORKSPACE = path.join(tmp, 'workspace');
process.env.MERGEN_BACKUP_DIR = path.join(tmp, 'backups');
process.env.MERGEN_PCUSE_EVIDENCE_DIR = path.join(tmp, 'pcuse');
fs.mkdirSync(process.env.MERGEN_DATA_DIR, { recursive: true });
for (const k of ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENAI_API_KEY', 'COMPOSIO_API_KEY', 'TELEGRAM_BOT_TOKEN', 'SLACK_BOT_TOKEN', 'HUD_HOST', 'HUD_TOKEN', 'MERGEN_LLM_DEV', 'MERGEN_LLM_PROVIDER']) delete process.env[k];

// Ag cagrilari varsayilan olarak yasak; testler gerekirse kendi sahte fetch'ini kurar
const realFetch = global.fetch;
global.fetch = async (url, opts) => { const u = String(url); if (/^http:\/\/127\.0\.0\.1:\d+\//.test(u) && global.__allowLocalFetch) return realFetch(url, opts); throw new Error('TEST: ag cagrisi yasak -> ' + u.replace(/\?.*/, '')); };

const bus = () => ({ logs: [], on() {}, emit(e, d) { this.logs.push(e + ' ' + ((d && d.message) || '')); } });

// Ilk yuklemede tablolari olusturmak icin cekirdek DB'yi hazirlar (test modundan once cagrilmali)
function prepareSchema(mods = []) { require('../../services/core/db'); for (const m of mods) require('../../services/' + m); }

module.exports = { tmp, bus, prepareSchema, realFetch };
