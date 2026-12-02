# Full Capability Weekend Test Mode — `full_capability_weekend_test_v1`

> **KALDIRILDI (2026-10-16, kullanıcı kararı 2026-10-11).** Mod 2026-10-09'dan beri kapalıydı; kodu (`services/core/weekend-test-policy.js`, `scripts/weekend-test-mode.js`, testi, HUD kartı) silindi. Karşılıkları: `docs/IMPLEMENTATION-STATUS.md` 2026-10-16 girdisi. Aşağıdaki metin tarihseldir.

> Durum (2026-10-05 12:51): **etkin**. Bitiş: açık insan kararı, kill switch veya ciddi güvenlik hatası. Otomatik olarak başka moda dönmez.
> Etkinleştirme sırasında gerçek seslendirme, ffmpeg/ffprobe, MP4, OAuth, yükleme, yayın, mesaj, e-posta, ödeme, trade, bağlayıcı yazımı veya başka bir dış etki **oluşmadı**.
> Bu belgede gizli değer, token, alan adı, e-posta veya kişisel veri bulunmaz.

## 1. İlke
1. Yerel / salt-okunur / taslak yetenekler otomatik çalışabilir.
2. Gerçek yerel yürütme (video canary) mümkündür, ama yalnız birebir onaylı tek çalıştırma ile.
3. Dış yazma yalnız hedef, içerik, maliyet ve geri alma netken; tek kullanımlık insan onayıyla.
4. Yüksek risk (public yayın, gerçek trade, ödeme/iade, toplu mesaj, hesap oluşturma, özerk bilgisayar/tarayıcı kullanımı, kendi kodunu değiştirme, otomatik birleştirme/dağıtım) test modunda da kapalıdır.

## 2. Yönetim
- Kod: `services/core/weekend-test-policy.js`. Durum: mevcut `ops_state` tablosunda tek anahtar (`weekendTestMode`); geçişler mevcut `audit` tablosunda (`weekend_test:start|stop|capability`). Yeni tablo yok.
- Başlat / bitir: `node scripts/weekend-test-mode.js activate | stop | status`. `activate` ve `stop` yalnız Mergen kapalıyken çalışır (resmi yeniden başlatma penceresi). Ortam değişkeni, HUD veya ajan modu açamaz, limitleri değiştiremez.
- Bitirme sonrası koruma mevcut onay sistemine döner; canary belirteci üretilemez, onay gönderim ucu 403 verir.

## 3. Limitler
| Alan | Değer |
|---|---|
| Günlük LLM çağrısı | 300 (mevcut 800 tavanıyla birlikte küçük olan) |
| LLM maliyet tavanı | günlük 1 USD · haftalık 5 USD · aylık 15 USD (mevcut cost guard) |
| Tek eylem tahmini maliyet tavanı | 0.25 USD; bilinmeyen maliyet engellenir |
| Gerçek render | 1 / gün |
| Private yükleme | 1 / gün |
| OAuth bağlantısı | 1 / gün |
| Yorum yanıtı | 1 / gün |
| Bağlayıcı yazımı | 1 / gün |
| Ürün taslağı | 2 / gün |
| Paper trade oturumu | 1 / gün |
| Public yayın · sosyal gönderi · e-posta · DM · gerçek trade | 0 |
- Limit **deneme** bazlıdır: başarısız deneme de günlük hakkı kullanır (yeniden deneme fırtınası oluşamaz).
- İçerik ve video taslağı limitleri (10 / 5) politika değeridir; taslak araçlarında ayrı sayaç yoktur.
- Neden kodları: `WEEKEND_TEST_BUDGET_REQUIRED`, `WEEKEND_TEST_BUDGET_EXCEEDED`, `WEEKEND_TEST_APPROVAL_REQUIRED`, `WEEKEND_TEST_CAPABILITY_NOT_ALLOWED`, `WEEKEND_TEST_LIMIT_REACHED`.

