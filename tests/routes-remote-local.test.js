'use strict';
// Uzak erisim yonetim uclari yalniz bu bilgisayardan cagrilir (canli deneme 2026-11-05: dosyanin testi yoktu).
// Eslestirme kodu, oturum iptali ve guvenilir cihaz listesi telefondan acilirsa ele gecirilen bir oturum kendine kalici erisim uretebilir.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'services', 'hud', 'routes-remote.js'), 'utf8');

// Her .add(...) cagrisini yontem + yol + govde olarak ayir (bir sonraki .add'e kadar)
function routes() {
  const out = []; const re = /\.add\('(GET|POST)',\s*'([^']+)'/g; let m; const hits = [];
  while ((m = re.exec(src))) hits.push({ method: m[1], path: m[2], at: m.index });
  hits.forEach((h, i) => out.push({ ...h, body: src.slice(h.at, i + 1 < hits.length ? hits[i + 1].at : src.length) }));
  return out;
}

test('uzak erisim yonetim uclari yalniz yerel: eslestirme, iptal, guvenilir cihaz, durum', () => {
  const list = routes();
  const must = ['/remote', '/api/remote/status', '/api/remote/pairing', '/api/remote/revoke', '/api/remote/trusted', '/api/remote/trusted/revoke'];
  for (const p of must) {
    const r = list.find(x => x.path === p); assert.ok(r, 'uc bulunamadi: ' + p);
    assert.match(r.body, /\{\s*local:\s*true\s*\}\s*\)\s*$/m, p + ' yalniz yerel olmali');
  }
  // /api/remote/ altindaki her yeni uc da yerel kalmali
  for (const r of list.filter(x => x.path.startsWith('/api/remote/'))) assert.match(r.body, /local:\s*true/, r.path + ' yalniz yerel olmali');
});

test('giris uclari uzaktan acik kalir (telefon giris yapabilmeli)', () => {
  const list = routes();
  for (const p of ['/login', '/auth/status', '/auth/login', '/auth/logout']) {
    const r = list.find(x => x.path === p); assert.ok(r, 'uc bulunamadi: ' + p);
    assert.doesNotMatch(r.body, /local:\s*true/, p + ' uzaktan da calismali');
  }
});
