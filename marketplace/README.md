# Mergen resmi kataloğu

Bu klasör Mergen Mağazası'nın resmi kataloğudur (`docs/MARKETPLACE-PLAN.md`, M1). Mergen bu klasörü GitHub'dan
`https://raw.githubusercontent.com/<sahip>/<depo>/<dal>/marketplace` adresinden okur.

- `mergen-marketplace.json`: paket listesi (`mergen-marketplace/1`) ve `revoked` (geri çağrılanlar).
- `mergen-marketplace.sig`: kataloğun ed25519 imzası. **İmzasız ya da imzası tutmayan katalog kurulmaz.**
- `packages/<id>/SKILL.md`: tarif paketleri. Kurulurken yine injection kalkanı, kum havuzu ve onaydan geçer.

Paket ekleme: klasörü ve katalog kaydını ekleyin, sonra kendi bilgisayarınızda `node scripts/catalog-sign.js` çalıştırın
(paket hash'lerini doldurur ve imzalar). GitHub iş akışı yalnız doğrular (`node scripts/catalog-verify.js`), imzalamaz.
Bir paketi geri çağırmak için `revoked` listesine `{ "id": "...", "version": "1.0.0" | "*", "reason": "..." }` ekleyip yeniden imzalayın.
