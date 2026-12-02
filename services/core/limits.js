// Mergen OS - Merkezi kesme ve butce sinirlari (borc haritasi 8).
// Amac: model baglamini, denetim kayitlarini ve sohbet ozetlerini koruyan kesme (slice) sayilarini tek kaynakta toplamak.
'use strict';

const LIMITS = Object.freeze({
  PROMPT_MAX: 10000,         // sistem talimati ust siniri (self-test hedefi; kullanici karari 2026-11-01: 9500 -> 10000, telefon arayuzu bilgisi icin)
  MEMORY_LIMIT: 10,          // sistem talimatina giren en fazla hafiza satiri
  MEMORY_MAX_CHARS: 520,     // sistem talimatindaki hafiza blogu karakter butcesi
  RULE_MAX_CHARS: 140,       // anayasa satir basina sistem talimati kesmesi
  SKILL_PURPOSE_MAX: 48,     // canli skill amac ozeti kesmesi
  TOOL_RESULT_MAX: 6000,     // modele donen tek arac ciktisi tavan karakteri
  COMPACT_INLINE: 2000,      // result-store kisaltmasiz gecis siniri
  COMPACT_HEAD: 1200,        // result-store kisaltilmis baslik boyutu
  COMPACT_WINDOW: 1800,      // result_search okuma penceresi
  AUDIT_DETAIL_MAX: 1000,    // denetim (audit) kaydi ayrinti kesmesi
  CHAT_PREVIEW_MAX: 1500,    // onay/arka plan sonucu sohbet mesaji kesmesi
  APPROVAL_RESULT_MAX: 8000, // approvals tablosu sonuc kesmesi
});

module.exports = LIMITS;
