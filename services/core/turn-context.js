// Mergen OS - Tur baglami (kullanici karari 2026-11-11: arac ici model cagrilari kullanicinin turundan zorluk devralir).
// Sorun (canli 2026-11-11): "uc youtube video fikri" -> longform.js json() kendi uzun istemiyle puanlaniyor, zorluk 100 -> Gemini 2.5 Pro.
// Ajan bir araci calistirirken kullanici cumlesini, kanalini ve acik zor-gorev secimini AsyncLocalStorage ile tasir;
// llm.chat istekte acik tier/taskKind/userFacing yoksa zorlugu aracin isteminden degil buradan olcer. Yalniz olcum girdisi; hicbir seyi calistirmaz.
'use strict';
const { AsyncLocalStorage } = require('async_hooks');
const als = new AsyncLocalStorage();

function run(ctx, fn) {
  if (!ctx || typeof ctx.text !== 'string') return fn();
  return als.run({ text: ctx.text.slice(0, 4000), userFacing: ctx.userFacing === true, tier: ctx.tier === 'high_reasoning' ? 'high_reasoning' : undefined, approvals: Array.isArray(ctx.approvals) ? ctx.approvals : undefined }, fn);
}
function get() { return als.getStore() || null; }

// llm.chat icin: istek kendi yonlendirmesini tasimiyorsa (arac ici cagri) tur baglamini dondurur, yoksa null.
function inheritFor(req) {
  const tc = get(); if (!tc) return null;
  if (!req || req.tier || req.taskKind || req.sensitive === true || req.userFacing !== undefined) return null;
  return tc;
}

// Tur icinde (uzman uzerinden de) dusen onay kartlari: ajan bunlari yanitin 'pending' alanina ekler (canli tur 4 #5). Yalniz kayit; onay vermez.
function noteApproval(item) { const tc = get(); if (tc && Array.isArray(tc.approvals) && item && item.id != null && !tc.approvals.some(x => x && x.id === item.id)) tc.approvals.push(item); }

module.exports = { run, get, inheritFor, noteApproval };
