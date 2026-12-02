#!/usr/bin/env node
// Mergen OS - Sesli kurulum uctan uca denemesi (docs/IS-PLANI-2026-11-06-AKSAM.md §2).
// Akis (her vaka): yerel ses uretimi (/api/voice-tr/speak) -> yerel tanima (/api/onboarding/listen) -> modelsiz ayristirici (/api/onboarding/understand).
// Yalniz yerel HUD uclarini cagirir (127.0.0.1/localhost); profil KAYDETMEZ, sihirbazi ilerletmez, dosya yazmaz, ses saklamaz.
// Kullanim:
//   node scripts/onboarding-voice-trial.js                 # canli HUD'a karsi (PORT ya da 3000)
//   node scripts/onboarding-voice-trial.js --base http://127.0.0.1:3000
//   node scripts/onboarding-voice-trial.js --offline       # HUD'suz: yalniz ayristirici (ses yok; metin dogrudan)
//   node scripts/onboarding-voice-trial.js --lang tr,en    # yalniz secili diller
//   node scripts/onboarding-voice-trial.js --json          # makine okur cikti
// Cikis kodu: zorunlu vakalardan biri dusturse 1. "bilgi" vakalari (serbest konusmadan ad) sonucu etkilemez:
// sesli akis ad icin once "Sizi X diye cagirayim mi?" (evet/hayir) sorar; serbest addan tanima yalniz yedektir.
'use strict';

const args = process.argv.slice(2);
const flag = n => args.includes(n);
const opt = n => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : null; };
const OFFLINE = flag('--offline'), JSON_OUT = flag('--json');
const BASE = (opt('--base') || process.env.MERGEN_HUD_URL || `http://127.0.0.1:${process.env.PORT || '3000'}`).replace(/\/+$/, '');
const ONLY = (opt('--lang') || '').split(',').map(s => s.trim()).filter(Boolean);

if (!OFFLINE && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(BASE)) {
  console.error('Yalniz yerel HUD kabul edilir (http://127.0.0.1:<port> ya da http://localhost:<port>).');
  process.exit(2);
}

// soft: bilgi vakasi (sonucu etkilemez). expect: ayristiricinin beklenen alani; want: beklenen deger ya da {control}.
const CASES = [
  // Ad: yeni akis (onay sorusu) - zorunlu
  { lang: 'tr', say: 'Evet', expect: 'yesno', want: true, note: 'ad onayi: Sizi X diye çağırayım mı?' },
  { lang: 'en', say: 'Yes', expect: 'yesno', want: true, note: 'name confirm: Shall I call you X?' },
  { lang: 'ar', say: 'نعم', expect: 'yesno', want: true, note: 'ad onayi (ar)' },
  // Evet / hayir
  { lang: 'tr', say: 'evet doğru', expect: 'yesno', want: true },
  { lang: 'en', say: 'no, that is wrong', expect: 'yesno', want: false },
  { lang: 'ar', say: 'لا', expect: 'yesno', want: false },
  { lang: 'ja', say: 'はい', expect: 'yesno', want: true },
  { lang: 'de', say: 'ja', expect: 'yesno', want: true },
  // Saat
  { lang: 'tr', say: 'sabah yedi buçukta', expect: 'time', want: '07:30' },
  { lang: 'en', say: 'half past seven', expect: 'time', want: '07:30' },
  // Komutlar
  { lang: 'tr', say: 'geri', expect: 'yesno', want: { control: 'back' } },
  { lang: 'tr', say: 'tekrar', expect: 'time', want: { control: 'repeat' } },
  { lang: 'en', say: 'go back', expect: 'time', want: { control: 'back' } },
  // Bilgi: serbest konusmadan ad (yedek yol; 2026-11-06'da tr/en/ar dustu)
  { lang: 'tr', say: 'Adım Yasin', expect: 'name', want: 'Yasin', soft: true },
  { lang: 'en', say: 'My name is Yasin', expect: 'name', want: 'Yasin', soft: true },
  { lang: 'ar', say: 'اسمي ياسين', expect: 'name', want: 'ياسين', soft: true },
  { lang: 'ja', say: '私の名前はヤシンです', expect: 'name', want: 'ヤシン', soft: true },
  { lang: 'ru', say: 'Меня зовут Ясин', expect: 'name', want: 'Ясин', soft: true },
].filter(c => !ONLY.length || ONLY.includes(c.lang));

