// Mergen OS - Proaktif oneri kartlari (suggestions/1). Mergen bostayken "siradaki yararli is ne?" sorusuna SALT-OKUNUR yanit.
// - LLM KULLANMAZ, dis servise CIKMAZ: yalniz yerel veriden (onay kuyrugu, bekleyen fikirler, icerik durumu, taslaklar, workflow
//   sagligi, maliyet, yedek, Mergen Code onerileri) kural tabanli kart uretir. Veri okunamazsa o kural sessizce atlanir.
// - Kartlar HICBIR SEY CALISTIRMAZ: eylem ya bir sayfaya baglantidir ("open") ya da kullanicinin kendisinin gonderecegi bir
//   istek metnidir ("ask"). Onay vermez, onay istegi olusturmaz, arac cagirmaz.
// - "Simdi degil": kart bir sure gizlenir (varsayilan 1 gun). Kayit ops_state icinde; yeni tablo yok.
'use strict';

const VERSION = 'suggestions/1';
const KEY = 'suggestionsSnoozed';
const LIMITS = Object.freeze({ max: 6, staleHours: 24, contentGapDays: 3, draftGapDays: 4, backupDays: 7, snoozeDaysDefault: 1, snoozeDaysMax: 30, backlogMinScore: 0, blockedWorkMinutes: 10 });
const KINDS = Object.freeze(['kill_switch', 'approvals_stale', 'approvals_pending', 'blocked_work', 'connection_health', 'memory_cleanup', 'code_change_pending', 'workflow_failing', 'cost_warning', 'backlog_resubmit', 'content_review', 'content_gap', 'drafts_gap', 'backup_old',
  'promise_mine', 'promise_theirs', 'meeting_bag', 'creator_overnight', 'routine_habit', 'paths_learned', 'value_receipt', 'money_leak', 'return_window', 'warranty_end', 'unanswered_mail', 'focus_day', 'peak_hours', 'downloads_tidy', 'park_desk', 'invoice_pack', 'workflow_suggest',
  'viewer_questions', 'title_swap', 'retention_drop', 'post_time', 'channel_audit', 'live_trial', 'read_later', 'deadline_found',
  'biz_followup', 'biz_stale_deal', 'biz_unverified_price', 'interrupted_work']);   // 2026-11-21: Business + J1 yarida kalan is kartlari
const DAY = 24 * 3600e3;
const ts = s => { const t = Date.parse(String(s || '').replace(' ', 'T')); return Number.isFinite(t) ? t : null; };

