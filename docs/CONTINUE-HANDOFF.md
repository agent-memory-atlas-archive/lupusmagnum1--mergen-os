# Continue devir notu

Son güncelleme: 2026-10-13

Bu not, Continue ile Mergen üzerinde çalışmaya devam etmek için görev bağlamını, mevcut durumu ve kabul ölçütlerini içerir. Önce notu ve `git status`/`git diff` çıktısını oku; mevcut kullanıcı değişikliklerini koru.

## 2026-10-13 son oturum devri

- Çalışma ağacında çok sayıda kullanıcı değişikliği hâlâ commit edilmemiş durumda. Bu oturumda hiçbir değişiklik geri alınmadı veya sıfırlanmadı; sonraki oturumlarda da kapsam dışı kullanıcı değişiklikleri korunmalı.
- Sol tepsi tutamakla aynı viewport merkezine hizalandı; kapalıyken `inert`, açılınca `aria-expanded` ve odak davranışı korunuyor. Sağ üst quick menu tetikleyicinin yanına açılıyor; resize öncesi menü yoksa hata vermiyor. Details drawer masaüstü ve mobil viewport ortasında.
- Dar tepside Inbox için `t-inbox`, hemen sonraki Approvals bağlantısı için işaretli `t-approvals` kullanılıyor. Semboller ayrı ve tarayıcı DOM'unda doğrulandı.
- System Hub'daki mevcut 31 rota sekiz açılır grupta korunuyor; Inbox grubu varsayılan açık. Settings'te dil, hareket, yoğunluk ve bildirimler doğrudan görünür; geliştirici/ses seçenekleri 12 dilde çevrilen `More settings` bölümünde. Mobil popover viewport dışına taşmıyor.
- HUD hedefli testler 18/18 geçti; tam `npm test` 801/801 geçti. Tam test, ortamdan miras kalan geçersiz `GIT_CONFIG_*` değerleri geçici kaldırılıp `NODE_DISABLE_COLORS=1` ayarlanarak çalıştırılmalı; değişkenler test sonrası geri yüklenmeli. `git diff --check` ve ilgili dosya tanılamaları temizdi.
- Continue 2.0.0 `openrouter/free` modeline ayarlı. `Launch-Mergen-Continue.ps1` kullanılarak `%USERPROFILE%\.continue\mergen-vscode-profile` profiliyle ayrı VS Code süreci açıldı. Anahtar yalnız Mergen kasasından çözülüp yeni sürece geçici veriliyor; YAML/TS dosyasına yazılmıyor. Bu oturumda Continue üzerinden yeni model isteği gönderilmedi.
- GitHub Copilot kotası ile Continue/OpenRouter kullanımı ayrıdır. Copilot Chat/Agent istekleri Continue'un `openrouter/free` modeline yönlenmez; Copilot kullanım göstergesi OpenRouter Free kullanımını göstermez.

## Kullanıcı amacı

Mergen, yeteneklerini insan onayı ve risk seviyesine uygun korumalarla kullanabilen kişisel bir asistandır. HUD'un mevcut renkleri, görsel dili ve genel görünümü kullanıcı tarafından beğeniliyor; tasarım dilini baştan değiştirme. Hedef, son kullanıcı için anlaşılır bir HUD ve geliştiriciler için ayrı, daha kullanışlı ve fütüristik bir çalışma alanıdır.

Kullanıcı, devam etmeden önce arayüz sadeleştirme yaklaşımını konuştu ve önerilen yönde ilerlemeyi onayladı. Kapsamda ayrıca şunlar var:

- Ekrandaki kartları sürükleyip bırakarak yerleştirme ve kişisel HUD düzenini saklama.
- Kullanıcının ihtiyacına göre yeni HUD kartları üretme ve düzenleme.
- Mergen'in kullanıcı isteğiyle kendi kodunu geliştirebilmesi; öz kaynak/korunan dosyalar bu kapsamın dışında kalmalı.
- Son kullanıcının kişiselleştirme için güvenli, açıkça belirlenmiş sınırlar içinde kod düzenleyebilmesi.
- Geliştirici modunu daha işlevsel, anlaşılır ve görsel olarak daha fütüristik hale getirme.

