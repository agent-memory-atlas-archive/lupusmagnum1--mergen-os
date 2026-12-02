// Mergen OS - Dijital urun fabrikasi.
// Akis: fikir (trend + kanal nisi) -> icerik (Gemini, bolum bolum) -> PDF + kapak (Playwright) -> taslak -> kullanici onayi -> satis platformu.
// Urunler Ingilizce. Satis platformu (Gumroad / Lemon Squeezy) anahtari gelene kadar urunler "ready" bekler.
const fs = require('fs');
const path = require('path');
const { db, audit, DATA_DIR } = require('./core/db');

db.exec(`CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, kind TEXT, niche TEXT, title TEXT, subtitle TEXT, price REAL, status TEXT DEFAULT 'idea',
  outline TEXT, listing TEXT, dir TEXT, pages INTEGER, error TEXT, platform_ids TEXT DEFAULT '{}', sales INTEGER DEFAULT 0, revenue REAL DEFAULT 0, ts TEXT DEFAULT (datetime('now','localtime')));`);

const KINDS = {
  prompt_pack: { label: 'Prompt Pack', sections: 8, per: 12, price: [7, 15], brief: 'a pack of ready-to-copy AI prompts grouped by use case. Each prompt: a short title, the prompt in a code block with [PLACEHOLDERS], and a one-line tip.' },
  guide: { label: 'Guide', sections: 7, per: 0, price: [9, 19], brief: 'a practical step-by-step guide. Each chapter: why it matters, exact steps, a worked example, common mistakes, a checklist.' },
  template_kit: { label: 'Template Kit', sections: 6, per: 5, price: [12, 29], brief: 'a kit of fill-in templates (tables, checklists, trackers, SOPs) in markdown tables and lists that the buyer can copy into Notion/Sheets.' },
  checklist: { label: 'Checklist', sections: 5, per: 10, price: [4, 9], brief: 'a compact, printable checklist bundle with short explanations.' },
};
const NICHES = { ai: 'AI tools, automation and productivity for creators and small businesses', crypto: 'crypto trading education, risk management and market analysis routines (no financial advice, no guaranteed returns)', mergen: 'personal AI assistants, home automation and building your own AI system' };

