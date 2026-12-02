# Mergen OS — Skill Factory v2 (Faz 4)

> **Yalnızca taslak.** Skill Factory, onaylı bir kullanıcı isteğiyle `workspace/skill-drafts/<ad>/` altına bir taslak
> skill iskeleti yazar, onu sandbox'ta değerlendirir ve sonucu kaydeder. Hiçbir taslak üretimde çalışmaz, kayda
> (registry) girmez, etkin/pasif moda geçmez, workflow/schedule oluşturmaz, araç/izin genişletmez.

## 1. Yetki modeli
```
Kullanıcı komutu → mevcut onay kuyruğu → onaylı taslak oluşturma → workspace/skill-drafts/<ad>/
→ sandbox değerlendirme → kapı (gate) sonucu → insan terfisi bekleniyor
```
Asla oluşmayan zincir: komut → üretim skill'i → aktif kayıt → workflow/schedule → araç/izin genişletme → dış eylem.

Kullanıcıya gösterilen tek sonuç:
```
Draft skill created.
Sandbox evaluation required.
Human promotion required before this skill can be used.
```
"Skill learned", "Skill activated", "Ready for autonomous use" gibi ifadeler kullanılmaz.

## 2. Taslak dizini standardı (v2)
```
workspace/skill-drafts/<ad>/
├── .factory-state.json   yaşam döngüsü durumu (dosya tabanlı; DB tablosu yok)
├── SKILL.md              amaç, önerilen yetenek, risk notu, "Draft only / Sandbox evaluation required / Human promotion required"
├── skill.json            v1 manifest (defaultMode=disabled, risk read/internal, testModeBehavior=block)
├── policy.json           v1 politika (network=false, fsWrite=false, cloudLLM=false, allowedModules=[])
├── provenance.json       niyet hash'i, oluşturma zamanı, factory sürümü, kaynak sınıfı, gerekli onaylar, geri alma, dosya hash'leri
├── deps.json             runtime=node, packages=[] (paket kurulumu yok)
├── fixtures/             yalnızca sentetik girdiler
├── evals/                beklentiler (fixture'a bağlı; araç çağrısı olmamalı)
├── evidence/             değerlendirme ve kapı sonuçları (tek yazılabilir çıktı alanı)
├── CHANGELOG.md
└── handler.js            pasif şablon: DRAFT_ONLY_NOT_EXECUTABLE
```
- Şema: `config/skill-factory.schema.json`. Doğrulayıcı: `services/skills/manifest-v2.js`.
- v2 doğrulaması **yalnızca** klasörde `SKILL.md` ve `.factory-state.json` birlikte varsa uygulanır. `skills/` altındaki
  38 üretim skill'inin v1 davranışı (bilinmeyen alan reddi dahil) değişmez.
- Yasak dosya türleri: Python, ikili, kabuk/betik, paket bildirimleri (`package.json`, `requirements.txt` …), sembolik bağlantı.

## 3. Yaşam döngüsü (`services/skills/factory/lifecycle.js`)
Durumlar: `gap_detected · research_planned · drafted · sandboxed · evaluated · gate_passed · awaiting_approval ·
released_passive · active_read_internal · deprecated · revoked`

Bu fazda izinli geçişler:
```
gap_detected → research_planned → drafted
drafted → sandboxed → evaluated
evaluated (başarılı) → gate_passed → awaiting_approval
evaluated (başarısız) → drafted
herhangi → deprecated | revoked   (yalnızca açık insan eylemi)
```
Kesin yasak: `awaiting_approval → released_passive`, `released_passive → active_read_internal`, üretim kaydına
etkinleştirme, workflow oluşturma, schedule değişikliği. Geçersiz geçiş fail-closed reddedilir.

## 4. Sandbox değerlendirme (`services/skills/factory/evaluator.js`)
- Node `worker_threads`; yeni servis, Python, paket veya port yok. Zaman aşımı en fazla 10 sn.
- Önce statik tarama: yasak modüller (`child_process`, `net`, `http(s)`, `dgram`, `tls`, `vm`, `worker_threads`, …),
  ağ tanımlayıcıları, `eval`/`Function`, dinamik `import()`, süreç kontrolü, paket kurulumu, Python/kabuk, kayıt/route/
  workflow/araç değişikliği, üretim yoluna yazma, gizli değer biçimleri. İhlal varsa kod hiç çalıştırılmaz.
