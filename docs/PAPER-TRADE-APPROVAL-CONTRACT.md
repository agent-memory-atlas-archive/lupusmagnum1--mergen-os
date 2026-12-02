# Paper trade oturumu onay sözleşmesi

> Durum (2026-10-06): saf sözleşme (`services/paper-trade-contract.js`, `paper-trade-session/1`). **Trader'a bağlı değil**; oturum, emir veya API kurulumu başlatılmadı.
> **Live execution not implemented.** `mode: live` her durumda reddedilir.

## Risk politikası şablonu
| Sınır | Varsayılan | Üst sınır |
|---|---|---|
| Günlük zarar limiti | %3 | %5 |
| Pozisyon tavanı | %50 | %50 |
| Emir sayısı | 20 | 50 |
| Oturum süresi | 240 dk | 24 saat |
| Başlangıç bakiyesi (sanal) | 1000 | 100 000 |
| Kill switch ve zarar limiti oturumu durdurur | zorunlu | — |

## Onay isteği şablonu
- Hedef: `local_paper` (mod `paper`) veya `binance_demo` (mod `demo`); başka hedef reddedilir.
- İçerik: sembol, strateji ve risk sınırlarının tamamı; bütçe tavanı **0 USD** (gerçek para yok).
- Tek kullanımlık; istek değişirse onay geçersizdir; tüketilmiş onay yeniden kullanılamaz.
- Gizli alan (API anahtarı vb.) içeren istek reddedilir.

## Bugünkü gerçek durum
- Mevcut paper motoru sürekli çalışır (`trade_state.cfg`: paper, etkin) ve kendi risk ayarlarını kullanır; **bu sözleşme ona uygulanmıyor**.
- Sözleşmenin trader'a bağlanması (oturum başlat/bitir, emir sayacı, süre) ayrı geliştirme ister.

## Güncelleme — 2026-10-06: trader'a bağlandı
- Sözleşme `trade_paper_session` aracı ve trader emir kapısı üzerinden uygulanır: `docs/PAPER-TRADE-ACTIVATION.md`. Oturum yokken trader davranışı değişmez.
