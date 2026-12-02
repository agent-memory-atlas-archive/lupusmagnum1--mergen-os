# Ölü kod adayları (2026-11-11)

Yalnız liste. **Hiçbir dosya silinmedi**; silme kullanıcının açık onayıyla yapılır (CLAUDE.md §3), onaydan sonra her silme ayrı commit ve `git revert` ile geri alınabilir.

Yöntem: `services/` altındaki her `.js` dosyasının adı, depodaki tüm kod, betik, HTML ve yapılandırma dosyalarında arandı (`tests/` ve `docs/` hariç). Kodda çağıranı olmayanlar aşağıda. `hud/routes-*.js` dosyaları `services/hud-server.js` içindeki `ROUTE_MODULES` listesinden, `core/render-guard.js` ise `scripts/restart-mergen.ps1` içinden yüklendiği için **canlıdır**; listede yoktur.

## A. Hiçbir yerden çağrılmıyor, testi de yok

| Dosya | Ne | Son değişiklik | Öneri |
|---|---|---|---|
| `services/core/vector-store.js` | sqlite-vec vektör deposu | 2026-10-23 | **Sil.** CLAUDE.md §6 vektör veritabanı kurulmasın diyor; çağıran yok. **Silindi 2026-11-11 (kullanıcı kararı).** |

## B. Yalnız kendi testi çağırıyor (çalışma zamanında kullanılmıyor)

| Dosya | Ne | Son değişiklik | Öneri |
|---|---|---|---|
| `services/operator/routine-hunter.js` | Tekrarlanan eylemleri sabit akışa öneren n-gram avcısı | 2026-10-29 | **Bağla ya da sil.** Ö1 (zamanlanmış işler → sabit akış) için doğal aday; Ö1'de bağlanmazsa silinsin. |
| `services/operator/sentinel.js` | "Proaktif nöbetçi" radarları | 2026-10-29 | **Sil.** Öneri kartları (`operator/suggestions.js`) ve sağlık taraması aynı işi canlıda yapıyor. **Silindi 2026-11-11 (kullanıcı kararı).** |
| `services/youtube-readonly.js` | YouTube analitik/yorum salt-okunur adaptörü | 2026-10-06 | **Sil ya da Composio YouTube'a bırak.** YouTube istatistik 2026-10-20 kararıyla Composio üzerinden. |
| `services/voice/benchmark-plan.js` | Ses paketi kıyas planı (sentez yapmaz) | 2026-10-04 | **Sil.** Ses seçimi Supertonic + Kokoro olarak kesinleşti. **Silindi 2026-11-11 (kullanıcı kararı).** |
| `services/voice/pronunciation.js` | Telaffuz sözlüğü sözleşmesi | 2026-10-04 | **Tut ya da sil (karar).** Yalnız `benchmark-plan.js` çağırıyor; STT düzeltme sözlüğü ayrı (`voice/stt-corrections.js`). |
| `services/voice/kokoro-manifest.js` | Kokoro dosya SHA-256 doğrulayıcı (JS kopyası) | 2026-10-04 | **Sil.** Aynı doğrulama `studio/voice.py` içinde model yüklenmeden önce canlıda yapılıyor. **Tutuldu 2026-11-11:** liste yanlıştı; `kokoro-only`, `voice-live-gate`, `voice-queue` testleri model doğrulama güvenlik kontrolü olarak kullanıyor. |
| `services/governance/model-registry.js` | Model/lisans kaydı (zorlama kapalı) | 2026-10-02 | **Tut (bilinçli).** Lisans uyumu lansman için gerekli olabilir; zorlama Faz 1'de açılacaktı. |
| `services/governance/sandbox-paths.js` | Kum havuzu yol doğrulayıcı | 2026-10-02 | **Tut ya da sil (karar).** Hiçbir hat kullanmıyor; kum havuzları kendi yol denetimlerini yapıyor. |
| `services/trade/risk-plane.js` | Trade risk düzlemi (Faz T3, saf hesap) | 2026-10-10 | **Tut (bilinçli).** CLAUDE.md §4'te listelidir; gerçek emir adaptörü (T2) yazılırsa zorunlu kapı olacak. |

## Özet

- Silinmesi önerilen: 6 dosya (`vector-store`, `sentinel`, `youtube-readonly`, `benchmark-plan`, `kokoro-manifest`, ve Ö1'de bağlanmazsa `routine-hunter`), testleriyle birlikte.
- Bilinçli tutulan: `model-registry`, `risk-plane`.
- Karar bekleyen: `pronunciation`, `sandbox-paths`.
