// Mergen OS - Business modulu: asama makinesi ve lead/hesap skorlamasi (saf, LLM'siz)
'use strict';

const { STAGES, DISTRIBUTOR_STAGES, ALL_STAGES, LEGACY_STAGE_MAP, toLegacyStage } = require('./store');

const STAGE_PROBABILITIES = Object.freeze({
  lead: 5,
  contacted: 10,
  connected: 15,
  replied: 25,
  qualified: 35,
  catalog_sent: 40,
  questionnaire_sent: 45,
  quote_sent: 55,
  agreement_draft: 70,
  negotiation: 75,
  won: 100,
  partner: 100,
  lost: 0,
  disqualified: 0,
});

const CLOSED_STAGES = new Set(['won', 'partner', 'lost', 'disqualified']);

const ACTIVITY_KINDS = Object.freeze([
  'invite', 'accept', 'dm', 'reply', 'catalog_sent', 'datasheet_sent',
  'quote_sent', 'call', 'meeting', 'note',
]);
const ACTIVITY_CHANNELS = Object.freeze([
  'linkedin', 'email', 'whatsapp', 'phone', 'meeting', 'fair', 'note',
]);
const CONNECTION_STATES = Object.freeze(['none', 'invited', 'connected', 'replied']);
const CONNECTION_RANK = Object.freeze({ none: 0, invited: 1, connected: 2, replied: 3 });
const STAGE_RANK = Object.freeze({
  lead: 0, contacted: 1, connected: 2, replied: 3, qualified: 4,
  catalog_sent: 5, questionnaire_sent: 5, quote_sent: 6,
  agreement_draft: 7, negotiation: 7,
});

const KIND_TARGET_CONNECTION = Object.freeze({
  invite: 'invited',
  accept: 'connected',
  dm: 'connected',
  reply: 'replied',
});
const KIND_TARGET_STAGE = Object.freeze({
  invite: 'contacted',
  accept: 'connected',
  dm: 'contacted',
  call: 'contacted',
  meeting: 'contacted',
  reply: 'replied',
  datasheet_sent: 'qualified',
  catalog_sent: 'catalog_sent',
  quote_sent: 'quote_sent',
});

function resolveActivityTransitions({ kind, direction = 'out', connectionState = 'none', dealStage = null } = {}) {
  const k = String(kind || 'note').trim().toLowerCase();
  const dir = String(direction || 'out').trim().toLowerCase();

  let nextConnectionState = null;
  const targetConn = KIND_TARGET_CONNECTION[k] || (dir === 'in' && k !== 'note' ? 'replied' : null);
  if (targetConn && (CONNECTION_RANK[targetConn] ?? -1) > (CONNECTION_RANK[connectionState] ?? -1)) {
    nextConnectionState = targetConn;
  }

  let nextDealStage = null;
  if (dealStage && !isClosedStage(dealStage)) {
    const targetStage = KIND_TARGET_STAGE[k] || (dir === 'in' && k !== 'note' ? 'replied' : null);
    if (targetStage && canTransition(dealStage, targetStage).ok) {
      const curRank = STAGE_RANK[dealStage];
      const tgtRank = STAGE_RANK[targetStage];
      if (curRank != null && tgtRank != null && tgtRank > curRank) {
        nextDealStage = targetStage;
      }
    }
  }

  return { nextConnectionState, nextDealStage };
}

function isClosedStage(stage) {
  return CLOSED_STAGES.has(String(stage || ''));
}

function canTransition(fromStage, toStage) {
  if (!ALL_STAGES.includes(toStage)) return { ok: false, reason: 'unknown_stage' };
  if (fromStage === toStage) return { ok: true, note: 'same_stage' };
  // Plan §3: disqualified her asamadan; geri adim serbest
  return { ok: true, from: fromStage, to: toStage, legacyStage: toLegacyStage(toStage), probability: STAGE_PROBABILITIES[toStage] ?? 10 };
}

// Saf skorlama (0-100) + aciklama (Plan B2)
function scoreLead({ account = {}, contact = {}, market = null, lastActivityDays = null } = {}) {
  let score = 0;
  const reasons = [];

  // 1. Pazar onceligi (en cok 25)
  const mp = market && market.priority != null ? Number(market.priority) : (account.priority != null ? Number(account.priority) : 2);
  if (mp === 1) { score += 25; reasons.push('pazar/hesap onceligi 1 (+25)'); }
  else if (mp === 2) { score += 15; reasons.push('pazar/hesap onceligi 2 (+15)'); }
  else { score += 5; reasons.push('pazar/hesap onceligi 3 (+5)'); }

  // 2. Hesap turu (en cok 25)
  const kind = String(account.kind || '').toLowerCase();
  if (kind === 'distributor') { score += 25; reasons.push('distribütor (+25)'); }
  else if (['contractor', 'integrator', 'agent'].includes(kind)) { score += 20; reasons.push(`hesap turu: ${kind} (+20)`); }
  else if (kind === 'consultant') { score += 15; reasons.push('danisman (+15)'); }
  else if (kind === 'end_user') { score += 10; reasons.push('son kullanici (+10)'); }
  else { score += 5; reasons.push('genel aday (+5)'); }

  // 3. Segment (en cok 20)
  const seg = String(account.segment || '').toLowerCase();
  if (seg === 'hospital') { score += 20; reasons.push('hastane segmenti: NCS+yangin (+20)'); }
  else if (seg === 'oil_gas' || seg === 'government') { score += 15; reasons.push(`segment: ${seg} (+15)`); }
  else if (seg === 'commercial') { score += 10; reasons.push('ticari segment (+10)'); }
  else { score += 5; reasons.push('diger segment (+5)'); }

  // 4. Kisi rolu (en cok 20)
  const role = String(contact.role || '').toLowerCase();
  if (role === 'decision_maker') { score += 20; reasons.push('karar verici (+20)'); }
  else if (role === 'procurement') { score += 15; reasons.push('satinalma (+15)'); }
  else if (role === 'technical') { score += 10; reasons.push('teknik (+10)'); }
  else if (role) { score += 5; reasons.push('etkileyici (+5)'); }

  // 5. Etkilesim tazeligi (en cok 10)
  if (lastActivityDays != null && Number.isFinite(lastActivityDays)) {
    if (lastActivityDays <= 7) { score += 10; reasons.push('son 7 gunde temas (+10)'); }
    else if (lastActivityDays <= 21) { score += 5; reasons.push('son 21 gunde temas (+5)'); }
  }

  return { score: Math.min(100, Math.max(0, score)), reasons };
}

module.exports = {
  STAGES,
  DISTRIBUTOR_STAGES,
  ALL_STAGES,
  LEGACY_STAGE_MAP,
  STAGE_PROBABILITIES,
  ACTIVITY_KINDS,
  ACTIVITY_CHANNELS,
  CONNECTION_STATES,
  toLegacyStage,
  isClosedStage,
  canTransition,
  resolveActivityTransitions,
  scoreLead,
};
