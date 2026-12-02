// Mergen OS - Onayda parmak izi / ekran kilidi (WebAuthn; kullanici karari 2026-11-01, Coucou ornegi).
// Uzak oturumdan (telefon) ONAY, bir kez kaydedilen cihaz anahtariyla imzalanmis olmali; RET her zaman serbest.
// Bagimlilik yok: tarayici kayitta acik anahtari SPKI olarak verir (getPublicKey), imza node:crypto ile dogrulanir.
// Kayit: hic anahtar yokken herhangi oturumdan, varken yalniz yerel HUD'dan. Silme yalniz yerel HUD'dan.
// Gizli deger tutmaz: dosyada yalniz acik anahtar ve sayac vardir (data/webauthn.json).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ALGS = new Set([-7, -257]);               // ES256, RS256
const TTL_MS = 2 * 60 * 1000;
const challenges = new Map();                    // challenge -> { kind, approvalId, rpId, exp }

const file = () => path.join(require('./db').DATA_DIR, 'webauthn.json');
const b64u = buf => Buffer.from(buf).toString('base64url');
const unb64u = s => Buffer.from(String(s || ''), 'base64url');

function load() { try { const j = JSON.parse(fs.readFileSync(file(), 'utf8')); return Array.isArray(j.creds) ? j.creds : []; } catch (e) { return []; } }
function save(creds) { fs.mkdirSync(path.dirname(file()), { recursive: true }); fs.writeFileSync(file(), JSON.stringify({ creds }, null, 2)); }
const enabled = () => load().length > 0;
function list() { return load().map(c => ({ id: c.id.slice(0, 12), name: c.name, rpId: c.rpId, created: c.created })); }

function newChallenge(meta) {
  const now = Date.now(); for (const [k, v] of challenges) if (v.exp < now) challenges.delete(k);
  const c = b64u(crypto.randomBytes(32)); challenges.set(c, { ...meta, exp: now + TTL_MS }); return c;
}
function takeChallenge(c, kind) { const v = challenges.get(c); challenges.delete(c); return v && v.kind === kind && v.exp >= Date.now() ? v : null; }

const cleanRp = h => String(h || '').trim().toLowerCase().replace(/:\d+$/, '');
const validRp = rp => /^[a-z0-9.-]+$/.test(rp) && !/^\d+(\.\d+){3}$/.test(rp);   // IP adresi rpId olamaz

function registerOptions({ rpId, local }) {
  const rp = cleanRp(rpId);
  if (!validRp(rp)) return { ok: false, reasonCode: 'RPID_INVALID', message: 'Parmak izi kaydı yalnız alan adıyla (https …ts.net ya da localhost) yapılabilir.' };
  if (enabled() && !local) return { ok: false, reasonCode: 'ADD_ON_COMPUTER', message: 'Yeni cihaz eklemek için Mergen\'in çalıştığı bilgisayardan açın.' };
  return { ok: true, publicKey: {
    challenge: newChallenge({ kind: 'create', rpId: rp }), rp: { name: 'Mergen OS', id: rp },
    user: { id: b64u(crypto.randomBytes(16)), name: 'mergen', displayName: 'Mergen sahibi' },
    pubKeyCredParams: [...ALGS].map(alg => ({ type: 'public-key', alg })), timeout: 60000, attestation: 'none',
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
    excludeCredentials: load().map(c => ({ type: 'public-key', id: c.id })) } };
}

function clientData(json, kind, rpId) {
  let cd; try { cd = JSON.parse(unb64u(json).toString('utf8')); } catch (e) { return null; }
  if (cd.type !== kind) return null;
  let host = ''; try { host = new URL(cd.origin).hostname; } catch (e) { return null; }
  return host === rpId ? cd : null;
}

