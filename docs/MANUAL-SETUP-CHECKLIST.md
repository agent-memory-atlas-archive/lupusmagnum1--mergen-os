# Mergen OS — Elle Kurulum Kontrol Listesi

Bu adımlar kullanıcı tarafından yapılır. Mergen bunları kendisi başlatmaz. Değerler bu belgeye veya `.env` dosyasına düz metin olarak yazılmaz.

## 1. Yeniden başlatma (yeni kodu etkinleştirmek için)

- [ ] `node scripts/db-backup.js pre-restart`
- [ ] `npm run test:report` → tümü geçmeli
- [ ] HUD > Geliştirici & Ops > Yayın hazırlığı kapısı
- [ ] Çalışan Mergen'i kendi terminalinde Ctrl+C ile durdurun
- [ ] Test modunda deneyin, sonra normal başlatın (`RECOVERY-RUNBOOK.md` §1)
- [ ] Yeni tablolar ilk açılışta oluşur; HUD sayfalarını kontrol edin: `/safety`, `/mind`, `/operator`, `/creator`, `/devops`, `/skills`, `/privacy`

## 2. Ortam

- [ ] Kullanıcı ortam değişkeni `MERGEN_HOME` doğru kurulum klasörünü göstermeli (eski bir test klasörünü değil).
- [ ] `MERGEN_TEST_MODE` kalıcı ortam değişkeni olarak **ayarlı olmamalı**.
- [ ] Eksik paketler: `web-push` ve `@slack/bolt` (HUD > Geliştirici & Ops > Bağımlılıklar). Kurulum yeni bağımlılık sayılır ve ayrı onay ister.

## 3. Anahtarlar (yalnızca HUD > Kurulum, onay penceresiyle)

- [ ] Gemini API anahtarı
- [ ] İsteğe bağlı: Pexels / Pixabay, Composio
- [ ] Eski bir commit'te bulunan lisans anahtarı: sağlayıcıda yenileyin. Git geçmişini yeniden yazmak ayrı onay ister.

## 4. OAuth / bağlayıcı etkinleştirme

- [ ] Google: Cloud Console'da Desktop OAuth istemcisi → HUD > Bağlantılar > Gmail/Takvim/Drive > Etkinleştir > Bağla (onay penceresi) → tarayıcıda izin.
- [ ] Notion/GitHub/Slack: Composio hesabı ve anahtarı → HUD > Bağlantılar > servis > Bağla (onay penceresi).
- [ ] Her servis için izin seviyesini seçin: salt-okunur → okuma+taslak → onaylı yazma.
- [ ] HUD > Operatör > Bağlayıcı izin denetimi temiz olmalı.
- [ ] YouTube kanal bağlama: ayrı onay. Yükleme ve yayın her seferinde ayrıca onaylanır.

## 5. Tailscale

- [ ] Bu bilgisayar ve telefon aynı tailnet'te.
- [ ] Yalnızca **Serve** kullanın; HUD > Uzak Erişim'deki komutu siz çalıştırın.
- [ ] `tailscale funnel status` → Funnel **kapalı** olmalı. Funnel açılmaz.
- [ ] Telefondan girişte tek kullanımlık eşleştirme kodu kullanın.

## 6. İsteğe bağlı modüller

- [ ] PC Use açılış oturumu Mergen ile otomatik gelir; masaüstü ekran/kontrol izinleri ve bulut tarayıcı içerik izni ayrı ayrı gözden geçirilir. Hassas eylemler onaylı kalır.
- [ ] Skill modları: HUD > Skill'ler > Release Gate > Yayınla > mod (onay penceresi).
- [ ] Shadow gözlemcisi kapsamları: HUD > Skill'ler (onay penceresi).
- [ ] Namespace: HUD > Gizlilik.
- [ ] Yerel LLM: yalnızca `MERGEN_LLM_DEV=1` ile başlatıp `/llm` üzerinden açık seçimle.
