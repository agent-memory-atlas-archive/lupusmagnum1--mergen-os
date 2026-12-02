// Mergen OS - Onay kuyrugu aciklayicisi (Faz 3). Bir onay istegini insan diliyle aciklar: ne yapar, neden onay ister,
// hangi dis etki, hangi veri disari cikar, geri alinabilir mi. YALNIZCA okur; hicbir seyi calistirmaz.
const { db } = require('../core/db');
const { redact } = require('../core/secret-scanner');

const EFFECTS = {
  read: 'Yalnizca okuma; dis etki yok.', internal: 'Mergen\'in kendi verisini degistirir (hafiza, plan, taslak).',
  write: 'Bu bilgisayarda dosya/ayar/surec degisikligi yapar.', external: 'Disariya veri gonderir veya bir hesabi degistirir (mesaj, paylasim, OAuth, bulut).', money: 'Para veya finansal emir icerir.',
};
const ROLLBACK = [
  [/^pcuse_apply_edit$/, 'Evet: dosyanin yedegi data/pcuse altinda; eski icerik geri yuklenebilir.'],
  [/^pcuse_delete_confirm/, 'Evet: dosya karantinaya tasinir (kalici silinmez).'],
  [/^(file_delete|quarantine_restore|retention_quarantine_files|integration_quarantine_credentials)$/, 'Evet: karantinadan geri alinabilir.'],
  [/^(send_gmail_message|gw_send_gmail_message|youtube_publish|youtube_reply|instagram_|slack_send|cx_composio_slack_send|cx_composio_gmail_(send|reply)|product_publish)/, 'Hayir: gonderilen mesaj/paylasim geri alinamayabilir.'],
  [/^(trade_|cx_composio_github_(merge|push))/, 'Kismen/Hayir: piyasa veya depo uzerinde kalici etki.'],
  [/^(integration_connect|youtube_connect)$/, 'Evet: baglanti Baglantilar sayfasindan kesilebilir; saglayici tarafinda izin ayrica kaldirilmali.'],
  [/^(context_purge_step2)$/, 'Hayir: kalici silme.'],
];
// Arac aciklamasi modele yazilir (ne zaman kullanilir, hangi araci once dene...): kullaniciya yalniz ilk cumle (gece denemesi 2026-11-05)
const firstSentence = d => { const s = String(d || '').trim(); const m = /^.{20,}?[.!?](?=\s|$)/s.exec(s); return (m ? m[0] : s).slice(0, 240); };

function makeDiffPreview(tool, args = {}, reason = '') {
  const t = String(tool || '');
  if (/file_delete|quarantine|trash/i.test(t)) {
    const file = args.path || args.file || args.target || 'Seçili dosya';
    return {
      before: `Dosya mevcut konumunda: ${file}`,
      after: `Geri Dönüşüm Kutusu / Karantinaya taşınacak (Geri alınabilir).`,
      label: 'Dosya Temizliği'
    };
  }
  if (/declutter|clean/i.test(t)) {
    return {
      before: `Dağınık masaüstü/indirilenler ve geçici dosyalar.`,
      after: `Kategorilere ayrılmış düzenli klasörler ve ferah disk alanı.`,
      label: 'Dijital Düzenleme'
    };
  }
  if (/write_file|edit|patch/i.test(t)) {
    const p = args.path || args.file || 'Dosya';
    return {
      before: `Eski içerik (data/pcuse veya yedek dizininde saklanıyor).`,
      after: `Yeni içerik uygulanacak: ${p}`,
      label: 'Dosya Güncellemesi'
    };
  }
  if (/send_gmail|slack_send|youtube_publish|social_/i.test(t)) {
    const target = args.to || args.channel || args.title || 'Alıcı / Platform';
    return {
      before: `Taslak olarak Mergen hafızasında bekliyor.`,
      after: `Hedefe iletilecek / canlıya yayınlanacak: ${target}`,
      label: 'Dış İletişim / Yayın'
    };
  }
  if (/trade_/i.test(t)) {
    return {
      before: `Mevcut portföy ve bakiye durumu korunuyor.`,
      after: `Yeni emir piyasaya iletilecek (Risk kalkanı devrede).`,
      label: 'Finansal Emir'
    };
  }
  return {
    before: `İşlem öncesi mevcut sistem durumu.`,
    after: reason || `"${tool}" aracı çalıştırılacak ve sonuç kaydedilecek.`,
    label: 'Sistem İşlemi'
  };
}