- İş parçacığında (`sandbox-worker.js`): boş ortam değişkenleri, bellek sınırı, `eval`/`Function` kurucuları kapalı,
  ağ API'leri ve süreç kontrolü kapalı, modül yükleme izin listesi (`fs`, `path`, `crypto`), `fs` salt-okunur bir cephe ve
  yalnız taslağın `fixtures/` ve `evals/` klasörlerini okuyabilir, yazma API'si yok. Sahte bağlam: her araç çağrısı reddedilir
  ve kayda geçer.
- Dürüst sınır: `--disallow-code-generation-from-strings` bir V8 bayrağıdır ve worker `execArgv` ile verilemez; süreç
  geneline vermek çalışan Mergen'i etkileyeceği için uygulanmadı. Bunun yerine iş parçacığı içi kancalar + statik tarama
  (iki bağımsız katman) kullanılır. `worker_threads` bir güvenlik sınırı değil, yalıtım katmanıdır: üçüncü taraf kod bu
  fazda değerlendirmede dahi çalıştırılmaz; yalnızca factory'nin kendi şablonu ve insanın yazdığı taslak kodu çalışır.
- Çıktı yalnızca `evidence/evaluation-result.json` (ana iş parçacığı yazar).
- Başarısız → `drafted`; başarılı → kapı (gate) → `gate_passed` → `awaiting_approval`.

## 5. Kapı (Release Gate v2 taslak kontrolleri)
`services/skills/release-gate.js` `draftGate()`: v2 doğrulaması, provenance ve lisans/kaynak sınıfı, boş paket listesi,
fixture/eval varlığı, gizli değer taraması, yasak modül taraması, izinlerin read/internal sınırında olması, ağ/süreç/eval
yokluğu, üretim yoluna yazma ve route/workflow/araç oluşturma yokluğu, üretim skill adlarıyla çakışmama.
Kapı geçişi yalnızca `evidence/gate-result.json` üretir; **yayın, mod değişikliği veya kayıt yoktur.** Mevcut üretim
Release Gate davranışı değişmez.

## 6. Üçüncü taraf kabulü (`services/skills/factory/intake.js`)
- Yalnızca meta veri: kullanıcı dosyaları elle `workspace/skill-intake/<id>/` altına koyar; URL yalnızca meta veri olarak tutulur.
- İndirme, clone, fetch, kurulum veya çalıştırma **yok** (değerlendirme için bile).
- Ağ, süreç, Python veya ikili gerektiren kaynak `future_worker_required` olarak işaretlenir.
- Kabul kaydı hiçbir araç/izin vermez, üretim kaydına yazmaz, otomatik skill'e dönüşmez.

## 7. Onaylı araç (`skill_factory_draft`)
- Risk `write` → mevcut ajan politikası çağrıyı otomatik olarak onay kuyruğuna koyar; onaysız yazma olmaz.
- Ek güvence: araç çalışırken onay kuyruğunda kendi çağrısına ait bekleyen satırı doğrular; yoksa yazmayı reddeder.
- Onaydan sonra yalnızca taslak klasörüne yazar, değerlendirir ve dürüst sonucu döner.

## 8. HUD
- `Skill factory` (tepsi BUILD grubu): taslak listesi, ayrıntı, "Request draft" (yalnızca onay isteği oluşturur).
- Terfi, yayın, etkinleştirme ve workflow terfisi kontrolleri yoktur.
- Yeni route'lar çalışan Mergen'e yeniden başlatmadan sonra yüklenir; o zamana kadar giriş devre dışı ve açıklamalıdır.

## 9. Engelli kalanlar
Üretim terfisi, aktif kayıt yazımı, Python iş birimi, paket kurulumu, üçüncü taraf kod çalıştırma, workflow terfisi,
otomatik skill terfisi, aday → skill otomatik dönüşümü.