## 4. Yetenek durumu
| Yetenek | Test modunda | Koruma |
|---|---|---|
| Shadow gözlemcisi | Etkin: `tools`, `skills`, `workflows` | Yalnız öneri; otomasyon başlatmaz |
| Trend Radar | Etkin: toplama, tekilleştirme, sıralama; bütçe içinde LLM puanlaması | Video adayları ertelenir; otomatik üretim yok |
| İçerik ön kontrolü, iddia güvenliği, taslaklar | Etkin (mevcut araçlar) | Yayın yok |
| Video planlama ve tanılama | Etkin: onay taslağı formu, sahne manifesti, parça planı, Kokoro/ffprobe durumu | Otomatik render yok |
| Video canary | **Hazır — onaylı tek çalıştırma** (`armed_requires_exact_approval`) | Üç kod kapısı kapalı; tek seferlik belirteç |
| Revenue Engine / ürün taslağı | Etkin (taslak; `draft_not_for_sale`) | Listeleme, ödeme, e-posta kapalı |
| Skill Factory | Etkin: onaylı sandbox taslağı | Terfi, kurulum, yetki genişletme yok |
| Workflow / zamanlayıcı | Mevcut workflow'lar çalışır | Riskli araçlar onaylı |
| Bekçi | Gözlem öncelikli | Kayıtsız hedef yeniden başlatılmaz; hedef başına saatte en çok bir deneme |
| PC Use | Yalnız insanın başlattığı görünür oturum | Planlı/arka plan kanallarında bilgisayar/tarayıcı eylemi reddedilir |
| YouTube | Bağlı değil; `private_upload_only` yolu hazır | Yalnız `youtube.upload` kapsamı; public engelli |
| Bağlayıcılar | Okuma kullanılabilir; yazma onaylı tek kullanım | İletişim, yıkıcı, finans, kimlik sınıfları engelli |
| Trade | Paper hazır | Gerçek yürütme uygulanmadı |
| Chatterbox · Edge-TTS | Kapalı | Yedek yok |

## 5. Gerçek kullanım test kataloğu (her biri ayrı onay ister; hiçbiri çalıştırılmadı)

### Test 1 — Tek yerel canary MP4 (45–60 sn, İngilizce)
| Alan | Değer |
|---|---|
| Ön koşullar | Test modu etkin; içerik kaydında senaryo (`content:<kimlik>`); Kokoro sağlıklı; ffprobe ve Studio Python'u mevcut; canary rezervasyonu `none` |
| Onay alanları | 26 bağlayıcı alan (aday, iş kimliği, başlık, senaryo özeti, dil/ses, parça özetleri, süre, bütçe, çıktı kökü, temizlik, bayraklar) + senaryo kaynağı + sahne düzeni |
| Nasıl | `/video-launch` formu → "Prepare canary approval draft" → "Submit for approval" → Onaylar'da onay |
| Beklenen dış etki | Yok (yalnız yerel dosya: `data/videos/_canary/<iş>/out/final.mp4`) |
| Limitler | 1 çalıştırma; yeniden deneme, yedek, toplu iş yok; render ≤ 15 dk; ≤ 200 MB |
| Maliyet | 0 USD; yerel işlem süresi |
| Başarı ölçütü | 29 kalite kontrolünün tamamı; köken dosyası; `ready_for_local_review` |
| Hata davranışı | İş `failed`; kapılar kapanır; rezervasyon tüketilmiş kalır (tek hak); temizlik politikaya göre |
| Geri alma | İş klasörünü kaldırma (elle); kod için `git revert` |
| Sonrası doğrulama | Dosya özeti = köken kaydı; kapı durumu `used`; ffmpeg süreci kalmamış |
| Neden otomatik değil | Yerel kaynak tüketir ve tek hakkı kullanır; `studio.py` canary dalı ve gerçek ölçüm ilk kez burada çalışır |

### Test 2 — Tek private YouTube yüklemesi
| Alan | Değer |
|---|---|
| Ön koşullar | Test 1 başarılı ve insan incelemesinden geçmiş; kanal; OAuth (yalnız yükleme kapsamı); çıktının içerik kaydına ve köken kaydına bağlanması (**henüz yok**) |
| Onay alanları | İçerik kimliği, `privacy: private`, başlık/açıklama/etiketler, dosya özeti, hedef kanal |
| Beklenen dış etki | Kanalda bir gizli video |
| Limitler | 1 / gün; public ve unlisted reddedilir |
| Maliyet | 0 (API kotası) |
| Başarı ölçütü | Video kimliği; gizlilik `private`; özet eşleşmesi |
| Hata davranışı | Yükleme yapılmaz; yeniden deneme yok |
| Geri alma | Videoyu YouTube Studio'dan silme |
| Neden otomatik değil | Geri alınması elle olan dış eylem; hesap yetkisi gerektirir |

