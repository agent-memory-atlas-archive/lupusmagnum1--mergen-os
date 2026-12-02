# Phase 8 Report: Interactive CLI & Daemon Mode

## Durum
- **CLI Handler:** `services/cli-handler.js` oluşturuldu. Terminal üzerinden (standart I/O `process.stdin` ve `process.stdout`) kullanıcı komutlarını interaktif (Daemon) şekilde dinleyen modül kodlandı.
- **Bootloader (app.js) Güncellemesi:** Sistem bir kere çalışıp kapanmak yerine (eski test mekanizması silindi) `cli.start()` komutu ile sürekli uyanık kalıp komut bekleyecek şekilde revize edildi.
- **AI Entegrasyonu:** Terminalden girilen her yazı `EventBus` üzerinden `cli:input` eventiyle sisteme dağılırken, aynı zamanda `AIRouter` üzerinden Google Gemini API'sine (3.1 Pro Preview) sorulup anında cevap döndürülüyor.

## Mimari Kararlar
- Sistem (Mergen OS) klasik bir asistan arayüzü gibi terminalden interaktif komut almaya hazırdır. 
- Ayrı bir Web UI yapılana kadar tüm geliştirme ve test ortamı Terminal üzerinden kesintisiz çalıştırılabilir.

*Tarih: 17 Eylül 2026*
