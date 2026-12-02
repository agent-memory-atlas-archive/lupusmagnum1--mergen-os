# Slack uygulamasi (Socket Mode)
Hedef: SLACK_BOT_TOKEN (xoxb-), SLACK_APP_TOKEN (xapp-), SLACK_ALLOWED_USER.
On kosul: kullanicinin bir Slack calisma alani olmali (yoksa slack.com/get-started ile ucretsiz acar; ask_user).
1. browser_open https://api.slack.com/apps?new_app=1 . Giris ask_user.
2. "From scratch" → ad "Mergen", calisma alanini sec → Create.
3. Sol menu "Socket Mode" → Enable. Token adi "mergen-socket", scope connections:write → Generate. Olusan xapp- tokenini SLACK_APP_TOKEN olarak browser_capture_secret ile kaydet.
4. "OAuth & Permissions" → Bot Token Scopes: chat:write, im:history, im:read, im:write. 
5. "Event Subscriptions" → Enable → Subscribe to bot events: message.im → Save.
6. "App Home" → Messages Tab acik, "Allow users to send Slash commands and messages from the messages tab" isaretli.
7. "Install App" → Install to Workspace → izin ekranini kullanici onaylar (ask_user).
8. "Bot User OAuth Token" (xoxb-) degerini SLACK_BOT_TOKEN olarak kaydet.
9. Kullaniciya: "Mergen'i yeniden baslat, Slack'te Mergen'e DM at; eslestirme icin kullanici kimligini soyleyecek."
