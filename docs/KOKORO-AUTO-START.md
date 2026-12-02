# Kokoro otomatik başlatma

> Durum (2026-10-06): kodda; **canlıda Mergen yeniden başlatılınca etkinleşir.**

## Ne yapar
Mergen açılırken `services/kokoro-runtime.js`, yerel ses sunucusunu (`studio/voice.py serve`, yalnız `127.0.0.1:8769`) alt süreç olarak başlatır ve izler. Sunucu yalnız dinler; her sentez isteği yine ses politikasından ve onay kapılarından geçer. Yedek sağlayıcı yoktur.

| Kural | Değer |
|---|---|
| Başlatma | `bootStep('kokoro')`; komut sabit: Studio Python + `-u voice.py serve`; kabuk yok; ortam yalnız izinli değişkenler |
| Zaten çalışan sunucu | İkinci süreç açılmaz (`external`) |
| Sağlık | `GET /health` (2,5 sn); hazır olana kadar 2 sn aralıkla, en çok 120 sn |
| Çökme | En çok **3** yeniden başlatma, aralarında **10 sn**; sonra `failed` (`KOKORO_RESTART_LIMIT_REACHED`) |
| Durdurma | `stop()`: sonlandır → 5 sn → zorla. Mergen kapanırken alt süreç hemen sonlandırılır |
| Log | `logs/kokoro-server.log`, 10 MB'ta döner, 5 dosya (git dışı) |
| Başlamaz | Test modu, kill switch açık, `MERGEN_KOKORO_AUTOSTART=0`, Python ortamı veya betik yok |
| HUD | `/capabilities` Kokoro satırı: sağlık canlı ölçülür; sunucu yanıt vermiyorsa otomatik başlatma durumu engel metninde görünür |

## Sınırlar
- Windows'ta `kill()` süreci doğrudan sonlandırır; "nazik" aşama pratikte anlıktır.
- Zamanlanmış görev, servis veya daemon oluşturulmaz. Bekçi'deki "Voice" hedefi kayıtsız görev olduğu için yalnız gözlenir; iki mekanizma çakışmaz.
- Gerçek sunucuyla uçtan uca başlatma **bu görevde denenmedi** (canlı süreç yeniden başlatılmadı); testler sahte süreç ve sahte sağlık ucu kullanır.

## Kapatma
Ortam değişkeni `MERGEN_KOKORO_AUTOSTART=0` ile başlatma kapanır (ardından Mergen yeniden başlatılır). Geri alma: ilgili commit'in `git revert`'i.

## Güncelleme — 2026-10-06: gerçek sunucuyla doğrulama ve düzeltme
- Çalışma zamanı, Mergen dışında tek seferlik bir denemeyle **gerçek** ses sunucusuna karşı çalıştırıldı (başlat → `GET /health` → durdur; sentez yok): durum `ready`, `model_verified: true`, 9 dil, ≈2 sn; durdurma sonrası port kapalı; `logs/kokoro-server.log` oluştu.
- Bu denemede bulunan hata düzeltildi: ortamdaki `MERGEN_HOME` alt sürece aktarıldığında model kökü yanlış çözülüyor ve model doğrulanamıyordu. Artık `KOKORO_DIR` açıkça verilir (ayar yoksa bilinen skills kökünde `studio/kokoro`).
- Yeni kural: sunucu açılır ama model doğrulanamazsa hazır **sayılmaz**; süreç durdurulur ve yeniden denenmez (`VOICE_MODEL_UNVERIFIED`).
- **Mergen içinden otomatik başlatma hâlâ doğrulanmadı**: çalışan süreç bu koddan önce başlatılmıştı ve yeniden başlatılmadı.