// Telefon karti icin sade dil (2026-11-01, Coucou ornegi): arac adi yerine cumle; komut/yol ancak dokununca acilir.
// Uzun komut telefondan onaylanamaz (phoneOk=false): kucuk ekranda tamami okunmadan onay verilmesin.
const PLAIN = [
  [/^(run_powershell|powershell|shell_run|run_command)/, 'Bilgisayarda komut çalıştırmak istiyor'],
  [/^(file_write|write_file|pcuse_apply_edit|file_move|file_copy)/, 'Bir dosyayı yazmak ya da değiştirmek istiyor'],
  [/(file_delete|trash|recycle)/, 'Bir dosyayı Geri Dönüşüm Kutusu\'na taşımak istiyor'],
  [/^winget_(install|upgrade)/, 'Bilgisayara program kurmak istiyor'], [/^winget_uninstall/, 'Bilgisayardan program kaldırmak istiyor'],
  [/(gmail|mail).*(send|reply)|send_gmail/, 'E-posta göndermek istiyor'], [/^youtube_publish|youtube_upload/, 'YouTube\'a video yayınlamak istiyor'],
  [/(instagram|linkedin|twitter|x_post|tiktok|facebook|reddit|pinterest|social_post|_post$)/, 'Sosyal medyada paylaşmak istiyor'],
  [/(slack|discord|telegram).*(send|post)/, 'Mesaj göndermek istiyor'], [/(calendar|gcal).*(create|update|insert)/, 'Takvime etkinlik yazmak istiyor'],
  [/^image_(generate|edit)/, 'Görsel üretmek istiyor'], [/^office_create/, 'Office belgesi oluşturmak istiyor'],
  [/^plan_run/, 'Çok adımlı bir planı çalıştırmak istiyor'], [/(render|studio|longform)/, 'Video hazırlamak istiyor'],
  [/^(ui_act|pc_click|pc_type|pcuse)/, 'Ekranda tıklamak ya da yazmak istiyor'], [/^trade_/, 'Para içeren bir işlem yapmak istiyor'],
  [/(integration_connect|_connect$)/, 'Bir hesap bağlamak istiyor'], [/^self_improve/, 'Kendi kodunu deneme alanında değiştirmek istiyor'],
];
const BY_RISK = { write: 'Bu bilgisayarda bir değişiklik yapmak istiyor', external: 'Dışarıya bir şey göndermek istiyor', money: 'Para içeren bir işlem yapmak istiyor', internal: 'Kendi kayıtlarını değiştirmek istiyor', read: 'Bir şeye bakmak istiyor' };
const PHONE_MAX = 280;
function plainCard(tool, args = {}, reason = '') {
  const t = String(tool || ''); const hit = PLAIN.find(([rx]) => rx.test(t));
  let risk = null; try { const d = require('../core/tools').byName[t]; risk = d ? (typeof d.risk === 'function' ? d.risk(args) : d.risk) : null; } catch (e) {}
  const title = hit ? hit[1] : (BY_RISK[risk] || 'Onayını gerektiren bir iş yapmak istiyor');
  const detail = redact(Object.entries(args || {}).filter(([k]) => k !== 'reason').map(([k, v]) => k + ': ' + (typeof v === 'string' ? v : JSON.stringify(v))).join('\n'));
  const cmd = String(args.command || args.script || args.code || args.cmd || '');
  const phoneOk = cmd.length <= PHONE_MAX && cmd.split('\n').length <= 4;
  return { title, why: redact(String(reason || '')).replace(/\[[^\]]*\]/g, '').trim().slice(0, 240), detail: detail.slice(0, 4000), risk,
    phoneOk, phoneNote: phoneOk ? '' : 'Bu komut telefonda tamamı okunamayacak kadar uzun; Mergen\'in çalıştığı bilgisayardan onaylayın.' };
}

function explain(id) {
  const a = db.prepare('SELECT id, tool, args, reason, channel, status, ts FROM approvals WHERE id=?').get(Number(id)); if (!a) throw new Error('Onay bulunamadi');
  const { byName } = require('../core/tools'); const t = byName[a.tool];
  const risk = t ? (typeof t.risk === 'function' ? t.risk({}) : t.risk) : null;
  let args = {}; try { args = JSON.parse(a.args || '{}'); } catch (e) {}
  const argsShown = Object.fromEntries(Object.entries(args).map(([k, v]) => [k, redact(typeof v === 'string' ? v : JSON.stringify(v)).slice(0, 300)]));
  const rb = ROLLBACK.find(([rx]) => rx.test(a.tool));
  return { id: a.id, tool: a.tool, status: a.status, requestedAt: a.ts, channel: a.channel, reason: redact(a.reason || ''),
    whatItDoes: t ? firstSentence(t.description) : 'Bilinmeyen arac (kayitli degil) — onaylansa bile calismaz.', risk, effect: EFFECTS[risk] || 'Bilinmiyor (fail-closed).',
    whyApproval: risk && require('../core/risk').needsApproval(risk) ? `Risk sinifi "${risk}" her zaman kullanici onayi ister.` : 'Dis icerik sonrasi yukseltme veya HUD kaynakli onayli islem.',
    dataLeaving: risk === 'external' ? 'Asagidaki arguman degerleri ilgili servise gonderilir.' : 'Bu bilgisayar disina veri cikmaz.',
    args: argsShown, rollback: rb ? rb[1] : 'Belirsiz: dikkatle inceleyin.',
    diffPreview: makeDiffPreview(a.tool, args, a.reason) };
}
function pending() { return db.prepare("SELECT id FROM approvals WHERE status='pending' ORDER BY id DESC LIMIT 20").all().map(r => { try { return explain(r.id); } catch (e) { return { id: r.id, error: e.message }; } }); }
module.exports = { explain, pending, makeDiffPreview, plainCard };