### Test 3 — YouTube analitik anlık görüntüsü (salt-okunur)
Ön koşul: `analytics_readonly` amacının etkinleştirilmesi (ayrı karar, ayrı izin ekranı). Dış etki yok. Bugün amaç tanımlı ama **etkin değil**.

### Test 4 — Yorum okuma örneği (yanıt yok)
Ön koşul: `comments_readonly` amacının etkinleştirilmesi. Yorumlar güvenilmeyen dış içeriktir (karantina/injection kalkanı). Bugün **etkin değil**.

### Test 5 — Tek onaylı yorum yanıtı
| Alan | Değer |
|---|---|
| Ön koşullar | `single_comment_reply` amacı (yorum yönetimi kapsamı; ayrı karar); maliyet bütçesi |
| Onay alanları | Birebir yorum kimliği + birebir metin |
| Beklenen dış etki | Kanal adına bir yanıt |
| Limitler | 1 / gün; otomatik yanıt kapalı |
| Geri alma | Yanıtı silme |
| Neden otomatik değil | Kanal adına konuşur |

### Test 6 — Tek yerel ürün taslağı
| Alan | Değer |
|---|---|
| Ön koşullar | Maliyet bütçesi (tanımlı); ürün fikri seçimi |
| Beklenen dış etki | Yok (yerel PDF + kapak + satış metni; `draft_not_for_sale`) |
| Limitler | 2 / gün; listeleme ve ödeme kapalı |
| Maliyet | LLM token (günlük 1 USD tavanı içinde) |
| Geri alma | Ürün klasörünü kaldırma |
| Neden otomatik değil | Görece yüksek LLM tüketimi; içerik incelemesi gerekir |

### Test 7 — Tek paper trade oturumu
| Alan | Değer |
|---|---|
| Ön koşullar | Sabit risk politikası (günlük zarar %3, pozisyon %30), süre sınırı |
| Not | Paper motoru zaten etkin ve 8 gündür çalışıyor; bu test ayrı, süreli bir oturum içindir. Demo (Binance) için anahtar gerekir. Emir sayısı tavanı kodda yok; oturum süresiyle sınırlanmalı |
| Beklenen dış etki | Yok (sanal) |
| Geri alma | `trade_configure enabled=false` |

### Test 8 — Bekçi yeniden başlatma tatbikatı
Ön koşul: kritik olmayan, açıkça adlandırılmış ve zamanlanmış görevi bulunan tek servis. Görev tanımı sistem ayarıdır (ayrı onay). Saatte en çok bir deneme.

### Test 9 — Tek bağlayıcı yazımı (Google Workspace veya Composio)
| Alan | Değer |
|---|---|
| Ön koşullar | Çözülmüş hedef (belge/klasör/sayfa) ve birebir içerik |
| Onay alanları | Araç adı + birebir argümanlar |
| Beklenen dış etki | Bir belge/sayfa/kayıt oluşturma |
| Limitler | 1 / gün; e-posta, mesaj, silme, paylaşım, finans araçları reddedilir |
| Geri alma | Oluşturulan öğeyi elle silme |
| Neden otomatik değil | Dış sistemde kalıcı değişiklik |

## 6. Bu modda bilinen sınırlar
- Canary bütçe politikası toplam **tek** canary'ye izin verir; ikinci bir canary (başka gün olsa da) rezervasyonun insan kararıyla sıfırlanmasını gerektirir.
- Workflow çalıştırma süresi, çağrı ve maliyet dağılımı için yeni ölçüm eklenmedi; mevcut workflow sağlık raporu kullanılır.
- Sosyal sözleşmeler (topluluk gönderisi, çapraz paylaşım, DM) yazılmadı; bu yetenekler kapalıdır.
- Private-only kuralı test modu etkinken araç kapısında uygulanır.
- Bağlayıcı sınıflandırması araç adına dayanır; belirsiz adlar yazma sayılır.

## 7. Bitirme ve geri alma
```
node scripts/weekend-test-mode.js stop     # Mergen kapaliyken
```
Kod için: `git revert` (ilgili commit'ler) + resmi yeniden başlatma. Maliyet bütçeleri HUD > Operator sayfasından kaldırılabilir. Acil durum: kill switch.
