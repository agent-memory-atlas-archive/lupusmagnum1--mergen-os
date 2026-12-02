'use strict';
// Mergen OS - Baglanti durumu ozeti (connections-overview/1). Kullanici paketi madde 4 (2026-10-16): "baglanmasi gereken servisler icin
// Mergen bizi adreslere yonlendirsin, gerekli adimlar icin talimat versin." Setup Center'in en ustundeki kart bunu okur.
// SALT-OKUNUR: yalniz ayar ADLARININ varligina ve mevcut servislerin durum yontemlerine bakar; hicbir deger dondurmez, OAuth baslatmaz,
// hesap acmaz, anahtar istemez. Resmi adresler sabit listedir (dis icerikten gelmez). Metinler TR ve EN (diger diller sonraki paket).

const OVERVIEW_VERSION = 'connections-overview/1';
const has = (env, k) => !!(env && typeof env[k] === 'string' && env[k].trim());

// Sira: once Mergen'in calismasi icin gereken, sonra icerik/gelir, en son istege bagli
const ITEMS = [
  { id: 'llm', required: true, go: '/llm',
    label: { tr: 'Dil modeli anahtarı', en: 'Language model key' },
    links: [['Google AI Studio (Gemini)', 'https://aistudio.google.com/apikey'], ['OpenRouter', 'https://openrouter.ai/keys'], ['OpenAI', 'https://platform.openai.com/api-keys'], ['Anthropic', 'https://console.anthropic.com/settings/keys']],
    steps: { tr: ['Bir sağlayıcının sitesinden anahtar oluşturun.', 'Language models sayfasında sağlayıcıyı seçip anahtarı kendiniz girin (şifreli kasaya kaydedilir).', '"Test" ile doğrulayın.'],
      en: ['Create a key on a provider\'s site.', 'On the Language models page choose the provider and enter the key yourself (stored in the encrypted vault).', 'Check it with "Test".'] } },
  { id: 'google', required: false, go: '/setup#c8',
    label: { tr: 'Gmail, Takvim ve Drive (yerel)', en: 'Gmail, Calendar & Drive (local)' },
    links: [['Google Cloud Console', 'https://console.cloud.google.com/apis/credentials']],
    steps: { tr: ['Google Cloud Console\'da bir OAuth istemcisi (Masaüstü uygulaması) oluşturun.', 'İstemci kimliği ve gizli anahtarı Setup Center 1. adımda girin.', '8. adımda "Bağlan"a basıp Google izin ekranını kendiniz onaylayın.'],
      en: ['Create an OAuth client (Desktop app) in Google Cloud Console.', 'Enter the client ID and secret in Setup Center step 1.', 'In step 8 press "Connect" and approve the Google consent screen yourself.'] } },
  { id: 'youtube', required: false, go: '/setup#c2',
    label: { tr: 'YouTube kanalı', en: 'YouTube channel' },
    links: [['YouTube Studio', 'https://studio.youtube.com']],
    steps: { tr: ['Önce Google OAuth istemcisini girin (Setup Center 1. adım).', '2. adımda kanal yuvasına "Bağla" deyip Google ekranında kanalı kendiniz seçin.', 'Yükleme her seferinde onay ister; varsayılan gizlilik "özel".'],
      en: ['First enter the Google OAuth client (Setup Center step 1).', 'In step 2 press "Connect" on a channel slot and pick the channel yourself on Google\'s screen.', 'Every upload asks for approval; default privacy is "private".'] } },
  { id: 'composio', required: false, go: '/setup#c9',
    label: { tr: 'Bağlı uygulamalar (Composio: Gmail, Slack, Notion, GitHub)', en: 'Connected apps (Composio: Gmail, Slack, Notion, GitHub)' },
    links: [['Composio', 'https://app.composio.dev']],
    steps: { tr: ['Composio hesabınızda bir API anahtarı oluşturun.', 'Setup Center 9. adımda anahtarı kendiniz girin.', 'Uygulamayı Composio\'da bağlayın; Mergen yalnız okuma serbest, yazma onaylı çalışır.'],
      en: ['Create an API key in your Composio account.', 'Enter the key yourself in Setup Center step 9.', 'Connect the app in Composio; Mergen reads freely and writes only with approval.'] } },
  { id: 'telegram', required: false, go: '/setup#c4',
    label: { tr: 'Telegram (telefondan komut ve onay)', en: 'Telegram (commands and approvals from your phone)' },
    links: [['BotFather', 'https://t.me/BotFather']],
    steps: { tr: ['Telegram\'da BotFather ile bir bot oluşturun ve belirtecini alın.', 'Setup Center "İsteğe bağlı" bölümünde belirteci kendiniz girin (yeniden başlatma gerekmez).', 'Burada görünen 6 haneli eşleştirme kodunu Telegram\'da botunuza gönderin; onaylar telefonunuza gelir (geri alınamaz işler iki adım).'],
      en: ['Create a bot with BotFather in Telegram and get its token.', 'Enter the token yourself in Setup Center "Optional boosters" (no restart needed).', 'Send the 6-digit pairing code shown here to your bot in Telegram; approvals then reach your phone (irreversible ones take two steps).'] } },
  { id: 'stock', required: false, go: '/setup#c4',
    label: { tr: 'Stok görseller (Pexels / Pixabay)', en: 'Stock visuals (Pexels / Pixabay)' },
    links: [['Pexels API', 'https://www.pexels.com/api/'], ['Pixabay API', 'https://pixabay.com/api/docs/']],
    steps: { tr: ['Ücretsiz bir API anahtarı alın.', 'Pixabay anahtarını Setup Center "İsteğe bağlı" bölümünde, Pexels anahtarını kurulum sihirbazında kendiniz girin.', 'Video render\'ında stok görsel araması açılır.'],
      en: ['Get a free API key.', 'Enter the Pixabay key in Setup Center "Optional boosters" and the Pexels key in the setup wizard yourself.', 'Stock visual search turns on for video renders.'] } },
];