// ---- Veri okuyucular (hepsi salt-okunur). Testte io enjekte edilir.
function dbIo(services = {}) {
  const { db } = require('../core/db'); db.exec('CREATE TABLE IF NOT EXISTS ops_state (k TEXT PRIMARY KEY, v TEXT)');
  const all = (sql, ...a) => db.prepare(sql).all(...a), one = (sql, ...a) => db.prepare(sql).get(...a);
  return {
    killed: () => require('../core/guard').killed(),
    approvals: () => all("SELECT id, tool, ts FROM approvals WHERE status='pending' ORDER BY id"),
    backlog: () => require('../video/render-backlog').list({ limit: 100 }),
    contentCounts: () => all('SELECT status, COUNT(*) n FROM content GROUP BY status'),
    lastContentAt: () => (one('SELECT MAX(ts) t FROM content') || {}).t || null,
    lastDraftAt: () => (one('SELECT MAX(created) t FROM social_drafts') || {}).t || null,
    failingWorkflows: () => require('./workflow-health').report().rows.filter(r => r.enabled && r.status !== 'healthy').map(r => r.name),
    cost: () => require('./cost-guard').status(),
    lastBackupAt: () => { const s = services.ops && services.ops.status ? services.ops.status().lastBackup : null; return s || null; },
    codeChanges: () => require('../devbridge/mergen-code').status().pending,
    proactive: () => require('./proactive').cards(),
    advice: () => require('./workflow-advisor').report().proposals,   // 2026-10-24: tekrar + hedef -> hazir workflow onerisi (salt-okunur)   // 2026-10-23: soz defteri, toplanti cantasi, rutin avcisi, uyurken bolum, basari hafizasi, deger makbuzu
    growth: () => require('../video/growth-signals').readers(),
    liveTrial: () => require('./live-trial').cardData(),
    readLater: () => require('./read-later').cardData(),
    jobs: () => (services.jobs && typeof services.jobs.status === 'function' ? services.jobs.status() : require('../core/jobs').status()),
    connectionHealth: () => {
      try {
        return require('./health-scan').checkConnections(services, { now: new Date() });
      } catch (e) {
        return null;
      }
    },
    memoryReport: () => {
      try {
        const mind = services.mind || (services.agent && services.agent.services && services.agent.services.mind);
        if (!mind) return null;
        return require('../core/contextual-mind/memory-maintenance').weeklyReport(mind);
      } catch (e) {
        return null;
      }
    },
    antiRules: () => {
      try {
        const mind = services.mind || (services.agent && services.agent.services && services.agent.services.mind);
        if (!mind) return [];
        return require('./receipt').getAntiRules(mind);
      } catch (e) {
        return [];
      }
    },
    business: () => {
      try {
        return require('../business/followups').suggestionItems();
      } catch (e) {
        return [];
      }
    },
    interruptedWork: () => {
      try {
        return require('../core/interrupted-work').list();
      } catch (e) {
        return [];
      }
    },
    snoozed: () => { const r = one('SELECT v FROM ops_state WHERE k=?', KEY); try { return r ? JSON.parse(r.v) : {}; } catch (e) { return {}; } },
    putSnoozed: v => db.prepare('INSERT INTO ops_state(k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v').run(KEY, JSON.stringify(v)),
  };
}
let injected = null; function useIo(io) { injected = io; }
const safeRead = (fn, fallback) => { try { const v = fn(); return v === undefined ? fallback : v; } catch (e) { return fallback; } };

const open = (href, label) => ({ type: 'open', href, label });
const ask = prompt => ({ type: 'ask', prompt, label: 'İsteği kopyala' });
const card = (kind, key, priority, title, detail, action) => ({ id: kind + (key ? ':' + key : ''), kind, priority, title, detail, action });

