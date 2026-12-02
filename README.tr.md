# Mergen OS

[English](README.md) · [Mimari](docs/ARCHITECTURE.md) · [Kurulum](docs/INSTALL.md) · [Güvenlik Modeli](docs/SECURITY-MODEL.md)

**Eyleme geçmeden önce soran, her şeyi yerelde hatırlayan ve yaptığını kanıtlayan yerel öncelikli kişisel & B2B yapay zekâ işletim sistemi.**

Mergen OS doğrudan Windows bilgisayarınızda çalışır. Tam ekran komuta HUD'u, masaüstü çentik yardımcısı (**Nixy**), canlı toplantı ses zekâsı, çok kiracılı (multi-tenant) B2B ihracat merkezi, içerik stüdyosu ve geliştirici yardımcı pilotunu tek çatıda birleştirir — hepsi **SQLite FTS5 + `sqlite-vec` birleşik hafıza** ve sıkı bir **onay & güvenlik düzlemi** üzerinde çalışır.

Her iş aynı doğrulanabilir hattan geçer:  
**niyet → plan → risk, politika, maliyet ve veri sınıfı denetimi → onay → eylem → kanıt → doğrulama → öğrenme → geri alma.**

---

## Mimari

```mermaid
flowchart TB
  subgraph UI["Kullanıcı Yüzeyleri"]
    HUD["HUD Komuta Merkezi (12 Dil Lazy i18n)"]
    BIZ["Business Hub Pro (Multi-Tenant B2B)"]
    NIXY["Nixy Masaüstü Çentiği (Canlı Fısıldama)"]
    MOB["Mobil PWA (Tailscale / Yerel Ağ)"]
  end

  subgraph CORE["Mergen OS Çekirdeği (Node.js 24 + node:sqlite)"]
    AGENT["Orkestratör & Uzman Ekibi"]
    MODS["Modül Yöneticisi (Kişisel / B2B / İçerik / Geliştirici)"]
    SAFE["Güvenlik Düzlemi (Onay Kuyruğu · Kill Switch · Gizli Veri Kalkanı)"]
    UMEM["Birleşik Hafıza (SQLite FTS5 + sqlite-vec Hibrit RRF)"]
  end

  subgraph SIDECARS["İzole Python .venv Sidecar'lar (Supervisor)"]
    AUDIO["WASAPI Loopback Toplantı Ses Yakalayıcı"]
    NOTCH["Nixy WebView2 Çentik Arayüzü"]
    VOICE["Yerel Uyandırma, STT & TTS"]
  end

  UI --> AGENT
  UI --> MODS
  AGENT --> SAFE
  AGENT <--> UMEM
  BIZ <--> UMEM
  NIXY <--> UMEM
  CORE <--> SIDECARS
```

---

## 3 Dakikada Kurulum (Windows 10/11, Yönetici Yetkisi Gerekmez)

1. **Repoyu indirin** ve istediğiniz bir klasöre açın (ör. `Documents\Mergen-OS`).
2. **Tek tıkla kurun:** **`Install-Mergen.cmd`** dosyasına çift tıklayın (veya `powershell -ExecutionPolicy Bypass -File install.ps1` çalıştırın).
   - Node.js 24+ kurulu değilse taşınabilir Node.js'i SHA-256 doğrulamasıyla klasöre indirir.
   - Ses, canlı toplantı yakalama ve Nixy çentiği için izole Python **`.venv`** (`uv` veya `venv`) ortamını otomatik kurar.
3. **Modüllerinizi seçin:** `http://localhost:3000` adresini açın — ilk kurulum sihirbazından yalnızca ihtiyacınız olan modülleri (**Kişisel**, **B2B İhracat**, **İçerik Üretici**, **Geliştirici** veya **Tümü**) açıp isterseniz temiz bir **Demo Firma** ile hemen başlayın.

```powershell
# Veya Node.js 24+ ile manuel başlatma
npm install
npm start
```

> Hiçbir şey değiştirmeden tüm kurulum adımlarını görmek için: `powershell -File install.ps1 -DryRun`

---