// Composio uzerinden sosyal ve populer uygulamalar (kullanici karari 2026-10-20). Satir kimligi = services/integrations.js servis adi.
// own: Composio'nun hazir izin uygulamasi yok (X, TikTok) -> kullanici Composio'da kendi uygulamasiyla auth config acar, kimligi (ac_...) satira girer.
const CX_APPS = [
  { id: 'instagram', toolkit: 'instagram', name: 'Instagram', tr: 'Instagram (Business/Creator hesap)', en: 'Instagram (Business/Creator account)',
    u: { tr: 'Gönderi, yorum, istatistik ve DM okuma; paylaşım ve yanıt onaylı', en: 'Read posts, comments, insights and DMs; posting and replies need approval' } },
  { id: 'linkedin', toolkit: 'linkedin', name: 'LinkedIn', tr: 'LinkedIn (kişisel profil)', en: 'LinkedIn (personal profile)',
    u: { tr: 'Profil ve paylaşım istatistiği; gönderi ve yorum onaylı', en: 'Profile and share stats; posts and comments need approval' } },
  { id: 'facebook', toolkit: 'facebook', name: 'Facebook', tr: 'Facebook Sayfaları', en: 'Facebook Pages',
    u: { tr: 'Sayfa gönderileri, yorumlar, istatistik ve mesajlar; paylaşım onaylı', en: 'Page posts, comments, insights and messages; posting needs approval' } },
  { id: 'x', toolkit: 'twitter', name: 'X', tr: 'X / Twitter (kendi uygulamanızla)', en: 'X / Twitter (with your own app)', own: true, dev: ['X Developer', 'https://developer.x.com'],
    u: { tr: 'Gönderiler, bahsetmeler, arama ve DM okuma; paylaşım onaylı', en: 'Read posts, mentions, search and DMs; posting needs approval' } },
  { id: 'tiktok', toolkit: 'tiktok', name: 'TikTok', tr: 'TikTok (kendi uygulamanızla)', en: 'TikTok (with your own app)', own: true, dev: ['TikTok for Developers', 'https://developers.tiktok.com'],
    u: { tr: 'Hesap istatistiği ve video listesi; yükleme ve yayın onaylı', en: 'Account stats and video list; upload and publishing need approval' } },
  { id: 'reddit', toolkit: 'reddit', name: 'Reddit', tr: 'Reddit', en: 'Reddit',
    u: { tr: 'Arama, gönderi ve yorum okuma; paylaşım onaylı', en: 'Search and read posts and comments; posting needs approval' } },
  { id: 'pinterest', toolkit: 'pinterest', name: 'Pinterest', tr: 'Pinterest', en: 'Pinterest',
    u: { tr: 'Panolar, pinler ve istatistik; pin oluşturma onaylı', en: 'Boards, pins and analytics; creating pins needs approval' } },
  { id: 'discord', toolkit: 'discord', name: 'Discord', tr: 'Discord (hesap ve sunucu listesi)', en: 'Discord (account and server list)',
    u: { tr: 'Hesap ve sunucu listesi (mesaj okuma/gönderme bu bağlantıda yok)', en: 'Account and server list (no message read/send in this connection)' } },
  { id: 'youtubecx', toolkit: 'youtube', name: 'YouTube', tr: 'YouTube istatistik ve yorumlar (Composio)', en: 'YouTube stats and comments (Composio)',
    u: { tr: 'Kanal istatistiği, analitik ve yorumlar; yoruma yanıt onaylı (video yükleme Mergen\'in kendi yayın kapısında)', en: 'Channel stats, analytics and comments; replies need approval (uploads stay on Mergen\'s own publish gate)' } },
];
for (const a of CX_APPS) {
  const via = { tr: 'İçerik Composio sunucularından geçer; okuma serbest, paylaşım ve mesaj her seferinde onay ister (kalıcı izne açılmaz).', en: 'Content passes through Composio\'s servers; reading is free, posting and messaging ask every time (no standing permission).' };
  ITEMS.push({ id: a.id, required: false, go: '/setup#c9', toolkit: a.toolkit, own: !!a.own, label: { tr: a.tr, en: a.en },
    links: (a.dev ? [a.dev] : []).concat([['Composio: ' + a.name, 'https://docs.composio.dev/toolkits/' + a.toolkit]]),
    steps: a.own
      ? { tr: [a.name + ' geliştirici portalında bir uygulama açın (onay ve ücretli katman platforma bağlıdır).', 'Composio\'da Auth Configs > ' + a.name + ' için kendi istemci kimliğinizle bir auth config oluşturun; uygulama sırrı Composio\'ya girilir, Mergen\'e değil.', 'Auth config kimliğini (ac_…) bu satırdaki kutuya kendiniz girin, sonra "Bağla" ile izin sayfasını onaylayın.', via.tr],
          en: ['Create an app on the ' + a.name + ' developer portal (review and paid tiers depend on the platform).', 'In Composio open Auth Configs > ' + a.name + ' and create an auth config with your own client ID; the app secret goes into Composio, not Mergen.', 'Enter the auth config ID (ac_…) in this row\'s box yourself, then press "Connect" and approve the consent page.', via.en] }
      : { tr: ['Önce Composio API anahtarını girin ("Bağlı uygulamalar" satırı).', '"Bağla"ya basın; ' + a.name + ' izin sayfası küçük pencerede açılır, hesabı kendiniz seçip onaylayın.', via.tr],
          en: ['First enter the Composio API key (the "Connected apps" row).', 'Press "Connect"; the ' + a.name + ' consent page opens in a small window; pick and approve the account yourself.', via.en] } });
}