const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
function md2html(md) {
  const lines = String(md).replace(/\r/g, '').split('\n'); let out = '', inCode = false, list = null, table = [];
  const inline = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/\[([A-Z0-9_ ]{2,40})\]/g, '<span class="ph">[$1]</span>');
  const flushList = () => { if (list) { out += list === 'ol' ? '</ol>' : '</ul>'; list = null; } };
  const flushTable = () => { if (table.length) { const rows = table.filter(r => !/^\s*\|?\s*:?-{2,}/.test(r)).map(r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
    out += '<table>' + rows.map((r, i) => '<tr>' + r.map(c => i ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`).join('') + '</tr>').join('') + '</table>'; table = []; } };
  for (const l of lines) {
    if (/^```/.test(l)) { flushList(); flushTable(); out += inCode ? '</pre>' : '<pre>'; inCode = !inCode; continue; }
    if (inCode) { out += esc(l) + '\n'; continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) { flushList(); table.push(l); continue; } else flushTable();
    let m;
    if ((m = l.match(/^(#{1,4})\s+(.*)/))) { flushList(); const n = Math.min(4, Math.max(2, m[1].length)); out += `<h${n}>${inline(m[2])}</h${n}>`; }
    else if ((m = l.match(/^\s*[-*]\s+\[ \]\s+(.*)/))) { if (list !== 'ck') { flushList(); out += '<ul class="ck">'; list = 'ck'; } out += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^\s*[-*]\s+(.*)/))) { if (list !== 'ul') { flushList(); out += '<ul>'; list = 'ul'; } out += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { flushList(); out += '<ol>'; list = 'ol'; } out += `<li>${inline(m[1])}</li>`; }
    else if (/^\s*>\s?/.test(l)) { flushList(); out += `<blockquote>${inline(l.replace(/^\s*>\s?/, ''))}</blockquote>`; }
    else if (l.trim()) { flushList(); out += `<p>${inline(l)}</p>`; } else flushList();
  }
  flushList(); flushTable(); if (inCode) out += '</pre>'; return out;
}

const CSS = `@page{size:A4;margin:18mm 16mm 20mm;background:#07090e}@page :first{margin:0}*{box-sizing:border-box}html,body{background:#07090e;color:#e9edf3;font:11pt/1.6 Inter,'Segoe UI',system-ui,sans-serif;margin:0}
h2{font-size:20pt;margin:0 0 8pt;color:#ffffff;break-before:page;border-bottom:2px solid #28d9ec;padding-bottom:6pt;display:flex;align-items:center;gap:8pt}h2::before{content:'';display:inline-block;width:4pt;height:18pt;background:#ff3056;border-radius:2pt}h2:first-of-type{break-before:auto}h3{font-size:13pt;margin:16pt 0 6pt;color:#28d9ec}h4{font-size:11.5pt;margin:12pt 0 4pt;color:#ffb547}
p{color:#d1d7e2;margin:8pt 0}b,strong{color:#ffffff}ol,ul{color:#d1d7e2;margin:6pt 0}li{margin:4pt 0}
pre{background:#0c0f17;color:#e8ecf2;padding:11pt 14pt;border-radius:8pt;white-space:pre-wrap;font:9.5pt/1.5 'Cascadia Code',Consolas,monospace;border:1px solid rgba(40,217,236,.25);border-left:4px solid #28d9ec;break-inside:avoid}
code{background:#121622;color:#28d9ec;padding:2pt 5pt;border-radius:4pt;border:1px solid rgba(255,255,255,.08);font-size:9.5pt}.ph{color:#ff3056;font-weight:600}blockquote{margin:12pt 0;padding:10pt 14pt;background:#0d121c;border-left:3px solid #28d9ec;border-radius:0 8pt 8pt 0;color:#b8c2d1;font-style:italic}
table{width:100%;border-collapse:collapse;margin:10pt 0;font-size:9.5pt;break-inside:avoid;background:#0c0f17;border-radius:8pt;overflow:hidden;border:1px solid rgba(255,255,255,.1)}th,td{padding:6pt 9pt;text-align:left;vertical-align:top}th{background:#141a26;color:#28d9ec;font-weight:600;border-bottom:2px solid rgba(40,217,236,.3)}td{border-bottom:1px solid rgba(255,255,255,.08);color:#e1e6ef}
ul.ck{list-style:none;padding-left:4pt}ul.ck li::before{content:'☐  ';color:#28d9ec;font-weight:bold}
.cover{display:flex;flex-direction:column;justify-content:space-between;background:radial-gradient(120mm 90mm at 80% 10%,rgba(255,48,86,.35),transparent),radial-gradient(110mm 80mm at 0% 100%,rgba(40,217,236,.28),transparent),#07080c;color:#fff;margin:0;height:297mm;padding:30mm 24mm;break-after:page}
.cover .k{font:600 9pt/1 monospace;letter-spacing:.3em;color:#28d9ec}.cover h1{font-size:34pt;line-height:1.1;margin:14pt 0 10pt}.cover p{font-size:13pt;color:#c9d0db;max-width:140mm}.cover .b{font:600 10pt monospace;letter-spacing:.25em;color:#8a93a3}
.toc{break-after:page;background:#0c0f17;border:1px solid rgba(255,255,255,.08);border-radius:12pt;padding:16pt 20pt;margin-top:10pt}.toc h3{color:#28d9ec;margin-top:0}.toc ol{color:#e1e6ef}.toc li{margin:6pt 0}.legal{font-size:8.5pt;color:#6e798d;margin-top:24pt;border-top:1px solid rgba(255,255,255,.1);padding-top:10pt}`;

class Products {
  constructor({ eventBus, llm, notify }) { this.eventBus = eventBus; this.llm = llm; this.notify = notify; this.busy = false; this.dir = path.join(DATA_DIR || path.join(__dirname, '..', 'data'), 'products'); fs.mkdirSync(this.dir, { recursive: true }); }
  log(m) { this.eventBus.emit('system:log', { message: '[URUN] ' + m }); }
  async json(system, prompt) {
    const r = await this.llm.chat({ system: system + ' Output valid JSON only, no markdown fences.', messages: [{ role: 'user', content: prompt }] });
    const t = String(r.text || '').replace(/^```(json)?|```$/gm, '').trim(); const a = t.indexOf('{'), b = t.lastIndexOf('}');
    return JSON.parse(t.slice(a, b + 1));
  }
  async text(system, prompt) { const r = await this.llm.chat({ system, messages: [{ role: 'user', content: prompt }] }); return String(r.text || '').trim(); }

  // 1) Fikir uret: trend basliklari + nis -> 5 urun fikri (kullanici secer)
  async ideas({ niche = 'ai', count = 5 } = {}) {
    let heads = []; try { heads = (await require('./studio').headlines(niche === 'mergen' ? 'ai' : niche, 12)).map(h => h.title || h); } catch (e) {}
    const j = await this.json('You are a digital product strategist for faceless creator brands selling low-ticket PDFs on Gumroad.',
      `Brand: Mergen (${NICHES[niche] || niche}). Audience: YouTube Shorts viewers, English speaking.\nCurrent headlines: ${heads.slice(0, 12).join(' | ')}\n` +
      `Propose ${count} digital products that solve a concrete, searchable problem and can be written without real-world testing claims. Mix kinds: ${Object.keys(KINDS).join(', ')}.\n` +
      `Return {"ideas":[{"kind":"...","title":"benefit-driven title <60 chars","subtitle":"<90 chars","price":number,"why":"one line on demand","audience":"who buys"}]}. Avoid financial promises, medical/legal advice, and trademarked names in titles.`);
    const out = [];
    for (const i of (j.ideas || []).slice(0, count)) { if (!KINDS[i.kind]) i.kind = 'guide'; const pr = KINDS[i.kind].price;
      const id = Number(db.prepare('INSERT INTO products(kind,niche,title,subtitle,price,status,listing) VALUES (?,?,?,?,?,?,?)').run(i.kind, niche, String(i.title).slice(0, 80), String(i.subtitle || '').slice(0, 120), Math.min(pr[1], Math.max(pr[0], Number(i.price) || pr[0])), 'idea', JSON.stringify({ why: i.why, audience: i.audience })).lastInsertRowid);
      out.push({ id, ...i }); }
    this.log(`${out.length} urun fikri hazir (${niche}).`); return out;
  }

  // 2) Uret: icerik -> PDF + kapak + satis metni
  async build(id) {
    const p = db.prepare('SELECT * FROM products WHERE id=?').get(id); if (!p) throw new Error('Urun yok #' + id);
    if (this.busy) throw new Error('Baska bir urun uretiliyor; sirayla.'); this.busy = true;
    const K = KINDS[p.kind] || KINDS.guide; const dir = path.join(this.dir, String(id)); fs.mkdirSync(dir, { recursive: true });
    db.prepare("UPDATE products SET status='building', dir=?, error=NULL WHERE id=?").run(dir, id); this.eventBus.emit('product:progress', { id, step: 'outline' });
    try {
      const ol = await this.json('You are an expert instructional designer and editor.', `Create the outline for "${p.title}" — ${p.subtitle}. Product type: ${K.label}: ${K.brief}\nNiche: ${NICHES[p.niche] || p.niche}. ${K.sections} sections.\nReturn {"sections":[{"title":"...","goal":"one line"}],"intro":"2-3 sentence promise","tagline":"<70 chars"}`);
      db.prepare('UPDATE products SET outline=? WHERE id=?').run(JSON.stringify(ol), id);
      let body = ''; let n = 0;
      for (const s of (ol.sections || []).slice(0, K.sections)) {
        n++; this.eventBus.emit('product:progress', { id, step: 'section', n, total: ol.sections.length }); this.log(`#${id} bolum ${n}/${ol.sections.length}: ${s.title}`);
        const md = await this.text('You write premium, practical, specific content for paid digital products. Markdown only. No fluff, no filler intros, no "in today\'s world". Never promise income or returns. No fake statistics or fake testimonials.',
          `Product: "${p.title}" (${K.label}). Section ${n}: "${s.title}" — goal: ${s.goal}.\nFormat: ${K.brief}${K.per ? ` Include about ${K.per} items.` : ''}\nStart with "## ${s.title}". Use ### for sub-headings. 500-900 words.`);
        body += '\n\n' + (md.startsWith('## ') ? md : `## ${s.title}\n\n${md}`);
      }
      const disclaimer = p.niche === 'crypto' ? 'This product is for education only and is not financial advice. Trading involves risk of loss. Past performance does not guarantee future results.' : 'This product is provided as-is for educational purposes. Results depend on your own use.';
      const toc = '<div class="toc"><h3>Contents</h3><ol>' + (ol.sections || []).map(s => `<li>${esc(s.title)}</li>`).join('') + '</ol><blockquote>' + esc(ol.intro || '') + '</blockquote></div>';
      const html = `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body>
<div class="cover"><div><div class="k">MERGEN · ${esc(K.label.toUpperCase())}</div><h1>${esc(p.title)}</h1><p>${esc(p.subtitle || ol.tagline || '')}</p></div><div class="b">MERGEN · ${new Date().getFullYear()}</div></div>
${toc}${md2html(body)}<div class="legal">© ${new Date().getFullYear()} Mergen. Personal use license: you may use this product for your own work; redistribution or resale is not allowed. ${esc(disclaimer)}</div></body></html>`;
      fs.writeFileSync(path.join(dir, 'product.html'), html); fs.writeFileSync(path.join(dir, 'product.md'), `# ${p.title}\n\n${p.subtitle}\n${body}\n\n---\n${disclaimer}\n`);
      this.eventBus.emit('product:progress', { id, step: 'pdf' });
      const { chromium } = require('playwright'); const br = await chromium.launch();
      try {
        const pg = await br.newPage(); await pg.setContent(html, { waitUntil: 'load' });
        await pg.pdf({ path: path.join(dir, 'product.pdf'), format: 'A4', printBackground: true, displayHeaderFooter: true, headerTemplate: `<div style="font-size:7pt;font-family:monospace;letter-spacing:0.18em;color:#28d9ec;width:100%;padding:4mm 16mm 0;display:flex;justify-content:space-between;box-sizing:border-box"><span>MERGEN · ${esc(K.label.toUpperCase())}</span><span>DIGITAL PRODUCT</span></div>`, footerTemplate: `<div style="font-size:7.5pt;font-family:monospace;color:#6e798d;width:100%;text-align:center;padding-bottom:4mm">${esc(p.title)} · <span class="pageNumber"></span></div>`, preferCSSPageSize: true });
        const cv = await br.newPage({ viewport: { width: 1280, height: 720 } });
        await cv.setContent(`<html><body style="margin:0;width:1280px;height:720px;display:flex;align-items:center;gap:60px;padding:0 90px;box-sizing:border-box;font-family:Inter,Segoe UI,sans-serif;color:#fff;background:radial-gradient(600px 400px at 85% 10%,rgba(255,48,86,.45),transparent),radial-gradient(600px 400px at 0% 100%,rgba(40,217,236,.35),transparent),#07080c">
<div style="flex:1"><div style="font:600 18px monospace;letter-spacing:.3em;color:#28d9ec">${esc(K.label.toUpperCase())}</div><div style="font-size:62px;font-weight:800;line-height:1.05;margin:18px 0">${esc(p.title)}</div><div style="font-size:26px;color:#c9d0db">${esc(p.subtitle || '')}</div></div>
<div style="width:330px;height:460px;border-radius:14px;background:linear-gradient(160deg,#141925,#07080c);border:1px solid rgba(255,255,255,.12);box-shadow:0 40px 80px rgba(0,0,0,.6),0 0 60px rgba(40,217,236,.25);transform:perspective(900px) rotateY(-14deg);padding:34px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between"><div style="font:600 12px monospace;letter-spacing:.3em;color:#ff3056">MERGEN</div><div style="font-size:30px;font-weight:800;line-height:1.1">${esc(p.title)}</div><div style="font:12px monospace;color:#8a93a3">${(ol.sections || []).length} SECTIONS · PDF</div></div></body></html>`);
        await cv.screenshot({ path: path.join(dir, 'cover.png') });
      } finally { await br.close(); }
      const listing = await this.json('You are a conversion copywriter for Gumroad digital products. Honest, specific, no hype, no income claims.',
        `Write the sales listing for "${p.title}" — ${p.subtitle}. Sections: ${(ol.sections || []).map(s => s.title).join('; ')}. Price $${p.price}.\nReturn {"headline":"...","description":"markdown, 120-220 words, bullet list of what is inside, who it is for, format","tags":["5-8 tags"],"summary":"one line for the thumbnail","video_hook":"a 1-sentence Shorts hook that promotes this product"}`);
      const pages = (fs.readFileSync(path.join(dir, 'product.pdf'), 'latin1').match(/\/Type\s*\/Page[^s]/g) || []).length || null;
      const prev = JSON.parse(p.listing || '{}');
      db.prepare("UPDATE products SET status='ready', listing=?, pages=? WHERE id=?").run(JSON.stringify({ ...prev, ...listing }), pages, id);
      audit('mergen', 'product:build', `#${id} ${p.title}`); this.log(`#${id} hazir: ${p.title}`);
      this.eventBus.emit('product:ready', { id, title: p.title });
      if (this.notify) this.notify(`Dijital urun hazir: #${id} "${p.title}" ($${p.price}). HUD > Products'tan inceleyip yayina onay verebilirsin.`);
      return { id, status: 'ready', dir };
    } catch (e) { db.prepare("UPDATE products SET status='failed', error=? WHERE id=?").run(e.message.slice(0, 300), id); this.log(`#${id} hata: ${e.message}`); throw e; }
    finally { this.busy = false; }
  }

  // 3) Yayin (Gumroad API). Anahtar yoksa net hata.
  async publish(id) {
    const p = db.prepare('SELECT * FROM products WHERE id=?').get(id); if (!p || p.status !== 'ready') throw new Error('Urun hazir degil');
    if (!process.env.GUMROAD_ACCESS_TOKEN) throw new Error('GUMROAD_ACCESS_TOKEN yok. /setup > Digital products adiminda ekle. Istersen PDF dosyasini elle de yukleyebilirsin: ' + path.join(p.dir, 'product.pdf'));
    const L = JSON.parse(p.listing || '{}');
    const body = new URLSearchParams({ name: p.title, price: String(Math.round(p.price * 100)), description: L.description || p.subtitle || '', published: 'false' });
    const r = await fetch('https://api.gumroad.com/v2/products', { method: 'POST', headers: { Authorization: 'Bearer ' + process.env.GUMROAD_ACCESS_TOKEN }, body });
    const j = await r.json().catch(() => ({})); if (!j.success) throw new Error('Gumroad: ' + JSON.stringify(j).slice(0, 200) + ' — PDF elle yuklenebilir: ' + path.join(p.dir, 'product.pdf'));
    const ids = JSON.parse(p.platform_ids || '{}'); ids.gumroad = j.product.id; ids.url = j.product.short_url;
    db.prepare("UPDATE products SET status='listed', platform_ids=? WHERE id=?").run(JSON.stringify(ids), id); audit('user', 'product:publish', `#${id}`);
    return { id, url: j.product.short_url, note: 'Urun Gumroad\'da taslak olarak olustu. PDF dosyasini ve kapagi Gumroad panelinden ekleyip yayina al: ' + p.dir };
  }

  list(status) { return db.prepare(`SELECT id,kind,niche,title,subtitle,price,status,pages,error,platform_ids,sales,revenue,ts FROM products ${status ? 'WHERE status=?' : ''} ORDER BY id DESC LIMIT 60`).all(...(status ? [status] : [])); }
  get(id) { return db.prepare('SELECT * FROM products WHERE id=?').get(id); }
  file(id, kind) { const p = this.get(id); if (!p || !p.dir) return null; const f = path.join(p.dir, kind === 'cover' ? 'cover.png' : 'product.pdf'); return fs.existsSync(f) ? f : null; }
}
module.exports = Products;
