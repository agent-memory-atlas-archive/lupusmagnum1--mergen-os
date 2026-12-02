# Mergen OS - Core Manifesto

## 1. Phase-by-Phase Execution
Proje kesinlikle fazlara bölünerek ilerletilecektir. Bir fazın `healthChecks` (Sağlık Kontrolleri) ve `exitCriteria` (Çıkış Kriterleri) onayları geçmeden asla diğer faza geçilmeyecektir.

## 2. Security First
Secret'lar (API anahtarları, token'lar, şifreler vb.) asla prompt'a, git commit geçmişine veya loglara yazılmayacaktır. Tüm environment yönetimi `.env` üzerinden yapılacak ve Git tarafından `.gitignore` ile yoksayılacaktır. Yalnızca `.env.example` şablonları depolanacaktır.

## 3. Read-Only Default & Dry-Run
Sistem varsayılan olarak salt-okunur (read-only) ilerler. Her aksiyon (dosya yazma, silme, script çalıştırma) öncesinde kullanıcıya detaylı bir Plan (Dry-Run) sunulur. Kullanıcı onay verdikten sonra işlem gerçekleştirilir.

## 4. Local Execution
Uzak sunuculara (GitHub vb.) onay alınmadan veri gönderilmeyecektir. Tüm geliştirmeler, kullanıcının bilgisayarında yapılandırılan yerel (Windows/WSL) dizininde (`E:\MERGEN\mergen-os`) yürütülür.

## 5. Mergen HUD & Awareness
Sistem, kullanıcının o anki bilgisayar durumunu, aktif iş akışlarını, finansal verileri (crypto, polymarket vb.) ve logları görsel veya terminal tabanlı bir HUD (Heads-Up Display) üzerinden sürekli yansıtmalıdır. Sistem "kör" bir sohbet botu değil, çevresinin (Awareness) farkında olan bir işletim sistemidir.

## 6. Autonomous Expansion (MoneyPrinter & Arbitrage)
Mergen OS; mevcut açık kaynak projelere (örn. MoneyPrinter) veya 3. parti API'lere (Polymarket, Sosyal Medya) entegre olarak otonom sosyal medya yönetimi ve arbitraj/trading işlemlerini arka planda (Daemon/Flow) yürütebilir. Tüm bu dış etkileşimler (External Execution) `Approval Policy` (Onay Kuralları) ve `Budget Policy` (Bütçe/Risk) kalkanlarından geçmek zorundadır.