// Baglantilar listesi (plan A2, 2026-10-20): her satirin ne actigi, tahmini suresi ve HUD'daki tek dugmenin turu.
// action: 'page' (kendi sayfasi), 'youtube' (kanal yuvasi basina acilir pencere), 'google' (izin ekrani), 'composio' (uygulama secimi),
// 'telegram' (QR + guvenli kutu + eslesme kodu), 'keys' (anahtar kutusu). Hicbiri anahtar degeri dondurmez.
const UNLOCKS = {
  llm: { minutes: 5, action: 'page', unlocks: { tr: 'Mergen\'in düşünmesi: sohbet, araçlar, uzmanlar', en: 'Mergen\'s thinking: chat, tools, specialists' } },
  google: { minutes: 10, action: 'google', unlocks: { tr: 'Posta özeti, takvim, Drive araması (Iris)', en: 'Mail digest, calendar, Drive search (Iris)' } },
  youtube: { minutes: 15, action: 'youtube', unlocks: { tr: 'Video yükleme (onaylı) ve kanal istatistikleri', en: 'Video upload (approved) and channel stats' } },
  composio: { minutes: 10, action: 'composio', unlocks: { tr: 'Gmail, Slack, Notion, GitHub okuma; yazma onaylı (Relay)', en: 'Read Gmail, Slack, Notion, GitHub; writes need approval (Relay)' } },
  telegram: { minutes: 10, action: 'telegram', unlocks: { tr: 'Telefondan komut, sesli mesaj ve onay', en: 'Commands, voice notes and approvals from your phone' } },
  stock: { minutes: 5, action: 'keys', unlocks: { tr: 'Videolarda stok görsel araması', en: 'Stock visual search for videos' } },
};
for (const a of CX_APPS) UNLOCKS[a.id] = { minutes: a.own ? 30 : 5, action: a.own ? 'composio-own' : 'composio', unlocks: a.u };
const CX_IDS = new Set(CX_APPS.map(a => a.id));

