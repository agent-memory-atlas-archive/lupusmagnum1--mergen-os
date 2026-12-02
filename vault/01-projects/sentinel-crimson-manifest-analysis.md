# Sentinel Crimson Manifest Analysis & HUD V6 Blueprint

## 1. Genel Değerlendirme
Yüklenen `mergen_os_sentinel_crimson_hud_and_feature_manifest.json` ve referans görsel inanılmaz derecede profesyonel bir B2B / Premium SaaS vizyonunu ortaya koyuyor. "Sentinel Crimson Command Center" tasarımı, önceki neon karmaşasından tamamen sıyrılmış; oturaklı, kurumsal, güvenlik odaklı (Human-in-the-loop) ve ticarileşmeye %100 uygun bir "Yönetim Ekranı" (Command Center) sunuyor.

## 2. Tasarım Dili (Sentinel Crimson)
- **Renk Paleti:** Ana zemin derin siyah (`#060607`), dumanlı cam (`rgba(18,18,25,0.68)`). Marka vurgusu *Crimson* (`#A80F32` ve `#E11D48`). Yerel / Güvenli / Normal işlemler için *Cyan* (`#20D8E9`). 
- **Merkez Orb:** Sadece bir "A.I. topu" değil, içerisinde yön bulmayı / yükselişi simgeleyen bir "Ok" (veya uçak) barındıran şeffaf, derinlikli bir küre. Okun sağ üst ucunda belirgin kırmızı-magenta bir parlama (flare) var.
- **Tipografi:** Minimal, okunabilir. Sloganlar yasak.

## 3. Mimari Yenilikler (Phase 00 & 01)
- **Modüler Paneller:** Sol tarafta "Günlük Brifing" (Odak ve Enerji durumlarıyla birlikte), Sağ tarafta "Gelir Merkezi" (Sosyal Medya, Pasif Gelir, Trade - Paper Mode).
- **Alt Çubuklar:** Orb'un hemen altında "Aktif Ajanlar" şeridi ve en altta ortalanmış, yüzdürülen (floating) oval "Voice/Chat Command Bar".
- **Üst Çubuk (Micro-Status):** Yerel Model, Bulut Fallback, GPU ve Maliyet Limiti mikro durumları.

## 4. Uygulama Planı (Phase 00 - Foundation)
Manifestonun "first_task" yönergesine uygun olarak:
1. `index.html` tamamen sıfırdan, *Sentinel Crimson* tasarım sistemiyle (Tauri/React öncesi HTML/Tailwind shell olarak) yeniden yazılacak.
2. Orb içerisine yön/ok geometrisi eklenecek.
3. Sol, sağ ve alt paneller manifestodaki yerleşim ve metinlerle (mock data) doldurulacak.
4. "Odaklanma Modu" (Focus Mode) özelliği, arayüzdeki `state` değişimleriyle (diğer panellerin soluklaşması) birleştirilecek.

## 5. Upcoming Updates (API Budget & Pexels Integration)
- **API Tracking UI:** HUD V6.1 must include a dedicated API Credit / Spending tracker. It needs to show daily/monthly usage and remaining budget visually.
- **Pexels API:** Integrate Pexels API for fetching high-quality, high-retention background stock footage (B-Roll) for vertical videos, combining it with AI-generated voiceovers/scripts.
- **Video Storage:** All generated/downloaded media will be routed to `E:\MERGEN\mergen-os\media\exports\`.
