# MERGEN OS — FEATURE STATUS REPORT · Voice Stabilization Sonrası Kontrollü Resume

> Değişmez (immutable) rapor. Sonradan düzeltme gerekirse dosyanın sonuna tarihli "Correction" bölümü eklenir.
> Kapsam: gecikmiş workflow'ların yalnız `next_run` alanının ilerletilmesi ve kill switch'in resmi guard yoluyla kapatılması.
> Bu görevde kod değişikliği, yeniden başlatma, migration, bağımlılık değişikliği ve dış eylem yoktur.

## Report header
- **Timestamp:** 2026-10-04 12:40
- **Phase:** Voice stabilization sonrası kontrollü resume — gecikmiş 7 workflow'un `next_run` ilerletmesi + kill switch kapatma + gözlem
- **Commit hashes:** kod değişikliği yok (HEAD `8456cdf`); bu rapor ve durum belgeleri tek belge commit'i
- **Baseline and final system state:** Mergen PID 5028 (2026-10-04 08:52:30 normal açılış) → aynı süreç, yeniden başlatılmadı. Portlar 3000/3100, 8012 (workspace-mcp), yerel ses sunucusu 8769 (PID 10504) aynı
- **Kill switch:** true (07:53:16, denetim #2037) → **false** (09:22:03, denetim #2039, resmi guard ucu)
- **Trader:** paper / enabled / grid BTCUSDT → aynı; ayar değişmedi. Kill switch kapandıktan sonra olağan çalışmasına döndü (paper emir #13, 11:01:31)
- **Scheduler/workflow state:** 82 satır / 18 etkin workflow; tanımlar değişmedi. 7 gecikmiş workflow'un yalnız `next_run` alanı bir sonraki olağan zamana alındı; gecikmiş 7 → 0. Telafi (catch-up) çalışması olmadı
- **External action count:** 0

## Overdue workflow inventory (09:05, kill switch açık)
| # | Workflow | Plan | Eski `next_run` | Yeni `next_run` | Tanım hash | Payload hash | Plan hash |
|---|---|---|---|---|---|---|---|
| 1 | Morning briefing | daily 09:00 | 2026-10-04 09:00:00 | 2026-10-05 09:00:00 | `11c127a53d78` | `11c618de4476` | `8fe8c68fec5e` |
| 17 | Inbox triage | daily 08:30 | 2026-10-04 08:30:00 | 2026-10-05 08:30:00 | `08d22c2cbbec` | `6e6da5ef04dd` | `679c0d251d32` |
| 19 | Günlük Dikey Sosyal Medya Videoları | daily 09:00 | 2026-10-04 09:00:00 | 2026-10-05 09:00:00 | `c01e58f52fbb` | `080873b6e17d` | `8fe8c68fec5e` |
| 21 | Haftalık Niş Odaklı Affiliate İçerik Üretimi | daily 09:00 | 2026-10-04 09:00:00 | 2026-10-05 09:00:00 | `8e82d9157fb3` | `3d21e08213d8` | `8fe8c68fec5e` |
| 22 | Haftalık YouTube SEO ve Büyüme Optimizasyonu | daily 08:00 | 2026-10-04 08:00:00 | 2026-10-05 08:00:00 | `159e3ddeb9f9` | `131faa603d25` | `f7bfd7761100` |
| 23 | Günlük Grid Trading Stratejileri (Paper/Demo) | daily 08:30 | 2026-10-04 08:30:00 | 2026-10-05 08:30:00 | `a8f52c0d741f` | `954fbfcf0a09` | `679c0d251d32` |
| 26 | Günlük Dikey Video Üretimi — 09:00 | daily 09:00 | 2026-10-04 09:00:00 | 2026-10-05 09:00:00 | `e73c836c576a` | `9c28bc2971ec` | `8fe8c68fec5e` |

- Hash tanımları: tanım = `next_run` dışındaki tüm sütunlar · payload = ad + prompt · plan = `daily_at` + `every_minutes` + `enabled`. Üç hash, yazımdan önce ve sonra her satırda aynıdır.
- `schedules` tablosunda araç listesi veya risk sınıfı sütunu yoktur; risk, araç çağrısı anında onay politikasıyla belirlenir. Bu görevde ikisi de değişmedi.

## computeNextRun proof
- Yeni değerler elle yazılmadı; zamanlayıcının kendi fonksiyonu `services/core/schedule-utils.js` `computeNextRun({daily_at, every_minutes}, now)` ile hesaplandı.
- Uygulama öncesi kontroller (biri başarısızsa yazım yapılmaz): çıktı `YYYY-MM-DD HH:MM:SS` biçiminde · şimdiden ileri · `daily_at` saatine eşit · plan tanımı mevcut.
- Gecikmiş küme, onaylanan kümeyle birebir aynı değilse betik durur (7 = 7).

## Only-next_run proof
- Tek işlem: `BEGIN IMMEDIATE` … `COMMIT`. Her satır için `UPDATE schedules SET next_run=? WHERE id=? AND next_run=? AND enabled=1`, `changes = 1` şartı.
- İşlem içinde tablo yeniden okundu: 7 satırda yalnız `next_run` farklı, diğer 75 satır bayt düzeyinde aynı; satır sayısı 82 → 82.
- Tablo tanım hash'i (`next_run` hariç tüm sütunlar): `18b9ebce0f9b` → `18b9ebce0f9b`. Tam tablo hash'i: `0b48e409bd79` → `e54a9ff04363`.
- Kill switch yazım boyunca `true` kaldı (ön koşul ve işlem içi kontrol). Uygulama zamanı 09:05:32.
- Değişmeyenler: workflow adı, prompt, plan, `enabled`, `last_run`, oluşturma zamanı; workflow ekleme/silme/devre dışı bırakma/yeniden adlandırma yok; yeni schedule/cron/arka plan işi yok.

## Backup and path gate
- Klasör: `backups/manual/2026-10-04-0905-pre-workflow-catchup-skip`
| Dosya | Boyut (B) | SHA-256 (ilk 16) |
|---|---|---|
| `mergen.db` | 3301376 | `38BE6CD1AA9FE64B` |
| `mergen.db-wal` | 791072 | `00A757B50EF45164` |
| `mergen.db-shm` | 32768 | `5D704B1B94FFCDEB` |
| `mergen.snapshot.db` | 3317760 | `81F09693D2CB111B` |
- Manifest boyut + SHA-256 eşleşti; snapshot `integrity_check` = ok; 79 tablo; snapshot'taki schedule hash'i `0b48e409bd79` (yazım öncesi değer).
- Açık yol kapısı: boş yol, `.`, `backups/manual`, `backups/manual/*`, önceki yedek klasörü ve `../../` → hepsi `exit 1` (6/6), modül yüklenmeden. Hedef klasör tam desen eşleşmesiyle ve tek sonuç şartıyla çözüldü.

## Kill switch release
- Önce: `true` (07:53:16, denetim #2037 `user/guard:kill true`).
- Kapatma: `POST /api/guard {"killSwitch":false}` (resmi guard ucu), 09:22:03. Denetim #2039 `user/guard:kill false`. Konsol: "Kill switch kapatildi, sistem devam ediyor."
- DB doğrudan düzenlenmedi; yeniden başlatma yapılmadı.

## Stability observation (kill switch kapalı, 90 sn, 10 sn aralık)
- Pencere 09:22:03 → 09:23:33, 10 ölçüm, fark: **yok**.
| Sayaç | Değer (baş = son) |
|---|---|
| approvals / skill factory onayı | 58 / 0 |
| proofs | 310 |
| audit | 2039 |
| commands / messages | 1511 / 2765 |
| trade_orders | 12 |
| scheduler çalıştırma kaydı | 1090 |
| schedule tanım hash'i / satır | `31f08df315a8` / 82 |
| content / failed / deferred | 56 / 30 / 0 |
| trend_seen / video başlatılan / ertelenen | 418 / 30 / 0 |
| LLM çağrı / token (gün) | 4 / 14933 |
| automation candidates | 0 |
| tablo sayısı | 79 |
| skill taslağı / intake klasörü | yok / yok |
- Yerel ses sunucusu günlüğü: +0 satır. `[TREND]`, `[WORKFLOW]`, `[STUDIO]`, `[ARAC]`, `[ONAY]`, `[VOICE]` konsol satırı yok.

## Trend Radar and video candidate evidence
- Trend Radar açık ve etkin: `GET /api/content-preflight/status` → `enabled: true`, `active: true`, `killSwitch: false`, `scoring: local`, `researchReason: CONTENT_BUDGET_UNCERTAIN`.
- Gözlem penceresindeki tarama (09:22:31): atlanmadı; `collected 0`, `candidates 0`, `deferred 0`, `started 0`. Yeni başlık gelmediği için canlı video adayı oluşmadı.
- Sonraki taramalar (12:34'e kadar): 1 yeni başlık görüldü (10:22:31, yerel puan 2, eşik 8 altı, `acted = 0`). Eşik üstü aday yok.
- Video kararı (durum ucu): `deferred` / `CONTENT_NARRATION_PROVIDER_REQUIRED`, `storyboard: false`, `render: false`, `publish: false`, `autoRetry: false`.
- **Sınır:** "video adayı ertelendi" davranışı bu pencerede canlı bir adayla gözlenmedi; kanıtı testler (`tests/content-preflight.test.js`) ve durum ucundaki politikadır.

## Zero-call evidence
| Çağrı | Gözlem (09:22:03 → 09:23:33) | 12:34'e kadar |
|---|---|---|
| Storyboard LLM | 0 (LLM çağrı 4 → 4) | 0 (içerik kaydı 56 → 56) |
| Render / alt süreç | 0 | 0 (`[STUDIO]` satırı yok) |
| TTS (Kokoro) | 0 (ses günlüğü +0) | 0 |
| Edge-TTS | 0 (önizleme adaptörü kapalı; video yolu engelli) | 0 |
| Export / publish / upload | 0 | 0 |
| Mesaj / connector / OAuth | 0 | 0 |
| Onay isteği | 0 (58 → 58) | 0 |

## After the observation window (09:23:33 → 12:34, salt-okunur)
- Olağan planlı 3 workflow çalıştı (telafi değil): #6 Daily Markets video 09:30, #16 CRM follow-ups 10:00, #7 Daily AI video 12:30. Denetim #2040–#2042.
- Üçünde de ajan araç çağırmadı ve "iş akışını oluşturabilmem için saat belirtmeniz gerekiyor" yanıtını verdi; yani `studio_create` çağrılmadı, ön kontrol tetiklenmedi, içerik kaydı oluşmadı. Bu yanıt 2026-10-01'den beri 19 kez görülen eski bir davranıştır; bu görevden kaynaklanmaz ve bu görevde düzeltilmedi.
- LLM: 3 çağrı (workflow başına 1, `gemini-2.5-flash`); gün toplamı 4 → 7.
- Trader: paper emir #13 (grid, BTCUSDT, satış, 11:01:31). Mod `paper`; gerçek emir yok.
- Bekçi (watchdog): yerel model portu yanıt vermediği için mevcut zamanlanmış görevi çalıştırmayı her 10 dakikada denedi ve her seferinde başarısız oldu. Eski davranış; bu görevde dokunulmadı.
- Onay 58, proof 310, tablo 79, schedule tanım hash'i `31f08df315a8`: değişmedi. Gecikmiş workflow: 0.

## ACTIVE — Production Ready
| Feature | State |
|---|---|
| Kill switch (resmi guard ucu, denetim kaydı) | Kapalı; açma/kapama denetimli çalışıyor |
| Zamanlayıcı | Çalışıyor; gecikmiş workflow yok |
| İçerik ön kontrolü / maliyet kapısı | Canlı (`content-preflight/1`) |
| Trend Radar | Açık; yerel puanlama; video adayları ertelenir |

## ACTIVE — Sandbox / Local Only
| Feature | State |
|---|---|
| Kokoro yerel önizleme | Yalnız açık HUD önizlemesi; bu görevde çağrılmadı |
| Trader | paper |

## IN PROGRESS
| Feature | Remaining |
|---|---|
| — | Bu görev kapsamında açık iş yok |

## PLANNED — Not Implemented
| Feature | Dependency |
|---|---|
| Render için onaylı ses sağlayıcısı | Ayrı karar |
| Maliyet bütçesi tanımı | Ayrı karar (tanımsızken LLM puanlaması yapılmaz) |
| Planlı workflow'larda ajanın görevi yanlış yorumlaması | Ayrı inceleme ve karar |

## EXPLICITLY EXCLUDED
| Feature | Reason |
|---|---|
| Edge-TTS (önizleme adaptörü, yedek yol) | Karar B; açılmadı |
| Video seslendirme / render / export / publish | Engelli |
| Telafi (catch-up) çalıştırması | Kullanıcı kararıyla atlandı |
| Faz 2, yeni TTS/STT sağlayıcısı, workflow genişletmesi | Bu görevin dışında |

## Tests
- `npm run test:report`: 375 / 375 geçti, 0 başarısız (kill switch kapatılmadan önce).
- Belge commit'i öncesi belge testleri yeniden çalıştırıldı.

## Secret scan
- `--repo`: 0 bulgu (622 dosya) · `--staged` (belge commit'i): 0 bulgu.

## License state
- Değişiklik yok. Yeni model, paket veya sağlayıcı eklenmedi.

## Risk
- Atlanan 7 workflow bugün çalışmadı; ilk çalışmaları 2026-10-05 olağan saatlerinde.
- Planlı workflow'lar şu an görevlerini yerine getirmiyor (ajan yanlış yorumluyor); her çalışma 1 LLM çağrısı harcıyor.
- Bütçe tanımsız (`uncertain`): Trend Radar LLM puanlaması yapmaz; workflow LLM çağrıları bu kapıdan geçmez.

## Approval requirements
- Kill switch'in yeniden açılması, `next_run` geri alma, video/ses sağlayıcısı açma, workflow tanımı değişikliği: ayrı açık onay.

## Known limitations
- Canlı video adayı gözlenmedi (yeni eşik üstü başlık gelmedi).
- Ertelenen adayların neden kodu yalnız bellekte tutulur.

## Rollback
- `next_run` (yalnız değer hâlâ yeni değerse etkiler; kill switch açıkken uygulanmalı, aksi halde ilgili workflow hemen çalışır):
```sql
UPDATE schedules SET next_run='2026-10-04 09:00:00' WHERE id=1  AND next_run='2026-10-05 09:00:00';
UPDATE schedules SET next_run='2026-10-04 08:30:00' WHERE id=17 AND next_run='2026-10-05 08:30:00';
UPDATE schedules SET next_run='2026-10-04 09:00:00' WHERE id=19 AND next_run='2026-10-05 09:00:00';
UPDATE schedules SET next_run='2026-10-04 09:00:00' WHERE id=21 AND next_run='2026-10-05 09:00:00';
UPDATE schedules SET next_run='2026-10-04 08:00:00' WHERE id=22 AND next_run='2026-10-05 08:00:00';
UPDATE schedules SET next_run='2026-10-04 08:30:00' WHERE id=23 AND next_run='2026-10-05 08:30:00';
UPDATE schedules SET next_run='2026-10-04 09:00:00' WHERE id=26 AND next_run='2026-10-05 09:00:00';
```
- Kill switch'i yeniden açma: HUD'deki kill switch düğmesi veya `POST /api/guard {"killSwitch":true}`.
- Kod (stabilizasyon): `git revert 8456cdf d7919e5 514dda1`, ardından resmi yeniden başlatma.
- Tam geri dönüş: yukarıdaki yedek klasörü (Mergen kapalıyken).

## No-change guarantees
- Trader ayarları, zamanlayıcı genel ayarları, Faz 3 kapsamı, Skill Factory (taslak yok, araç çalıştırılmadı), onay politikası, 38 skill, connectors, OAuth, DB şeması (79 tablo), bağımlılıklar ve lockfile, workflow tanımları: değişmedi.
- Önizleme tıklaması, `/api/tts` veya `/api/voice` POST, gerçek sentez, render/export/publish testi: yapılmadı.

## Next safe phase
- Görev tamamlandı; otomatik başlayan bir sonraki adım yok. Açık kararlar: render için ses sağlayıcısı, maliyet bütçesi, planlı workflow'ların yanlış yorumlanması.
