// Mergen OS - Arac risk siniflari icin tek kaynak (borc haritasi 2, 2026-10-18).
// Ayni "hangi risk onay ister" kumesi 5 dosyada, "serbest" listesi 9 yerde elle yaziliydi.
// read: serbest okuma · internal: Mergen ici/yerel taslak · write: dosya/sistem yazma · external: disari giden (gonderme, yayin, hesap) · money: odeme/trade
const RISKS = Object.freeze(['read', 'internal', 'write', 'external', 'money']);
const APPROVAL_RISKS = new Set(['write', 'external', 'money']);
const FREE_RISKS = Object.freeze(['read', 'internal']);
const needsApproval = risk => APPROVAL_RISKS.has(risk);
const isFree = risk => FREE_RISKS.includes(risk);
module.exports = { RISKS, APPROVAL_RISKS, FREE_RISKS, needsApproval, isFree };
