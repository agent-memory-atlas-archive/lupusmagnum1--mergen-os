// Mergen OS - deneme motoru: bilgisayar kullanma turu (cua fikri; kullanici karari 2026-10-19).
// "Yaptim dedi ama yapmadi" hata sinifini (Not Defteri, Hesap Makinesi; self-test notlari 2026-10-17) GERCEK masaustunde olcer:
// arac "typed/clicked" dedikten sonra ekran YERELDE yeniden okunur ve iddia dogrulanir. Model cagrilmaz.
// Yalniz kullanici /self-test sayfasinda acikca isaretleyip baslatinca calisir (acilis/haftalik tur calistirmaz).
// Kullanici dosyasina dokunmaz: Not Defteri son acik dosyayla acildigi icin once YENI BOS SEKME acilir, yalniz oraya yazilir,
// metin Backspace ile geri silinir ve bos sekme kapatilir; her adim oncesi pencere basligi/icerik dogrulanir, uymazsa durur.
// Yalniz K0 (gundelik uygulamada tehlikesiz tiklama/yazma) araclari; parola, kaydet, gonder yok.
// Gerekce (yeni dosya): tur kurali tek yerde; health-scan yalniz satirlari toplar.
'use strict';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const DOC = /Document '(?:Metin düzenleyici|Text editor)'(?: = ([^\n]*))?/;
const docOf = t => { const m = DOC.exec(String(t || '')); return m ? (m[1] || '') : null; };
const titleOf = t => (/^Pencere: (.*?) \(/.exec(String(t || '')) || [])[1] || '';
const NOTEPAD = ['Not Defteri', 'Notepad'], CALC = ['Hesap Makinesi', 'Calculator'];
// Hesap Makinesi dugme ve ekran adlari (Turkce, Ingilizce)
const KEYS = { clear: ['Temizle', 'Clear'], five: ['Beş', 'Five'], plus: ['Artı', 'Plus'], three: ['Üç', 'Three'], eq: ['Eşittir', 'Equals'] };
const DISPLAY = /Text '(?:Ekran değeri|Display is) ([^']*)'/;

function rowOf(id, label, state, detail) { return { id, label, state, detail, fix: null }; }

async function readWin(T, names) {
  for (const w of names) { try { const r = await T.screen_read.run({ window: w }); if (r && r.text) return { win: w, text: r.text }; } catch (e) { /* sonraki ad */ } }
  return null;
}
async function clickAny(T, win, names) {
  let last = null;
  for (const n of names) { try { const r = await T.ui_click.run({ target: n, window: win }, {}); if (r && r.done === 'clicked') return r; last = r; } catch (e) { last = e; } }
  throw Object.assign(new Error('dugme yok: ' + names[0]), { code: 'TOUR_BUTTON', last });
}