## HUD sorunlarının durumu

Handoff'ta önce ele alınması istenen HUD sorunları 2026-10-13 oturumunda tamamlandı ve gerçek çalışan HUD'da masaüstü/dar viewport'ta doğrulandı:

1. Tepsi kapalı/açıkken viewport dikey merkezinde; içerik kaydırması tepsi içinde. Tutamakla yatay hizası ve erişilebilirlik durumları korunuyor.
2. Quick menu sağ üstteki MENU düğmesinin yanından açılıyor. Details drawer masaüstünde ve mobilde viewport merkezinde.
3. İlk kısayol Inbox simgesini, yanındaki Approvals sayfası ise ayrı onay simgesini kullanıyor.
4. System Hub kategorileri ve ayarların ana/ileri düzey kontrolleri ayrıldı; mevcut rotalar ve ayarlar silinmedi.

Sadeleştirme sırasında kullanıcının beğendiği renkleri ve görsel tasarımı koru. Yaygın görevler için anlaşılır bir başlangıç yüzeyi, mantıklı gruplama ve ihtiyaç duyanlar için gelişmiş/geliştirici görünümü hedefle. Var olan ayarları sessizce silme veya davranışını değiştirme; önce ilgili yüzeyleri ve testleri takip et.

## Devam etme sırası

1. Önce `git status --short` ve ilgili dosyaların `git diff` çıktısını oku; geniş kullanıcı değişikliklerini koru. Repo kökü `E:\MERGEN\mergen-os`.
2. Sonraki ürün dilimi olarak kart sıralama tercihlerinin kalıcı saklanmasını, mobil/dokunmatik ve klavye alternatiflerini, sıfırlamayı ve bozuk/eski düzene dayanıklılığı tasarla/uygula.
3. Kullanıcıya özel kart üretimi ayrı, test edilebilir bir dilim olarak ele alınmalı; mevcut kart/izin davranışı sessizce değişmemeli.
4. Kod kişiselleştirme ve Mergen'in kendini geliştirmesi için yazılabilir dosyaların açık allowlist'i ve korunan öz kaynak dosyalarının denylist'i belirlenmeden dosya yazma/patch yetkisi açma. Diff önizlemesi, insan onayı, yedekleme ve geri alma güvenlik protokolleriyle uyumlu olmalı. Korunan dosya sınırı belirsizse değişikliğe başlamadan kullanıcıya sor.
5. Yeni dil/UI metinlerinde pozisyonel çeviri eşlemesini kaydırma; hedefli testleri çalıştır ve tam doğrulama için test ortamındaki `GIT_CONFIG_*` mirasını geçici temizleyerek `npm test` çalıştır.

## Korunması gereken çalışma ağacı

- Projede daha önce yapılmış çok sayıda değişiklik var ve henüz commit edilmemiş olabilir. Başlamadan `git status --short` ve ilgili dosyalarda `git diff` al.
- Kullanıcının mevcut değişikliklerini geri alma, sıfırlama veya üzerine yazma. Özellikle `git reset --hard`, `git checkout` benzeri yıkıcı işlemleri kullanma.
- HUD'da önceden yapılan değişiklikler kısmen çalışma ağacında bulunuyor; bu, kullanıcının gördüğü sorunların giderildiği veya yeni davranışların ürün içinde doğrulandığı anlamına gelmiyor.
- Dil kataloğu `apps\hud\assets\hud-i18n-pages.js` pozisyonel eşleştirme kullanıyor olabilir. Yeni metinleri eşleştirmeyi kaydırmadan ekle ve mevcut testlerle doğrula.

## Continue ve model yapılandırması

