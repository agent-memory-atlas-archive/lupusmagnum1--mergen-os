// Mergen deneme motoru (self-test/1) - komut satirindan bir kez calistirir. Calisan Mergen'in kayitlarina YAZMAZ:
// yalniz okuyan denemeler (not/hatirlatici yaz-sil denemesi uygulamanin icinde calisir); sonuc bellek deposunda tutulur ve
// data/reports/self-test-latest.json dosyasina yazilir. Kullanim: node scripts/self-test.js
'use strict';
const fs = require('fs'); const path = require('path');
const H = require('../services/operator/health-scan');
const mem = {}; H.useStore({ get: k => mem[k] || null, put: (k, v) => { mem[k] = v; }, count: () => 0 });
H.selfTest({ write: false }).then(r => {
  const dir = path.join(process.env.MERGEN_DATA_DIR || path.join(__dirname, '..', 'data'), 'reports'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'self-test-latest.json'), JSON.stringify(r, null, 2));
  for (const x of r.rows) console.log(String(x.state).toUpperCase().padEnd(5), x.label, '-', x.detail);
  console.log('\n' + r.summary); process.exit(0);
}).catch(e => { console.error('Deneme motoru calismadi:', e.message); process.exit(1); });