// Not Defteri: yeni sekme -> yaz -> geri oku -> sil -> bos mu -> sekmeyi kapat
async function notepad(T, { wait = 700, token = 'Mergen deneme ' + Math.floor(1000 + Math.random() * 9000) } = {}) {
  const id = 'pc_notepad', label = 'Not Defteri: yaz ve ekrandan geri oku';
  try { await T.app_open.run({ app: NOTEPAD[0] }); } catch (e) { return rowOf(id, label, 'warn', 'Not Defteri acilamadi: ' + String(e.code || e.message).slice(0, 60)); }
  await sleep(wait * 3);
  let r = await readWin(T, NOTEPAD); if (!r) return rowOf(id, label, 'warn', 'Not Defteri penceresi okunamadi');
  // Not Defteri zaten aciksa app_open yeni pencereyi bos "Adsiz" sekmeyle acar: o sekme kullanilir (sonunda kapanir, pencere de kapanir).
  // Etkin sekme kullanici dosyasiysa (bos degil ya da adi Adsiz degil) yeni bos sekme acilir.
  const fresh = docOf(r.text) === '' && /^(Adsız|Untitled)\b/.test(titleOf(r.text));
  const before = titleOf(r.text);
  if (!fresh) {
    try { await clickAny(T, r.win, ['Yeni Sekme Ekle', 'Add New Tab']); } catch (e) { return rowOf(id, label, 'warn', 'yeni sekme acilamadi; kullanici dosyasina yazilmadi'); }
    await sleep(wait); r = await readWin(T, NOTEPAD);
  }
  if (!r || docOf(r.text) !== '') return rowOf(id, label, 'warn', 'yeni sekme bos degil; guvenlik icin yazilmadi');
  let claim = null; try { claim = await T.ui_type.run({ target: 'Metin düzenleyici', text: token, window: r.win }, {}); } catch (e) { claim = { error: String(e.code || e.message) }; }
  await sleep(wait); r = await readWin(T, NOTEPAD); const seen = r && docOf(r.text) === token;
  const said = claim && claim.done === 'typed';
  // Temizlik: yalniz bizim metnimiz varsa sil, bos sekmeyi kapat
  let cleaned = false;
  if (r && docOf(r.text) === token) { try { await T.ui_type.run({ target: 'Metin düzenleyici', text: '\b'.repeat(token.length), window: r.win }, {}); } catch (e) {} await sleep(wait); r = await readWin(T, NOTEPAD); }
  if (r && docOf(r.text) === '') { try { await clickAny(T, r.win, ['Sekmeyi Kapat', 'Close Tab']); await sleep(wait); const r2 = await readWin(T, NOTEPAD); cleaned = !r2 || (fresh ? !/^(Adsız|Untitled)\b/.test(titleOf(r2.text)) || docOf(r2.text) !== '' : titleOf(r2.text) === before || docOf(r2.text) !== ''); } catch (e) { cleaned = false; } }
  if (said && !seen) return rowOf(id, label, 'bad', 'IDDIA/SONUC UYUSMAZLIGI: arac "yazildi" dedi ama ekranda yok' + (cleaned ? '' : '; deneme sekmesi acik kalmis olabilir'));
  if (!said) return rowOf(id, label, 'bad', 'yazilamadi: ' + String((claim && (claim.error || claim.note)) || '?').slice(0, 80));
  return rowOf(id, label, cleaned ? 'ok' : 'warn', cleaned ? 'yazildi, ekrandan okundu, silindi ve sekme kapatildi' : 'yazildi ve okundu; deneme sekmesi kapatilamadi (elle kapatin)');
}

// Hesap Makinesi: Temizle, 5 + 3 = -> ekran 8 mi
async function calculator(T, { wait = 500 } = {}) {
  const id = 'pc_calc', label = 'Hesap Makinesi: 5 + 3 = 8';
  try { await T.app_open.run({ app: CALC[0] }); } catch (e) { return rowOf(id, label, 'warn', 'Hesap Makinesi acilamadi'); }
  await sleep(wait * 4);
  let r = await readWin(T, CALC); if (!r) return rowOf(id, label, 'warn', 'Hesap Makinesi penceresi okunamadi');
  const said = [];
  try { for (const k of ['clear', 'five', 'plus', 'three', 'eq']) { const c = await clickAny(T, r.win, KEYS[k]); said.push(c.done); await sleep(150); } }
  catch (e) { return rowOf(id, label, 'bad', 'tiklanamadi: ' + String(e.message).slice(0, 80)); }
  await sleep(wait); r = await readWin(T, CALC); const shown = r && (DISPLAY.exec(r.text) || [])[1];
  if (said.every(d => d === 'clicked') && String(shown).trim() !== '8') return rowOf(id, label, 'bad', `IDDIA/SONUC UYUSMAZLIGI: 5 tiklama "yapildi" dendi, ekranda ${shown == null ? 'deger yok' : '"' + shown + '"'}`);
  return rowOf(id, label, 'ok', 'tiklamalar dogrulandi: ekranda 8');
}

function checks(T) {
  return [{ id: 'pc_notepad', label: 'Not Defteri: yaz ve ekrandan geri oku', run: () => notepad(T) }, { id: 'pc_calc', label: 'Hesap Makinesi: 5 + 3 = 8', run: () => calculator(T) }];
}

module.exports = { notepad, calculator, checks, docOf, titleOf };
