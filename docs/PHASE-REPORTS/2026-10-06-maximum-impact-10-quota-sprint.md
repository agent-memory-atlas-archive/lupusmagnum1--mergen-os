# MERGEN OS — FEATURE STATUS REPORT · %10 kota sprinti

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Beş adım kod ve sözleşme olarak teslim edildi; altıncı (isteğe bağlı) adım yapılmadı. OAuth, yükleme, yayın, mesaj, ödeme, trade veya bağlayıcı yazımı yok. Mergen yeniden başlatılmadı.

## Report header
- **Timestamp:** 2026-10-06
- **Phase:** %10 kota sprinti — Kokoro otomatik başlatma, yetenek manifestosu, YouTube yükleme bağlama, analitik/yorum amaç şablonları, paper oturum sözleşmesi
- **Commit hashes:** bu raporu içeren commit ve ondan önceki üç sprint commit'i (kesin değerler `docs/IMPLEMENTATION-STATUS.md` ve git geçmişinde)
- **Baseline and final system state:** Mergen PID 22736 (2026-10-06 06:15:07, `0f3ed2b` koduyla) — yeniden başlatılmadı; yeni kod canlıda yüklü değil. Port 3000; Kokoro ses sunucusu kapalı.
- **Kill switch:** false → false
- **Trader:** paper / enabled → aynı; emir 15 → 15
- **Scheduler/workflow state:** 82 satır / 18 etkin; değiştirilmedi
- **External action count:** 0

## Scope delivered versus requested
| Adım | Durum |
|---|---|
| 1. Kokoro otomatik başlatma | **kodda** (`services/kokoro-runtime.js`, `app.js` bağlantısı). Gerçek sunucuyla denenmedi; yeniden başlatma bekliyor |
| 2. Yetenek manifestosu | **yapıldı** (üretici + ilk dosya). Otomatik commit/hook **kurulmadı**: betik elle çalıştırılır |
| 3. YouTube private yükleme bağlama | **sözleşme yapıldı**; yükleme aracına bağlı değil |
| 4. Analitik/yorum amaçları | Şablonlar **yapıldı**; amaçlar etkin değil; ayrı HUD izin ekranı ve adaptör **yok** |
| 5. Paper oturum onay sözleşmesi | **sözleşme yapıldı**; trader'a bağlı değil |
| 6. Workflow maliyet ölçümü (isteğe bağlı) | **yapılmadı** |
| Yeniden başlatma, 15 dk gözlem, canlı tarayıcı doğrulaması | **yapılmadı** (HUD sayfası değişmedi; yeniden başlatma kullanıcıya bırakıldı) |

## ACTIVE — Production Ready
- Yetenek manifestosu üreticisi (`node scripts/capability-manifesto.js`; yalnız GET, yalnız yerel adres).

## ACTIVE — Sandbox / Local Only
- YouTube bağlama, amaç şablonları ve paper oturum sözleşmesi: saf modüller; hiçbir araç bunları henüz çağırmıyor.

## IN PROGRESS
- Kokoro otomatik başlatmanın canlıya alınması: Mergen'in yeniden başlatılmasını bekliyor.

## PLANNED — Not Implemented
- Bağlama şablonunun `youtube_publish` aracına ve onay kuyruğuna bağlanması.
- Analitik ve yorum adaptörleri; amaçları etkinleştiren ayar; ayrı izin ekranı.
- Paper sözleşmesinin trader'a bağlanması (oturum başlat/bitir, emir sayacı).
- Workflow başına maliyet ve süre ölçümü.
- Manifesto için commit sonrası otomasyon.

## EXPLICITLY EXCLUDED
- OAuth bağlantısı, yükleme, herkese açık veya liste dışı yayın, sosyal eylem, e-posta, DM, ödeme, gerçek trade, paper oturumu başlatma, bağlayıcı yazımı, kendi kodunu değiştirme.
- Yeni bağımlılık, model, ikili dosya, DB tablosu; zamanlanmış görev veya servis.

## Tests
- Yeni: `tests/quota-sprint.test.js` (8 test): Kokoro başlatma/sağlık/sabit komut/ortam; başlatmama koşulları; 3 yeniden başlatma sınırı ve SIGTERM→SIGKILL; log döndürme ve `app.js` bağlantısı; manifesto tutarlılığı ve en az fark; bağlama kuralları; private şablon ve amaç sınırları; paper sözleşmesi.
- Tam paket sonucu ve secret taraması: commit iletilerinde ve son oturum raporunda.
- `tests/f4-longform-pipeline.test.js` alt süreç sayacı korunuyor.

## Secret scan
- Her commit öncesi staged tarama ve depo geneli tarama: temiz.

## License state
- Değişmedi. `package.json` ve lockfile değişmedi.

## Risk
- Kokoro otomatik başlatma gerçek sunucuyla ilk kez bir sonraki açılışta çalışacak; sorun olursa `MERGEN_KOKORO_AUTOSTART=0` ile kapatılır.
- Model yüklemesi sürerken sağlık denetimi 120 sn bekler; bu süre aşılırsa süreç sonlandırılır ve `failed` olur.
- Sözleşmeler araçlara bağlı olmadığı için bugün hiçbir davranışı zorlamaz.

## Approval requirements
- Değişmedi. Yeni şablonlar mevcut onay kuyruğu için hazırlanmıştır; yeni onay katmanı eklenmedi.

## Known limitations
- İlk canary videosu "yalnız yerel inceleme" olduğu için ayrı yükleme kararı olmadan bağlanamaz.
- Mevcut paper motoru sürekli çalışır; oturum sözleşmesi ona uygulanmıyor.
- Manifesto, Mergen çalışmıyorsa güncellenmez (betik hata koduyla çıkar, dosyaya dokunmaz).

## Rollback
- Her sprint commit'i için `git revert <commit>`; veri değişikliği yok.

## No-change guarantees
- Üç video kod kapısı, ses politikası, YouTube amaç tanımları, trader, zamanlama tanımları, vault, `.env` ve DB şeması değişmedi.

## Next safe phase
- Yok (otomatik başlamaz). Kullanıcı kararı gerektirenler: Mergen'in yeniden başlatılması; YouTube kanal bağlantısı; canary videosu için yükleme kararı.

## Correction — 2026-10-06
- "Commit hashes" alanı: sprint iki commit içerir — `aca3377` (kod + testler) ve `943495d` (belgeler); "üç sprint commit'i" ifadesi yanlıştır. Tam test paketi 501/501; staged ve depo geneli secret taraması 0 bulgu.
