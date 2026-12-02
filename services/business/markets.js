// Mergen OS - Business modulu: pazar kartlari, fuar/ihale takvimi ve kaynakli arastirma notlari (B7 / P9)
// KURAL: Kaynaksiz arastirma notu ASLA kaydedilmez (SOURCES_REQUIRED). Web aramasi Atlas (research) uzmanina devredilir.
'use strict';

const { store: defaultStore } = require('./store');

const URL_RX = /^https?:\/\/[^\s]+$/i;

function validSources(sources) {
  if (!Array.isArray(sources)) return [];
  return sources.map(s => String(s || '').trim()).filter(s => URL_RX.test(s));
}

function getMarketBrief(companyId, country, { store = defaultStore } = {}) {
  const co = store.getCompany(companyId);
  if (!co) throw new Error('company not found');
  const cc = String(country || '').trim().toUpperCase();
  if (!cc) throw new Error('country is required');

  const market = store.getMarket(co.id, cc);
  const events = store.listEvents(co.id, { country: cc });
  const accounts = store.listAccounts(co.id, { country: cc });
  const deals = store.listDeals(co.id, { country: cc });

  return {
    company: co.slug,
    country: cc,
    market,
    events,
    accounts: accounts.map(a => ({ id: a.id, name: a.name, city: a.city, kind: a.kind, segment: a.segment, priority: a.priority, status: a.status })),
    openDeals: deals.filter(d => !['won', 'lost', 'disqualified', 'partner'].includes(d.stage)).length,
    delegateTo: {
      role: 'research',
      specialist: 'Atlas · Research',
      prompt: atlasResearchPrompt(co, cc),
    },
    note: market
      ? 'Kayitli pazar karti getirildi. Guncel mevzuat/ihale arastirmasi icin Atlas (research) uzmanina delegate_to ile devredin; kaynaksiz not kaydedilmez.'
      : 'Bu ulke icin kayitli pazar karti yok. Atlas (research) uzmanina devredip kaynakli not kaydedebilirsiniz.',
  };
}

function atlasResearchPrompt(company, country) {
  const cc = String(country || '').toUpperCase();
  return `Research B2B export market requirements in ${cc} for ${company ? company.name : 'our company'} (fire detection EN 54, nurse call, emergency lighting): local certifications/approvals, import regulations, key trade fairs, and major healthcare/MEP distributors. Provide a source URL for every fact; separate facts from guesses.`;
}

function saveSourcedNote(companyId, country, { note, sources, priority, status, requirements, channels, store = defaultStore } = {}) {
  const cc = String(country || '').trim().toUpperCase();
  if (!cc) throw new Error('country is required');
  const cleanNote = String(note || '').trim();
  if (!cleanNote) throw new Error('note is required');

  const urls = validSources(sources);
  if (!urls.length) {
    throw Object.assign(
      new Error('SOURCES_REQUIRED: Kaynaksiz (URL siz) pazar arastirma notu kaydedilemez.'),
      { code: 'SOURCES_REQUIRED' },
    );
  }

  const existing = store.getMarket(companyId, cc);
  const stamped = `${cleanNote}\nSources: ${urls.join(', ')}`;
  const combined = existing && existing.notes ? `${existing.notes}\n\n${stamped}` : stamped;

  return store.upsertMarket(companyId, {
    country: cc,
    priority: priority ?? existing?.priority ?? 2,
    status: status ?? existing?.status ?? 'research',
    requirements: requirements ?? existing?.requirements ?? [],
    channels: channels ?? existing?.channels ?? [],
    notes: combined,
    source: 'research:sourced',
  });
}

function preFairMeetingList(companyId, eventId, { store = defaultStore } = {}) {
  const events = store.listEvents(companyId);
  const ev = events.find(e => e.id === Number(eventId));
  if (!ev) throw new Error('event not found: #' + eventId);
  const accounts = ev.country ? store.listAccounts(companyId, { country: ev.country }) : [];
  const contacts = ev.country ? store.listContacts(companyId, { country: ev.country }) : [];
  return {
    event: ev,
    accounts,
    contacts: contacts.map(c => ({ id: c.id, account_id: c.account_id, name: c.name, company: c.company, title: c.title, role: c.role, connection_state: c.connection_state })),
  };
}

module.exports = {
  validSources,
  getMarketBrief,
  atlasResearchPrompt,
  saveSourcedNote,
  preFairMeetingList,
};