// ---- Kurallar (saf): okunmus veriden kart listesi
function rules(d, now) {
  const out = [], t = now.getTime();
  if (d.killed === true) out.push(card('kill_switch', '', 1, 'Kill switch açık', 'Bütün otomasyon ve araçlar durmuş durumda. Bilinçli açtıysanız sorun yok; işiniz bittiyse ana ekrandaki kırmızı düğmeden kapatabilirsiniz.', open('/', 'Ana ekran')));
  const ap = Array.isArray(d.approvals) ? d.approvals : [];
  const stale = ap.filter(a => { const x = ts(a.ts); return x !== null && t - x > LIMITS.staleHours * 3600e3; });
  if (stale.length) out.push(card('approvals_stale', '', 1, `${stale.length} onay isteği bir günden uzun süredir bekliyor`, `Bekleyen istekler (${[...new Set(stale.map(a => a.tool))].slice(0, 4).join(', ')}) ilgili işleri durdurur. Onaylayın veya reddedin; reddetmek de kuyruğu açar.`, open('/approvals', 'Onaylar')));
  else if (ap.length) out.push(card('approvals_pending', '', 2, `${ap.length} onay isteği bekliyor`, `Kararınızı bekleyen işlemler var: ${[...new Set(ap.map(a => a.tool))].slice(0, 4).join(', ')}. İlgili işler bu onay verilene kadar duruyor; Onaylar'ı açarak karar verebilirsiniz.`, open('/approvals', 'Onaylar')));
  // Tıkanan iş kartları (blocked_work): (a) şeritte blocked / sırada uzun süre kalan iş, (b) maliyet blocked iken bekleyen iş, (c) bağlantı eksikliğinden başarısız son iş
  const jStatus = d.jobs && typeof d.jobs === 'object' ? d.jobs : null;
  if (jStatus) {
    const costBlocked = Array.isArray(d.cost) && d.cost.some(c => c && c.state === 'blocked');
    const queued = Array.isArray(jStatus.queued) ? jStatus.queued : [];
    const running = Array.isArray(jStatus.running) ? jStatus.running : [];
    const recent = Array.isArray(jStatus.recent) ? jStatus.recent : [];
    if (costBlocked && queued.length > 0) {
      for (const j of queued) {
        out.push(card('blocked_work', String(j.id), 1,
          `İş bütçe nedeniyle durdu: ${j.tool || 'Arka plan işi'}`,
          `"${j.label || j.tool}" işi (#${j.id}) dil modeli bütçesi dolduğu için bekliyor. Operatör sayfasından bütçeyi artırabilir veya değiştirebilirsiniz.`,
          open('/operator', 'Operatör')
        ));
      }
    } else {
      for (const j of queued) {
        const waitSec = j.queuedSec != null ? j.queuedSec : (j.created ? Math.round((t - ts(j.created)) / 1000) : (j.elapsedSec || 0));
        const isBlocked = j.state === 'blocked';
        const isLongQueued = waitSec >= LIMITS.blockedWorkMinutes * 60;
        if (isBlocked || isLongQueued) {
          const waitMin = Math.max(LIMITS.blockedWorkMinutes, Math.floor(waitSec / 60));
          out.push(card('blocked_work', String(j.id), 2,
            `İş uzun süredir sırada bekliyor: ${j.tool || 'Arka plan işi'}`,
            `"${j.label || j.tool}" işi (#${j.id}) ${waitMin} dakikadır sırada bekliyor. Durumu incelemek veya işi yönetmek için Operatör sayfasını açabilirsiniz.`,
            open('/operator', 'Operatör')
          ));
        }
      }
    }
    for (const j of running) {
      if (j.state === 'blocked') {
        out.push(card('blocked_work', String(j.id), 1,
          `İş durdu: ${j.tool || 'Arka plan işi'}`,
          `"${j.label || j.tool}" işi (#${j.id}) tıkanmış durumda. Durumu incelemek ve müdahale etmek için Operatör sayfasını açabilirsiniz.`,
          open('/operator', 'Operatör')
        ));
      }
    }
    for (const j of recent) {
      if (j.status === 'failed') {
        const errStr = String(j.error || j.reason || j.statusText || '');
        const isConnErr = /connection|connect|network|auth|token|unconfigured|baglanti|401|403|econnrefused/i.test(errStr);
        if (isConnErr) {
          out.push(card('blocked_work', String(j.id), 2,
            `İş bağlantı sorunu nedeniyle başarısız oldu: ${j.tool || 'Arka plan işi'}`,
            `"${j.label || j.tool}" işi (#${j.id}) gereken servis bağlantısı sağlanamadığı için tamamlanamadı. Bağlantı durumunu kontrol etmek için Bağlantılar sayfasını açabilirsiniz.`,
            open('/integrations', 'Bağlantılar')
          ));
        }
      }
    }
  }
  const ch = d.connectionHealth;
  if (ch && Array.isArray(ch.warnings) && ch.warnings.length) {
    for (const w of ch.warnings) {
      if (w.type === 'error' || w.type === 'connector_error' || w.type === 'composio_degraded') {
        const name = w.service;
        const daysStr = w.days > 0 ? `${w.days} gündür ` : '';
        out.push(card('connection_health', name, 2,
          `${name} bağlantısı hata veriyor`,
          `${name} bağlantısı ${daysStr}hata veriyor (${w.detail || 'bağlantı başarısız'}). Bağlantılar sayfasından oturumu veya ayarları denetleyebilirsiniz.`,
          open('/integrations', 'Bağlantılar')
        ));
      } else if (w.type === 'token_expired' || w.type === 'token_expiring') {
        const key = w.service + (w.account ? ':' + w.account : '');
        const isExp = w.type === 'token_expired';
        out.push(card('connection_health', key, isExp ? 1 : 2,
          isExp ? `${w.account || w.service} oturum süresi dolmuş` : `${w.account || w.service} oturum süresi dolmak üzere`,
          isExp
            ? `${w.account || w.service} yetkilendirme belirtecinin süresi dolmuş durumda. Bağlantılar'ı açarak hesabı yeniden bağlayabilirsiniz.`
            : `${w.account || w.service} yetkilendirme belirtecinin süresi ${w.daysLeft} gün içinde dolacak. Bağlantılar'ı açarak oturumu yenileyebilirsiniz.`,
          open('/integrations', 'Bağlantılar')
        ));
      } else if (w.type === 'auth_hold') {
        out.push(card('connection_health', 'google_workspace:auth_hold', 1,
          'Google Workspace yetkilendirme hatası',
          'Google Workspace bağlantısı yetki hatası nedeniyle askıya alındı. Bağlantılar\'ı açarak hesabı yeniden yetkilendirebilirsiniz.',
          open('/integrations', 'Bağlantılar')
        ));
      } else if (w.type === 'rate_limit_frequent') {
        out.push(card('connection_health', 'rate_limit', 2,
          'Hız sınırı (429) uyarıları artıyor',
          `Son 24 saatte ${w.count} kez hız veya kota sınırı (429) aşıldı. Bağlantılar sayfasından kota ve anahtar durumlarını inceleyebilirsiniz.`,
          open('/integrations', 'Bağlantılar')
        ));
      }
    }
  }
  const mr = d.memoryReport;
  if (mr && ((mr.conflicts && mr.conflicts.length > 0) || (mr.staleCandidates && mr.staleCandidates.length > 0))) {
    const cCount = (mr.conflicts || []).length;
    const sCount = (mr.staleCandidates || []).length;
    let title = '';
    if (cCount && sCount) title = `${cCount} kural çiftiniz çelişiyor görünüyor, ${sCount} kural 3+ aydır kullanılmıyor`;
    else if (cCount) title = `${cCount} kural çiftiniz çelişiyor görünüyor`;
    else title = `${sCount} kural 3+ aydır kullanılmıyor`;

    out.push(card('memory_cleanup', '', 2,
      title,
      `${title}. Çelişen kurallar model kararlarını etkileyebilir; eski kuralları temizlemek hafızayı sadeleştirir. Kuralları incelemek için Hafıza sayfasını açabilirsiniz.`,
      open('/mind', 'Hafıza')
    ));
  }
  const code = Array.isArray(d.codeChanges) ? d.codeChanges : [];
  if (code.length) out.push(card('code_change_pending', code[code.length - 1].id, 2, 'Mergen Code\'un önerdiği değişiklik uygulanmayı bekliyor', `"${code[code.length - 1].project}" projesinde ${code[code.length - 1].files} dosyalık bir öneri var. Diff'i Developer görünümünde inceleyip Onaylar'dan karar verebilirsiniz.`, open('/approvals', 'Onaylar')));
  const wf = Array.isArray(d.failingWorkflows) ? d.failingWorkflows : [];
  if (wf.length) out.push(card('workflow_failing', '', 1, `${wf.length} otomatik iş akışı sağlıksız`, 'Etkilenenler: ' + wf.slice(0, 3).join(', ') + '. Operatör sayfasında nedenini görebilirsiniz.', open('/operator', 'Operatör')));
  const cost = Array.isArray(d.cost) ? d.cost.filter(c => c && (c.state === 'warning' || c.state === 'blocked')) : [];
  if (cost.length) out.push(card('cost_warning', '', cost.some(c => c.state === 'blocked') ? 1 : 2, cost.some(c => c.state === 'blocked') ? 'Dil modeli bütçesi doldu' : 'Dil modeli bütçesi uyarı seviyesinde', 'Kapsam: ' + cost.map(c => c.scope).join(', ') + '. Bütçeyi Operatör sayfasından değiştirebilir veya daha ucuz bir model seçebilirsiniz.', open('/operator', 'Operatör')));
  const bl = d.backlog && Array.isArray(d.backlog.items) ? d.backlog.items.filter(i => i.canResubmit && i.retryable && (i.score || 0) >= LIMITS.backlogMinScore) : [];
  if (bl.length) { const top = bl[0]; out.push(card('backlog_resubmit', String(top.id), 2, `${bl.length} içerik fikri yeniden onaya sunulabilir`, `En yüksek puanlı: "${top.title}"${top.channel ? ' (' + top.channel + ')' : ''}. Ertelenen fikirler kendiliğinden üretilmez; Bekleyen Fikirler sayfasından yeniden onaya sunabilirsiniz.`, open('/backlog', 'Bekleyen Fikirler'))); }
  const counts = {}; for (const r of Array.isArray(d.contentCounts) ? d.contentCounts : []) counts[r.status] = r.n;
  if (counts.ready > 0) out.push(card('content_review', String(counts.ready), 2, `${counts.ready} video incelemenizi bekliyor`, 'Hazır videolar yayınlanmadan önce sizin izleyip karar vermenizi bekler. Mergen kendiliğinden yayınlamaz.', open('/studio', 'Video Studio')));
  const lastC = ts(d.lastContentAt);
  if (d.lastContentAt !== undefined && Array.isArray(d.contentCounts) && (lastC === null || t - lastC > LIMITS.contentGapDays * DAY) && !bl.length && !(counts.ready > 0))
    out.push(card('content_gap', '', 3, lastC === null ? 'Henüz hiç içerik fikri yok' : `${Math.floor((t - lastC) / DAY)} gündür yeni içerik fikri yok`, 'Dört kanal için fikir üretmek ücretsiz bir adımdır; render ve yayın yine onayınıza gelir.', ask('Mergen AI, Mergen Markets, Mergen OS ve Mergen Explains için bu haftanın birer video fikrini öner; hiçbirini üretme, yalnız listele.')));
  const lastD = ts(d.lastDraftAt);
  if (d.lastDraftAt !== undefined && (lastD === null || t - lastD > LIMITS.draftGapDays * DAY))
    out.push(card('drafts_gap', '', 3, lastD === null ? 'Henüz sosyal medya taslağı yok' : `${Math.floor((t - lastD) / DAY)} gündür yeni sosyal medya taslağı yok`, 'Taslaklar yalnız yerelde durur; hiçbir şey paylaşılmaz.', ask('Mergen AI için bu haftaya üç gönderi taslağı hazırla (bir karusel, iki görsel). Paylaşma, yalnız taslak olarak kaydet.')));
  const lastB = ts(d.lastBackupAt);
  if (d.lastBackupAt !== undefined && (lastB === null || t - lastB > LIMITS.backupDays * DAY))
    out.push(card('backup_old', '', 3, lastB === null ? 'Kayıtlı bir yedek görünmüyor' : `Son yedek ${Math.floor((t - lastB) / DAY)} gün önce alınmış`, 'Yedekleme kendiliğinden çalışır; bu kadar eskiyse Mergen uzun süredir kapalı kalmış veya yedek adımı hata vermiş olabilir.', open('/operator', 'Operatör')));
  const adv = Array.isArray(d.advice) ? d.advice : [];
  if (adv.length) out.push(card('workflow_suggest', adv[0].name, 3, adv.length === 1 ? `Hazır bir workflow işinize yarayabilir: ${adv[0].title}` : `${adv.length} hazır workflow işinize yarayabilir`, adv.slice(0, 2).map(a => a.title + ': ' + a.why[0]).join(' · ') + '. Kurmak Mağaza\'dan tek tık ve yine onayınızla.', open('/store', 'Mağaza')));
  // Video buyume sinyalleri (kanalin kendi verisi; yorum metni dis icerik: kisaltilmis ornek, talimat degil). Mergen hicbirini kendisi uygulamaz.
  const g = d.growth || {};
  const vq = Array.isArray(g.viewerQuestions) ? g.viewerQuestions : [];
  if (vq.length) out.push(card('viewer_questions', vq[0].keywords.join('-'), 3, `İzleyiciler aynı şeyi ${vq[0].count} kez sordu`, `Örnek soru (izleyici yorumu): «${vq[0].sample}». Bu soruyu yanıtlayan bir video iyi bir sonraki konu olabilir.`, ask(`İzleyicilerin sık sorduğu konu (anahtar kelimeler: ${vq[0].keywords.join(', ')}). Bu soruyu yanıtlayan bir kısa video fikri öner; üretme, yalnız fikir ver.`)));
  const sw = Array.isArray(g.titleSwaps) ? g.titleSwaps : [];
  if (sw.length) out.push(card('title_swap', sw[0].yt_id, 3, `Bir video beklenenin altında izleniyor (${sw[0].views} izlenme)`, `"${sw[0].current}" kanal ortalamasının yarısının altında (${Math.round(sw[0].median)}). Senaryonun yedek başlığı: "${sw[0].alternative}". Başlığı YouTube Studio'da (İçerik → video → Ayrıntılar) siz değiştirirsiniz; Mergen değiştirmez.`, open('/performance', 'Performans')));
  const rd = g.retentionDrop;
  if (rd && rd.drop_at != null) out.push(card('retention_drop', rd.yt_id, 3, `İzleyiciler en çok ${Math.round(rd.drop_at)}. saniyede ayrılıyor`, `Son ölçülen videoda${rd.drop_scene ? ' ' + rd.drop_scene + '. sahnede' + (rd.drop_kind ? ' (' + rd.drop_kind + ')' : '') : ''} izleyici kaybı en yüksek. 3. saniyede kalan: ${rd.r3 != null ? Math.round(rd.r3 * 100) + '%' : '—'}, ortalama izlenme: ${rd.avg != null ? Math.round(rd.avg * 100) + '%' : '—'}.`, open('/performance', 'Performans')));
  const pt = g.postTimes && typeof g.postTimes === 'object' ? Object.entries(g.postTimes) : [];
  if (pt.length) { const [ch, r] = pt[0]; const hh = n => String(n).padStart(2, '0') + ':00'; out.push(card('post_time', ch, 3, `${ch} için en iyi yayın saati: ${hh(r.best.from)}–${hh(r.best.to)}`, `Bu kanalın ${r.videos} videosunda bu saatte yayınlananlar ortalamanın üstünde (${r.best.videos} video). Yayın yine sizin onayınızla.`, open('/performance', 'Performans'))); }
  const au = g.channelAudit && typeof g.channelAudit === 'object' ? Object.entries(g.channelAudit) : [];   // kanal denetimi ozeti (2026-11-15): olculmus videolardan, salt-okunur
  if (au.length) {
    const [ch, r] = au[0], b = r.best[0], w = r.worst[0];
    const r3 = r.avgR3 !== null ? ` 3. saniyede kalan izleyici ortalaması %${Math.round(r.avgR3 * 100)}.` : '';
    const gap = r.gapDays ? ` Yayınlar arası ortanca ${r.gapDays.median} gün (en uzun ${r.gapDays.max}).` : '';
    out.push(card('channel_audit', ch, 3, `${ch} kanal özeti: ${r.videos} video, ortanca ${r.medianViews} izlenme`,
      `En iyi: «${b.title}» (ortancanın ${b.x} katı). En zayıf: «${w.title}» (${w.x} katı).${r3}${gap} Hiçbir şey kendiliğinden değişmez.`,
      ask(`${ch} kanalının özetini ve neyi değiştirmem gerektiğini söyle.`)));
  }
  const lt = d.liveTrial;   // canli deneme: basarisiz ya da gerileyen istek (gercek sohbet yolu); kart yalniz sonucu gosterir, duzeltme gelistirmede
  if (lt && Array.isArray(lt.failed) && lt.failed.length) out.push(card('live_trial', lt.at, lt.regressions.length ? 1 : 2, lt.regressions.length ? `Canlı deneme: ${lt.regressions.length} istek geriledi` : `Canlı deneme: ${lt.failed.length}/${lt.total} istek başarısız`,
    lt.failed.slice(0, 3).map(f => f.id + ': ' + f.why).join(' · ') + '. Önceki haftada geçen bir istek bu hafta kaldıysa son değişikliklerden biri onu bozmuş olabilir.', ask('Son canlı deneme sonucunu göster: hangi istekler başarısız oldu ve neden?')));
  const rl = d.readLater;   // sonra oku: pazar gunu ya da en eski okunmamis 7 gunu gecince (read-later.js)
  if (rl && rl.unread > 0) out.push(card('read_later', String(rl.unread), 3, `Sonra oku listende ${rl.unread} öğe var`, rl.stale ? 'En eskisi bir haftadan uzun süredir bekliyor. Mergen her birini okuyup "okumaya değer mi" diye özetleyebilir.' : 'Pazar özeti: Mergen her birini okuyup "okumaya değer mi" diye özetleyebilir.', ask('Sonra oku listemi özetle: her biri için tek cümle ve okumaya değer mi?')));
  for (const c of Array.isArray(d.proactive) ? d.proactive : []) if (c && c.id && c.kind && KINDS.includes(c.kind)) out.push(c);   // proaktif katman (proactive.js), yalniz bilinen turler
  for (const b of Array.isArray(d.business) ? d.business : []) {
    if (b && b.kind && KINDS.includes(b.kind)) {
      const key = String(b.dealId || b.contactId || b.quoteId || b.rule || '');
      out.push(card(b.kind, key, b.priority || 2, b.title, b.detail, open(b.href || '/business', 'Business')));
    }
  }
  const iw = Array.isArray(d.interruptedWork) ? d.interruptedWork : [];
  if (iw.length > 0) {
    out.push(card('interrupted_work', String(iw[0].id || iw.length), 1,
      iw.length === 1 ? `Yarıda kalan iş: ${iw[0].label || iw[0].tool}` : `${iw.length} iş yeniden başlatmayla yarıda kaldı`,
      `Kendiliğinden tekrar çalıştırılmaz: ${iw.slice(0, 3).map(x => x.label || x.tool).join(', ')}. Onaylar'dan "Bir kez çalıştır" (yeni onayla) veya "Kapat" seçebilirsiniz.`,
      open('/approvals', 'Onaylar')));
  }
  if (Array.isArray(d.antiRules) && d.antiRules.length > 0) {
    for (const c of out) {
      for (const ar of d.antiRules) {
        const toolName = (ar.key && ar.key.startsWith('anti:')) ? ar.key.slice(5) : null;
        if (!toolName) continue;
        const target = (c.id + ' ' + c.title + ' ' + (c.detail || '')).toLowerCase();
        if (target.includes(toolName.toLowerCase())) {
          const reasonText = (ar.content || '').replace(/^\[Anti-kural\]\s*/i, '');
          c.detail = c.detail + ` (⚠️ Daha önce şu nedenle reddettiniz: ${reasonText})`;
          if (c.priority < 3) c.priority = 3;
          break;
        }
      }
    }
  }
  return out.sort((a, b) => a.priority - b.priority || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}

function gather(io) {
  const d = {}; for (const k of ['killed', 'approvals', 'backlog', 'contentCounts', 'lastContentAt', 'lastDraftAt', 'failingWorkflows', 'cost', 'lastBackupAt', 'codeChanges', 'proactive', 'advice', 'liveTrial', 'readLater', 'jobs', 'connectionHealth', 'memoryReport', 'antiRules', 'business', 'interruptedWork']) d[k] = typeof io[k] === 'function' ? safeRead(io[k], undefined) : undefined;
  // growth: okuyucu nesnesi; her sinyal ayri okunur, biri hata verirse digerleri gelir
  const gr = typeof io.growth === 'function' ? safeRead(io.growth, null) : null;
  if (gr) d.growth = { viewerQuestions: safeRead(gr.viewerQuestions, []), titleSwaps: safeRead(gr.titleSwaps, []), retentionDrop: safeRead(gr.retentionDrop, null), postTimes: safeRead(gr.postTimes, {}), channelAudit: safeRead(gr.channelAudit, {}) };
  return d;
}
function activeSnoozes(io, now) { const s = safeRead(io.snoozed, {}) || {}; const out = {}; for (const [id, until] of Object.entries(s)) { const x = ts(until); if (x !== null && x > now.getTime()) out[id] = until; } return out; }

// build: { version, generatedAt, cards, hidden, total }. services yalniz varsayilan okuyucular icin.
function build(services = {}, { now = new Date(), io = null, includeSnoozed = false } = {}) {
  const src = io || injected || dbIo(services); const snz = activeSnoozes(src, now); const allCards = rules(gather(src), now);
  const visible = allCards.filter(c => includeSnoozed || !snz[c.id]);
  return { version: VERSION, generatedAt: now.toISOString(), cards: visible.slice(0, LIMITS.max).map(c => ({ ...c, snoozedUntil: snz[c.id] || null })), total: allCards.length, hidden: allCards.length - allCards.filter(c => !snz[c.id]).length,
    readOnly: true, usesLLM: false, note: allCards.length ? '' : 'Şu an önerecek bir şey yok.' };
}
// "Simdi degil": yalniz o an var olan bir kart gizlenebilir.
function snooze(id, { days = LIMITS.snoozeDaysDefault } = {}, { now = new Date(), io = null, services = {} } = {}) {
  const src = io || injected || dbIo(services); const n = Math.max(1, Math.min(LIMITS.snoozeDaysMax, Math.floor(Number(days)) || LIMITS.snoozeDaysDefault));
  if (typeof id !== 'string' || !rules(gather(src), now).some(c => c.id === id)) throw Object.assign(new Error('SUGGESTION_NOT_FOUND: Bu öneri artık yok.'), { code: 'SUGGESTION_NOT_FOUND' });
  const next = activeSnoozes(src, now); next[id] = new Date(now.getTime() + n * DAY).toISOString(); src.putSnoozed(next); return { snoozed: true, id, until: next[id] };
}
function restore({ now = new Date(), io = null, services = {} } = {}) { const src = io || injected || dbIo(services); src.putSnoozed({}); return build(services, { now, io: src }); }

const TOOL = { name: 'suggestions_list', risk: 'read', description: 'Proaktif oneri kartlarini listeler: bekleyen onaylar, yeniden onaya sunulabilecek icerik fikirleri, incelenmeyi bekleyen videolar, sagliksiz is akislari, butce ve yedek uyarilari. Yalniz yerel veriden uretilir; hicbir sey calistirmaz. Kullanici "ne onerirsin", "siradaki is ne" dediginde kullan.',
  parameters: { type: 'object', properties: {} }, run: (a, c) => { const r = build((c && c.services) || {}); return { cards: r.cards.map(x => ({ title: x.title, detail: x.detail, where: x.action.type === 'open' ? x.action.href : null, suggestedRequest: x.action.type === 'ask' ? x.action.prompt : null })), note: r.note || 'Bu kartlar oneridir; hicbiri kendiliginden calismaz.' }; } };

module.exports = { VERSION, KEY, LIMITS, KINDS, rules, build, snooze, restore, useIo, TOOL };
