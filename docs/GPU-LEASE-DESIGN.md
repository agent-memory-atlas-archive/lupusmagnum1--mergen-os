# Mergen OS — GPU Kira Yöneticisi (Tasarım)

> **Durum: yalnızca tasarım (P0).** Çalışma zamanı kodu yazılmadı. Mevcut `schtasks /End` + `taskkill llama-server`
> davranışı **değiştirilmedi**. Bu tasarımın uygulanması ayrı ve açık kullanıcı onayı gerektirir (CLAUDE.md §3:
> Windows zamanlanmış görev ve çalışan süreç davranışı).

## 1. Neden
- Donanım: GTX 1650, **4 GB VRAM**, 15,4 GB RAM. Aynı anda yalnızca bir ağır GPU kiracısı sığar.
- Bugünkü çözüm (`studio/studio.py` `llm_pause`): FLUX görsel üretiminden önce
  `schtasks /End /TN "Mergen Yerel Model"` ve `taskkill /F /IM llama-server.exe`, bitince `schtasks /Run`.

### Mevcut davranışın riskleri
1. **Süreç öldürme:** `taskkill /F` yerel modeli yanıt ortasında keser; yarım istekler hata alır, durum kaybolur.
2. **İşletim sistemi düzeyi değişiklik:** zamanlanmış görev durdurma/başlatma uygulama içinden yapılır; denetim kaydı yok.
3. **Yeniden başlatma garantisi yok:** studio hata ile çıkarsa `schtasks /Run` çağrılmayabilir → yerel model kapalı kalır.
4. **Koordinasyon yok:** başka GPU kiracıları (gelecekte Chatterbox, Real-ESRGAN) bu düzeni bilmez; çakışma OOM ile sonuçlanır.
5. **Gözlemlenebilirlik yok:** HUD, GPU'yu kimin tuttuğunu göremez.

## 2. Kurallar
- **Tek ağır kiracı:** aynı anda en fazla bir ağır GPU kirası.
- **Ağır kiracılar:** `llama-server` (yerel LLM), FLUX/stable-diffusion.cpp, Chatterbox (Faz 1), Real-ESRGAN ve gelecekteki görsel düzenleme modelleri (Faz 2).
- **CPU yolu kira almaz:** Kokoro/Piper sohbet sesi, faster-whisper (CPU), Vosk, OCR.
- **Süreç öldürme yok ilkesi:** yönetici hiçbir süreci öldürmez. Kiracı kirayı kendisi bırakır; yerel LLM işbirlikçi
  olarak modeli boşaltır (uygulama fazında llama-server'ın desteklediği boşaltma/yeniden yükleme yolu doğrulanacak).

## 3. API taslağı (Node, süreç içi; ağ ucu yok)
```js
const lease = await gpu.acquire({
  tenant: 'flux',            // kayıtlı kiracı adı
  priority: 'batch',         // interactive | batch | background
  vramMB: 3800,              // beyan
  timeoutMs: 15 * 60e3,      // kira süresi üst sınırı
  signal,                    // AbortSignal: kuyrukta beklerken iptal
});
try { /* GPU işi */ } finally { lease.release(); }
gpu.status();                // { holder, since, queue:[{tenant,priority,waitingMs}], lastReleases:[…] } — salt-okunur
```

## 4. Öncelik sınıfları ve kuyruk
| Sınıf | Örnek | Not |
|---|---|---|
| `interactive` | Kullanıcının beklediği sohbet işi (GPU'lu ses gerekiyorsa) | Kuyruğun başına; mevcut kiracıyı **öldürmez**, bırakmasını bekler |
| `batch` | FLUX görsel, Chatterbox seslendirme | FIFO |
| `background` | Ön ısıtma, önbellek | Yalnız GPU boşsa |

- **Adalet:** aynı kiracı art arda en fazla N kira (ör. 3) alır; bekleyen başka sınıf varsa sıra devredilir.
- **Zaman aşımı:** kira süresi dolunca kiracıya iptal sinyali gönderilir; zorla sonlandırma yok, olay denetime yazılır.
- **İptal:** kuyrukta bekleyen istek `AbortSignal` ile iptal edilir.

## 5. Bayat kilit kurtarma
- Kira kaydı: `{ tenant, pid, startedAt, heartbeatAt }`. Kiracı periyodik heartbeat gönderir.
- Heartbeat 2 periyot gelmezse ve sahip `pid` artık yoksa kira **bayat** sayılır ve serbest bırakılır.
  Süreç hâlâ çalışıyorsa sonlandırılmaz; HUD'da "takılı kira" uyarısı gösterilir, kullanıcı karar verir.

## 6. CPU yedeği
- Sohbet sesi her zaman CPU motorlarıyla çalışır; GPU kirası beklemez.
- Batch iş kira alamazsa: kuyrukta bekler veya kullanıcı açıkça "CPU ile çalıştır" seçerse (yavaş) CPU'ya düşer.

## 7. Gözlemlenebilirlik (salt-okunur)
- HUD'da durum satırı: "GPU: boş / flux (2 dk) / kuyruk: chatterbox".
- Denetim olayları: `gpu:acquire`, `gpu:release`, `gpu:timeout`, `gpu:stale`. Eylem düğmesi yok.

## 8. Test çiftleri
- Sahte saat ve sahte kiracılarla saf durum makinesi testleri: sıra, öncelik, adalet, zaman aşımı, iptal, bayat kurtarma.
- Gerçek GPU, model veya süreç kullanılmaz.

## 9. Geçiş planı (uyumluluk)
1. **Aşama A (onaylı):** kira yöneticisi yalnızca gözlem modunda; mevcut `llm_pause` aynen çalışır, kira olayları kaydedilir.
2. **Aşama B (onaylı):** FLUX kira alır; `llm_pause` yalnızca kira yöneticisi yerel LLM'i işbirlikçi boşaltamazsa yedek olarak kalır.
3. **Aşama C (onaylı):** `taskkill`/`schtasks` yolu kaldırılır; yerel LLM boşaltma/yükleme kira ile yönetilir.
Her aşama ayrı commit, ayrı faz raporu ve `git revert` ile geri alınabilir.

## 10. Geri alma
- Aşama A/B/C commit'leri `git revert` ile geri alınır; mevcut `llm_pause` davranışı aşama C'ye kadar korunduğu için
  geri alma tek adımdır.

## 11. Onay kapısı
- Çalışma zamanı uygulaması, `studio/studio.py` değişikliği, zamanlanmış görev veya süreç davranışı değişikliği:
  **her biri ayrı açık kullanıcı onayı.** P0 yalnızca bu belgeyi ekler.
