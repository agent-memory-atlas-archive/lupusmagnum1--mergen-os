// Mergen OS - Ortak modul durum sozlugu. Her modul HUD'de bu durumlardan biriyle gosterilir.
//  disabled           : kullanici kapatti veya varsayilan kapali
//  unconfigured       : API anahtari, OAuth veya hesap baglantisi yok
//  available          : arac/toolkit politika olarak yuklu, ama hesabin bagli oldugu DOGRULANMADI
//  degraded           : yapilandirilmis ama baglanti/hizmet/politika hatasi; arac acilmaz, ana uygulama calismaya devam eder
//  connected-readonly : hesap baglantisi dogrulandi, yalnizca okuma
//  draft-only         : okuma + yerel taslak; dis yazma yok
//  approval-required  : hesap bagli; dis yazma araclari her biri kullanici onayina gider
//  active             : hesap bagli ve onaysiz calisir (asla varsayilan degil; her zaman uyari metniyle gosterilir)
// Kural: connected-readonly / approval-required / active YALNIZCA gercek hesap dogrulamasiyla (opts.verified === true) gosterilir;
// dogrulama yoksa durum 'available'a dusurulur (fail-closed).
const STATES = ['disabled', 'unconfigured', 'available', 'degraded', 'connected-readonly', 'draft-only', 'approval-required', 'active'];
const LABELS = {
  disabled: 'Kapali', unconfigured: 'Yapilandirilmamis', available: 'Kullanilabilir — hesap baglantisi dogrulanmadi', degraded: 'Hatali (kisitli)',
  'connected-readonly': 'Bagli (salt-okunur)', 'draft-only': 'Yalnizca taslak', 'approval-required': 'Bagli — yazma onayli', active: 'AKTIF (onaysiz)',
};
const NEEDS_VERIFIED = new Set(['connected-readonly', 'approval-required', 'active']);

function status(id, label, state, { detail = '', nextStep = '', lastSync = null, lastError = null, warning = '', verified = false } = {}) {
  let s = STATES.includes(state) ? state : 'unconfigured'; // bilinmeyen durum fail-closed
  let d = detail;
  if (NEEDS_VERIFIED.has(s) && verified !== true) { s = 'available'; d = detail ? `${detail} (Hesap baglantisi dogrulanmadi.)` : 'Hesap baglantisi dogrulanmadi.'; }
  const w = s === 'active' ? (warning || 'Bu modul onay beklemeden dis etkili islem yapabilir.') : warning;
  return { id, label, state: s, stateLabel: LABELS[s], detail: d, nextStep, lastSync, lastError: lastError ? String(lastError).slice(0, 200) : null, warning: w, verified: verified === true };
}

// Baglanti durumunu tek kuralla hesaplar. 'active' bu katmandan hic donmez (onaysiz baglanti modu yok).
function connectionState({ enabled = true, configured = false, degraded = false, available = false, verified = false, level = 'approval' } = {}) {
  if (!enabled) return 'disabled';
  if (degraded) return 'degraded';
  if (!configured || !available) return 'unconfigured'; // arac yoksa hesap dogrulanmis olsa da kullanilabilir yetenek yok
  if (verified !== true) return 'available';
  return level === 'readonly' ? 'connected-readonly' : level === 'draft' ? 'draft-only' : 'approval-required';
}

module.exports = { STATES, LABELS, status, connectionState, NEEDS_VERIFIED };
