# Mergen OS — Sandbox ve Fixture Politikası

Bu politika gelecekteki ses (Faz 1), görsel düzenleme (Faz 2) ve belge (Faz 5A) işleri içindir.
P0'da yalnızca kökler, belgeler ve saf yardımcılar vardır; **gerçek ses, görsel, video veya belge
işleme yapılmaz**, ikili veya lisanslı örnek medya indirilmez.

## 1. Kökler
| Kök | Amaç | Git |
|---|---|---|
| `workspace/voice-sandbox/` | Ses iş çıktıları | Yalnızca `.gitkeep` izlenir; içerik izlenmez (`workspace/` .gitignore'da) |
| `workspace/image-sandbox/` | Görsel düzenleme çıktıları | aynı |
| `workspace/doc-sandbox/` | Belge kopyaları ve türetilmiş çıktılar | aynı |
| `tests/fixtures/voice/` | Sentetik ses fixture'ları (metin, beklenen sonuçlar) | izlenir |
| `tests/fixtures/image/` | Sentetik görsel fixture'ları | izlenir |
| `tests/fixtures/docs/` | Sentetik belge fixture'ları | izlenir |

## 2. Kurallar
1. **Fixture'lar sentetik ve lisanssızdır.** Testler için üretilmiş metin, sayı ve basit yapılar. Gerçek kullanıcı dosyası,
   kişisel veri, telifli medya veya indirilmiş örnek kullanılmaz.
2. **Gerçek kullanıcı dosyaları varsayılan olarak salt-okunurdur.** Asıl dosyanın üzerine yazma yoktur.
3. **Çıktılar yalnızca iş kökünün altında oluşur:** `workspace/<tür>-sandbox/<job-id>/`.
4. **Silme, taşıma, bulut senkronu, yükleme, e-posta veya yayın yoktur.** Sandbox dışına çıkış ayrı onaylı bir eylemdir.
5. **İş izolasyonu:** her iş kendi `<job-id>` klasöründe çalışır; başka işin klasörüne erişemez.
6. **Yol güvenliği:** göreli yol, `..`, mutlak yol, sürücü harfi, UNC yolu, NUL karakteri ve sembolik bağlantı ile
   kök dışına çıkış reddedilir (`services/governance/sandbox-paths.js`).
7. **İş kimliği biçimi:** `^[a-z0-9][a-z0-9-]{2,63}$`.
8. **Ağsız testler:** testler ağ, model, GPU veya dış servis kullanmaz; sahte motorlar ve geçici dizinler kullanılır.

## 3. Hash ve provenance kuralı
Her iş, kendi kökünde `provenance.json` yazar (uygulama fazlarında):

```json
{
  "job_id": "voice-0001",
  "kind": "voice|image|doc",
  "created_at": "ISO-8601",
  "inputs":  [{ "ref": "fixture veya kullanıcı dosyası (salt-okunur)", "sha256": "…" }],
  "outputs": [{ "path": "göreli, iş kökü içinde", "sha256": "…" }],
  "engine":  { "registry_name": "config/model-registry.json içindeki ad", "version": "…" },
  "params":  { "seed": 0 },
  "status":  "READY FOR REVIEW"
}
```

- Motor her zaman model kaydındaki bir girişe bağlanır. Kayıtta olmayan veya `prohibited` bir motor kullanılamaz.
  (P0'da bu yalnızca politika simülasyonudur; canlı hatta zorlanmaz.)
- Çıktı durumu varsayılan `READY FOR REVIEW`'dur; otomatik yayın/yükleme yoktur.

## 4. Saklama ve temizlik
- Sandbox işleri varsayılan 30 gün saklanır; temizlik yalnızca sandbox kökleri içinde ve onaylı bir bakım
  eylemiyle yapılır. Gerçek kullanıcı dosyalarına dokunulmaz.
- Temizlik kalıcı silme sayıldığından ayrı onay gerektirir (CLAUDE.md §3).

## 5. Onay
- Sandbox içinde okuma ve taslak üretimi: uygulama fazının kendi onay kuralına bağlı.
- Sandbox dışına herhangi bir yazma, yayın, yükleme, gönderme: her seferinde açık onay.
