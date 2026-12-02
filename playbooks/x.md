# X (Twitter) gelistirici hesabi
1. browser_open https://developer.x.com/en/portal/dashboard . Giris ask_user.
2. Ucretsiz planda kullanim amaci aciklamasi istenir: "Kisisel hesabimda kendi urettigim icerikleri zamanlanmis olarak paylasmak." Kosullari kullanici onaylar (ask_user).
3. Proje/uygulama olustur, "User authentication settings" → OAuth 2.0, tur "Native App", callback http://127.0.0.1:3000/oauth/x .
4. Client ID ogesini X_CLIENT_ID, Client Secret ogesini X_CLIENT_SECRET olarak kaydet.
