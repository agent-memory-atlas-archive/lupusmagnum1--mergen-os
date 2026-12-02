// Mergen OS - Uydurulmus eylem iddiasi denetimi (saf, LLM'siz).
// Gerekce (yeni dosya): 2026-10-31 T4 denemesinde model hic arac cagirmadan "Hex'i gorevlendirdim, #407 onay kuyrugunda" dedi;
// gecmisteki eski yaniti tekrarliyordu (#407 o turda yoktu, reddedilmisti). Nihai yanit, BU TURDA gercekten olusan onay numaralari
// ve devir cagrilariyla karsilastirilir; tutmuyorsa yanit durust bir cumleyle degistirilir. agent.js'i buyutmemek icin ayri dosya.

// Onay numarasi iddiasi: "#407" yakininda onay/kuyruk sozcugu (TR/EN)
const APPROVAL_WORD = /onay|kuyru|approval|queue|pending/i;
// Devir iddiasi: uzmana is verdim/devrettim
const DELEGATE_CLAIM = /(g[oö]revlendirdim|devrettim|y[oö]nlendirdim|\bI(?:'ve| have)? (?:delegated|assigned|handed)\b)/i;
// Onaya koydum iddiasi (numarasiz)
// 2026-11-11 canli deneme: "onay kuyruguna dustu / kuyrugunuza dustu / kuyruguna giden" kaliplari taninmiyordu.
const QUEUED_CLAIM = /(onay kuyru[gğ]u(?:na|nuza) (?:ekledim|ekledi|eklendi|al[iı]nd[iı]|d[uü][sş]t[uü]|g[oö]nderildi|g[oö]nderdim|gitti|giden|b[iı]rak[iı]ld[iı]|b[iı]rakt[iı]m)|onay kuyru[gğ]u(?:nda|nuzda) bekliyor|(?:added|sent|went|submitted)(?: it)? to (?:the|your) approval queue|(?:is|are) (?:waiting|pending) in (?:the|your) approval queue)/i;
// Uzman sonuc veremedi (gece denemesi 2026-11-05 §4-2: orkestrator bosluga uydurma yazdi); yanit bunu soylemiyorsa not eklenir
// 2026-11-10 canli deneme tur 2: "8 numarali notu sil" -> not silme araci yok, model hicbir arac calistirmadan "sildim" dedi, not duruyordu.
// Silme/iptal/kaldirma iddiasi; bu turda silebilen bir arac calismadiysa yanit durust cumleyle degistirilir.
const DELETE_CLAIM = /(\bsildim\b|\bsilindi\b|kald[iı]rd[iı]m|iptal ettim|\bI(?:'ve| have)? (?:deleted|removed|cancel+ed)\b|\b(?:has|have) been (?:deleted|removed)\b)/i;
const DELETING_TOOL = /(delete|remove|cancel|undo|rewind|trash|clear|forget|uninstall|_done$|file_move|file_write|ui_act|run_powershell|tool_call)/i;
// 2026-11-11 canli deneme tur 3: "yapilacaklara denetim raporunu oku ekle" -> model hicbir arac cagirmadan "eklendi" dedi, liste degismedi.
// Liste/not/hatirlatici ekleme iddiasi ve bu turda HICBIR arac calismadiysa yanit durust cumleyle degistirilir.
const ADD_CLAIM = /((?:yap[ıi]lacak|liste|not(?:lar)?|hat[ıi]rlat[ıi]c[ıi])[^.\n]{0,60}(?:eklendi|ekledim|kaydedildi|kaydettim|kuruldu|kurdum)|\b(?:added|saved)\b[^.\n]{0,60}\b(?:to-?do|list|tasks?|notes?)\b|\breminder (?:is |has been )?set\b)/i;
const NO_RESULT =/sonuc bilinmiyor, tahmin etme|yanit uretilemedi/i;
const ADMITS = /bilinmiyor|bilmiyorum|bilemiyorum|kontrol edemedi|do[gğ]rulayamad|yapamad|bulamad|al[iı]namad|sonu[cç] (?:al|gel)mad|emin de[gğ]il|could not|couldn'?t|unable|unknown|not sure|no result/i;

function idsIn(text) {
  const out = [];
  const s = String(text || '');
  const re = /#(\d{1,7})\b/g; let m;
  while ((m = re.exec(s))) {
    const around = s.slice(Math.max(0, m.index - 60), m.index + m[0].length + 60);
    if (APPROVAL_WORD.test(around)) out.push(Number(m[1]));
  }
  return out;
}

// reply: nihai metin; turn: { pendingIds: number[], toolNames: string[], toolText: string } (bu turdaki arac sonuclari)
// Doner: { ok: true } ya da { ok: false, reasons: [...], reply: duzeltilmis metin }
function check(reply, turn = {}) {
  const text = String(reply || '');
  if (!text) return { ok: true };
  const pending = new Set((turn.pendingIds || []).map(Number));
  for (const n of idsIn(turn.toolText || '')) pending.add(n);   // uzmanin actigi onaylar arac sonucunda yazar
  const names = new Set(turn.toolNames || []);
  const delegated = names.has('delegate_to') || names.has('delegate_parallel');
  const reasons = [];
  const bad = idsIn(text).filter(n => !pending.has(n));
  if (bad.length) reasons.push('onay_numarasi_bu_turda_yok:' + bad.join(','));
  if (!delegated && DELEGATE_CLAIM.test(text)) reasons.push('devir_yapilmadi');
  if (!pending.size && QUEUED_CLAIM.test(text)) reasons.push('onay_olusmadi');
  const refusedForget = /MEMORY_FORGET_NOT_ASKED/.test(turn.toolText || '');   // memory_forget reddedildiyse silme sayilmaz
  const deleted = !delegated && DELETE_CLAIM.test(text) && ![...names].some(n => DELETING_TOOL.test(String(n || '')) && !(refusedForget && n === 'memory_forget'));
  if (deleted && !reasons.length) {
    const tr = /[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|bu|not)\b/i.test(text) || /sildim|kald[iı]rd[iı]m|iptal/i.test(text);
    return { ok: false, reasons: ['silme_yapilmadi'], reply: tr
      ? 'Bu turda silme yapan bir araç çalışmadı; hiçbir şey silinmedi. Bunu yapacak bir aracım olmayabilir; isterseniz ne yapabileceğimi söyleyeyim.'
      : 'No deleting tool ran in this turn, so nothing was deleted. I may not have a tool for this; I can tell you what I can do instead.' };
  }
  if (!names.size && !reasons.length && ADD_CLAIM.test(text)) {
    const tr = /[çğıöşüÇĞİÖŞÜ]|ekle|kayde|kur/i.test(text);
    return { ok: false, reasons: ['ekleme_yapilmadi'], reply: tr
      ? 'Bu turda ekleme yapan bir araç çalışmadı; hiçbir şey eklenmedi. Lütfen isteği yeniden söyleyin (örnek: "yapılacaklara ekle: …").'
      : 'No tool ran in this turn, so nothing was added. Please say it again (for example: "add to my to-do list: …").' };
  }
  if (!reasons.length) {
    if (NO_RESULT.test(turn.toolText || '') && !ADMITS.test(text)) {
      const tr = /[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|bu)\b/i.test(text);
      return { ok: false, reasons: ['uzman_sonucu_yok'], reply: text + (tr ? '\n\n⚠️ Uzman bu işte sonuç veremedi; yukarıdaki bilgiler doğrulanmadı, tahmin olabilir.' : '\n\n⚠️ The specialist could not produce a result; the information above is unverified and may be a guess.') };
    }
    // 2026-11-11 canli deneme: bu turda TEK onay olustu (#494 PowerShell) ama yanit iki ayri isin kuyruga dustugunu soyledi
    // (Word belgesi icin onay yoktu). Yanit kuyruk iddia ediyor ve gercek numaralarin hicbirini anmiyorsa, gercek liste eklenir.
    if (pending.size && QUEUED_CLAIM.test(text) && !idsIn(text).some(n => pending.has(n))) {
      const tr = /[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|bu|onay)\b/i.test(text);
      const label = typeof turn.labelOf === 'function' ? turn.labelOf : () => '';
      const list = [...pending].sort((a, b) => a - b).map(n => { let l = ''; try { l = String(label(n) || '').replace(/[^\w .-]/g, '').slice(0, 40); } catch (e) { l = ''; } return '#' + n + (l ? ' (' + l + ')' : ''); }).join(', ');
      return { ok: false, reasons: ['onay_listesi_eklendi'], reply: text + (tr ? `\n\nBu turda onay kuyruğuna eklenen: ${list}. Bunun dışında kuyruğa bir şey eklenmedi.` : `\n\nAdded to the approval queue in this turn: ${list}. Nothing else was queued.`) };
    }
    return { ok: true };
  }
  const tr = /[çğıöşüÇĞİÖŞÜ]|\b(ve|bir|bu|onay)\b/i.test(text);
  // 2026-11-11 canli deneme: arac kalici izinle CALISTI (belge olustu) ama model "onay kuyruguna gonderildi" dedi; yaniti
  // "bu turda islem baslatmadim" ile degistirmek de yanlis olurdu. Tek sorun asilsiz kuyruk iddiasiysa ve bu turda arac
  // calistiysa yanit korunur, sonuna gercek durum eklenir.
  const ran = [...names].filter(n => n && !/^(delegate_to|delegate_parallel|tool_inspect)$/.test(n) && !/^katalog_disi:/.test(n)).slice(0, 5);
  if (reasons.length === 1 && reasons[0] === 'onay_olusmadi' && ran.length) {
    const failed = /(^|\n)HATA:/.test(turn.toolText || '');
    const note = tr
      ? `\n\nDüzeltme: bu turda onay kuyruğuna bir şey eklenmedi; iş onay beklemiyor. Çalışan araç: ${ran.join(', ')}${failed ? ' (en az bir çağrı hata verdi)' : ''}.`
      : `\n\nCorrection: nothing was added to the approval queue in this turn; nothing is waiting for approval. Tools that ran: ${ran.join(', ')}${failed ? ' (at least one call failed)' : ''}.`;
    return { ok: false, reasons: ['onay_olusmadi_arac_calisti'], reply: text + note };
  }
  const fixed = tr
    ? 'Bu turda bir işlem başlatmadım ve onay kuyruğuna yeni bir şey eklemedim; önceki bir yanıtı tekrarlamış olabilirim. İsterseniz isteği şimdi yeniden deneyeyim.'
    : 'I did not start any action or add anything to the approval queue in this turn; I may have repeated an earlier reply. I can try the request again now if you like.';
  return { ok: false, reasons, reply: fixed };
}

module.exports = { check, idsIn };
