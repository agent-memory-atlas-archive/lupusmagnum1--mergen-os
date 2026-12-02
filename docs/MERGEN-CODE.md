# Mergen Code

> Durum (2026-10-10): kodda, **varsayılan kapalı**. Canlıda Mergen **yeniden başlatılınca** kullanılabilir. Sahte modelle sınandı (6 test); **gerçek bir dil modeliyle henüz denenmedi**. Yanıt kalitesi seçili modele bağlıdır.

## Ne yapar
Developer görünümündeki kod yardımcısı artık Mergen'in kendi motorudur. Claude Code'a, ayrı bir hesaba veya girişe ihtiyaç duymaz: `/llm` sayfasında hangi dil modeli seçiliyse onu kullanır (varsayılan Gemini).

| İşlem | Ne yapabilir | Nasıl başlar |
|---|---|---|
| Soru (salt-okunur) | Proje klasörünü listeler, dosya okur, metin arar. Hiçbir dosya değişmez | Developer görünümünde "Ask (read-only)" |
| Değişiklik önerisi | Aynı okuma araçları + düzenleme ve yeni dosya **önerisi**. Diske yazmaz | "Propose changes" |
| Uygulama | Önerilen değişiklikleri dosyalara yazar | Öneri bitince Onaylar ekranında bir istek oluşur; **siz onaylayınca** çalışır |
| Test çalıştırma | Projenin `package.json` dosyasındaki test betiğini çalıştırır | Developer görünümünde "Run tests (approval)"; Onaylar'da komut metnini görüp onaylayınca çalışır |

Öneri bittiğinde diff Çıktı bölmesinde görünür; onaylamadan önce ne değişeceğini görürsünüz.

## Sınırlar
- **Mergen Code'un kendisi komut çalıştıramaz ve ağa çıkamaz.** Testi siz başlatırsınız (aşağıda); Mergen Code yalnız son çalıştırmanın sonucunu okuyabilir.
- Yalnız seçtiğiniz proje klasörünün içinde çalışır. `.env`, `vault/`, `data/`, `backups/`, `logs/`, `.git/`, `node_modules/` ve anahtar dosyaları (`*.pem`, `*.key`, `id_rsa` …) okunmaz ve yazılmaz.
- Okunan dosyalardaki gizli değer benzeri metinler modele gitmeden önce gizlenir. Gizli değer içeren bir istek veya öneri reddedilir.
- **Bulut modeli seçiliyse okunan dosya parçaları o sağlayıcıya gider.** Kodun bilgisayardan çıkmasını istemiyorsanız `/llm` sayfasından yerel bir model seçin.
- Uygulama onayı değişiklik kümesine ve projeye bağlıdır; kalıcı izin verilemez. Öneriden sonra bir dosya değiştiyse uygulanmaz ("Ask again").
- Uygulama için klasör bir **git deposu** olmalıdır. `main`/`master` dalındaysanız önce `mergen/code-…` adlı ayrı bir dal açılır. **Commit, birleştirme veya push yapılmaz.**
- Tek seferde en çok 20 dosya; bir çalışma en çok 16 adım ve 10 dakika. Aynı anda tek çalışma.
- Kill switch açıkken çalışmaz ve süren çalışma bir sonraki adımda durur.
- Mergen Code'un çıktısı yalnız Developer bölmelerinde gösterilir; Mergen'in ajanına, hafızasına veya araçlarına girmez. Ajan bu motoru kendi başına çağıramaz.
- Maliyet: her adım seçili modele bir istektir; `/llm` sayfasındaki kullanım sayaçlarına yazılır.

