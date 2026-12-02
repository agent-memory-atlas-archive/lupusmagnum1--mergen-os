// Mergen OS - Business modulu: cok dilli taslak uretimi ve kalite kapisi (B5)
// KURAL: Hicbir mesaj/e-posta/post GONDERILMEZ. LLM yalniz enjekte edilen llm.chat uzerinden cagirilir.
'use strict';

const { store: defaultStore } = require('./store');

const KINDS = Object.freeze([
  'invite_note', 'dm', 'followup', 'email', 'post', 'quote_cover', 'distributor_questions',
  'whatsapp_intro', 'whatsapp_followup',
  'social_linkedin', 'social_facebook', 'social_instagram', 'social_whatsapp_status',
]);
const LANGS = Object.freeze(['en', 'tr', 'ar', 'fr', 'ru', 'az', 'uz', 'kk']);
const INVITE_MAX = 300;

const EMAIL_RX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_RX = /(?:\+?\d{1,4}[\s-]?)?(?:\(?\d{2,4}\)?[\s-]?){2,4}\d{2,4}/g;
const FORBIDDEN_PHRASES = [
  /\b(cheapest|en\s+ucuz)\b/i,
  /\b(100%\s*guarantee|guaranteed\s+delivery|kesin\s+garanti|garanti\s+ederiz)\b/i,
  /\b(in\s+stock\s+ready\s+to\s+ship|stokta\s+hemen\s+teslim)\b/i,
];

const digitsOnly = s => String(s || '').replace(/\D/g, '');

function extractContextNumbers(text) {
  const nums = new Set();
  for (const m of String(text || '').matchAll(/\b\d{2,}(?:[.,]\d+)?\b/g)) {
    nums.add(m[0]);
  }
  return nums;
}

// Kalite kapisi (saf, LLM'siz; claim-check.js deseni)
function validateDraft({ kind, body = '', subject = '', company = {}, allowedContext = '' } = {}) {
  const reasons = [];
  const full = `${subject || ''}\n${body || ''}`;

  // 1. invite_note <= 300 karakter sert sinir
  if (kind === 'invite_note' && String(body || '').length > INVITE_MAX) {
    reasons.push(`INVITE_TOO_LONG:${String(body).length}>${INVITE_MAX}`);
  }

  // 2. Kisisel e-posta sizintisi engeli (yalniz company.email_public izinli)
  const pubEmail = String(company.email_public || '').trim().toLowerCase();
  for (const m of full.matchAll(EMAIL_RX)) {
    const found = m[0].toLowerCase();
    if (!pubEmail || found !== pubEmail) {
      reasons.push('PERSONAL_EMAIL_LEAK:' + found);
    }
  }

  // 3. Kisisel telefon sizintisi engeli (yalniz company.phone_public izinli)
  const pubPhone = digitsOnly(company.phone_public);
  for (const m of full.matchAll(PHONE_RX)) {
    const d = digitsOnly(m[0]);
    if (d.length >= 8 && (!pubPhone || d !== pubPhone)) {
      reasons.push('PERSONAL_PHONE_LEAK');
    }
  }

  // 4. Yasak pazarlama ifadeleri
  for (const rx of FORBIDDEN_PHRASES) {
    if (rx.test(full)) reasons.push('FORBIDDEN_PHRASE');
  }

  // 5. Kayitli olmayan rakam/iddia denetimi (2+ haneli sayilar baglamda olmali; yil 2020-2035 haric)
  const allowedNums = extractContextNumbers(allowedContext);
  const ungroundedNums = [];
  for (const m of full.matchAll(/\b(\d{2,}(?:[.,]\d+)?)\b/g)) {
    const n = m[1];
    if (/^20[23]\d$/.test(n)) continue; // cari yil
    if (!allowedNums.has(n)) ungroundedNums.push(n);
  }
  if (ungroundedNums.length > 0) {
    reasons.push('UNREGISTERED_CLAIM:' + [...new Set(ungroundedNums)].join(','));
  }

  return { ok: reasons.length === 0, reasons: [...new Set(reasons)] };
}

function clampInvite(text) {
  const s = String(text || '').trim();
  if (s.length <= INVITE_MAX) return s;
  const cut = s.slice(0, INVITE_MAX - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > INVITE_MAX - 40 ? cut.slice(0, sp) : cut).trim() + '…';
}

function buildContextString({ company, account, contact, deal, activities, products, notes }) {
  const parts = [];
  if (company) {
    parts.push(`Company: ${company.name} (${company.hq_city || ''} ${company.hq_country || ''})`);
    if (company.tagline) parts.push(`Tagline: ${company.tagline}`);
    if (company.about_en) parts.push(`About: ${company.about_en}`);
    if (company.about_tr) parts.push(`Hakkinda: ${company.about_tr}`);
    if (company.usp && company.usp.length) parts.push(`USP: ${company.usp.join('; ')}`);
    if (company.references && company.references.length) parts.push(`References: ${company.references.join('; ')}`);
    if (company.website) parts.push(`Website: ${company.website}`);
    if (company.email_public) parts.push(`Public Email: ${company.email_public}`);
    if (company.phone_public) parts.push(`Public Phone: ${company.phone_public}`);
  }
  if (account) parts.push(`Target Account: ${account.name} (${account.country || ''}, ${account.kind}, ${account.segment})`);
  if (contact) parts.push(`Contact: ${contact.name}, ${contact.title || ''} (${contact.role || ''}, lang=${contact.lang || 'en'})`);
  if (deal) parts.push(`Deal: ${deal.title} (${deal.stage}, ${deal.amount || 0} ${deal.currency || 'USD'}, families=${(deal.families || []).join(',')})`);
  if (products && products.length) parts.push(`Products: ${products.slice(0, 10).map(p => `${p.sku} ${p.name_en}`).join('; ')}`);
  if (activities && activities.length) parts.push(`Recent Activities: ${activities.slice(0, 5).map(a => `${a.kind}: ${a.text}`).join(' | ')}`);
  if (notes) parts.push(`User Notes: ${notes}`);
  return parts.join('\n');
}