// Rehberli Baglanti Tamamlama Sihirbazi (E1): kullanici hedefine gore hangi baglantilarin gerektigini ve siradaki tek adimi gosterir.
const GOALS = [
  { id: 'ai_brain', items: ['llm'], label: { tr: 'Ana Zihin & 4 Katmanlı Model', en: 'Core Mind & 4-Tier Models' } },
  { id: 'daily_assistant', items: ['google', 'telegram'], label: { tr: 'Sabah Özeti, Posta & Telefondan Onay', en: 'Morning Digest, Mail & Phone Approvals' } },
  { id: 'video_creator', items: ['youtube', 'stock'], label: { tr: 'Otonom Video & YouTube Yayın', en: 'Autonomous Video & YouTube' } },
  { id: 'social_hub', items: ['composio', 'instagram', 'linkedin', 'x'], label: { tr: 'Sosyal Medya & Bağlı Uygulamalar', en: 'Social Media & Connected Apps' } },
];

// probe: { env, llmReady, workspace: {state, configured}, youtube: {client, connectedSlots}, telegram: {configured, running, paired, pairCode} } — hepsi cagirandan; eksikse "bilinmiyor" degil "eksik"
function statusOf(id, p) {
  const env = p.env || {};
  if (id === 'llm') return p.llmReady ? 'connected' : 'missing';
  if (id === 'google') { const w = p.workspace || {}; return w.state === 'ready' && w.authorized === true ? 'connected' : (w.state === 'ready' || w.configured) ? 'partial' : 'missing'; }
  if (id === 'youtube') { const y = p.youtube || {}; return y.connectedSlots > 0 ? 'connected' : y.client ? 'partial' : 'missing'; }
  if (id === 'composio') return !has(env, 'COMPOSIO_API_KEY') ? 'missing' : p.composioApps > 0 ? 'connected' : 'partial';   // anahtar tek basina yetmez: en az bir uygulama hesabi dogrulanmali
  if (id === 'telegram') { const t = p.telegram || {}, token = t.configured === true || has(env, 'TELEGRAM_BOT_TOKEN'); return token && t.paired === true && t.tokenRejected !== true ? 'connected' : token ? 'partial' : 'missing'; }   // 2026-10-24: reddedilen belirtecle eslesmis bot BAGLI gorunmez (kopru kapali)
  if (id === 'stock') return has(env, 'PEXELS_API_KEY') || has(env, 'PIXABAY_API_KEY') ? 'connected' : 'missing';
  // Composio uygulamasi: anahtar yoksa ya da kendi uygulamali serviste auth config yoksa eksik; hesap dogrulandiysa bagli; arada yarim
  if (CX_IDS.has(id)) { const c = (p.cx || {})[id] || {}; if (!has(env, 'COMPOSIO_API_KEY') || c.needsAuthConfig === true) return 'missing'; return c.verified === true ? 'connected' : 'partial'; }
  return 'missing';
}

