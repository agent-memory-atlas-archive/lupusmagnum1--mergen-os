// Kredi/bakiye bitti (HTTP 402) bildirimi (kullanici karari 2026-11-01): hangi modelin kredisinin bittigi acikca soylenir ve
// kredi ekleme sayfasi onerilir. Adres yalniz saglayicinin bilinen faturalandirma sayfasidir; hata metnindeki adres yalniz
// saglayicinin kendi alan adindaysa kullanilir (dis icerikten gelen baska adres onerilmez). Deger/anahtar tasimaz.
const BILLING = Object.freeze({
  gemini: 'https://aistudio.google.com/',
  vertex: 'https://console.cloud.google.com/billing',
  openai: 'https://platform.openai.com/settings/organization/billing',
  anthropic: 'https://console.anthropic.com/settings/billing',
  openrouter: 'https://openrouter.ai/settings/credits',
  deepseek: 'https://platform.deepseek.com/top_up',
});
const OWN_HOSTS = Object.freeze({ gemini: /^https:\/\/(ai\.studio|aistudio\.google\.com)\/[\w\/.-]*$/ });

function billingKey(pol) {
  const p = pol && pol.provider;
  if (p !== 'openai_compat') return p;
  const base = String(process.env.OPENAI_COMPAT_BASE_URL || '') + ' ' + String((pol && pol.model) || '');
  return /deepseek/i.test(base) ? 'deepseek' : /openrouter/i.test(base) ? 'openrouter' : null;
}

function billingUrl(pol, errMessage) {
  const k = billingKey(pol);
  const m = String(errMessage || '').match(/https:\/\/[^\s"'<>]+/);
  if (m && OWN_HOSTS[k] && OWN_HOSTS[k].test(m[0].replace(/[.,]+$/, ''))) return m[0].replace(/[.,]+$/, '');
  return BILLING[k] || null;
}

// Kullaniciya giden cumle (yanitin sonuna eklenir ya da hata olarak doner)
function text({ model, url, usedInstead = null } = {}) {
  const link = url ? ` Kredi eklemek için: [faturalandırma sayfası](${url})` : ' Sağlayıcının faturalandırma sayfasından kredi ekleyebilirsiniz.';
  return usedInstead
    ? `⚠️ ${model} modelinin kredisi bitti; bu yanıt bir alt kademedeki ${usedInstead} ile verildi.${link}`
    : `⚠️ ${model} modelinin kredisi bitti ve yerine geçebilecek alt kademe model yanıt veremedi.${link} Ya da Dil modelleri sayfasından bu kademe için başka bir model seçin.`;
}

module.exports = { BILLING, billingKey, billingUrl, text };
