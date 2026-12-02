'use strict';

const NAME = String(process.env.MERGEN_EDITION || 'full').trim().toLowerCase();
if (!['full', 'competition'].includes(NAME)) throw new Error('MERGEN_EDITION_INVALID');

// Acik depoda trade kodu yoktur (kullanici karari 2026-10-31): motor dosyasi yoksa surum trade'siz calisir.
const tradeAvailable = require('fs').existsSync(require('path').join(__dirname, '..', 'trader.js'));
const tradeEnabled = NAME !== 'competition' && tradeAvailable;
const TRADE_TOOL = /^(trade_|crypto_price$|trade_backtest_report$|trade_demo_report$|paper_trading_report$)/;

function isTradeTool(name) {
  return TRADE_TOOL.test(String(name || ''));
}

function filterTools(tools) {
  return tradeEnabled ? tools : tools.filter(tool => !isTradeTool(tool.name));
}

function isTradeRoute(pathname) {
  return /^\/(?:trade(?:\/|$)|api\/(?:trade(?:[-/]|$)|trader(?:\/|$)|setup\/trade(?:\/|$)|creator\/paper-trading$))/.test(String(pathname || ''));
}

function publicInfo() {
  return Object.freeze({ name: NAME, trade: tradeEnabled });
}

module.exports = Object.freeze({ NAME, tradeEnabled, isTradeTool, filterTools, isTradeRoute, publicInfo });
