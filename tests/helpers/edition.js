// Acik depo uyumu (2026-11-04): acik depoda trade kodu ve ic calisma belgeleri yoktur.
// Bu dosyalara bagli testler orada atlanir; ozel depoda (dosyalar varken) aynen calisir.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
const has = rel => fs.existsSync(path.join(ROOT, rel));
const TRADE = has('services/trader.js');
const GIT = has('.git');
module.exports = {
  TRADE, GIT, has,
  needTrade: { skip: TRADE ? false : 'acik depoda trade kodu yok' },
  needDoc: rel => ({ skip: has(rel) ? false : 'acik depoda yok: ' + rel }),
};
