# Telegram bot kurulumu
Hedef: TELEGRAM_BOT_TOKEN ve TELEGRAM_ALLOWED_CHAT_ID.
1. browser_open https://web.telegram.org/k/ . Giris yoksa ask_user: "Telegram Web'e QR kod ile giris yap, sonra devam de." ve dur.
2. Arama kutusuna "BotFather" yaz, @BotFather (mavi tikli) sohbetini ac.
3. Mesaj alanina /newbot yaz ve gonder. Bot adi olarak "Mergen", kullanici adi olarak "mergen_<rastgele4rakam>_bot" gonder. Kullanici adi alinmissa baska rakam dene.
4. BotFather'in cevabindaki token (123456789:AA... biciminde) iceren ogeyi browser_capture_secret ile TELEGRAM_BOT_TOKEN olarak kaydet. Token'i asla mesaja yazma.
5. Kullaniciya: "Mergen'i yeniden baslat; sonra botuna /start yaz. Bot sana chat ID'ni soyleyecek." (TELEGRAM_ALLOWED_CHAT_ID bu adimla tamamlanir.)