// Kart altinda tek satir (TR/EN): Telegram eslesme bekliyorsa kod (yerel uc; kod kisa omurlu ve yalniz eslesmeye yarar).
function noteOf(id, p) {
  if (id === 'google') { const w = p.workspace || {}; return w.state === 'ready' && w.authorized !== true ? { tr: 'Google hesap izni verilmemiş: Gmail, Takvim ve Drive araçları çalışmaz. 8. adımda "Bağlan"a basıp izin ekranını onaylayın.', en: 'Google account permission not granted: Gmail, Calendar and Drive tools will not work. Press "Connect" in step 8 and approve the consent screen.' } : null; }
  if (id === 'composio') return has(p.env || {}, 'COMPOSIO_API_KEY') && !(p.composioApps > 0) ? { tr: 'Anahtar var ama hiçbir uygulama hesabı bağlı değil (Gmail, Notion, GitHub, Slack). 9. adımda uygulamayı Composio\'da bağlayın.', en: 'The key is set but no app account is connected (Gmail, Notion, GitHub, Slack). Connect the app in Composio in step 9.' } : null;
  if (CX_IDS.has(id)) { const c = (p.cx || {})[id] || {};
    if (!has(p.env || {}, 'COMPOSIO_API_KEY')) return { tr: 'Önce Composio API anahtarını girin.', en: 'Enter the Composio API key first.' };
    if (c.needsAuthConfig === true) return { tr: 'Composio bu platform için hazır izin uygulaması sunmuyor: kendi geliştirici uygulamanızla açtığınız auth config kimliği gerekli.', en: 'Composio has no ready-made consent app for this platform: an auth config created with your own developer app is required.' };
    if (c.error) return { tr: 'Composio bu bağlantıyı reddetti; araç adları değişmiş olabilir.', en: 'Composio rejected this connection; tool names may have changed.' };
    return null; }
  const t = p.telegram || {}; if (id !== 'telegram') return null;
  if (t.tokenRejected === true) return { tr: 'Telegram bu belirteci reddetti. BotFather\'da /mybots → botunuz → API Token yolundan yeniden kopyalayıp kaydedin.', en: 'Telegram rejected this token. In BotFather open /mybots → your bot → API Token, copy it again and save it.' };
  if (t.paired === true) return null;
  if (/^\d{6}$/.test(String(t.pairCode || ''))) return { tr: 'Eşleştirme kodu: ' + t.pairCode + ' — Telegram\'da botunuza bu kodu gönderin.', en: 'Pairing code: ' + t.pairCode + ' — send this code to your bot in Telegram.' };
  if (t.configured === true && t.running !== true) return { tr: 'Belirteç kayıtlı ama köprü çalışmıyor; Mergen\'i yeniden başlatın.', en: 'The token is saved but the bridge is not running; restart Mergen.' };
  return null;
}

function overview(p = {}) {
  const items = ITEMS.map(it => ({ id: it.id, required: it.required, status: statusOf(it.id, p), go: it.go, label: it.label, ...(it.toolkit ? { toolkit: it.toolkit, own: it.own } : {}), links: it.links.map(([name, url]) => ({ name, url })), steps: it.steps, note: noteOf(it.id, p), ...(UNLOCKS[it.id] || {}) }));
  const yt = items.find(i => i.id === 'youtube'); if (yt && Array.isArray(p.youtube && p.youtube.slots)) yt.slots = p.youtube.slots;   // kanal yuvasi adlari ve durumu (deger yok)
  const done = items.filter(i => i.status === 'connected').length;
  const byId = Object.fromEntries(items.map(i => [i.id, i]));
  const goals = GOALS.map(g => {
    const okCount = g.items.filter(id => byId[id] && byId[id].status === 'connected').length;
    const nextId = g.items.find(id => !byId[id] || byId[id].status !== 'connected') || null;
    return { id: g.id, label: g.label, items: g.items, done: okCount, total: g.items.length, ready: okCount === g.items.length, nextId };
  });
  return { overviewVersion: OVERVIEW_VERSION, readOnly: true, valuesReturned: false, items, goals, connected: done, total: items.length, requiredMissing: items.filter(i => i.required && i.status !== 'connected').map(i => i.id) };
}

