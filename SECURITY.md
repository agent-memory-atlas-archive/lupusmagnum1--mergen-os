# Güvenlik politikası / Security policy

## Açık bildirme
Bir güvenlik açığı bulursanız **herkese açık issue açmayın**. GitHub'daki
**Security → Report a vulnerability** (özel güvenlik bildirimi) yolunu kullanın.
Bildirimde şunlar olsun: etkilenen dosya veya uç, yeniden üretme adımları,
olası etki. İlk yanıt hedefi 7 gündür.

Please do **not** open public issues for vulnerabilities. Use GitHub's private
**Security → Report a vulnerability** form with the affected file or endpoint,
reproduction steps and impact.

## Kapsam
- HUD sunucusu ve oturum koruması (`services/hud-server.js`, `services/core/session.js`)
- Onay kuyruğu, plan onayı, izin katmanları (`services/core/agent.js`, `plan-approval.js`, `action-permissions.js`)
- Kill switch, injection kalkanı, karantina (`services/core/guard.js`)
- Mergen Kasa ve hesap kasası (`services/operator/local-vault.js`, `accounts.js`)
- Nixy mobil uygulaması (`apps/nixy_mobile`) ve eşleştirme
- Telegram köprüsü, MCP sunucusu, yerel mağaza ve imzalı katalog

## Tasarım ilkeleri
Mergen yerel-önceliklidir ve fail-closed çalışır: belirsiz araç, uç nokta veya
hedef engellenir. Gizli değerler günlüğe, belgeye veya buluta gitmez; dış
içerik karantinaya girer; yan etkili her eylem onaydan geçer. Tailscale Funnel
hiçbir koşulda açılmaz. Ayrıntı: `docs/TAM-YETKI-PLANI.md`.

## Depoya girmeyenler
`.env`, `data/`, `vault/`, `logs/`, `backups/`, imza anahtarları (`*.jks`,
`key.properties`) ve derleme çıktıları (`dist/`) `.gitignore` ile dışarıda
tutulur. Commit öncesi staged diff'te gizli değer taraması yapılır.
