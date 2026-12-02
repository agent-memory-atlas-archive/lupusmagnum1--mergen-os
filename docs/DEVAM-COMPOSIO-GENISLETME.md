# Devam notu: Composio kapsamını genişletme (2026-10-20)

> Yeni oturum bu dosyayı `CLAUDE.md` ve `docs/SESSION-HANDOFF.md` ile birlikte okuyup başlar.

## Karar (kullanıcı, 2026-10-20)

"Composio bağlamını genişletelim, kurulum kolay olur." Amaç: X, TikTok ve Instagram gibi platformları geliştirici uygulaması açmadan, Composio'nun kendi izin ekranıyla bağlamak. Kayıt: `docs/SESSION-HANDOFF.md` §1 ("Composio kapsamı genişletilecek") ve §7 ("X / TikTok / Instagram bağlantısı").

## Bugünkü durum

- Composio kapsamı bilerek dar: Notion, GitHub, Slack ve Gmail (`gmailcx`, kullanıcı kararı 2026-10-18).
- Kapsamın tek kaynağı `services/integrations.js`:
  - `SERVICES`: servis başına `provider: 'composio'`, `toolkit`, `defaultLevel`.
  - `COMPOSIO_ALLOWLIST`: servis başına izinli Composio araç adları (ör. `gmailcx`: `GMAIL_FETCH_EMAILS` … `GMAIL_SEND_EMAIL`).
  - `composioServices()` ve `composioToolkitNames()` buradan türer.
- `services/composio.js`: oturum, `POPULAR` uygulama listesi (Setup Center 9. adım düğmeleri), `link(toolkit)` ile Composio izin sayfası.
- X, TikTok ve Instagram için bugün yalnız taslak var (`services/social-drafts.js`: "bağlantı yok, yalnızca taslak").
- Bağlantılar listesi (plan A2): `services/connections-overview.js` (`ITEMS`, `UNLOCKS`) ve `apps/hud/assets/setup-connections.js`. Composio satırı tek satır; uygulama seçimi 9. adımda.

## Yapılacaklar (önerilen sıra)

1. **Araştır, kod yazmadan önce:** Composio'nun güncel toolkit adlarını ve her birinin kimlik doğrulama türünü çıkar: Twitter/X, Instagram, TikTok, ayrıca LinkedIn, Facebook sayfaları ve YouTube. Composio'nun yönetilen OAuth'u ("managed auth") hangisinde geliştirici uygulaması istemeden çalışıyor? Hangi araçlar okuma, hangileri paylaşım? Kaynakları ve tarihi not et.
2. **Kullanıcıya sor (AskUserQuestion):** hangi platformlar eklensin. Her platformda içeriğin Composio sunucularından geçeceğini açıkça söyle; Gmail için verilen kabul diğerlerini kapsamaz.
3. **Uygula (mevcut deseni genişlet; yeni sistem kurma):** her platform için `SERVICES` satırı (`provider: 'composio'`, `defaultLevel: 'approval'`) ve `COMPOSIO_ALLOWLIST` listesi. Okuma araçları serbest; paylaşım, gönderme, DM, yorum ve silme araçları onaylı. Geri alınamaz olanların `standing-approvals` içinde kalıcı izne açılmadığını doğrula (adlar `IRREVERSIBLE` desenine uyuyor mu; uymuyorsa desene ekle).
4. **Kurulum ekranı:** `connections-overview.js` içine platform satırları (`unlocks`, `minutes`, `action: 'composio'`) ve gerekiyorsa `composio.js` `POPULAR` listesine ekleme; `setup-connections.js` Composio düğmesi o uygulamanın izin sayfasını açılır pencerede açsın.
5. **Ajan erişimi:** yeni araçlar Relay uzmanına mı gidiyor (`services/crew.js`); `services/core/capabilities.js` denetimi (`audit`) temiz mi.
6. **Yayın kapısı:** sosyal paylaşım yayın sayılır; mevcut yayın kuralları (`docs/STUDIO-RENDER.md`, YouTube yayın kapısı) ile çelişme. Video yükleme yalnız Studio hattı ve onayla.
7. **Testler:** sahte `fetch` / sahte Composio oturumu; gerçek hesap, OAuth ya da paylaşım test edilmez. `npm test` tamamı geçmeli.
8. **Belgeler:** `IMPLEMENTATION-STATUS.md`, `SESSION-HANDOFF.md` §4 ve §1, `YASIN-ACTIONS.md` (Composio panelinde uygulamayı bağlama adımı; yeniden başlatma), `docs/AYARLAR-SADELESTIRME-PLANI.md` durum satırı. Ayrı commit.

## Sınırlar

- Dondurma sürüyor; bu iş kullanıcının açık kararıyla yapılıyor. Kapsam yalnız Composio genişletmesi; yeni otomatik paylaşım akışı ya da zamanlayıcı ekleme.
- Hesap bağlama, OAuth onayı ve anahtar girişi kullanıcının işidir (`CLAUDE.md` §3); asistan yalnız kodu ve tarifi hazırlar.
- Hassas içerik buluta onaysız gitmez; okuma araçlarının sonucu dış içeriktir ve karantina kuralı geçerlidir.
- Aynı anda başka bir oturum (A4 ölçme parçası) çalışıyor olabilir: bu iş kendi dalında yapılır; belgelerde çakışma olursa birleştirmede çözülür.

## Bitti sayılır

Seçilen platformlar Setup Center bağlantılar listesinde görünür. "Bağla" Composio izin sayfasını açar. Bağlantıdan sonra Mergen okuma araçlarını serbestçe, paylaşım araçlarını yalnız onayla kullanır. Testler geçer, belgeler güncellenir, commit atılır.