function register(b = {}, { local } = {}) {
  let cd; try { cd = JSON.parse(unb64u(b.clientDataJSON).toString('utf8')); } catch (e) { return { ok: false, reasonCode: 'BAD_CLIENT_DATA' }; }
  const meta = takeChallenge(cd.challenge, 'create'); if (!meta) return { ok: false, reasonCode: 'CHALLENGE_EXPIRED' };
  if (enabled() && !local) return { ok: false, reasonCode: 'ADD_ON_COMPUTER' };
  if (!clientData(b.clientDataJSON, 'webauthn.create', meta.rpId)) return { ok: false, reasonCode: 'ORIGIN_MISMATCH' };
  const alg = Number(b.alg); if (!ALGS.has(alg)) return { ok: false, reasonCode: 'ALG_UNSUPPORTED' };
  try { crypto.createPublicKey({ key: unb64u(b.publicKey), format: 'der', type: 'spki' }); } catch (e) { return { ok: false, reasonCode: 'BAD_PUBLIC_KEY' }; }
  if (!/^[A-Za-z0-9_-]{16,1400}$/.test(String(b.id || ''))) return { ok: false, reasonCode: 'BAD_ID' };
  const creds = load(); if (creds.some(c => c.id === b.id)) return { ok: false, reasonCode: 'ALREADY_REGISTERED' };
  creds.push({ id: b.id, publicKey: b.publicKey, alg, rpId: meta.rpId, signCount: 0, name: String(b.name || 'Telefon').slice(0, 40), created: new Date().toISOString() });
  save(creds); return { ok: true, count: creds.length };
}

function assertOptions({ rpId, approvalId }) {
  const rp = cleanRp(rpId); const creds = load().filter(c => c.rpId === rp);
  if (!creds.length) return { ok: false, reasonCode: 'NO_CREDENTIAL_FOR_HOST', message: 'Bu adres için kayıtlı parmak izi yok. Onayı Mergen\'in çalıştığı bilgisayardan verin.' };
  return { ok: true, publicKey: { challenge: newChallenge({ kind: 'get', rpId: rp, approvalId: Number(approvalId) }), rpId: rp, timeout: 60000,
    userVerification: 'required', allowCredentials: creds.map(c => ({ type: 'public-key', id: c.id })) } };
}

// Onay icin imzayi dogrular; challenge tek kullanimlik ve bu onay kimligine bagli.
function verifyAssertion(a = {}, approvalId) {
  let cd; try { cd = JSON.parse(unb64u(a.clientDataJSON).toString('utf8')); } catch (e) { return { ok: false, reasonCode: 'BAD_CLIENT_DATA' }; }
  const meta = takeChallenge(cd.challenge, 'get'); if (!meta) return { ok: false, reasonCode: 'CHALLENGE_EXPIRED' };
  if (meta.approvalId !== Number(approvalId)) return { ok: false, reasonCode: 'WRONG_APPROVAL' };
  if (!clientData(a.clientDataJSON, 'webauthn.get', meta.rpId)) return { ok: false, reasonCode: 'ORIGIN_MISMATCH' };
  const creds = load(); const c = creds.find(x => x.id === a.id && x.rpId === meta.rpId); if (!c) return { ok: false, reasonCode: 'UNKNOWN_CREDENTIAL' };
  const auth = unb64u(a.authenticatorData); if (auth.length < 37) return { ok: false, reasonCode: 'BAD_AUTH_DATA' };
  if (!auth.subarray(0, 32).equals(crypto.createHash('sha256').update(meta.rpId).digest())) return { ok: false, reasonCode: 'RPID_MISMATCH' };
  const flags = auth[32]; if (!(flags & 0x01) || !(flags & 0x04)) return { ok: false, reasonCode: 'USER_NOT_VERIFIED' };
  const data = Buffer.concat([auth, crypto.createHash('sha256').update(unb64u(a.clientDataJSON)).digest()]);
  let good = false; try { good = crypto.verify('sha256', data, { key: unb64u(c.publicKey), format: 'der', type: 'spki' }, unb64u(a.signature)); } catch (e) { good = false; }
  if (!good) return { ok: false, reasonCode: 'BAD_SIGNATURE' };
  const count = auth.readUInt32BE(33);
  if ((count || c.signCount) && count <= c.signCount) return { ok: false, reasonCode: 'COUNTER_REPLAY' };   // kopyalanmis anahtar
  c.signCount = count; c.lastUsed = new Date().toISOString(); save(creds); return { ok: true };
}

function remove(idPrefix, { local } = {}) {
  if (!local) return { ok: false, reasonCode: 'REMOVE_ON_COMPUTER' };
  const creds = load(); const left = creds.filter(c => !(idPrefix === '*' || c.id.startsWith(String(idPrefix || '\u0000'))));
  save(left); return { ok: true, removed: creds.length - left.length, count: left.length };
}

module.exports = { enabled, list, registerOptions, register, assertOptions, verifyAssertion, remove, _challenges: challenges };
