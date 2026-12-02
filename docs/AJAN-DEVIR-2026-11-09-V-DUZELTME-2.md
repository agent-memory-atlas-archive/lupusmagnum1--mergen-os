# V video türleri — ikinci denetim ve kalan düzeltmeler (2026-11-09)

Denetim `fd895f1` üzerinde yapıldı; ardından `claude/deneme-2026-11-09` bu dala birleştirildi (`e1157a7`).
Önceki not (`AJAN-DEVIR-2026-11-09-V-DUZELTME.md`) içindeki maddelerin çoğu kapandı; aşağıda yalnız kalanlar var.

## Kapananlar (doğrulandı)

- Tam test 0 başarısız (ajan dalı 2035/2035; birleşik dal 2050/2050).
- `node scripts/i18n-coverage.js`: 12 dilde 0 eksik (longform.html tamam).
- `node scripts/hud-theme-tokens.js --check`: sabit renk 0.
- `capabilities.audit()`: `ok: true`, sorun yok.
- stat örneği `$2.5M` (".5M" hatası yok).
- diagram başlığı kutularla çakışmıyor.
- code_anim üç örneği var: yürüyen karakter, Mergen logosu, veri buluta gidiyor. `services/video/code-anim.js` seçili dil modeliyle SVG üretiyor.
- screen_tutorial örneğinde uydurma web adresi yok.

## Kalanlar (ajanın yapacakları)

1. **screen_tutorial gerçek Not Defteri değil.** Örnek uydurma bir pencere çiziyor: macOS trafik ışıkları, Not Defteri'nde olmayan "İşlemler" düğmesi; "Notları Yaz" adımında metin alanına hiçbir şey yazılmıyor. İstenen: Windows 11 Not Defteri'nin gerçek ekran görüntüsü (yerel `screen_read` / ekran kaydı yolu, gizlilik maskesiyle) ya da en azından gerçek Not Defteri düzeni (Dosya / Düzenle / Görünüm menüsü, Windows pencere düğmeleri) ve 2. adımda yazılan metin. Uydurma düğme adı kullanılmaz.
2. **code_anim örneklerinin dil modeliyle üretildiği kanıtlanamıyor.** Örnek üretim betiği depoda yok (`scripts/generate-all-video-samples.py` code_anim üretmiyor). İstenen: `scripts/generate-all-video-samples.py` içine code_anim adımı (seçili model, `generateCodeAnim`), üretilen SVG'nin ve kullanılan model adının `workspace/video-types-samples/code_anim_N.meta.json` dosyasına yazılması. Anahtar değeri yazılmaz.
3. **Yürüyen karakter yerinde sayıyor.** Karakter yatay ilerlemiyor; 5. saniye civarında kollar gövdenin önünde çapraz duruyor. İstenen: soldan sağa ilerleme, kol-bacak karşıt salınımı.
4. **"Veri buluta gidiyor" örneğinde etiket yok.** Kutular ve bulut ne olduğu anlaşılmadan duruyor. İstenen: kısa etiketler ("Bilgisayarın", "Bulut") ve okun/parçacıkların yönü net.
5. stat ve diagram örneklerinde marka "Mergen AI" yazıyor ve metin İngilizce. Ürün adı "Mergen"; örnekler Türkçe olmalı (ya da HUD diline uymalı).

Not: altı örnek medya testi artık `workspace/video-types-samples` yoksa atlanıyor (`workspace/` git dışı). Örnekleri yeniden üretince bu testler yine çalışır.

Her düzeltmeden sonra tam `npm test` (0 başarısız) ve ayrı commit.