## Test çalıştırma (2026-10-10, kararınızla eklendi)
- **Yalnız belirli betikler:** projenin `package.json` dosyasında tanımlı `test`, `lint`, `typecheck`, `check`. Serbest komut yazılamaz; ne siz ne model komut metni giremez. Ana ekrandaki düğme `test` betiğini ister.
- **Her çalıştırma onay ister** ve onay ekranı çalışacak komut metnini gösterir. Onay o metne bağlıdır: onaydan sonra `package.json` içindeki komut değiştiyse çalışmaz. Kalıcı izin verilemez.
- **Dikkat: bu, projenizdeki kodu sizin kullanıcınızla çalıştırır.** Test betiği ne yapıyorsa onu yapar; ağ erişimi engellenmez. Mergen Code'un önerdiği bir değişiklik `package.json` betiğini değiştirebilir; bu yüzden onaylamadan önce komut metnini okuyun.
- Çalışan sürece gizli değerler aktarılmaz (anahtar, token gibi ortam değişkenleri elenir); testleriniz bunlara ihtiyaç duyuyorsa başarısız olur.
- En çok 10 dakika sürer; "Stop", süre sınırı ve kill switch süreci alt süreçleriyle birlikte sonlandırır.
- Çıktı Çıktı bölmesine akar (gizli değer benzeri metin gizlenir). Mergen Code'a "testler neden başarısız?" diye sorabilirsiniz; son çıktıyı okuyup düzeltme önerir.
- Şimdilik yalnız npm betikleri; Python veya başka araçların testleri desteklenmiyor.

## Ekip kipi (K1, 2026-10-23)
Varsayılan **kapalı**. `/permissions` → Mergen Code → "Ekip kipi" kutusu + inceleme modeli (`sağlayıcı:model`, ör. `openai:gpt-4.1-mini`) → **Kaydet**. Açıkken "Propose changes" üç rol çalıştırır:
1. **Planlayıcı** — zor görev modeli (`high_reasoning`), yalnız okur; `PLAN:` adımları ve `ACCEPTANCE:` kabul ölçütleri yazar.
2. **Uygulayıcı** — seçili model; planla birlikte öneri araçlarını kullanır (diske yazmaz).
3. **Bağımsız inceleyici** — seçtiğiniz **farklı** model, **yedeksiz** (`llm.chatWith`: hata verirse başka modele geçilmez). Yalnız okur; dosyaları önerilen haliyle görür; yanıtı `VERDICT: PASS` ya da `VERDICT: CHANGES` ile başlar.
CHANGES gelirse uygulayıcı bir kez düzeltir ve yeniden incelenir: **en çok iki inceleme turu**. Sonuç ne olursa olsun dosyaya yazmak yine birebir onaydır; inceleme kararı (passed / CHANGES REQUESTED / failed / not run) onay kartında, Developer görünümünde ve değişiklik önizlemesinde görünür. İnceleyici hata verirse öneri düşmez, karar "failed" olur.
Kapılar: inceleme modeli seçilmeden açılmaz; uygulayıcıyla aynı model olamaz; uygulayıcı yerelse bulut inceleyici reddedilir (yerelden buluta geçiş yok). Kill switch, süre ve tur sınırları her rolde geçerlidir. Bir istek birkaç model çağrısı yapar; maliyet tavanları geçerlidir. Soru (ask) kipi etkilenmez.
Uç: `POST /api/mergen-code/team` `{ enabled, reviewer }` (yalnız yerel). Kapatmak seçili inceleme modelini silmez.

