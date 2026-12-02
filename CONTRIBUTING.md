# Katkı rehberi / Contributing

> English below.

## Türkçe

Katkınız için teşekkürler. Mergen bir kişisel operasyon sistemidir ve kullanıcının hesaplarına, dosyalarına ve bilgisayarına dokunur; bu yüzden güvenlik kuralları her katkıdan önce gelir.

### Temel kurallar

1. **Yeniden yazma, genişlet.** Mevcut ajan, onay kuyruğu, zamanlayıcı, olay yolu, veritabanı ve HUD baştan yazılmaz. İkinci bir zamanlayıcı, onay sistemi veya veritabanı eklenmez. Önce mevcut kodu arayın ve uzantıyla genişletin.
2. **Fail-closed.** Belirsiz araç, uç nokta veya hedef engellenir. Yeni bir yan etkili araç (gönderme, yazma, silme, yayın, ödeme) mutlaka bir risk sınıfı ve onay yoluyla gelir (`services/core/tools.js`).
3. **Gizli değer yok.** Anahtar, token, parola, kişisel veri veya gerçek hesap bilgisi koda, teste, belgeye ya da günlüğe yazılmaz. Testlerde açıkça sahte değerler kullanın.
4. **Yeni bağımlılık yok** (önce bir issue açıp tartışın). Node'un yerleşik modülleri tercih edilir.
5. **Sessiz model geçişi yok.** Dil modeli katmanında seçili model hata verince başka modele kendiliğinden geçilmez (`docs/LLM-PROVIDERS.md`).

### Geliştirme

```bash
npm ci
npm test
```

- Testler `node --test "tests/**/*.test.js"` ile çalışır; geçici veritabanı ve sahte `fetch` kullanır. Gerçek OAuth, dış API, yayın veya sistem değişikliği test edilmez.
- Yeni özellik için `tests/` altına test ekleyin. Yeni araç `services/crew.js` içinde bir uzmana atanır.
- HUD renkleri belirteçtir; stile sabit renk yazmayın (`docs/HUD-THEME.md`).
- Depoda satır sonları LF'dir.

### Pull request

- Her PR tek bir konu içerir ve açıklayıcı bir başlık taşır.
- `npm test` geçmelidir.
- Güvenlik açığı bulduysanız herkese açık issue açmayın: [SECURITY.md](SECURITY.md).

### Katkı sözleşmesi (CLA)

Mergen OS iki lisanslıdır (AGPL-3.0 + ticari; bkz. [NOTICE](NOTICE)). Katkınızın her iki lisansla da dağıtılabilmesi için ilk pull request'inizde [katkı sözleşmesini](CLA.md) bir kez imzalarsınız: bot'un gösterdiği cümleyi PR'a yorum olarak yazmanız yeterli. Telif hakkı sizde kalır ve kabul edilen her katkı açık kaynak olarak da açık kalır.

## English

Thank you for contributing. Mergen is a personal operations system that touches the user's accounts, files and computer, so safety rules come before every change.

### Ground rules

1. **Extend, don't rewrite.** The existing agent, approval queue, scheduler, event bus, database and HUD are not rewritten. Do not add a second scheduler, approval system or database. Search the existing code first and extend it.
2. **Fail closed.** Unknown tools, endpoints or targets are blocked. Any new side-effecting tool (send, write, delete, publish, pay) must come with a risk class and an approval path (`services/core/tools.js`).
3. **No secrets.** Keys, tokens, passwords, personal data or real account details never go into code, tests, docs or logs. Use obviously fake values in tests.
4. **No new dependencies** without discussing in an issue first. Prefer Node built-ins.
5. **No silent model switching.** When the selected language model fails, the LLM layer never silently falls back to another model (`docs/LLM-PROVIDERS.md`).

### Development

```bash
npm ci
npm test
```

- Tests run with `node --test "tests/**/*.test.js"` using a temporary database and a fake `fetch`. Real OAuth, external APIs, publishing or system changes are never tested.
- Add tests under `tests/` for new features. New tools are assigned to a specialist in `services/crew.js`.
- HUD colors are tokens; do not hard-code colors in styles (`docs/HUD-THEME.md`).
- Line endings in the repository are LF.

### Pull requests

- One topic per PR, with a descriptive title.
- `npm test` must pass.
- Found a security issue? Do not open a public issue: see [SECURITY.md](SECURITY.md).

### Contributor License Agreement (CLA)

Mergen OS is dual-licensed (AGPL-3.0 + commercial; see [NOTICE](NOTICE)). So that your contribution can be distributed under both, you sign the [CLA](CLA.md) once, on your first pull request, by commenting the sentence the CLA bot shows. You keep your copyright, and every accepted contribution also stays open source.
