# HUD V5.0 - The Radial Quantum Core Vision (Milyon Dolarlık SaaS Arayüzü)

## 1. Mimari Düzen (Radial / Node-Based Layout)
Eski 3 sütunlu klasik dashboard tasarımı tamamen terk edilecek.
Merkezde yalnızca **Holografik Orb (Mergen Logosu)** yer alacak. 
Arayüzdeki paneller (Social Media Intel, Market Data, Swarm Status) bu merkezdeki Orb'dan dışarıya doğru uzanan **"Fütüristik Devre Kanalları (Circuit Lines)"** veya **"Işık Kolları"** ile birbirine bağlanmış hareketli kartlar (Floating Nodes) şeklinde tasaralanacak. J.A.R.V.I.S veya Iron Man arayüzü hissi tam anlamıyla yansıtılacak.

## 2. Orb ve Ses Reaksiyonları (Sessiz İletişim)
Mergen konuştuğunda artık ekrana bir "altyazı (transcript)" akmayacak. 
Bunun yerine tüm odak merkezdeki Orb'da olacak. Mergen konuşurken Orb, sesin dalga boyuna ve tonuna göre eşzamanlı olarak titreşecek (Audio Visualizer). Mergen'in duygu durumu ve işlem fazları (Dinliyor, Düşünüyor, Hata) doğrudan Orb'un renk nuanslarına (Turkuaz, Derin Mor, Kırmızı) yansıyacak.

## 3. Sistem Logları (Background Flow)
Ekranın ortasını devasa şekilde kaplayan, verimsiz "Terminal/Log" alanı kaldırılacak.
Sistem logları, ana Orb'un hemen altında, arka planla bütünleşik (camgöbeği/siyah arası %10 opacity ile), yukarıya doğru kaybolarak akan çok hafif bir siberpunk matris efektine dönüştürülecek. Loglar göz yormayacak, sadece sistemin "yaşadığını" hissettirecek.

## 4. Tespit Edilen Buglar ve Çözüm Planları (Sistem Kontrolü)
- **Bug 1: Medya Butonu Tıklama Taşması (Event Bubbling):** Sonraki şarkı butonuna basıldığında arkasındaki panelin genişleme (Modal) animasyonu tetikleniyor. Çözüm: CSS/JS katmanında `pointer-events` ve `event.stopPropagation()` mimarisi strict (katı) moda alınacak.
- **Bug 2: Notepad & Excel Açılmama / Yazı Yazılamaması:** WSL (Linux Alt Sistemi) içinden doğrudan Windows powershell.exe çağrılarında yol ve yetki sorunları yaşanıyor. Çözüm: Windows masaüstü otomasyonu için `robotjs` veya WSL-Windows Bridge (Özel bir powershell yönlendiricisi) yazılacak.
