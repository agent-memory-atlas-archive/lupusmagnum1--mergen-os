// Mergen OS - Revenue Engine v1: Distribution Draft Factory (yalniz TASLAK; salt-okunur).
// Kaynak: depodaki surumlu `revenue/<productId>/<version>/distribution.json`. Bu modul hicbir sey yayinlamaz, gondermez,
// zamanlamaz veya yazmaz; platform API'si, tarayici, e-posta ve DM yolu yoktur. Her taslak elle inceleme ister.
const C = require('./claims');
const P = require('./package');

const PLATFORMS = { x: 5, linkedin: 3, reddit: 3, youtube_community: 3 };
const IG = { caption: 3, brief: 3 };
const TYPES = ['announcement', 'educational', 'problem_insight', 'soft_cta'];
const DISCLOSURE = { none: 'No disclosure needed for this draft; add one if you include a link.', own_product: 'Disclose that this is your own paid product.',
  affiliate: '[SELLER TO COMPLETE: affiliate disclosure]', financial: 'Add: Not financial advice.' };
const LIMITS = { x: 280, linkedin: 3000, reddit: 10000, youtube_community: 5000, instagram_tiktok: 2200 };
const PII = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}|https?:\/\/|www\.|\+?\d[\d ()-]{8,}\d/;
const REVIEW_NOTE = 'Confirm every first-person statement is true for you, and follow the platform rules, before posting.';

function normalize(d, doc) {
  const text = [d.hook, d.body, d.cta].filter(Boolean).join('\n'); const check = C.check(text, { spamRules: true });
  const problems = [...check.findings.map(f => f.code)];
  if (!d.id || !/^[a-z]{1,3}-\d{1,2}$/.test(d.id)) problems.push('draft_id_invalid');
  if (!(d.platform in LIMITS)) problems.push('platform_unknown');
  if (!TYPES.includes(d.type)) problems.push('type_unknown');
  if (!d.hook || !d.body || !d.audience) problems.push('field_missing');
  if (!(d.disclosure in DISCLOSURE)) problems.push('disclosure_unknown');
  if (PII.test(text)) problems.push('personal_data_or_link');
  if (d.cta && d.disclosure === 'none') problems.push('cta_without_disclosure');
  if (LIMITS[d.platform] && text.length + (d.cta ? doc.linkPlaceholder.length + 1 : 0) > LIMITS[d.platform]) problems.push('too_long');
  return { id: d.id, platform: d.platform, format: d.format || 'post', type: d.type, targetAudience: d.audience, hook: d.hook, body: d.body, cta: d.cta || '',
    linkPlaceholder: d.cta ? doc.linkPlaceholder : null, disclosureRequirement: DISCLOSURE[d.disclosure] || null, claimSafety: { safe: problems.length === 0, findings: [...new Set(problems)] },
    status: 'manual_review_required', productId: doc.productId, productVersion: doc.version, language: 'en', autoPublish: false, reviewNote: REVIEW_NOTE };
}

// Tum taslaklari yukler ve dogrular. Sayim eksikse veya tek bir taslak guvensizse ok=false (fail-closed).
function load(productId, version, opts) {
  const src = P.loadSource(productId, version, opts); const doc = src.distribution;
  if (!doc || !Array.isArray(doc.drafts) || doc.productId !== productId || doc.version !== version || doc.language !== 'en') return { ok: false, problems: ['DISTRIBUTION_SOURCE_INVALID'], drafts: [], counts: {} };
  return validate(doc);
}
function validate(doc) {
  const drafts = doc.drafts.map(d => normalize(d, doc)); const problems = [];
  const counts = {}; for (const d of drafts) counts[d.platform] = (counts[d.platform] || 0) + 1;
  for (const [p, n] of Object.entries(PLATFORMS)) if ((counts[p] || 0) < n) problems.push(`DISTRIBUTION_COUNT:${p}`);
  const ig = drafts.filter(d => d.platform === 'instagram_tiktok');
  if (ig.filter(d => d.format === 'caption').length < IG.caption) problems.push('DISTRIBUTION_COUNT:instagram_tiktok_caption');
  if (ig.filter(d => /brief$/.test(d.format)).length < IG.brief) problems.push('DISTRIBUTION_COUNT:instagram_tiktok_brief');
  const byType = {}; for (const d of drafts) byType[d.type] = (byType[d.type] || 0) + 1;
  for (const t of TYPES) if ((byType[t] || 0) < 3) problems.push('DISTRIBUTION_TYPE_COUNT:' + t);
  if (new Set(drafts.map(d => d.id)).size !== drafts.length) problems.push('DISTRIBUTION_DUPLICATE_ID');
  for (const d of drafts) if (!d.claimSafety.safe) problems.push(`DISTRIBUTION_UNSAFE:${d.id}:${d.claimSafety.findings[0]}`);
  if (/https?:\/\//.test(String(doc.linkPlaceholder || '')) || !/^\[LINK: /.test(String(doc.linkPlaceholder || ''))) problems.push('DISTRIBUTION_LINK_PLACEHOLDER_INVALID');
  return { ok: problems.length === 0, problems, drafts, counts, byType, total: drafts.length, productId: doc.productId, version: doc.version, draftsOnly: true, autoPublish: false };
}

module.exports = { PLATFORMS, TYPES, LIMITS, load, validate, normalize };
