# MERGEN OS — FEATURE STATUS REPORT · %9 kota final sprinti

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Altı adımdan üçü teslim edildi (1, 2, 6); üçü yapılmadı (3, 4, 5). OAuth, yükleme, yayın, mesaj, ödeme, trade veya bağlayıcı yazımı yok. Mergen yeniden başlatılmadı.

## Report header
- **Timestamp:** 2026-10-06
- **Phase:** %9 kota final sprinti — Kokoro doğrulama ve düzeltme, manifesto commit hook'u, workflow maliyet atfı
- **Commit hashes:** bu raporu içeren commit ve hemen önceki kod commit'i (kesin değerler git geçmişinde)
- **Baseline and final system state:** Mergen PID 22736 (2026-10-06 06:15:07, `0f3ed2b` koduyla) — yeniden başlatılmadı; bu sprintin kodu canlıda yüklü değil. Port 3000. Kokoro ses sunucusu kapalı (deneme sırasında iki kez ≈2 sn açılıp kapatıldı).
- **Kill switch:** false → false
- **Trader:** paper / enabled → aynı; emir 15 → 15
- **Scheduler/workflow state:** 82 satır / 18 etkin; tanımlar değiştirilmedi
- **External action count:** 0

## Scope delivered versus requested
| Adım | Durum |
|---|---|
| 1. Kokoro otomatik başlatmayı canlıda doğrula | **Kısmen.** Çalışma zamanı gerçek sunucuyla Mergen dışında doğrulandı ve bir hata düzeltildi. Mergen içinden otomatik başlatma doğrulanmadı (yeniden başlatma yok) |
| 2. Manifesto otomasyonu | **Yapıldı.** `post-commit` hook'u kuruldu. "Durum değişti → ayrı commit" yolu canlıda tetiklenmedi (durum değişmedi) |
| 3. YouTube bağlamayı araca, onay kuyruğuna ve HUD formuna bağla | **Yapılmadı** |
| 4. Analitik/yorum amaçlarını HUD'dan etkinleştir | **Yapılmadı** |
| 5. Paper sözleşmesini trader'a bağla | **Yapılmadı** |
| 6. Workflow maliyet atfı | **Yapıldı** (ölçüm + `GET /api/workflow-cost`); HUD sayfası yok |

Yapılmayan adımların nedeni: her biri dış etkili bir aracın veya çalışan paper motorunun davranışını değiştirir, yeni HUD formları ve 12 dilli çeviri satırları ister; kalan kota ile test edilmiş biçimde tamamlanamazdı. Yarım bırakmak yerine başlanmadı.

## ACTIVE — Production Ready
- Manifesto commit hook'u (yerel `.git/hooks/post-commit`; izlenen kopya `scripts/hooks/post-commit`).

## ACTIVE — Sandbox / Local Only
- YouTube bağlama, amaç şablonları ve paper oturum sözleşmesi: hâlâ araçlara bağlı olmayan saf modüller.

## IN PROGRESS
- Kokoro otomatik başlatma ve workflow maliyet atfının canlıya alınması: Mergen'in yeniden başlatılmasını bekliyor.

## PLANNED — Not Implemented
- Adım 3, 4 ve 5'in tamamı.
- Workflow maliyeti için HUD sayfası; girdi/çıktı, yeniden deneme ve sapma ölçümleri.

## EXPLICITLY EXCLUDED
- OAuth bağlantısı, yükleme, yayın, sosyal eylem, e-posta, DM, ödeme, trade, paper oturumu başlatma, bağlayıcı yazımı, kendi kodunu değiştirme.
- Yeni bağımlılık, model, ikili dosya, DB tablosu; zamanlanmış görev veya servis.

## Tests
- `tests/quota-sprint.test.js`: 8 → 10 test (model doğrulanamazsa hazır sayılmaz; workflow maliyet atfı).
- Tam paket: 503/503.
- Gerçek sunucu denemesi (test paketi dışında, tek seferlik): `ready`, `model_verified: true`, 9 dil; durdurma sonrası port kapalı.

## Secret scan
- Her commit öncesi staged tarama ve depo geneli tarama: temiz.

## License state
- Değişmedi. `package.json` ve lockfile değişmedi.

## Risk
- Zamanlayıcı ve LLM katmanına birer satırlık ölçüm çağrısı eklendi; ölçüm hataları yutulur, ancak bu iki çekirdek dosya canlıda bu değişiklikle henüz çalışmadı.
- Hook her commit'ten sonra çalışan Mergen'e bir GET isteği yapar ve durum değiştiyse kendiliğinden commit atar; istenmezse `.git/hooks/post-commit` silinir.

## Approval requirements
- Değişmedi.

## Known limitations
- Workflow dışındaki LLM çağrıları atfedilmez; maliyet tahmindir.
- Hook sürümlenmez; başka bir kopyada elle kurulması gerekir.

## Rollback
- Kod: ilgili commit için `git revert <commit>`. Hook: `.git/hooks/post-commit` dosyasını silmek. Ölçüm kayıtları `ops_state` içinde `workflowCost:` anahtarlarıdır; kendiliğinden 14 günde düşer.

## No-change guarantees
- Video kapıları, ses politikası, YouTube amaç tanımları, trader, zamanlama tanımları, bütçe sınırları, vault, `.env` ve DB şeması değişmedi.

## Next safe phase
- Yok (otomatik başlamaz). Kullanıcı kararı gerektirenler: Mergen'in yeniden başlatılması; Adım 3–5 için ayrı geliştirme kararı.

## Correction — 2026-10-06
- Kod commit'i `f7cd4be`, `scripts/capability-manifesto.js` dosyasını sözdizimi hatasıyla içeriyordu (şablona eklenen not ters tırnakları kaçırmıyordu); o commit'te bir test başarısızdı ve hook sessizce hiçbir şey yapmadı. Bu düzeltmeyi içeren commit hatayı giderir; tam paket bu commit'te 503/503.
- Sprint commit'leri: `f7cd4be` (kod), `016cf0b` (belgeler) ve bu düzeltme commit'i.