async function generateDraft(companyId, opts = {}, { store = defaultStore, llm = null, services = null, guard = null } = {}) {
  const kind = String(opts.kind || '').trim();
  if (!KINDS.includes(kind)) throw new Error('invalid draft kind: ' + kind);

  // Kill switch aktifken LLM taslak uretimi durur
  const G = guard || (() => { try { return require('../core/guard'); } catch (e) { return null; } })();
  if (G && typeof G.killed === 'function' && G.killed()) {
    throw new Error('KILL_SWITCH_ACTIVE: Taslak uretimi kill switch acikken durdurulur.');
  }

  const company = store.getCompany(companyId);
  if (!company) throw new Error('company not found');
  if (!llm || typeof llm.chat !== 'function') throw new Error('LLM_UNAVAILABLE: Enjekte edilmis llm gerekli.');

  const contact = opts.contact_id ? store.getContact(Number(opts.contact_id)) : null;
  const accountId = opts.account_id ? Number(opts.account_id) : (contact ? contact.account_id : null);
  const account = accountId ? store.getAccount(accountId) : null;
  const deal = opts.deal_id ? store.getDeal(Number(opts.deal_id)) : null;
  const activities = store.listActivities(company.id, { dealId: deal?.id, contactId: contact?.id, accountId, limit: 5 });
  const products = store.listProducts(company.id, { limit: 15 });

  const lang = LANGS.includes(String(opts.lang || '').toLowerCase())
    ? String(opts.lang).toLowerCase()
    : (contact && LANGS.includes(contact.lang) ? contact.lang : 'en');

  const allowedContext = buildContextString({ company, account, contact, deal, activities, products, notes: opts.notes || opts.topic || '' });

  const sys = [
    'You draft honest B2B export communications. Never invent numbers, certificates, stock levels, prices, or references not present in the context.',
    'Never include personal phone numbers or personal email addresses; only use public company contact info if provided.',
    'Never use hype words like "cheapest" or "100% guaranteed".',
    kind === 'invite_note' ? `HARD LIMIT: Output body MUST be <= ${INVITE_MAX} characters.` : '',
    kind === 'email' ? 'Return JSON {"subject":"...","body":"..."}.' : 'Return plain text body only.',
  ].filter(Boolean).join(' ');

  const userPrompt = `Draft kind: ${kind}\nLanguage: ${lang}${lang === 'ar' ? ' (RTL Arabic)' : ''}\nTopic: ${opts.topic || ''}\n\nVerified Context:\n${allowedContext}`;
  const resp = await llm.chat({ system: sys, messages: [{ role: 'user', content: userPrompt }] });
  const rawText = String((resp && resp.text) || '').trim();
  if (!rawText) throw new Error('EMPTY_LLM_RESPONSE');

  let subject = '';
  let body = rawText;
  if (kind === 'email') {
    try {
      const m = rawText.match(/\{[\s\S]*\}/);
      if (m) {
        const parsed = JSON.parse(m[0]);
        if (parsed.subject) subject = String(parsed.subject).trim();
        if (parsed.body) body = String(parsed.body).trim();
      }
    } catch (e) {}
  }
  if (kind === 'invite_note' && body.length > INVITE_MAX) {
    body = clampInvite(body);
  }

  const check = validateDraft({ kind, body, subject, company, allowedContext });
  if (!check.ok) {
    return {
      ok: false,
      blocked: true,
      reasons: check.reasons,
      kind,
      lang,
      subject,
      body,
      note: 'Taslak kalite kapisindan gecemedi; kaydedilmedi.',
    };
  }

  // LinkedIn sirket postu: mevcut social-drafts'a yazilir, biz_drafts'ta yalniz referans tutulur
  let socialDraftId = null;
  if (kind === 'post') {
    const SocialDrafts = require('../social-drafts');
    const sd = (services && services.socialDrafts) || new SocialDrafts({ eventBus: null, llm, services: services || {} });
    const savedSocial = sd.saveDraft({
      platform: 'linkedin',
      topic: opts.topic || company.name,
      caption: body,
      hashtags: opts.hashtags || [],
      note: `business:${company.slug}`,
    });
    socialDraftId = savedSocial.id;
  }

  const saved = store.saveDraft(company.id, {
    kind,
    lang,
    account_id: account?.id ?? null,
    contact_id: contact?.id ?? null,
    deal_id: deal?.id ?? null,
    subject,
    body,
    status: 'draft',
    model: String((resp && resp.model) || ''),
    tokens: Number((resp && resp.tokens) || 0),
    social_draft_id: socialDraftId,
    source: 'biz_draft',
  });

  return {
    ok: true,
    blocked: false,
    draft: saved,
    social_draft_id: socialDraftId,
    rtl: lang === 'ar',
    note: 'Taslak kaydedildi; hicbir sey gonderilmedi.',
  };
}

module.exports = {
  KINDS,
  LANGS,
  INVITE_MAX,
  validateDraft,
  clampInvite,
  generateDraft,
};
