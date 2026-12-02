'use strict';
// Hizli yol (canli deneme 2026-11-09): "Hafizanda ... turkuaz diye bir bilgi var, bunu unut" istegine ucretsiz model hic arac
// cagirmadan "silindi" dedi (uydurma). Icerigi belli "unut" istegi modele gitmez: memory_search + memory_forget, agent.runTool ile.
// Tek guclu eslesme unutulur (geri alinabilir: tombstone, CLAUDE.md §6); birden cok eslesmede numarasiyla sorulur.
// Yalin "bunu unut" (onceki mesaja bagli) ve "#24'u unut" disi belirsiz cumle modele kalir.

const STOP = new Set(['hafizanda', 'hafizada', 'hafizandaki', 'hafizadan', 'bilgi', 'bilgisi', 'bilgisini', 'bilgiyi', 'diye', 'bir', 'var', 'olan',
  'bunu', 'sunu', 'onu', 'unut', 'unutur', 'musun', 'misin', 'lutfen', 'kaydi', 'kaydini', 'kayit', 'sil', 'artik', 've', 'ile', 'icin', 'benim', 'bende',
  'senin', 'kaydettigin', 'kaydettigim', 'tuttugun', 'not', 'notu', 'hatirladigin', 'hatirla', 'gibi', 'olarak', 'hakkinda', 'su', 'bu', 'o', 'en']);

const fold = s => String(s || '').toLocaleLowerCase('tr-TR').replace(/[çğıöşü]/g, c => ({ ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u' }[c])).replace(/[^a-z0-9#\s]/g, ' ');

function intent(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 300 || raw.includes('\n')) return null;
  const f = fold(raw);
  if (!/\bunut(ur|ur musun|abilir misin)?\b/.test(f)) return null;
  if (/\b(unutma|unutmayin|unutmasin|unuttum|unuttun|unutmus)\b/.test(f)) return null;   // "unutma" hatirlatmadir
  const num = f.match(/#\s*(\d{1,7})\b|\b(\d{1,7})\s*(numarali|nolu|no lu)\b/);
  if (num) return { kind: 'forget', id: Number(num[1] || num[2]) };
  const words = f.split(/\s+/).filter(w => w.length >= 3 && !STOP.has(w));
  if (!words.length) return null;   // "bunu unut": onceki mesaja bagli, model cozer
  return { kind: 'forget', words: words.slice(0, 8) };
}

const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } };
// Kayit metni sorgu sozcuklerinin cogunu (5 harf onekiyle) icermeli: bulanik arama baska kaydi unutturmasin.
function strong(list, words) {
  const need = Math.max(1, Math.ceil(words.length * 0.6));
  return list.filter(m => { const t = fold(m.text || m.content || ''); return words.filter(w => t.includes(w.slice(0, 5))).length >= need; });
}

async function quick(it, agent, { channel = 'hud' } = {}) {
  const ctx = { channel, wait: true };
  if (it.id) {
    const r = String(await agent.runTool('memory_forget', { id: it.id }, ctx));
    return { ok: /^Unutuldu/.test(r), reply: /^Unutuldu/.test(r) ? `#${it.id} unutuldu: artık kullanılmayacak (kayıt silinmedi, geri alınabilir).` : `#${it.id} numaralı etkin bir hafıza kaydı bulamadım.` };
  }
  const found = parse(String(await agent.runTool('memory_search', { query: it.words.join(' ') }, ctx)));
  const hits = strong(Array.isArray(found) ? found : [], it.words);
  if (!hits.length) return { ok: false, reply: 'Hafızada bu bilgiye uyan etkin bir kayıt bulamadım; bir şey unutmadım.' };
  if (hits.length > 1) {
    const list = hits.slice(0, 5).map(m => `#${m.id}: ${String(m.text || m.content || '').slice(0, 80)}`).join('\n');
    return { ok: false, reply: `Birden çok kayıt uyuyor; hangisini unutayım? Numarasıyla söyleyin (örnek: "#${hits[0].id} unut"):\n${list}` };
  }
  const m = hits[0];
  const r = String(await agent.runTool('memory_forget', { id: m.id }, ctx));
  if (!/^Unutuldu/.test(r)) return { ok: false, reply: `#${m.id} unutulamadı: ${r.slice(0, 150)}` };
  return { ok: true, reply: `Unuttum (#${m.id}): "${String(m.text || m.content || '').slice(0, 100)}". Artık kullanılmayacak; kayıt silinmedi, geri alınabilir.` };
}

module.exports = { VERSION: 'forget-quick/1', intent, quick, strong };
