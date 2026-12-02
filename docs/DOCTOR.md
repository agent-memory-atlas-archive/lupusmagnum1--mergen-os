# Mergen Doctor (`scripts/mergen-doctor.js`)

Salt-okunur yerel tanı ve sağlık aracıdır. Mergen açıkken canlı uçları, kapalıyken dosya kontrollerini okur; hiçbir ayar veya veriyi değiştirmez.

## Kullanım

```powershell
node scripts/mergen-doctor.js
node scripts/mergen-doctor.js --json
```

## Denetlenen Alanlar
- HUD portu (`3000`) ve `/api/status`
- Kill switch ve Duraklat (`/duraklat`) durumu
- Çalışan / bekleyen işler (`/api/jobs`) ve yarıda kalan işler (`/api/interrupted`)
- Son test raporu (`data/reports/tests-latest.json`)
- Son doğrulamalı yedek yaşı (`backups/manual/*/manifest.json`)
- Dosya dizini ve Business modülü özet sayıları
- Son günlük hata satırları (en fazla 120 karakter, gizli değer redaksiyonlu)
- Boş disk alanı ve commit'lenmemiş git dosya sayısı

## Çıkış Kodları
- `0`: Tüm kontroller **TAMAM**
- `1`: En az bir **UYARI**, **HATA** yok
- `2`: En az bir **HATA**
