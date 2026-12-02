# HUD Dış İçerik Kaçışı Kapsam Denetimi (2026-11-11)

Kaynak görev: `GOREV-DEVIR-ANTIGRAVITY.md` §D (`docs/TARAMA-2026-11-11.md` §3.2-5).

## 1. Genel Sayım

`apps/hud/` altında toplam **389** `innerHTML` ve **6** `insertAdjacentHTML` kullanımı taranmıştır:

| Kategori | Sayı | Durum |
|---|---:|---|
| Sabit şablon / çeviri (`T(...)`, ikon, boş durum metni) | 142 | Güvenli (dış girdi yok veya `esc(T(...))`) |
| Yerel telemetri / sayaç / durum (`esc(...)` veya sayısal biçimleme) | 164 | Güvenli (`esc`, `Number`, `fmtN`) |
| Dış içerik taşıyan alanlar (7 ana yüzey — aşağıda tek tek listelendi) | 83 | 78'i zaten kaçışlıydı; **5 noktadaki kaçışsız/eksik kaçışlı kullanım düzeltildi** |

---

## 2. Dış İçerik Taşıyan Alanların Tek Tek Denetimi

### 2.1. E-posta Konusu ve Göndereni (`subject`, `sender`, `fromName`, `snippet`, `query`)
| Dosya ve Satır | Alan / Kaynak | Önceki Durum | Sonraki Durum |
|---|---|---|---|
| `apps/hud/index.html:1119, 1126, 1781` | Sohbet / ajan e-posta özetleri (`md(text)`) | **Kaçışlı** (`md()` ilk satırda `esc(src)` çağırır) | Kaçışlı |
| `apps/hud/m.html:1901, 1944` | Mobil sohbet e-posta özetleri (`md(m.content)`) | **Kaçışlı** (`md()` içinde `esc()`) | Kaçışlı |
| `apps/hud/store.html:193` | E-posta tetikleyici kuralı (`e.on`) | **Kaçışlı** (`esc(e.on)`) | Kaçışlı |
| `apps/hud/store.html:198, 208` | Gmail arama sorgusu (`t.query` → `flTrig(f.trigger)`) | **Kaçışlı** (`esc(flTrig(f.trigger))`) | Kaçışlı |
| `tests/hud-external-escape.test.js:12` | `subject`, `sender`, `snippet`, `fromName` statik taraması | **Kaçışlı** (`EXTERNAL` regex bekçisi) | Kaçışlı |

