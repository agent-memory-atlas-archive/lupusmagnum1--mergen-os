// Mergen HUD — U5 (tek dil, docs/ARAYUZ-SADELESTIRME-PLANI.md §8): kaynagi Ingilizce yazilmis ekranlarin Turkce karsiliklari.
// [Ingilizce, Turkce]; hud-i18n.js addSource ile eklenir (ana katalog ROWS 12 dili birden istedigi icin ayri dosya). Diger diller
// simdilik Ingilizce kalir (sonraki adim: 12 dil). Liste sayfalar Turkce kipte taranarak cikarildi: yalniz sayfanin kendi kaynaginda
// gecen metinler (veri, marka ve urun adlari, kod ornekleri yok). Cumle <b>/<a>/<em> ile bolunmusse parcalar yan yana okununca anlamlidir.
// Ana HUD bu dosyayi her zaman yukler; alt sayfalara hud-surface.js yalniz arayuz Turkceyken yukler.
(function (root) {
  var ROWS = [
    // ---- ana HUD
    
    
    
    
    ['Research', 'Araştırma'], ['Personal & CRM', 'Kişisel ve müşteri'], ['PC Operator', 'Bilgisayar operatörü'], ['System & Security', 'Sistem ve güvenlik'], ['Review & Skills', 'İnceleme ve skill\'ler'],
    ['Mail & Calendar', 'Posta ve takvim'], ['Connected Apps', 'Bağlı uygulamalar'], ['Verifier', 'Doğrulayıcı'], 
    
    ['You', 'Siz'],
    ['Write your request in the box first.', 'Önce isteğinizi kutuya yazın.'], ['Mode: Propose', 'Kip: Öner'], ['Mode: Ask', 'Kip: Sor'], ['Stopping…', 'Durduruluyor…'],
    ['Enter sends · Ctrl+Enter proposes · Shift+Enter new line · Tab changes mode · ? shortcuts', 'Enter gönderir · Ctrl+Enter önerir · Shift+Enter yeni satır · Tab kipi değiştirir · ? kısayollar'],
    ['Send in the current mode (Ask by default)', 'Geçerli kipte gönder (varsayılan Sor)'], ['Propose changes (nothing is written without approval)', 'Değişiklik öner (onaysız hiçbir şey yazılmaz)'], ['New line', 'Yeni satır'],
    ['Switch mode: Ask / Propose (press Esc first to leave the box with Tab)', 'Kip değiştir: Sor / Öner (kutudan Tab ile çıkmak için önce Esc)'], ['Stop the running job', 'Süren işi durdur'], ['Previous / next request', 'Önceki / sonraki istek'],
    ['Command palette (tests, test-fix loop, stop)', 'Komut paleti (testler, test-düzelt döngüsü, durdur)'], ['Show or hide this list (in an empty box)', 'Bu listeyi aç/kapat (boş kutuda)'],
    ['Code: ask about this project', 'Kod: bu projeyi sor'], ['Code: propose changes', 'Kod: değişiklik öner'], ['Code: tests (approval)', 'Kod: testleri çalıştır (onaylı)'], ['Code: test-fix loop (approval)', 'Kod: test-düzelt döngüsü (onaylı)'], ['Code: stop', 'Kod: durdur'], ['Code: keyboard shortcuts', 'Kod: klavye kısayolları'],
    ['Copy code', 'Kodu kopyala'], ['Code copied', 'Kopyalandı'], ['Copy failed', 'Kopyalanamadı'], ['Show in Diff', 'Diff\'te göster'],
    ['Project files', 'Proje dosyaları'], ['Add to context', 'Bağlama ekle'], ['Added to context', 'Bağlama eklendi'], ['Context files', 'Bağlam dosyaları'], ['File tree activates after the next Mergen restart.', 'Dosya ağacı Mergen bir sonraki açılışta etkinleşir.'],
    ['Add a project file to the context (Tab completes; or click it in the file tree)', 'Bağlama proje dosyası ekle (Tab tamamlar; ya da ağaçta tıklayın)'],
    ['Diff (changes)', 'Diff (değişiklikler)'],
    ['Live output', 'Canlı çıktı'], ['output lines', 'satır çıktı'], ['Jump to latest', 'En yeniye in'], ['Stop the run', 'Çalışmayı durdur'],
    ['Main sections', 'Ana başlıklar'],
    ["Turn on", "Etkinleştir"], ["Shows the exact steps first; nothing runs before you confirm.", "Önce adımları gösterir; siz onaylamadan hiçbir şey çalışmaz."], ["Sends something out or moves money: cannot run on its own.", "Dışarı bir şey gönderiyor ya da para hareket ettiriyor: kendi başına çalışamaz."], ["Fixed workflow", "Sabit iş akışı"], ["Skill on a schedule", "Zamanlanmış beceri"], ["Scheduled request", "Zamanlanmış istek"], ["Turn this on?", "Bunu etkinleştireyim mi?"], ["When should it run? (e.g. 09:00, weekdays 08:30, every 60)", "Ne zaman çalışsın? (ör. 09:00, weekdays 08:30, every 60)"], ["Turned on", "Etkinleştirildi"], ["Steps that write or send still ask for your approval each time.", "Yazan veya gönderen adımlar her seferinde yine onayınızı ister."], ["Read-only steps run on their own.", "Yalnız okuyan adımlar kendiliğinden çalışır."], ["This suggestion no longer exists.", "Bu öneri artık yok."], ["Only new suggestions can be turned on.", "Yalnız yeni öneriler etkinleştirilebilir."], ["This pattern sends something out or moves money, so it cannot run on its own. Do it by hand with approval.", "Bu iş dışarı bir şey gönderiyor ya da para hareket ettiriyor; kendi başına çalışamaz. Onayla elle yapın."], ["The original runs could not be read, so the steps cannot be rebuilt.", "Önceki çalıştırmalar okunamadı; adımlar yeniden kurulamıyor."], ["Choose when it should run (for example 09:00 or \"weekdays 08:30\").", "Ne zaman çalışacağını seçin (ör. 09:00 ya da \"weekdays 08:30\")."], ["The suggestion changed since you looked at it. Open it again.", "Öneri siz baktıktan sonra değişti. Yeniden açın."], ["Approve this skill first; only live skills can be scheduled.", "Önce bu beceriyi onaylayın; yalnız canlı beceriler zamanlanabilir."], ["Automations are not turned on in test mode.", "Test modunda otomasyon etkinleştirilmez."], ['Back to HUD', "HUD'a dön"], ['Nixy, a small notch at the top of your screen: chat, note, reminder, read the screen.', 'Nixy, ekranın üstünde küçük bir çentik: sohbet, not, hatırlatıcı, ekranı okuma.'],
    ['After every video Mergen checks it for TikTok, Reels and Shorts (safe areas, loudness, first seconds) and prepares three titles. Nothing is published without you.', 'Mergen her videodan sonra TikTok, Reels ve Shorts için denetim yapar (güvenli alan, ses seviyesi, ilk saniyeler) ve üç başlık hazırlar. Siz olmadan hiçbir şey yayınlanmaz.'],
    ['YouTube Analytics (optional)', 'YouTube Analytics (isteğe bağlı)'], ['Where viewers leave each video; turn on in Activation Requests, then reconnect the channel', 'İzleyicinin her videoda nerede ayrıldığı; Aktivasyon İstekleri sayfasından açın, sonra kanalı yeniden bağlayın'], ['Shell', 'Kabuk'], ['Open terminal', 'Terminali aç'], ['Close terminal', 'Terminali kapat'], ['Start Claude Code', "Claude Code'u başlat"], ['Start Codex', "Codex'i başlat"],
    ['Loading terminal…', 'Terminal yükleniyor…'], ['Terminal closed.', 'Terminal kapandı.'], ['Could not load the terminal files.', 'Terminal dosyaları yüklenemedi.'],
    ['Your own shell in the project folder. Mergen does not type here, read the output or save it.', 'Proje klasöründe kendi kabuğunuz. Mergen buraya yazmaz, çıktıyı okumaz ve saklamaz.'],
    ['Choose a project folder for Mergen Code first.', 'Önce Mergen Code için bir proje klasörü seçin.'], ['A terminal is already open. Close it first.', 'Bir terminal zaten açık. Önce kapatın.'],
    ['The terminal does not open in test mode.', 'Terminal test modunda açılmaz.'], ['The shell could not be started.', 'Kabuk başlatılamadı.'], ['The terminal package is not installed.', 'Terminal paketi kurulu değil.'],
['No proposed changes yet. Use Propose (Ctrl+Enter) to see a diff here.', 'Henüz önerilen değişiklik yok. Diff görmek için Öner (Ctrl+Enter).'], ['new file', 'yeni dosya'], ['already applied', 'uygulandı'],
    ['Side by side (u)', 'Yan yana (u)'], ['Unified (u)', 'Birleşik (u)'], ['Nothing is written until you approve. No commit, no push.', 'Onaylayana kadar hiçbir şey yazılmaz. Commit ve push yok.'],
    ['Request approval for this file', 'Bu dosya için onay iste'], ['Request approval for selected', 'Seçilenler için onay iste'],
    ['Code context', 'Kod bağlamı'], ['nothing running', 'boşta'], ['thinking…', 'düşünüyor…'], ['approval waiting', 'onay bekliyor'], ['last test', 'son test'], ['STOP ALL', 'DURDUR'],
    ['Project folder (Permissions → Mergen Code)', 'Proje klasörü (İzinler → Mergen Code)'], ['Branch and changed files (Repository pane)', 'Dal ve değişen dosyalar (Depo bölmesi)'], ['Language model (Models page)', 'Dil modeli (Modeller sayfası)'],
    ['team mode on', 'ekip kipi açık'], ['team mode off', 'ekip kipi kapalı'], ['Team mode: plan → change → review by another model (Permissions)', 'Ekip kipi: plan → değişiklik → başka modelle inceleme (İzinler)'],
    ['Last test run (Output pane)', 'Son test çalıştırması (Çıktı bölmesi)'], ['Today\'s model spending (Spending limit)', 'Bugünkü model harcaması (Harcama tavanı)'], ['Emergency stop (asks for confirmation)', 'Acil durdurma (onay ister)'],
    ['Code mode', 'Kod kipi'], ['? Ask', '? Sor'], ['± Propose', '± Öner'], ['✓ Apply', '✓ Uygula'], ['Changes are applied only from the approval card. This opens the Approval Queue.', 'Değişiklik yalnız onay kartından uygulanır. Bu düğme Onay kuyruğunu açar.'],
    ['Commands: /ask, /test, /fix, /claude, /codex, /stop (Tab completes)', 'Komutlar: /ask, /test, /fix, /claude, /codex, /stop (Tab tamamlar)'], ['Ask Mergen a general question (no code context)', 'Mergen\'e genel soru sor (kod bağlamı eklenmez)'], ['General question moved to the main chat box (no code context). Press Enter there to send.', 'Genel soru ana sohbet kutusuna taşındı (kod bağlamı yok). Göndermek için orada Enter.'], ['general question', 'genel soru'], ['Run the tests (approval)', 'Testleri çalıştır (onaylı)'],
    ['Test-fix loop; the text after it is the goal (approval)', 'Test-düzelt döngüsü; ardındaki metin hedeftir (onaylı)'], ['Propose changes for the text after it', 'Ardındaki metin için değişiklik öner'],
    ['Give the job to your own Claude Code (temporary copy; approval)', 'İşi kendi Claude Code\'unuza verin (geçici kopya; onaylı)'], ['Give the job to your own Codex (temporary copy; approval)', 'İşi kendi Codex\'inize verin (geçici kopya; onaylı)'], ['Show the keyboard shortcuts', 'Klavye kısayollarını göster'],
    ['This is not available right now.', 'Bu şu an kullanılamıyor.'], ['External agents are off or this one is not installed. Turn them on below the box.', 'Harici ajanlar kapalı ya da bu kurulu değil. Kutunun altından açın.'], ['Unknown command. Type / to see the list.', 'Bilinmeyen komut. Listeyi görmek için / yazın.'],
    ['Ask (read-only)', 'Sor (yalnız okur)'], ['Propose changes', 'Değişiklik öner'], ['Run tests (approval)', 'Testleri çalıştır (onaylı)'], ['Test-fix loop (approval)', 'Test-düzelt döngüsü (onaylı)'], ['Stop', 'Durdur'],
    ['Content queue', 'İçerik sırası'], ['token saved · not verified', 'anahtar kayıtlı · doğrulanmadı'], ['· 30 days', '· 30 gün'], ['· Open risk:', '· Açık risk:'], ['Medium', 'Orta'],
    ['Open in External Browser ↗', 'Dış tarayıcıda aç ↗'], 
    ['GPU: nvidia-smi via Mergen', 'Ekran kartı: Mergen üzerinden nvidia-smi'], 
    
    ['Daily briefing', 'Günlük özet'], ['Click: focus for 90 min (only urgent notifications)', 'Tıklayın: 90 dk odak (yalnız acil bildirimler)'],
    ['Standard HUD layout.', 'Standart HUD yerleşimi.'], ['Highlights Daily Briefing and the operations dock; dims secondary cards.', 'Günlük özeti ve operasyon çubuğunu öne çıkarır; ikincil kartları soldurur.'],
    ['Hides the news ticker and softens glows.', 'Haber bandını gizler, parıltıları yumuşatır.'], ['Highlights Video Studio and the Approval Queue for review.', 'İnceleme için Video Stüdyosu\'nu ve onay kuyruğunu öne çıkarır.'],
    ['Three panes for coding: conversation, repository status and live output. Cards are hidden.', 'Kodlama için üç bölme: sohbet, depo durumu ve canlı çıktı. Kartlar gizlenir.'],
    ['CPU · Mergen hardware monitor', 'İşlemci · Mergen donanım izleyicisi'], ['Video studio', 'Video stüdyosu'], 
    ['Next', 'Sonraki'], ['Guard off, no pending approvals, telemetry current', 'Acil durdurma kapalı, bekleyen onay yok, ölçümler güncel'],
    ['Developer view', 'Geliştirici görünümü'], ['Ask Mergen about this project…', 'Bu proje hakkında Mergen\'e sorun…'],
    ['Runs the tests; if they fail, Mergen Code proposes a fix and runs them again. Every run and every change still needs your approval. At most 2 fix rounds.', 'Testleri çalıştırır; geçmezse Mergen Code bir düzeltme önerir ve testleri yeniden çalıştırır. Her çalıştırma ve her değişiklik yine onayınızı ister. En çok 2 düzeltme turu.'],
    ['Revenue hub', 'Gelir merkezi'], ['Neural link', 'Sinir bağlantısı'], 
    ['HUD Platform Browser', 'HUD platform tarayıcısı'], ['Reload', 'Yenile'], ['Background jobs', 'Arka plan işleri'],

    // ---- Kurulum (setup)
    
    ['(required)', '(zorunlu)'], ['YouTube channel', 'YouTube kanalı'], ['Walk me through it (spoken, step by step)', 'Bana eşlik et (sesli, adım adım)'], 
    ['Scan the QR with your phone or open', 'QR kodu telefonunuzla tarayın ya da açın:'], ['in Telegram. Do this by hand in the Telegram app on your phone.', '(Telegram\'da). Bunu telefonunuzdaki Telegram uygulamasında elle yapın.'],
    [', give a name and a username ending in', ', bir ad ve sonu şununla biten bir kullanıcı adı verin:'], ['Send the 6-digit code that appears to your bot.', 'Çıkan 6 haneli kodu botunuza gönderin.'], ['Replace', 'Değiştir'],
    ['Step-by-step guide and troubleshooting', 'Adım adım rehber ve sorun giderme'], ['Move the token without typing:', 'Anahtarı yazmadan taşıyın:'], ['open', 'aç'],
    ['or Telegram Desktop on this PC with the same account, copy the token from the BotFather chat and paste it above.', 'ya da bu bilgisayarda aynı hesapla Telegram Desktop\'u açın, anahtarı BotFather sohbetinden kopyalayıp yukarı yapıştırın.'],
    ['If your account gets frozen:', 'Hesabınız dondurulursa:'], ['in Telegram.', '(Telegram\'da).'], ['"Rejected" or "Unauthorized":', '"Rejected" ya da "Unauthorized" görürseniz:'],
    ['the token is wrong or revoked. In BotFather open', 'anahtar yanlış ya da iptal edilmiş. BotFather\'da şunu açın:'], ['→ your bot →', '→ botunuz →'], [', copy the new token and press', ', yeni anahtarı kopyalayıp şuna basın:'],
    ['If the code does not go through:', 'Kod geçmezse:'], ['first, then the 6-digit code.', 'önce bunu, sonra 6 haneli kodu gönderin.'], ['Prefer not to use Telegram?', 'Telegram kullanmak istemiyor musunuz?'],
    ['To get approvals on your phone as notifications, open the', 'Onayları telefonunuzda bildirim olarak almak için telefonda şu sayfayı açın:'], ['page on your phone and allow notifications.', 've bildirimlere izin verin.'],
    ['Choose an app', 'Bir uygulama seçin'], ['1 · Google OAuth client', '1 · Google OAuth istemcisi'], 
    
    
    ['2 · YouTube channels', '2 · YouTube kanalları'], 
    
    
    ['Reconnect', 'Yeniden bağla'], ['Connect', 'Bağla'],
    
    ['3 · Binance Demo Trading', '3 · Binance demo işlem'], 
    
    ['5 · Affiliate links', '5 · Ortaklık bağlantıları'], 
    
    ['Public link address not set yet — links will be added to videos once it is.', 'Açık bağlantı adresi henüz yok; ayarlanınca bağlantılar videolara eklenir.'],
    
    
    
    
    
    ['7 · Personal API (other devices)', '7 · Kişisel API (diğer cihazlar)'], 
    
    
    
    ['9 · Connected apps (Gmail, Slack, Notion, GitHub…)', '9 · Bağlı uygulamalar (Gmail, Slack, Notion, GitHub…)'], 
    
    
    
    
    
    ['No local MCP servers.', 'Yerel MCP sunucusu yok.'], ['4 · Optional boosters', '4 · İsteğe bağlı güçlendiriciler'],
    
    ['No verification key in this install; updates are off.', 'Bu kurulumda doğrulama anahtarı yok; güncellemeler kapalı.'], ['No package in the inbox.', 'Gelen kutusunda paket yok.'],
    ['Bot token (123456789:AA…)', 'Bot anahtarı (123456789:AA…)'], ['Auth config ID (ac_…)', 'Yetki ayarı kimliği (ac_…)'], 
    
    
    
    
    
    

    // ---- Mağaza, skill'ler ve diğer alt sayfalar
    ['weekdays 08:30', 'hafta içi 08:30'], 
    
    
    ['Title:', 'Başlık:'], ['Gap:', 'Boşluk:'], ['Make this', 'Bunu yap'], ['Skills Compiler', 'Skill derleyici'],
    ['Live execution not implemented', 'Canlı yürütme yok'], 
    ['Setup', 'Kurulum'], ['Build', 'Hazırla'], 
    
    ['Products', 'Ürünler'],
    ['Needs a few published videos. Mergen then feeds the best hooks back into new scripts automatically.', 'Birkaç yayınlanmış video gerekir. Sonra Mergen en iyi girişleri yeni senaryolara kendiliğinden aktarır.'],
    ['Shadow mode:', 'Gölge kipi:'], ['Shadow mode: off', 'Gölge kipi: kapalı'], 

    // ---- İlk kurulum sihirbazı (welcome)
    ['WELCOME', 'HOŞ GELDİNİZ'], ['01 · GOALS', '01 · HEDEFLER'], ['02 · CHANNELS', '02 · KANALLAR'], ['03 · AUTONOMY', '03 · ÖZERKLİK'], ['04 · RHYTHM', '04 · DÜZEN'], ['05 · YOUR TIME\'S VALUE', '05 · ZAMANINIZIN DEĞERİ'],
    ['06 · FILES & HELPER', '06 · DOSYALAR VE YARDIMCI'], ['07 · MERGEN\'S VOICE', '07 · MERGEN\'İN SESİ'], ['08 · AI BRAIN & KEYS', '08 · YAPAY ZEKÂ BEYNİ VE ANAHTARLAR'], ['09 · LACE UP', '09 · HAZIRLAN'],
    ['Let\'s make Mergen', 'Mergen\'i'], ['yours', 'size göre ayarlayalım'],
    ['Five quick questions, about two minutes. Mergen uses your answers to pick its jobs, its tone and how much it may do on its own. Keys and accounts come last — you can skip them for now.', 'Beş kısa soru, yaklaşık iki dakika. Mergen yanıtlarınıza göre işlerini, üslubunu ve kendi başına ne kadar iş yapacağını seçer. Anahtarlar ve hesaplar en sonda; şimdilik atlayabilirsiniz.'],
    ['What should Mergen call you?', 'Mergen size nasıl hitap etsin?'], ['Chat language', 'Sohbet dili'], ['English', 'İngilizce'], ['What do you do? (optional)', 'Ne iş yapıyorsunuz? (isteğe bağlı)'], ['Your city (weather, local news)', 'Şehriniz (hava durumu, yerel haberler)'],
    ['What should Mergen', 'Mergen neyle'], ['work on', 'ilgilensin'], ['Pick all that apply. Mergen assigns its specialists to these first.', 'Uyanların hepsini seçin. Mergen uzmanlarını önce bunlara atar.'],
    ['Shorts, long videos cut into shorts, comments', 'Shorts, uzun videodan kısa videolar, yorumlar'], ['Digital products', 'Dijital ürünler'], ['Guides, prompt packs, templates', 'Rehberler, istem paketleri, şablonlar'], ['Affiliate income', 'Ortaklık geliri'], ['Tracked links in every video', 'Her videoda izlenen bağlantılar'],
    ['Inbox triage, drafts, planning', 'Gelen kutusu ayıklama, taslaklar, planlama'], ['PC assistant', 'Bilgisayar yardımcısı'], ['Voice control, files, apps, routines', 'Sesle yönetim, dosyalar, uygulamalar, rutinler'], ['Leads, sponsors, follow-ups', 'Müşteri adayları, sponsorlar, takipler'],
    ['Daily briefings on your topics', 'Konularınızda günlük özetler'], ['Which', 'Hangi'], ['channels', 'kanallar'], ['should run?', 'çalışsın?'], ['Each one gets its own daily video. You can change this any time.', 'Her birinin kendi günlük videosu olur. Bunu istediğiniz zaman değiştirebilirsiniz.'],
    ['Mergen showing itself', 'Mergen kendini tanıtıyor'], ['Your own topic (optional)', 'Kendi konunuz (isteğe bağlı)'], ['How much may Mergen do', 'Mergen ne kadarını'], ['on its own', 'kendi başına yapsın'],
    ['Money, posting and deleting always need your approval. This sets everything else.', 'Para, paylaşım ve silme her zaman onayınızı ister. Bu ayar geri kalan her şeyi belirler.'], ['Careful', 'Temkinli'], ['Asks before almost everything. Replies to comments only with approval.', 'Neredeyse her şeyden önce sorar. Yorumlara yalnız onayla yanıt verir.'],
    ['Balanced', 'Dengeli'], ['Handles routine work and friendly comments; asks for the rest.', 'Gündelik işleri ve dostça yorumları halleder; gerisini sorar.'], ['Bold', 'Cesur'], ['Works fast within limits; you review the log and the approval queue.', 'Sınırlar içinde hızlı çalışır; siz günlüğü ve onay kuyruğunu gözden geçirirsiniz.'],
    ['When are you', 'Hangi saatlerde'], ['around', 'buradasınız'], ['Outside these hours Mergen keeps working quietly and only interrupts for urgent things.', 'Bu saatlerin dışında Mergen sessizce çalışmayı sürdürür, yalnız acil işlerde araya girer.'],
    ['Work starts', 'İş başlangıcı'], ['Work ends', 'İş bitişi'], ['Quiet nights', 'Sessiz geceler'], ['00:00–07:00 only urgent alerts', '00:00–07:00 yalnız acil uyarılar'], ['Always on', 'Hep açık'], ['Notify me at any time', 'Bana her an bildir'],
    ['Answers in a few lines', 'Birkaç satırda yanıt'], ['Detailed', 'Ayrıntılı'], ['Explains the why', 'Nedenini açıklar'], ['What is an hour of', 'Bir saat'], ['your time', 'zamanınızın'], ['worth?', 'değeri ne kadar?'],
    ['Mergen uses this for the value meter: how many hours and how much money its work saved you.', 'Mergen bunu değer sayacı için kullanır: işinin size kaç saat ve ne kadar para kazandırdığı.'], ['Hourly value', 'Saatlik değer'], ['Currency', 'Para birimi'],
    ['What may Mergen', 'Mergen neleri'], ['look through', 'inceleyebilsin'],
    ['Mergen indexes documents (PDF, Word, Excel, text) in these folders on this PC so you can ask about their contents. Files are only read, never changed. The index stays on this computer; folders that look like passwords, bank or phone backups are skipped.', 'Mergen içeriklerini sorabilmeniz için bu bilgisayardaki şu klasörlerdeki belgeleri (PDF, Word, Excel, metin) dizine ekler. Dosyalar yalnız okunur, asla değiştirilmez. Dizin bu bilgisayarda kalır; parola, banka ya da telefon yedeğine benzeyen klasörler atlanır.'],
    ['Folders to index (one per line)', 'Dizine eklenecek klasörler (her satıra bir)'], ['Screen helper: on', 'Ekran yardımcısı: açık'], 
    ['Screen helper: off', 'Ekran yardımcısı: kapalı'], ['Use Mergen only from its own window.', 'Mergen\'i yalnız kendi penceresinden kullanın.'], ['Pick Mergen\'s', 'Mergen\'in'], ['speaking voice', 'konuşma sesini seçin'],
    ['Tap a voice to hear it. Mergen uses the same voice for spoken replies, “Hey Mergen” and every video. All ten run on this PC and speak eleven languages. You can change it later by running this wizard again or by asking Mergen to change its voice.', 'Dinlemek için bir sese dokunun. Mergen sesli yanıtlarda, "Hey Mergen"de ve her videoda aynı sesi kullanır. On sesin hepsi bu bilgisayarda çalışır ve on bir dil konuşur. Sonra bu sihirbazı yeniden çalıştırarak ya da Mergen\'e sesini değiştirmesini söyleyerek değiştirebilirsiniz.'],
    ['Tap to listen', 'Dinlemek için dokunun'], ['Choose your', 'Kendi'], ['language model', 'dil modelinizi seçin'],
    ['All providers are equal: you pick one and enter your own key. You can change this any time on the', 'Bütün sağlayıcılar eşittir: birini seçer, kendi anahtarınızı girersiniz. Bunu istediğiniz zaman şu sayfada değiştirebilirsiniz:'],
    ['page. With a cloud provider, what you write is sent to that provider. Keys are encrypted with Windows DPAPI on this PC and never shown to the AI.', '. Bulut sağlayıcıda yazdıklarınız o sağlayıcıya gider. Anahtarlar bu bilgisayarda Windows DPAPI ile şifrelenir ve yapay zekâya asla gösterilmez.'],
    ['Language model', 'Dil modeli'], ['Decide later (default: Google Gemini)', 'Sonra karar ver (varsayılan: Google Gemini)'], ['Google Gemini — free tier (aistudio.google.com)', 'Google Gemini — ücretsiz katman (aistudio.google.com)'],
    ['OpenRouter — free and paid models, one key (openrouter.ai)', 'OpenRouter — ücretsiz ve ücretli modeller, tek anahtar (openrouter.ai)'], ['Ollama — local, private, no key', 'Ollama — yerel, özel, anahtarsız'], ['Local server (LM Studio, llama.cpp) — no key', 'Yerel sunucu (LM Studio, llama.cpp) — anahtarsız'],
    ['API key', 'API anahtarı'], ['Model (optional)', 'Model (isteğe bağlı)'], ['Nothing changes now. Without a choice Mergen uses Google Gemini once its key is saved.', 'Şimdi hiçbir şey değişmez. Seçim yapmazsanız Mergen, anahtarı kaydedilince Google Gemini\'yi kullanır.'],
    ['Composio key — Gmail, Slack, Notion, GitHub + 1000 apps (composio.dev › API keys)', 'Composio anahtarı — Gmail, Slack, Notion, GitHub + 1000 uygulama (composio.dev › API keys)'], ['Pexels key — free stock video (pexels.com/api)', 'Pexels anahtarı — ücretsiz stok video (pexels.com/api)'],
    ['Telegram bot token (optional)', 'Telegram bot anahtarı (isteğe bağlı)'], ['Mergen is ready to', 'Mergen'], ['get going', 'başlamaya hazır'],
    ['These keys unlock the rest. Skip them now and add them in Setup whenever you like — Mergen works in practice mode meanwhile.', 'Bu anahtarlar gerisini açar. Şimdi atlayıp istediğiniz zaman Kurulum\'dan ekleyebilirsiniz; Mergen bu arada alıştırma kipinde çalışır.'],
    ['Back', 'Geri'], ['Open Setup', 'Kurulumu aç'], ['Continue', 'Devam'], ['Your first name', 'Adınız'], ['e.g. business owner, creator, developer', 'ör. işletme sahibi, içerik üreticisi, yazılımcı'], ['e.g. Denizli', 'ör. Denizli'],
    ['e.g. Denizli real estate, home workouts', 'ör. Denizli emlak, evde spor'], ['paste your key (optional if already saved)', 'anahtarınızı yapıştırın (kayıtlıysa gerekmez)'], ['from @BotFather', '@BotFather\'dan'],
    ['Test sample limits', 'Deneme test sınırları'],   // tests/hud-i18n-tr.test.js addSource ornegi: yalniz Turkce kalir
  ];
  if (typeof module === 'object' && module.exports) { module.exports = { ROWS: ROWS }; return; }
  root.MergenI18nTr = ROWS;
  if (root.MergenI18n && root.MergenI18n.addSource) { root.MergenI18n.addSource(ROWS); try { var c = root.MergenI18n.current(); if (c !== 'en' && root.document && root.document.body) root.MergenI18n.apply(c); } catch (e) {} }
})(typeof window !== 'undefined' ? window : null);
