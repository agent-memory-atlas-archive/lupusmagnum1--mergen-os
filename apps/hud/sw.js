// Mergen OS service worker: bildirimler ve uygulama kabugu
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const mobile = () => /Android|iPhone|iPad|Mobile/i.test((self.navigator && self.navigator.userAgent) || '');
// Onay bildirimi dugmeleri (2026-11-01): "Reddet" her zaman; "Onayla" yalniz sunucunun hizli onaya uygun buldugu islerde, digerlerinde "Ac ve onayla"
const approvalActions = d => (d.approvalId ? (d.quick ? [{ action: 'approve', title: 'Onayla' }, { action: 'reject', title: 'Reddet' }] : [{ action: 'open', title: 'Aç ve onayla' }, { action: 'reject', title: 'Reddet' }]) : undefined);
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (_) { d = { title: 'Mergen', body: e.data && e.data.text() }; }
  // Onay baska yerden verildiyse (d.close): bekleyen onay bildirimi kapanir; tarayici her push'ta bildirim istedigi icin yerine sessiz "kapandi" gelir
  const show = () => self.registration.showNotification(d.title || 'Mergen', { body: d.body || '', icon: '/assets/mergen-icon-192.png', badge: '/assets/mergen-icon-192.png', data: { url: d.url || '/', approvalId: d.approvalId || null }, tag: d.tag || undefined, silent: d.silent === true, actions: approvalActions(d), requireInteraction: !!d.approvalId });
  e.waitUntil(d.close ? self.registration.getNotifications({ tag: d.tag }).then(l => { l.forEach(n => n.close()); return show(); }).then(() => self.registration.getNotifications({ tag: d.tag })).then(l => new Promise(r => setTimeout(() => { l.forEach(n => n.close()); r(); }, 4000))) : show());
});
const openUrl = url => self.clients.matchAll({ type: 'window' }).then(list => { for (const c of list) { if ('focus' in c) { c.navigate(url); return c.focus(); } } return self.clients.openWindow(url); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const data = e.notification.data || {}; const id = data.approvalId;
  const target = id && mobile() ? '/m#onay-' + Number(id) : data.url;   // tek dokunusla o onay karti (2026-11-05)
  if (id && (e.action === 'approve' || e.action === 'reject')) {
    e.waitUntil(fetch(`/api/approvals/${id}/quick`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: e.action }) })
      .then(r => (r.status === 403 ? openUrl(target) : self.registration.showNotification('Mergen', { body: r.ok ? `#${id} ${e.action === 'approve' ? 'onaylandı' : 'reddedildi'}` : `#${id} işlenemedi; uygulamadan bakın.`, icon: '/assets/mergen-icon-192.png', tag: 'approval-' + id, silent: true })))
      .catch(() => openUrl(target)));
    return;
  }
  e.waitUntil(openUrl(target));
});
// Baglanti yokken (Tailscale kapali, bilgisayar uykuda, Mergen kapali) bos hata sayfasi yerine ne yapilacagini soyleyen ekran (2026-11-01)
const OFFLINE = `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mergen</title>
<body style="margin:0;background:#05070b;color:#e6edf3;font:17px/1.5 system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;padding:24px;box-sizing:border-box">
<main style="max-width:420px"><h1 style="font-size:22px;color:#ff3355;margin:0 0 12px">Mergen'e ulaşılamıyor</h1>
<p>Şunları kontrol edin:</p><ol><li>Telefonda <b>Tailscale açık</b> mı?</li><li>Bilgisayar <b>açık ve uyanık</b> mı?</li><li>Bilgisayarda <b>Mergen çalışıyor</b> mu?</li></ol>
<button onclick="location.reload()" style="font:inherit;padding:12px 20px;border:1px solid #28d9ec;background:#0b1520;color:#28d9ec;border-radius:6px;width:100%">Tekrar dene</button></main></body></html>`;
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return;   // yalniz sayfa acilislari; API ve dosya istekleri olduğu gibi aga gider
  e.respondWith(fetch(e.request).catch(() => new Response(OFFLINE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } })));
});