## Canlı Toplantı Fısıldama & Nixy Çentiği Vitrini

| Canlı Toplantı Fısıldama & Nixy Çentiği | Komuta HUD & Business Hub |
| :---: | :---: |
| ![Nixy Canlı Toplantı Fısıldama](docs/media/nixy-live-meeting.gif) | ![Mergen HUD Genel Bakış](docs/media/hud-overview.png) |
| *Bluetooth kulaklık destekli çift kanallı WASAPI loopback ses yakalama, canlı itiraz radarı ve birleşik hafıza fısıldama kartları.* | *12 dilli lazy-load i18n, canlı sidecar sağlık göstergesi, onay kuyruğu ve çok kiracılı Business Hub.* |

*(Kendi kaydettiğiniz `.gif` / `.mp4` / `.png` görsellerini `docs/media/` altına koyarak yukarıdaki vitrini doldurabilirsiniz.)*

---

## Öne Çıkan Yetenekler

- **Tek Birleşik Hafıza (`FTS5 + sqlite-vec`):** Toplantı kayıtları (`vault/meetings/*.md`), B2B hesaplar, CRM aktiviteleri, günlük görev/zamanlamalar, sohbet özetleri ve aktif hafızalar tek bir hibrit RRF arama motorunda birleşir — **HUD Sohbet**, **Nixy Çentik** ve **Ask Mergen** aynı hafızayı sorgular.
- **Modüler OS Deneyimi:** **Kişisel**, **B2B İhracat**, **İçerik Üretici** ve **Geliştirici** modüllerini istediğiniz zaman HUD **MODÜLLER** ekranından veya `/api/system/modules` üzerinden açıp kapatın.
- **Çok Kiracılı Business Hub Pro:** Firma kuralları, pazar münhasırlıkları, sertifika radarı, katmanlı fiyat kilidi (`Project` / kilitli `Distributor`), müşteri kiti ve haftalık yönetim özetleri tamamen dinamik olarak SQLite (`biz_companies.profile_json`) üzerinden yönetilir.
- **İzole Sidecar Supervisor:** Otomatik `.venv` Python çözümlemesi, çökme kurtarma (en fazla 3 oto-restart) ve `/api/system/sidecars` üzerinden canlı sağlık takibi.
- **Hızlı 12 Dilli Arayüz:** Dil bazlı lazy-load JSON paketleri (`apps/hud/assets/i18n/*.json`) ilk JS yükünü **%97+ küçültür** (760 KB → ~15 KB).
- **Güvenlik Düzlemi:** Onay kuyruğu, kill switch, prompt-injection kalkanı, gizli değer redaksiyonu, yerel şifreli Mergen Kasa (`scrypt + AES-256-GCM`) ve isteğe bağlı OpenAI uyumlu yerel uç (`/v1/chat/completions`).

---

## Testler

```bash
npm test
```

Testler izole `MERGEN_TEST_MODE=1` kipinde, geçici/salt-okunur veritabanı ve sahte ağ ile çalışır. Gerçek hesap, dış API, yayın veya sistem değişikliği yapılmaz.

---

## Belgeler

- [docs/INSTALL.md](docs/INSTALL.md) — Kurulum rehberi
- [docs/KULLANIM-KILAVUZU.md](docs/KULLANIM-KILAVUZU.md) — Kullanım kılavuzu
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — Mimari
- [docs/SECURITY-MODEL.md](docs/SECURITY-MODEL.md) — Güvenlik modeli
- [docs/LLM-PROVIDERS.md](docs/LLM-PROVIDERS.md) — Dil modeli politikası
- [CONTRIBUTING.md](CONTRIBUTING.md) · [SECURITY.md](SECURITY.md)

---

## Lisans

Mergen OS iki lisanslıdır: herkes için **AGPL-3.0** ([LICENSE](LICENSE)) ve AGPL yükümlülükleri olmadan kullanmak isteyen kuruluşlar için **ticari lisans** ([COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md)). Ayrıntı: [NOTICE](NOTICE). Katkılar [katkı sözleşmesiyle](CLA.md) kabul edilir.