// Canli servislerden yoklama (hata firlatmaz)
function probe(services = {}, env = process.env) {
  let llmReady = false; try { const MP = require('./core/model-policy'); const sel = MP.selection && MP.selection(); const prov = (sel && sel.default && sel.default.provider) || 'gemini'; llmReady = !!MP.configured(prov); } catch (e) {}
  let workspace = {}; try { const s = services.workspace && services.workspace.status(); workspace = { state: s && s.state, configured: !!(s && s.configured), authorized: !!(s && s.authorized) }; } catch (e) {}
  let composioApps = 0, cx = {}; try { const I = require('./integrations'); composioApps = I.composioServices().filter(k => I.accountVerified(I.SERVICES[k], I.profile(k))).length;
    const C = services.composio; for (const a of CX_APPS) { const def = I.SERVICES[a.id]; if (!def) continue; cx[a.id] = { verified: I.accountVerified(def, I.profile(a.id)), needsAuthConfig: !!def.ownApp && !I.authConfigOf(a.id, env), error: !!(C && C.excluded && C.excluded[a.id]) }; } } catch (e) {}
  let youtube = {}; try { const y = services.youtube; const slots = y && y.slots ? y.slots() : []; youtube = { client: !!(y && y.configured && y.configured()), connectedSlots: (Array.isArray(slots) ? slots : Object.values(slots || {})).filter(s => s && (s.connected === true || s.ok === true)).length };
    if (Array.isArray(slots) && slots.length) youtube.slots = slots.map(s => ({ slot: String(s.slot), name: String(s.name), connected: s.connected === true })); } catch (e) {}
  let telegram = {}; try { const s = services.telegram && services.telegram.status(); if (s) telegram = { configured: s.configured === true, running: s.running === true, paired: s.paired === true, pairCode: /^\d{6}$/.test(String(s.pairCode || '')) ? String(s.pairCode) : null, ...(s.tokenRejected === true ? { tokenRejected: true } : {}) }; } catch (e) {}
  return { env, llmReady, workspace, youtube, telegram, composioApps, cx };
}

// Izin penceresi kapaninca satir kendiliginden "BAGLI" olsun (2026-10-20): Composio'dan acik oturumdaki uygulamalarin hesap durumunu
// tek cagriyla okur ve test kaydina yazar. Salt-okunur yoklama; en sik 20 sn'de bir; hata firlatmaz. Kapali servise dokunmaz.
let lastSync = 0;
async function syncComposio(services = {}, { now = Date.now(), minGapMs = 20000 } = {}) {
  const C = services.composio; if (!C || !C.session || now - lastSync < minGapMs) return 0; lastSync = now;
  let n = 0; try { const I = require('./integrations'); const st = await C.status(); if (!st || !Array.isArray(st.apps) || st.appsError) return 0;
    for (const k of I.composioServices()) { const p = I.profile(k); if (!p || !p.enabled) continue; const app = st.apps.find(a => a.slug === I.SERVICES[k].toolkit.toLowerCase()); if (!app) continue;
      const v = I.accountVerified(I.SERVICES[k], p); if (app.active && !v) { I.markTested(k, true); n++; } else if (!app.active && v) { I.markTested(k, false, 'Hesap bagli degil (OAuth gerekli).'); n++; } } } catch (e) {}
  return n;
}

module.exports = { OVERVIEW_VERSION, ITEMS, UNLOCKS, CX_APPS, GOALS, statusOf, noteOf, overview, probe, syncComposio };