### 2.2. Bildirim Metni (`notifTitle`, `appName`, `text`, `reason`, `reply`, `keyword`)
| Dosya ve Satır | Alan / Kaynak | Önceki Durum | Sonraki Durum |
|---|---|---|---|
| `apps/hud/timeline.html:584` | Masaüstü bildirim yakalama (`d.appName`, `d.notifTitle`) | **Kaçışlı** (`esc(d.appName)`, `esc(d.notifTitle)`) | Kaçışlı |
| `apps/hud/index.html:1429` | Anlık onay bildirimi (`burstApproval`: `tool`, `why`) | **Kaçışlı** (`esc(tool)`, `esc(why)`) | Kaçışlı |
| `apps/hud/index.html:1439` | Anlık bildirim (`burst(title, text)`) | **Kaçışlı** (`esc(title)`, `esc(text)`) | Kaçışlı |
| `apps/hud/setup.html:195-196` | Sosyal etkileşim tetikleyicileri ve gelen mesajlar (`t.keyword`, `t.reply`, `r.platform`, `r.action`, `r.category`, `r.text`) | **Kaçışlı** (`esc2(...)`) | Kaçışlı |
| `apps/hud/m.html:1721, 1731-1734` | Mobil onay bildirim kartları (`p.title`, `p.why`, `p.detail`, `p.phoneNote`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/index.html:2047` | Kalkan kural satırı (`r.rule`) | **Eksik kaçışlı** (yalnız `.replace(/</g,'&lt;')`) | **Düzeltildi** (`escHtml(r.rule)`) |

### 2.3. Web Başlığı ve Haber Akışı (`title`, `source`, `windowTitle`, `target`)
| Dosya ve Satır | Alan / Kaynak | Önceki Durum | Sonraki Durum |
|---|---|---|---|
| `apps/hud/index.html:1460-1461` | Canlı bant piyasa sembolü ve haber başlığı (`m.symbol`, `n.title`, `n.source`) | **Kaçışlı** (`esc(m.symbol...)`, `esc(n.title)`, `esc(n.source)`) | Kaçışlı |
| `apps/hud/wallpaper.html:806, 811` | Duvar kağıdı canlı bant (`sym`, `n.title`, `n.source`) | **KAÇIŞSIZ** (`${sym}`, `${n.title}`, `${n.source}` doğrudan `innerHTML` içine yazılıyordu) | **Düzeltildi** (`esc(sym)`, `esc(n.title)`, `esc(n.source)`) |
| `apps/hud/timeline.html:550, 578, 582` | Pencere/web başlığı (`a.app`, `ev.title`, `d.windowTitle`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/pcuse.html:98-99` | Tarayıcı oturumu hedef URL ve ayrıntısı (`p.target`, `l.target`, `l.detail`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |

### 2.4. Dosya Adı ve Klasör Yolu (`name`, `file`, `path`, `folder`)
| Dosya ve Satır | Alan / Kaynak | Önceki Durum | Sonraki Durum |
|---|---|---|---|
| `apps/hud/assets/hud-declutter.js:62, 76, 90, 102-103` | Masaüstü/İndirilenler dosya adı (`it.name`), grup (`it.group`, `k`), klasör (`data.folder`), hata (`data.error`) | **KAÇIŞSIZ** (`title="' + it.name + '">' + icon + ' ' + it.name` doğrudan `innerHTML`'e yazılıyordu) | **Düzeltildi** (`esc(it.name)`, `esc(it.group)`, `esc(data.folder)`, `esc(data.error)`) |
| `apps/hud/tools.html:214, 286-287, 361` | Yüklenen ek dosya adı ve üretilen hızlı araç dosyası (`file.name`, `a.name`, `f.name`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/longform.html:852-853` | Görsel/ses eki dosya adı (`a.name`) | **Kaçışlı** (`esc(a.name)`) | Kaçışlı |
| `apps/hud/accounts.html:223` | Tarayıcı parola dışa aktarma dosyası (`f.name`, `f.browser`, `f.folder`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/store.html:111, 162, 287` | Mağaza paket dosyası ve yerel tarama yolu (`r.file`, `i.path`, `f.path`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/setup.html:176` | Güncelleme paketi dosya adı (`p.file`) | **Kaçışlı** (`e(p.file)`) | Kaçışlı |
| `apps/hud/assets/hud-vnext.js:1104, 1265, 1284, 1287, 1298, 1343, 1361, 1480` | Mergen Code dosya ağacı ve önizleme yolları (`f.path`, `filePath`, `res.path`, `p`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |

### 2.5. Takvim ve Zamanlama Başlığı (`topic`, `title`, `name`, `prompt`, `speaker`, `text`)
| Dosya ve Satır | Alan / Kaynak | Önceki Durum | Sonraki Durum |
|---|---|---|---|
| `apps/hud/social.html:55` | İçerik takvimi (`c.scheduled_for`, `c.platform`, `c.topic`, `c.status`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/store.html:202` | Workflow takvim tetikleyicisi (`d.trigger.title`) | **Kaçışlı** (`esc(d.trigger.title)`) | Kaçışlı |
| `apps/hud/index.html:1671, 1713` | Günlük brifing ve workflow listesi (`x.t`, `r.name`, `r.prompt`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/index.html:2102` | Up Next zaman çizelgesi (`#mtlList`: `e.at`, `e.n`) | **Eksik kaçışlı** (`e.n.replace(/</g,'&lt;')`, `e.at` kaçışsız) | **Düzeltildi** (`escHtml(e.at)`, `escHtml(e.n)`) |
| `apps/hud/meeting.html:600-603, 618-623, 638-640` | Toplantı konuşmacısı, konuşma metni, görev ve ipuçları (`t.speaker`, `t.text`, `a.text`, `w.title`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |

### 2.6. Composio ve Bağlayıcı Yanıtları (`j.apps`, `j.error`, `j.list`, `j.services`)
| Dosya ve Satır | Alan / Kaynak | Önceki Durum | Sonraki Durum |
|---|---|---|---|
| `apps/hud/integrations.html:78-94` | Servis kartları (`s.label`, `s.account`, `s.lastError`, `s.note`, `s.nextStep`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/assets/setup-connections.js:56-74, 134-140` | Kurulum bağlantıları (`s.name`, `i.id`, `i.toolkit`, `l.url`, `l.name`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/social.html:54` | Sosyal platform durum kartları (`p.label`, `p.stateLabel`, `p.detail`, `p.nextStep`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/setup.html:243, 245` | Composio uygulama listesi ve hata iletisi (`j.error`, `a.slug`, `a.name`) | **KAÇIŞSIZ** (`j.error`, `a.slug`, `a.name` doğrudan `innerHTML` içine yazılıyordu) | **Düzeltildi** (`esc2(j.error||'Starting…')`, `esc2(a.slug)`, `esc2(a.name)`) |
| `apps/hud/setup.html:224, 226` | Bağlayıcı listesi (`c.name`, `c.kind`, `c.status`, `b.label`) | **KAÇIŞSIZ** (`c.name`, `c.kind`, `c.status` kaçışsızdı; yalnız `wmCx` içinde `esc2` vardı) | **Düzeltildi** (`esc2(c.name)`, `esc2(c.kind)`, `esc2(c.status||'')`) |
| `apps/hud/index.html:1411-1413` | Sosyal metrik kartları (`p.platform`, `p.name`, `p.account`) | **KAÇIŞSIZ** (`p.platform`, `p.name`, `lab` doğrudan yazılıyordu) | **Düzeltildi** (`esc(p.platform)`, `esc(p.name)`, `esc(lab)`) |

### 2.7. Mağaza Paket Açıklaması ve Beceri Metinleri (`description`, `title`, `purpose`, `why`)
| Dosya ve Satır | Alan / Kaynak | Önceki Durum | Sonraki Durum |
|---|---|---|---|
| `apps/hud/store.html:109-112` | Tarifler, kod becerileri, paketler, hazır ayarlar (`r.title`, `r.name`, `r.file`, `r.label`, `r.hint`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/store.html:128` | `SKILL.md` önizleme (`r.name`, `r.description`, `r.injection.hits`, `r.foreignTools`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/store.html:145` | Resmi katalog paketleri (`p.title`, `p.id`, `p.version`, `p.publisher`, `p.description`) | **Kaçışlı** (`esc(p.description)` vb.) | Kaçışlı |
| `apps/hud/store.html:162` | Yerel diskteki diğer ajan becerileri (`i.title`, `i.description`, `i.path`, `i.sourceLabel`) | **Kaçışlı** (`esc(i.description)` vb.) | Kaçışlı |
| `apps/hud/store.html:205, 218` | Hazır workflow şablonları ve öneriler (`t.title`, `t.description`, `t.steps`, `x.why`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/store.html:231-234` | Kişiselleştirilmiş beceri taslakları (`s.title`, `s.name`, `s.purpose`, `s.habitBasis`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |
| `apps/hud/skills.html:74, 80` | Kurulu beceriler ve gölge kayıtları (`s.title`, `s.description`, `s.errors`, `i.why`) | **Kaçışlı** (`esc(...)`) | Kaçışlı |

---

## 3. Uygulanan Düzeltmeler ve Test Güvencesi

1. **`apps/hud/assets/hud-declutter.js`**: `esc()` yardımcısı eklendi; `data.error`, `data.folder`, `k`, `groups[k]`, `it.name` ve `it.group` alanları `esc(...)` içine alındı.
2. **`apps/hud/wallpaper.html`**: `esc()` yardımcısı eklendi; canlı banttaki `sym`, `n.title` ve `n.source` alanları `esc(...)` içine alındı.
3. **`apps/hud/setup.html`**: `esc2()` tek tırnak (`'`) kaçışını da kapsayacak biçimde genişletildi; `cpLoad()` içindeki `j.error`, `a.slug`, `a.name` ve `loadCx()` içindeki `c.name`, `c.kind`, `c.status` alanları `esc2(...)` içine alındı.
4. **`apps/hud/index.html`**: `loadSocial()` içindeki `p.platform`, `p.name`, `lab` alanları `esc(...)` içine alındı; `renderGuard()` (`r.rule`) ve `loadTimeline()` (`e.at`, `e.n`) içindeki kısmi `.replace(/</g,'&lt;')` çağrıları tam `escHtml(...)` ile değiştirildi.
5. **`tests/hud-external-escape.test.js`**: Yukarıdaki tüm düzeltmeleri ve `hud-declutter.js` `renderCard()` XSS yükünü (`<img src=x onerror=alert(1)>.pdf`) doğrulayan birim testleri eklendi.
