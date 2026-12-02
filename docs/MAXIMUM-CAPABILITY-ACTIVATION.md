# Maximum Capability Activation — yetenek matrisi

> Durum (2026-10-13): genel render kod kapısı açıldı; değişiklik Mergen yeniden başlatılınca yüklenir. Yerel mod, onay ve bilet koşulları ayrıca geçerlidir.
> Bu belge neyin gerçekten çalıştığını, neyin onaya, kullanıcı girişine veya eksik bir parçaya bağlı olduğunu ayırır. "Hazır" sözcüğü, son adaptörü olmayan hiçbir şey için kullanılmaz.

## 1. Durumlar
| Durum | Anlamı |
|---|---|
| `ACTIVE` | Şu an çalışıyor; dış etkisi yok veya salt-okunur |
| `ACTIVE_APPROVAL_GATED` | Çalışır; her eylem birebir, tek kullanımlık onay ister |
| `ACTIVE_HUMAN_LOGIN_REQUIRED` | Kod hazır; kullanıcının kendi girişi/izni eksik |
| `ACTIVE_SANDBOX_ONLY` | Yalnız yerel taslak / sandbox / paper; gerçek dış etki yolu yok veya kapalı |
| `READY_BUT_EXTERNAL_DEPENDENCY_MISSING` | Kod var; bir ön koşul eksik (servis, hak, ayar) |
| `NOT_IMPLEMENTED` | Son adaptör yok |

Kaynak: `services/capability-matrix.js` (saf `build` + salt-okunur `collect`). HUD: `GET /capabilities`, veri: `GET /api/capabilities`. Her satır ya **o an ölçülür** ya da **kodda tanımlı** olarak işaretlenir; ölçülemeyen hiçbir şey etkin gösterilmez.

## 2. Matris (2026-10-13 itibarıyla)
| Alan | Durum | Engel / koruma |
|---|---|---|
| Sistem / Shadow / Bekçi | `ACTIVE` | Kayıtsız servis yalnız gözlenir; kayıtlı servis hedef başına bekleme penceresi ve saatlik tavanla **otomatik** yeniden başlatılır (onay adımı yok) |
| PC Use | `ACTIVE_APPROVAL_GATED` | Yalnız kullanıcının başlattığı görünür oturum; her plan onaylı; planlı kanallar reddedilir |
| Trend Radar | `ACTIVE` | Okur, sıralar, taslak üretir; otomatik render/yükleme/yayın yok |
| İçerik | `ACTIVE` | İddia güvenliği + içerik ön kontrolü |
| Kısa video | `ACTIVE_SANDBOX_ONLY` | Genel render kapısı açık; yerel mod, onaylı anlatım isteği ve render bileti gerekir |
| Uzun video | `ACTIVE_SANDBOX_ONLY` | Genel render kapısı açık; yerel mod, onaylı anlatım isteği ve render bileti gerekir |
| Kokoro | `ACTIVE` | Yalnız onaylı bağlamlar; yedek ses yok |
| Canary | `READY_BUT_EXTERNAL_DEPENDENCY_MISSING` | Tek hak kullanıldı (başarılı); yeni çalıştırma ayrı karar ister |
| Kalite / ffprobe | `ACTIVE` | Gerçek dosyadan ölçüm |
| YouTube | `ACTIVE_HUMAN_LOGIN_REQUIRED` | Kanal bağlı değil; ilk kapsam yalnız `youtube.upload` |
| Sosyal | `ACTIVE_SANDBOX_ONLY` | Yalnız yerel taslak; gönderim yok |
| Gelir | `ACTIVE_SANDBOX_ONLY` | Ürünler `draft_not_for_sale` |
| Bağlayıcılar | `ACTIVE_APPROVAL_GATED` | 24 okuma aracı doğrudan; 5 yazma + 5 iletişim aracı onaylı |
| Kişisel asistan | `ACTIVE` | Brifing ve öneriler salt-okunur; gönderim onaylı |
| Trade | `ACTIVE_SANDBOX_ONLY` | **Live execution not implemented**; yalnız paper |
| Skill Factory | `ACTIVE_SANDBOX_ONLY` | Taslak + sandbox; terfi yok |
| Workflow'lar | `ACTIVE` | 82 tanım / 18 etkin; araç çağrıları aynı onay kuyruğundan geçer |
| Bütçeler | `ACTIVE` | Günlük 1 / haftalık 5 / aylık 15 USD; aşımda çağrı durur |
| Güvenlik / kill switch | `ACTIVE` | Kill switch kapalı; onay kuyruğu ve denetim kaydı çalışıyor |

## 3. Gerçekten uygulanmamış olanlar (`NOT_IMPLEMENTED`)
- Gerçek broker emri (live trade).
- TikTok, Instagram, X, Meta, LinkedIn gönderimi; çapraz paylaşım.
- Mağaza listeleme, ödeme sağlayıcısı, müşteri teslimatı, e-posta/lead toplama.
- YouTube: canary çıktısını yüklemeye bağlayan akış, analitik, yorum yanıtı, topluluk gönderisi.
- Skill terfisi (taslak → etkin).
- Kurulum doğrulaması, güncelleme hazırlık denetimi.
- Altyazı için ayrı adaptör (canary çıktısındaki `.srt` render'ın yan ürünüdür).

## 4. Bu görevde bilinçli olarak yapılmayanlar
- **Genel render kod kapısı 2026-10-13'te açıldı.** Yerel render modu varsayılan olarak kapalıdır; her render hâlâ geçerli anlatım, tek kullanımlık onay/bilet, kalite kontrolü ve günlük tavan ister. Canary'nin yürütmesi, onay sonrası kısa süreli ve tek kullanımlık kapı belirteciyle açılır; genel/canary kod kapıları ortam değişkeniyle açılmaz.
- **Yeni adaptör yazılmadı** (sosyal, mağaza, ödeme, broker, analitik). Her biri dış hesap ve ayrı sözleşme gerektirir.
- **Canary gerçek render'ı bu değişiklikle çalıştırılmadı.** Üretim çıktısı ancak kullanıcı isteği, birebir onay ve yerel kapılar geçtikten sonra oluşur.
- Genel yayın, sosyal gönderim, ödeme, OAuth, trade veya hesap bağlama açılmadı. Bunlar bu belgede uygulandığı anlamına gelmez; mevcut adaptör/hesap gereksinimleri ayrıca geçerlidir.
- Matristeki engel/koruma metinleri yalnız İngilizcedir; başlıklar, durumlar ve alan adları 12 dilde çevrilidir.

## 5. Yüksek etkili eylemler
Genel yayın, ödeme, toplu e-posta/DM, hesap oluşturma, kimlik bilgisi değişikliği, silme ve kendi kodunu değiştirme: birebir onay ve kill switch denetimi olmadan çalışmaz. Trade 9 Kasım yarışma sürümünün kapsamı dışındadır; bu kod değişikliği trade'i etkinleştirmez.
