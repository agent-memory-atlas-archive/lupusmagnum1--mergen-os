# Görev: Modelsiz otomasyon 1. aşama — denetim düzeltmeleri (1B)

Yazan: Claude (denetçi), 2026-11-11. Uygulayan: diğer ajan, dal `ajan/2026-11-10`. Kurallar `CLAUDE.md`; her adım ayrı commit, tam `npm test` + gizli değer taraması, push/yeniden başlatma yok.

## Denetim sonucu (commit'ler `9c7785a`…`856209b`)
- Tam test: **2120/2120 geçti**.
- D1–D3 doğru düzeltilmiş (onay sözleri araçlı, `VERBATIM` geri geldi, Türkçe "bakayım" yakalanıyor).
- Router: kill switch, `safety.blocked`, `trial` kanalı (medya), `MERGEN_QUICK_INTENTS=0`, `aside` korunmuş; araçlar `agent.runTool` yolundan; site açma yalnız bilinen site listesi. İyi.
- 37 cümlelik yanlış eşleşme sondası: yazma/silme/gönderme cümleleri ("mail yaz…", "e-postalarımı sil", "takvime toplantı ekle", "notları sil", "rapor.pdf sil", "github'a push et") **eşleşmedi** → doğru.

## D4 (önemli) — `todo_done` kalıbı çok geniş
`services/operator/system-quick.js` `TODO_DONE_TAIL` çıplak "X bitti" cümlesini yakalıyor: "film bitti", "toplantı bitti", "sabrım bitti", "pil bitti", "render bitti" → hepsi `todo_done`. Sonuç: sohbet cümlesine "Eşleşen yapılacak iş bulunamadı" yanıtı; listede benzer bir madde varsa (ör. "toplantı hazırlığı") **yanlışlıkla tamamlandı** işaretlenir.
Düzeltme:
1. Çıplak "bitti" kuyruğu kalkar; yalnız "…'ı tamamladım / bitirdim / yaptım" ya da açık baş ("yapılacak bitti: …", "… işini tamamla") kalır.
2. `intent` aşamasında açık yapılacaklar arasında **tek** eşleşme yoksa (`TODO_UNKNOWN` / `TODO_AMBIGUOUS`) `null` döner ve istek modele gider; hızlı yol "bulunamadı" yanıtı vermez. (Salt-okunur liste okuma `intent`'te serbest.)
Testler: yukarıdaki 5 "bitti" cümlesi → eşleşmez; listede "süt al" varken "sütü aldım"/"sütü tamamladım" → `todo_done`; liste boşken "raporu bitirdim" → `null`; iki benzer madde → `null`.

## D5 (küçük) — hava kaçırması
"istanbul hava" eşleşmiyor ("Denizli de yarın hava nasıl olacak" ve "yarın hava nasıl" eşleşiyor). Şehir + "hava" (soru ekisiz) kısa biçimi eklenebilir; şüphede modele bırak. Test: "istanbul hava" → weather; "hava yolu bileti" / "hava kirliliği raporu yaz" → eşleşmez.

## Teslim
İki commit; iletide `npm test` sonucu. Sonra Claude yeniden denetler, kullanıcı onayıyla canlıya alınır.
