// Mergen OS - Business module: zero-dependency PDF catalog SKU -> page indexer
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const CACHE = new Map(); // absPath -> { mtimeMs, pagesBySku: Map<string, number>, totalPages: number }

function findCatalogPdf(assetsDir) {
  if (!assetsDir || !fs.existsSync(assetsDir)) return null;
  let entries;
  try { entries = fs.readdirSync(assetsDir, { withFileTypes: true }); } catch { return null; }
  // Prefer root-level *catalog*.pdf / *katalog*.pdf
  const pdfs = entries.filter(e => e.isFile() && /\.pdf$/i.test(e.name));
  const match = pdfs.find(e => /catalog|katalog/i.test(e.name));
  if (match) {
    return { abs: path.join(assetsDir, match.name), rel: match.name };
  }
  return null;
}

function parsePdfObjects(buf) {
  const latin = buf.toString('latin1');
  const objs = new Map();
  const re = /(\d+)\s+(\d+)\s+obj\b/g;
  let m;
  while ((m = re.exec(latin)) !== null) {
    const id = Number(m[1]);
    const bodyStart = m.index + m[0].length;
    const endIdx = latin.indexOf('endobj', bodyStart);
    if (endIdx === -1) break;
    objs.set(id, { start: bodyStart, end: endIdx, text: latin.slice(bodyStart, endIdx) });
    re.lastIndex = endIdx + 6;
  }
  return objs;
}

function extractStreamText(buf, obj) {
  const sIdx = obj.text.indexOf('stream');
  if (sIdx === -1) return '';
  let rawStart = obj.start + sIdx + 6;
  if (buf[rawStart] === 13 && buf[rawStart + 1] === 10) rawStart += 2;
  else if (buf[rawStart] === 10) rawStart += 1;
  const eIdx = obj.text.indexOf('endstream', sIdx);
  if (eIdx === -1) return '';
  const rawEnd = obj.start + eIdx;
  const chunk = buf.subarray(rawStart, rawEnd);
  let raw = '';
  try {
    raw = zlib.inflateSync(chunk).toString('latin1');
  } catch {
    raw = chunk.toString('latin1');
  }
  // Extract literal PDF text strings inside (...) so kerning arrays like [(I-10)-15(01)] concatenate cleanly
  const pieces = [];
  let inStr = false;
  let depth = 0;
  let cur = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (!inStr) {
      if (ch === '(') { inStr = true; depth = 1; cur = ''; }
    } else {
      if (ch === '\\' && i + 1 < raw.length) {
        cur += raw[++i];
      } else if (ch === '(') {
        depth++;
        cur += ch;
      } else if (ch === ')') {
        depth--;
        if (depth === 0) { inStr = false; pieces.push(cur); }
        else cur += ch;
      } else {
        cur += ch;
      }
    }
  }
  // Combine both raw text and de-kerned concatenated strings
  return raw + '\n' + pieces.join('') + '\n' + pieces.join(' ');
}

function collectPageIds(objs) {
  // Find root /Type /Pages (one without /Parent or with largest /Count)
  let rootPagesId = null;
  let maxCount = -1;
  for (const [id, obj] of objs.entries()) {
    if (/\/Type\s*\/Pages\b/.test(obj.text)) {
      const cntM = obj.text.match(/\/Count\s+(\d+)/);
      const cnt = cntM ? Number(cntM[1]) : 0;
      if (!/\/Parent\b/.test(obj.text) || cnt > maxCount) {
        maxCount = cnt;
        rootPagesId = id;
        if (!/\/Parent\b/.test(obj.text)) break;
      }
    }
  }
  const pageIds = [];
  const visited = new Set();
  function walk(id) {
    if (visited.has(id)) return;
    visited.add(id);
    const obj = objs.get(id);
    if (!obj) return;
    if (/\/Type\s*\/Page\b(?!s)/.test(obj.text)) {
      pageIds.push(id);
      return;
    }
    const kidsM = obj.text.match(/\/Kids\s*\[([^\]]+)\]/);
    if (!kidsM) return;
    const refs = [...kidsM[1].matchAll(/(\d+)\s+\d+\s+R/g)].map(x => Number(x[1]));
    for (const r of refs) walk(r);
  }
  if (rootPagesId != null) walk(rootPagesId);
  if (!pageIds.length) {
    for (const [id, obj] of objs.entries()) {
      if (/\/Type\s*\/Page\b(?!s)/.test(obj.text)) pageIds.push(id);
    }
  }
  return pageIds;
}

