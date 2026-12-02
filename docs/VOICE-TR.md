# Türkçe ses: tanıma ve konuşma

> Durum (2026-10-07): kodda ve gerçek modellerle doğrulandı; **HUD sayfası Mergen yeniden başlatılınca açılır** (`/voice-tr`). Mikrofonla uçtan uca deneme yapılmadı.

## Ne var
| Parça | Uygulama | Not |
|---|---|---|
| Türkçe konuşma tanıma | faster-whisper, çok dilli `small` modeli, dil `tr` olarak sabit | Zaten kuruluydu; indirme yapılmadı |
| Türkçe konuşma | Piper, `tr_TR-dfki-medium` | **Yeni kuruldu** |
| Betik | `studio/voice_tr.py` (`speak`, `transcribe`, `health`) | Ağ çağrısı yok; modeller çevrimdışı okunur |
| Sarmalayıcı | `services/voice-tr.js` | Sabit komut, kabuk yok, izinli ortam, 3 dk zaman aşımı, aynı anda tek istek |
| HUD | `/voice-tr`; `POST /api/voice-tr/transcribe`, `POST /api/voice-tr/speak` (yalnız yerel), `GET /api/voice-tr/health` | Kaydet → metin → isterseniz Mergen'e gönder → yanıt sesli okunur |

## Yeni kurulanlar (kullanıcı izniyle)
- `piper-tts` 1.8.0 (PyPI) Studio Python ortamına. **Lisans: GPL-3.0-or-later.** Mergen kodu Piper'ı içe aktarmaz; ayrı bir Python süreci olarak çalıştırır. Mergen dağıtılacaksa (ürünleştirme) bu lisans ayrıca değerlendirilmelidir.
- Ses modeli: `rhasspy/piper-voices` → `tr/tr_TR/dfki/medium` (≈63 MB), depo dışında `skills/studio/piper` altında. Ses modelinin kendi lisansı **doğrulanmadı**.
- `package.json` değişmedi; yeni npm paketi yok.

## Gizlilik ve sınırlar
- Ses kaydı bilgisayardan çıkmaz; geçici dosya her istekten sonra silinir; hiçbir şey saklanmaz.
- "Mergen'e gönder" dediğinizde **tanınan metin** mevcut komut yoluyla dil modeline (Gemini) gider; yanıt metni yerelde seslendirilir.
- Yalnız kullanıcının açık isteğiyle çalışır; otomatik dinleme, uyandırma sözcüğü veya arka plan kaydı yok.
- Test modunda ve kill switch açıkken çalışmaz. Ses en çok 8 MB, metin en çok 1500 karakter.
- **Kokoro ses politikasından ayrıdır ve onu değiştirmez:** mevcut sesli yanıt ve ses önizleme yollarında Türkçe hâlâ yalnız metindir. Bu sayfa ikinci, ayrı bir yoldur; iki yolun birleştirilmesi ayrı karar ister.

## Doğrulama
- Gerçek gidiş-dönüş (Piper → Whisper, Mergen sürecinden bağımsız), dört cümle: üçü birebir veya yalnız noktalama/büyük harf farkıyla tanındı; hatalar: "Mergen" → "Merdan", "randevum" → "Randevun". Tanıma ≈4–5 sn, seslendirme ≈3–4 sn (CPU).
- `tests/voice-tr.test.js` (4 test, sahte süreç): sabit komut, geçici dosya temizliği, sınırlar, kapılar, yerel route'lar.
- **Denenmeyenler:** gerçek mikrofon kaydı ve tarayıcı ses biçimleri (webm/opus), gürültülü ortam, gerçek insan sesi (yalnız sentetik ses tanındı), HUD sayfasının canlıda çalışması.

## Kaldırma
`pip uninstall piper-tts` ve `skills/studio/piper` klasörü; kod için ilgili commit'in `git revert`'i.