- Continue 2.0.0 VS Code eklentisi kurulu; kullanıcı yapılandırması `%USERPROFILE%\.continue\config.yaml` ve `config.ts` dosyalarında.
- Continue modeli `openrouter/free`. API anahtarı düz metin yapılandırmada veya Continue bulutunda tutulmuyor. `%USERPROFILE%\.continue\Launch-Mergen-Continue.ps1`, anahtarı Mergen'in Windows DPAPI kasasından çözüp yalnızca yeni VS Code sürecinin ortamına aktarıyor; `config.yaml` bunu Continue'un yerel secret çözümlemesiyle okuyor. Mergen `config.ts` kancası da kurulu, fakat doğrudan açılan eski VS Code penceresinde kimlik doğrulamanın çalışmadığı görüldü.
- OpenRouter kullanımı için bu başlatıcıyı kullan; açılan ayrı VS Code kullanıcı profilindeki Continue paneli doğru penceredir. Önceden açık olan VS Code pencereleri geçici ortam anahtarını devralmaz.
- `config.ts` derlemesi için `%USERPROFILE%\.continue\node_modules` altında `esbuild` kurulu olmalı. Continue yapılandırma derlemesini sessizce atlıyorsa bunu incele; paketleri yalnız gerçek eksiklik doğrulanırsa kur.
- Mergen içindeki istek yönlendirmesi ile Continue'un yönlendirmesi aynı şey değildir: Continue yapılandırması yalnız `openrouter/free` modelini tanımlar. Mergen'in karmaşık görev için kullandığı ücretli DeepSeek yönlendirmesinin Continue'da da çalıştığını varsayma.
- 2026-10-13'te yalnız `openrouter/free` modeline tek bir minimal kimlik doğrulama isteği gönderildi ve HTTP 200 alındı. Ücretli modele istek veya Continue bulut secret servisine aktarım yapılmadı.
- Copilot Chat kullanım kotası OpenRouter kotasından ayrıdır; Copilot'tan yürütülen kodlama oturumlarının Continue modelini kullandığı varsayılmamalı.

## Mergen model yönlendirmesi — mevcut kod bağlamı

Önceki çalışmada Mergen için karmaşıklık yönlendirmesi eklendi:

- Basit işler `openai_compat:openrouter/free` modelinde kalır.
- Karmaşık/çok adımlı işler kalıcı zor-görev rolündeki `openai_compat:deepseek/deepseek-v4-flash-0731` modeline doğrudan gider.
- Sıradan görevlerde HTTP 429 yedeği ayrı akıştır; aynı model ikinci defa denenmez.
- Hassas içerik korumaları ve mevcut insan onay kapıları korunmuştur.
- Günlük/haftalık/aylık yerel maliyet tavanları sırasıyla $0.50 / $5 / $15 olarak yapılandırılmıştır. Yerel tahmin tek bir uzun isteğin tavanı az miktarda aşmasını kesin engellemez.
- İlgili kaynak ve testler: `services\core\model-policy.js`, `services\core\agent.js`, `services\core\llm.js`, `tests\llm-multi-provider.test.js`, `tests\f3-ops-llm.test.js`, `docs\LLM-PROVIDERS.md`.

## Son doğrulama bilgisi

2026-10-13 tarihinde HUD yerleşim/ikon düzeltmeleri ve Hub/ayar sadeleştirmesinden sonra, Inbox/Approvals ikon ayrımı da dahil tam test paketi çalıştırıldı: **801 test geçti, 0 başarısız**. İlk çalıştırmada ortamdan miras kalan `GIT_CONFIG_*` değişkenleri iki testte hata verdi; geçici ortam temizliğiyle tekrar çalıştırıldığında tüm testler geçti. Son `git diff --check` ve HUD dosya tanılamaları temizdi. Sonraki değişikliklerden sonra uygun testleri tekrar çalıştır.

## Çalışma ilkeleri

- Önce kullanıcı isteğini ve var olan uygulama davranışını doğrula; yalnızca tahminle UI kodu yazma.
- Mevcut tasarımın renklerini koru; ihtiyaç dışı yeniden tasarım yapma.
- Riskli işlemlerde insan onayını koru. Basit, geri alınabilir yerel UI işlemlerini gereksiz onayla engelleme.
- Kaydedilen kartlar veya kullanıcı kodu üzerinden izin sınırlarını aşma; araç/izin kapıları ve sunucu tarafı doğrulama korunmalı.
- Değişiklikleri küçük ve tamamlanmış dilimler halinde yap; ilgili belgeleri ve testleri güncelle.