## Parça onay ve kontrol noktası (K2, 2026-10-24)
- **Parça onay:** öneride iki ya da daha çok dosya varsa Developer görünümünde dosya kutuları çıkar; seçip **Request approval for selected** dersiniz. Seçilen dosyalar için **yeni** bir birebir onay açılır, onay o dosya listesine bağlıdır. Kalanlar ilk onay kartıyla ya da yeni bir seçimle sonra uygulanır; aynı dosya iki kez uygulanmaz.
- **Kontrol noktası (commit'siz):** her uygulamadan hemen önce dosyaların önceki hali saklanır (son 5; `ops_state`). Gizli değer benzeri metin içeren dosyanın önceki hali saklanmaz; o dosya geri alınmaz, `git restore` kullanılır (bugün böyle bir dosyaya zaten yazılmıyor).
- **Geri al:** uygulamadan sonra **Undo last apply (checkpoint)** düğmesi çıkar. Yalnız yerel HUD'dan çalışır, ajan aracı değildir. Dosyalardan biri uygulamadan beri değiştiyse hiçbir dosyaya dokunulmaz. Mergen'in oluşturduğu ve değişmemiş dosya kaldırılır. Geri alınan dosyalar yeniden uygulanabilir. Kill switch ve test modu geri almayı da durdurur.
- Uçlar (yalnız yerel): `POST /api/mergen-code/request-apply` `{ changeId, paths }` (yalnız onay isteği açar), `POST /api/mergen-code/rollback` `{ checkpointId }`.

## Test-düzelt döngüsü (K3, 2026-10-24)
Developer görünümünde **Test-fix loop (approval)**. Kutudaki metin (varsa) düzeltmede "asıl hedef" olarak kullanılır.
1. Test çalıştırma için birebir onay açılır (komut metni onay kartında).
2. Test geçerse döngü biter. Kalırsa Mergen Code'a son çıktıyı `test_output` ile (veri olarak) okuyup en küçük düzeltmeyi önermesi söylenir; test zayıflatılamaz, atlanamaz, silinemez, `package.json` betikleri değiştirilemez. Öneri diske yazmaz, uygulama onayı açar.
3. Düzeltmeyi **siz onaylayıp tamamen uyguladığınızda** test yeniden **onaya** gönderilir. Parça uygulamada test istenmez.
4. **En çok 2 düzeltme turu**; sonra "gave_up". Öneri gelmezse "no_fix". Stop (iş çalışmıyorken) döngüyü durdurur; kill switch her geçişi durdurur.
Döngü hiçbir onayı atlamaz, kendisi komut çalıştırmaz ve dosya yazmaz; ajan aracı değildir. Durum yalnız bellektedir (yeniden başlatmada silinir). Uçlar (yalnız yerel): `POST /api/mergen-code/loop` `{ script, goal }`, `POST /api/mergen-code/loop/stop`; durum `/api/mergen-code/status` içinde `loop`. Modül `services/devbridge/mergen-loop.js`, test `tests/mergen-loop.test.js`.

## Açma
`/permissions` → **Mergen Code** → proje klasörünün tam yolunu yazın → **Aç**. Sonra HUD View → **Developer**.

## Geri alma
- Uygulanmış bir değişiklik: proje klasöründe `git diff` ile inceleyin, `git restore <dosya>` ile geri alın; açılan dalı bırakmak için `git switch main`.
- Özelliği kapatma: `/permissions` → Mergen Code → **Kapat**.

## Claude Code köprüsüyle ilişkisi
Köprü 2026-10-11'de kullanıcı kararıyla **kaldırıldı** (dosyası, uçları, `claude_code_edit` aracı, izin sayfasındaki kartı ve belgesi). Mergen Code'un ondan kullandığı üç yardımcı (klasör doğrulama, proje özeti, ayrı git dalı) `services/devbridge/project.js` içine taşındı; davranış aynı. Köprü, kurulu aracın giriş yapmış olmasını gerektiriyordu ve bu bilgisayarda giriş tamamlanamadı.

## Teknik
`services/devbridge/mergen-code.js` (motor; ayar ve son 5 değişiklik kümesi `ops_state` içinde, yeni tablo yok), `services/hud/routes-ops.js` (`/api/mergen-code/status|change|settings|ask|propose|stop`; yalnız yerel; uygulama için HTTP ucu yok), araç `mergen_code_apply` (`write`, ajana kapalı, yalnız birebir onay), olay `mergen-code:event`, `apps/hud/assets/hud-vnext.js` ("Mergen Code" bölümü), `apps/hud/permissions.html`. Testler: `tests/mergen-code.test.js`. Test çalıştırma: `services/devbridge/mergen-run.js` (araç `mergen_code_run`: `write`, ajana kapalı, yalnız birebir onay; uçlar `POST /api/mergen-code/request-run` ve `stop-run`, yalnız yerel; çalıştırma için HTTP ucu yok), testler `tests/mergen-run.test.js`.

## Bu sürümde olmayanlar
Serbest komut çalıştırma, npm dışı test araçları; birden çok proje; Developer görünümünde ayrı bir diff bölmesi (diff şimdilik Çıktı bölmesinde satır satır görünür); önerinin tek tek dosya bazında kabul/reddi; uzun konuşma hafızası (yalnız son birkaç soru-yanıt tutulur, yeniden başlatmada silinir).
