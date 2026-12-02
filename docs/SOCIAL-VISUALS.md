# Sosyal medya görseli ve karusel üretimi

> Durum (2026-10-09): kodda. Dosya görseli ve yerel yapay zekâ görseliyle gerçek üretim geçici dizinde denendi; **stok fotoğraf yolu gerçek anahtarla denenmedi**. Canlıda Mergen **yeniden başlatılınca** kullanılabilir. Mergen ajanı üzerinden uçtan uca denenmedi.

## Ne yapar
`social_visual_create` aracı sosyal medya için PNG üretir:

| Tür | Slayt | Varsayılan biçim |
|---|---|---|
| `image` (tek kare) | 1 | kare 1080×1080 |
| `carousel` | 2–10 | dikey 1080×1350 |

Diğer biçimler: `story` 1080×1920, `landscape` 1200×675. Marka: `ai` (Mergen AI), `crypto` (Mergen Markets), `mergen` (Mergen OS), `explains` (Mergen Explains).

Her slaytta **tam kare bir görsel**, üstünde marka rengine kararan bir örtü, vurgu çizgisi, üst etiket, başlık, isteğe bağlı metin ve en çok 6 madde, logo ve karuselde sayfa göstergesi bulunur. Görsel verilmeyen slayt marka zeminiyle çizilir.

## Görsel kaynakları
| Kaynak | Nasıl | Ağ | Süre |
|---|---|---|---|
| `stock` | Pexels fotoğraf araması (2–4 İngilizce kelime); ilk uygun sonuç | **Evet** (Pexels anahtarı gerekir) | saniyeler |
| `ai` | Yerel FLUX.1-schnell ile üretim (sahne tarifi; yazı içermez) | Hayır | slayt başına dakikalar; bir çağrıda en çok 4 |
| `file` | Çalışma alanındaki bir dosya (ör. sohbete eklediğiniz `attachments/…png`) | Hayır | anında |

- Kullanılan kaynak `manifest.json` içine yazılır (stokta fotoğrafçı ve sayfa adresi; yapay zekâda model ve `aiGenerated: true`). Yapay zekâ görseli içeren gönderilerde platformun yapay içerik beyanı işaretlenmelidir.
- Yapay zekâ üretimi sırasında yerel dil modelini durduran eski yol (zamanlanmış görev / süreç sonlandırma) **kullanılmaz**.
- Pexels anahtarı alt sürece **yalnız** stok görsel istendiğinde verilir; başka gizli değer verilmez.

## Sınırlar
- **Paylaşım yapmaz.** Dosyalar yalnız çalışma alanındaki `social/<ad>/` klasörüne yazılır. Gönderi, yükleme veya platform çağrısı yoktur.
- Mevcut klasörün üzerine yazmaz.
- Yazma riskli araçtır: onay kuyruğundan veya `/permissions` sayfasından verdiğiniz kalıcı izinle çalışır.
- Getiri vaadi gibi izinsiz iddia veya gizli değer içeren metin (görsel tarifi dahil) reddedilir.
- Dosya görseli yalnız çalışma alanının içinden, png/jpg/webp, en çok 30 MB.
- **Görsel düzenleme (kırpma, arka plan silme, bölge değiştirme) bu araçta yok**; master plandaki B12 ile gelecek. Stok aramada sonuç seçimi otomatiktir (ilk sonuç); beğenmezseniz sorguyu değiştirin.
- Uzun başlıklar otomatik küçültülür; tek sözcüklük son satır kalabilir.

## Teknik
`services/social-visuals.js` (doğrulama, güvenli klasör, dosya çözümleme, alt süreç ortamı) ve `studio/social_cards.py` (Pillow; stok ve FLUX için `studio.py` yardımcıları). Yeni paket yok.

## Doğrulama
`tests/social-visuals.test.js` (5 test): tanım ve görsel doğrulama, yol kaçışı, klasör güvenliği, alt süreç ortamı, sahte alt süreçle akış, araç kaydı, dosya görseliyle gerçek PNG üretimi. Elle: Mergen Explains için yerel FLUX görselli tek kare ve dosya görselli karusel üretildi; görseller gözle incelendi.