function indexCatalogPdf(absPath) {
  const st = fs.statSync(absPath);
  const cached = CACHE.get(absPath);
  if (cached && cached.mtimeMs === st.mtimeMs) return cached;

  const buf = fs.readFileSync(absPath);
  const objs = parsePdfObjects(buf);
  const pageIds = collectPageIds(objs);
  const pageTexts = [];

  for (let i = 0; i < pageIds.length; i++) {
    const pObj = objs.get(pageIds[i]);
    if (!pObj) { pageTexts.push(''); continue; }
    const contentRefs = [];
    const arrM = pObj.text.match(/\/Contents\s*\[([^\]]+)\]/);
    if (arrM) {
      for (const rm of arrM[1].matchAll(/(\d+)\s+\d+\s+R/g)) contentRefs.push(Number(rm[1]));
    } else {
      const singleM = pObj.text.match(/\/Contents\s+(\d+)\s+\d+\s+R/);
      if (singleM) contentRefs.push(Number(singleM[1]));
    }
    // Also check XObject /Form streams referenced on this page
    const xobjRefs = [];
    const xM = pObj.text.match(/\/XObject\s*<<([^>]+)>>/);
    if (xM) {
      for (const rm of xM[1].matchAll(/(\d+)\s+\d+\s+R/g)) xobjRefs.push(Number(rm[1]));
    }
    let combined = '';
    for (const cid of [...contentRefs, ...xobjRefs]) {
      const cObj = objs.get(cid);
      if (cObj) combined += '\n' + extractStreamText(buf, cObj);
    }
    pageTexts.push(combined.toUpperCase());
  }

  const entry = { mtimeMs: st.mtimeMs, pageTexts, totalPages: pageTexts.length };
  CACHE.set(absPath, entry);
  return entry;
}

function findCatalogPages(assetsDir, skus = []) {
  const found = findCatalogPdf(assetsDir);
  if (!found) return { catalogRelPath: null, pagesBySku: {}, totalPages: 0 };
  let indexed;
  try {
    indexed = indexCatalogPdf(found.abs);
  } catch {
    return { catalogRelPath: found.rel, pagesBySku: {}, totalPages: 0 };
  }
  const pagesBySku = {};
  for (const sku of skus) {
    const needle = String(sku || '').trim().toUpperCase();
    if (!needle) continue;
    const compact = needle.replace(/[\s_-]+/g, '');
    for (let i = 0; i < indexed.pageTexts.length; i++) {
      const pt = indexed.pageTexts[i];
      if (pt.includes(needle) || (compact.length >= 5 && pt.replace(/[\s_-]+/g, '').includes(compact))) {
        pagesBySku[sku] = i + 1;
        break;
      }
    }
  }
  return { catalogRelPath: found.rel, pagesBySku, totalPages: indexed.totalPages };
}

function findGtipPdf(assetsDir) {
  if (!assetsDir || !fs.existsSync(assetsDir)) return null;
  let entries;
  try { entries = fs.readdirSync(assetsDir, { withFileTypes: true }); } catch { return null; }
  const match = entries.find(e => e.isFile() && /\.pdf$/i.test(e.name) && /gtip|hs.?code/i.test(e.name));
  return match ? { abs: path.join(assetsDir, match.name), rel: match.name } : null;
}

module.exports = { findCatalogPdf, findGtipPdf, findCatalogPages, indexCatalogPdf };
