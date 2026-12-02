Yedeği geri yüklemek için aşağıdaki adımları izleyin. Bu işlem, proje klasörünüzü yedeğin alındığı tarihi ve saatiyle eşleşen tam duruma getirir (70+ değiştirilmiş ve 9 izlenmeyen dosyanın hâlâ commit edilmediği, yedek alınan anın tam kopyası).

---

🔁 Yedek Geri Yükleme Adımları
*(E:\MERGEN\mergen-os klasörünüz için)*

Tüm programları kapatın
Editörler (VS Code, Notepad++ vb.), terminal pencereleri ve dosya gezgininde açık olan klasörleri kapatın.
*Neden?* Dosyaların kilitli olmaması için.
PowerShell'i Yönetici olarak açın (isteğe bağlı ama önerilir)
Başlat → "PowerShell" → sağ tık → "Yönetici olarak çalıştır".
Yedeğin varlığını kontrol edin

   Test-Path "E:\MERGEN\mergen-os\backups\auto\2026-10-14-02-08"
   
Çıktı True olmalı. False ise yedeğin adı veya yolu farklı olabilir (yedek alma zamanını kontrol edin).
Geri yükleme komutunu çalıştırın

   robocopy "E:\MERGEN\mergen-os\backups\auto\2026-10-14-02-08" "E:\MERGEN\mergen-os" /MIR /COPYALL /R:2 /W:5
   
Açıklamalar:
/MIR = Kaynakla destination'ı tam olarak eşleştir (ekstra dosyaları siler, eksiklerini kopyalar).
/COPYALL = Özellikler, zaman damgası, ACL vb. tüm verileri kopyalar.
/R:2 / /W:5 = Hata durumunda 2 deneme, 5 saniye bekleme (dosya kilitliyse deneme sayısını artırır).
Doğrulama
Komut tamamlandıktan sonra, birkaç dosyayı kontrol edin:

     # Örnek: apps/hud/index.html'in son değiştirilme zamanını yedekle karşılaştır
     (Get-Item "E:\MERGEN\mergen-os\apps\hud\index.html").LastWriteTime
     
Bu zaman, yedek alınan tarihe/saatine (14.10.2026 02:08) çok yakın olmalıdır.
---

⚠️ Önemli Notlar
Bu işlem, şu anki tüm değişiklikleri siler (commit edilmemiş 70+ dosya ve 9 izlenmeyen dosya dahil).
Eğer merge sonrası başka şeyler yapıp commitleyebildiyseniz, bu yedek onu geri almaz – sadece yedek alınan anın durumunu getirir.
.git klasörü de yedekle geri gelir → Bu, Git geçmişinizi de yedek anına döndürür. Ancak şu anda hiçbir commit yapmadığınız için (sadece çalışma dizininde değişiklikler var), bu durumda .git içeriği yedekle aynı olacaktır (son commit hâlâ mergen/code-20261012-070341 dalındaki son commit).
Yedek klasörü proje içindedir → backups\auto\ klasörü silinmez; sadece onun içeriği ana klasöre kopyalanır.
---

❓ Senaryo: Merge yaptıktan sonra geri yükleme isterseniz
Eğer merge işlemini yaptınız ve sonucundan memnun kalmadıysanız:

Yukarıdaki adımları uygulayarak yedeği geri yükleyin.
Bu, şu anki main dalınızı da yedek alınan anın durumuna getirir (çünkü yedeğin alındığı anda main dalı hâlâ eskiydi).
Sonra tekrar denemek isterseniz, önce yedekten sonraki adımları (commit + merge) uygulayın.
---

Onay verirseniz, şu anki yedeği kullanarak güvenle merge işlemine geçebiliriz.

Yedeği nasıl geri yükleyeceğinizi öğrendiniz; şimdi merge işlemi için onay verir misiniz? (Hex, tam Git yolu ile commit + merge adımlarını çalıştıracak.)