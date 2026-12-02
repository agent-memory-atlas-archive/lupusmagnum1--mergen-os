// HUD renk belirteclerini (var(--t-ad)) koyu temadaki gercek degerleriyle degistirir: renk sabitleyen testler koyu temanin
// birebir korundugunu belirtec adlarindan bagimsiz dogrulayabilsin. Hex yazimi rgb(...) olarak doner (#ff3056 -> rgb(255,48,86)).
const fs = require('fs');
const path = require('path');
const T = require('../../scripts/hud-theme-tokens.js');
const HUD = path.join(__dirname, '..', '..', 'apps', 'hud');
function names() { const html = fs.readFileSync(path.join(HUD, 'index.html'), 'utf8'); const style = /<style>([\s\S]*?)<\/style>/.exec(html)[1]; return T.plan(style, fs.readFileSync(path.join(HUD, 'assets', 'hud-vnext.css'), 'utf8')).names; }
let cache = null;
// Acik tema blogu (yalniz html[data-theme="light"] altinda gecerli) cikarilir: koyu beklentiler onu gormez
const MANUAL = '/* ================= Acik tema ince ayarlari';   // elle yazilan, yalniz html[data-theme="light"] kurallari (dosya sonunda)
const stripLight = s => { const m = s.indexOf(MANUAL); if (m >= 0) s = s.slice(0, m); const i = s.indexOf(T.LIGHT_BEGIN), j = s.indexOf(T.LIGHT_END); return i >= 0 && j > i ? s.slice(0, i) + s.slice(j + T.LIGHT_END.length) : s; };
// Alt sayfa belirtecleri (var(--s-ad), scripts/hud-subpage-tokens.js): rgb(...) -> #hex, rgba(..., a) -> rgba(r,g,b,a)
const S = require('../../scripts/hud-subpage-tokens.js');
const sub = text => String(text).replace(/rgba?\(var\(--s-([a-z0-9-]+)\)(,\s*[^)]*)?\)/g, (_, n, a) => { const k = S.keyOf(n); return a ? 'rgba(' + k + a + ')' : '#' + k.split(',').map(x => (+x).toString(16).padStart(2, '0')).join(''); });
const dark = text => sub(T.resolve(stripLight(String(text)), cache || (cache = names())));
module.exports = { dark, names };