const ms = t0 => Math.round(Number(process.hrtime.bigint() - t0) / 1e6);
async function post(path, body, headers) {
  const r = await fetch(BASE + path, { method: 'POST', body, headers, signal: AbortSignal.timeout(120000) });
  return r;
}
async function speak(text, lang) {
  const r = await post('/api/voice-tr/speak', JSON.stringify({ text, lang }), { 'Content-Type': 'application/json' });
  if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error('speak ' + r.status + ' ' + (j.code || '')); }
  return Buffer.from(await r.arrayBuffer());
}
async function listen(wav, lang) {
  const r = await post('/api/onboarding/listen?lang=' + encodeURIComponent(lang), wav, { 'Content-Type': 'audio/wav' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('listen ' + r.status + ' ' + (j.code || ''));
  return String(j.text || '');
}
async function understand(text, lang, expect) {
  if (OFFLINE) return require('../services/onboarding-voice').understand(text, { lang, expect });
  const r = await post('/api/onboarding/understand', JSON.stringify({ text, lang, expect, options: [] }), { 'Content-Type': 'application/json' });
  if (!r.ok) throw new Error('understand ' + r.status);
  return r.json();
}
function judge(c, u) {
  if (c.want && typeof c.want === 'object') return u.control === c.want.control;
  if (u.control) return false;
  if (c.expect === 'name') return String(u.value || '').toLocaleLowerCase() === String(c.want).toLocaleLowerCase();
  return u.value === c.want;
}

(async () => {
  const out = { base: OFFLINE ? 'offline' : BASE, cases: [], detect: null };
  if (!OFFLINE) {
    try {
      const r = await fetch(BASE + '/api/onboarding/detect', { signal: AbortSignal.timeout(10000) });
      const d = await r.json();
      out.detect = { nameSuggested: !!(d && d.name), lang: d && d.lang || null };   // adin kendisi yazdirilmaz
    } catch (e) {
      console.error(`HUD'a ulasilamadi (${BASE}). Mergen calismiyorsa --offline ile yalniz ayristiriciyi deneyin.`);
      process.exit(2);
    }
  }
  for (const c of CASES) {
    const row = { lang: c.lang, said: c.say, expect: c.expect, soft: !!c.soft, heard: null, listenMs: null, totalMs: null, result: null, ok: false, error: null };
    const t0 = process.hrtime.bigint();
    try {
      let heard = c.say;
      if (!OFFLINE) {
        const wav = await speak(c.say, c.lang);
        const t1 = process.hrtime.bigint();
        heard = await listen(wav, c.lang);
        row.listenMs = ms(t1);
      }
      row.heard = heard;
      const u = await understand(heard, c.lang, c.expect);
      row.result = u.control ? { control: u.control } : u.value;
      row.ok = judge(c, u);
    } catch (e) { row.error = e.message; }
    row.totalMs = ms(t0);
    out.cases.push(row);
    if (!JSON_OUT) {
      const mark = row.ok ? 'OK ' : (row.soft ? 'bil' : 'HATA');
      const t = row.listenMs != null ? ` tanima ${row.listenMs} ms` : '';
      console.log(`${mark} [${c.lang}] ${c.expect.padEnd(5)} "${c.say}" -> duyulan "${row.heard ?? '-'}" -> ${JSON.stringify(row.result)}${t}${row.error ? ' ! ' + row.error : ''}${c.note ? '  (' + c.note + ')' : ''}`);
    }
  }
  const hard = out.cases.filter(r => !r.soft), soft = out.cases.filter(r => r.soft);
  const times = out.cases.map(r => r.listenMs).filter(n => n != null).sort((a, b) => a - b);
  out.summary = {
    required: `${hard.filter(r => r.ok).length}/${hard.length}`,
    info: `${soft.filter(r => r.ok).length}/${soft.length}`,
    listenMedianMs: times.length ? times[Math.floor(times.length / 2)] : null,
    listenMaxMs: times.length ? times[times.length - 1] : null,
  };
  if (JSON_OUT) console.log(JSON.stringify(out, null, 2));
  else {
    if (out.detect) console.log(`detect: ad önerisi ${out.detect.nameSuggested ? 'var' : 'YOK'} (ad akışı onay sorusuyla başlar)`);
    console.log(`Zorunlu: ${out.summary.required} · Bilgi (serbest ad): ${out.summary.info}` + (out.summary.listenMedianMs != null ? ` · tanıma medyan ${out.summary.listenMedianMs} ms, en çok ${out.summary.listenMaxMs} ms` : ''));
    if (out.summary.listenMaxMs > 6000) console.log('Not: tanıma 6 sn üstünde (plan §2e: neden handoff\'a yazılır; model sıcak tutma ayrı karar).');
  }
  process.exitCode = hard.every(r => r.ok) ? 0 : 1;
})();
