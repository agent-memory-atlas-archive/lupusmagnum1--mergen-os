# Mergen'i MCP sunucusu olarak kullanma

> Durum (2026-10-23): kodda. Testli (`tests/mcp-server.test.js`); gerçek bir istemciyle **henüz denenmedi**. Mergen yeniden başlatılınca `/api/mcp` ucu açılır.

Kendi kodlama ajanlarınız (Claude Code, Codex, VS Code, Antigravity) kendi abonelik ya da anahtarlarıyla çalışmaya devam eder; Mergen onlara **araç** olarak takılır. Mergen hiçbir abonelik, oturum ya da anahtar tutmaz; ters yön (Mergen'in bu araçları çalıştırması) yoktur (CLAUDE.md §5).

## Açılan araçlar (bilerek dar)

| Araç | Ne yapar |
|---|---|
| `mergen_ask` | Mergen'e doğal dille iş ya da soru. Etkili işler HUD onay kuyruğuna düşer; MCP'den onay **verilemez**. |
| `mergen_recall` | "Bunu nerede görmüştüm": pencere geçmişi, kendi dosyalar, Mergen sohbetleri, e-posta konuları (salt-okunur). |
| `mergen_note` | Not defterine not. |
| `mergen_todo` | Yapılacaklara madde ekler ya da listeyi verir. |
| `mergen_status` | Kill switch, kip, bekleyen onay sayısı. |

## Güvenlik

- Uç yalnız bu bilgisayardan çalışır (uzak/Tailscale oturumu reddedilir; tarayıcıdan `Origin` taşıyan istek reddedilir).
- `mergen_ask` istekleri `mcp` kanalında ve **baştan güvenilmeyen** sayılır: bilgisayar eylemleri (tıklama, dosya yazma, PowerShell, program kurma) birebir onay ister; kalıcı izinler yalnız yerel çıktı araçlarında (`TAINT_SAFE`) geçer.
- Kill switch açıkken bütün araçlar durur. Her çağrı denetim kaydına (`audit`, kaynak `mcp`) yazılır.

## Kurulum

Aşağıda `<DEPO>` Mergen klasörünün tam yoludur (ör. `E:\MERGEN\mergen-os`). Mergen çalışıyor olmalıdır. İstemcilerin ayar biçimi sürüme göre değişebilir; çalışmazsa istemcinin "MCP sunucusu ekle" belgesine bakın: komut her zaman `node <DEPO>\scripts\mergen-mcp.js` (stdio) ya da adres `http://127.0.0.1:3000/api/mcp` (HTTP) olur.

### Claude Code

```bash
claude mcp add mergen --scope user -- node "<DEPO>\scripts\mergen-mcp.js"
```

HTTP ile: `claude mcp add --transport http mergen http://127.0.0.1:3000/api/mcp`. Denemek için Claude Code'da `/mcp` yazın; `mergen` "connected" görünmeli.

### Codex (CLI ve VS Code eklentisi)

`~/.codex/config.toml` dosyasına:

```toml
[mcp_servers.mergen]
command = "node"
args = ["<DEPO>\\scripts\\mergen-mcp.js"]
```

### VS Code (Copilot ajan kipi)

Komut paleti → **MCP: Open User Configuration** (`mcp.json`):

```json
{ "servers": { "mergen": { "type": "stdio", "command": "node", "args": ["<DEPO>\\scripts\\mergen-mcp.js"] } } }
```

### Antigravity

Ajan paneli → **…** → **MCP Servers** → **Manage MCP Servers** → **View raw config** (`mcp_config.json`):

```json
{ "mcpServers": { "mergen": { "command": "node", "args": ["<DEPO>\\scripts\\mergen-mcp.js"] } } }
```

## Örnek kullanım

Kodlama ajanınıza: "Mergen'e sor: bu hafta hangi sözlerim var?", "Bu projeyle ilgili hangi dosyaları açmıştım, Mergen'de ara", "Mergen'in yapılacaklarına 'sürüm notunu yaz' ekle".

## Dosyalar

`services/mcp-server.js` (JSON-RPC işleyici, araç listesi), `services/hud/routes-mcp.js` (`POST /api/mcp`), `scripts/mergen-mcp.js` (stdio köprüsü, bağımlılıksız, yalnız yerel adres).

## Ters yön: Mergen'in yerel (stdio) MCP sunucularını kullanması (K4a, 2026-10-24)

Setup Center → bağlantılar → **Local MCP server (stdio)**: ad, komut (`node`, `npx`, `uvx`, `uv`, `python`, `py`, `deno`, `bun`, `docker` ya da bir `.exe`'nin tam yolu), her satıra bir argüman, isteğe bağlı çalışma klasörü → **Ask for approval** → Onaylar'dan onaylayın.

- **Onay:** her sunucu ilk eklemede birebir onay (`mcp_stdio_enable`; ajana kapalı, kalıcı izin verilemez). Onay tam komut satırına bağlıdır; komut, argüman, klasör ya da çözülen program yolu değişirse sunucu başlamaz ve yeniden onay ister. Kaldırmak onayı siler.
- **Çalışma:** onaylı sunucu Mergen her açıldığında kendiliğinden başlar (bağlantı katmanının açılış adımı). Kabuk yok (`shell:false`); `cmd`, `powershell`, `bash`, `wscript` vb. ile `.cmd/.bat/.ps1` reddedilir. Ortam gizli değerlerden süzülür (anahtar/token benzeri değişkenler geçmez); komut satırında gizli değer reddedilir. Sunucunun istemciye istekleri (sampling, roots) reddedilir. Kill switch süreci kapatır; test modunda başlamaz.
- **Araçlar:** bağlantı katmanının kuralı: yalnız açıkça salt-okunur (`readOnlyHint`) araçlar eklenir, diğerleri engellenir ve adı Setup Center'da görünür; çıktılar güvenilmeyen veri sayılır. Yazan araçlar için çağrı başına onay K4b'dir.
- **Dikkat:** `npx`/`uvx` paketi internetten indirip çalıştırabilir; onaylamadan önce paket adını kontrol edin. Sunucu sizin kullanıcı hesabınızla çalışır.
- Dosyalar: `services/mcp-stdio.js` (tanım, onay, tablo `mcp_stdio`), `services/core/mcp-stdio.js` (istemci; HTTP istemcisinden türer), `services/connectors.js` (`kind: stdio`), uçlar `GET /api/mcp-stdio`, `POST /api/mcp-stdio/request|remove` (yalnız yerel). Test `tests/mcp-stdio.test.js`.

### Yazan araçlar: her çağrıda onay (K4b, 2026-10-24)

Setup Center → bağlantı listesi → sunucu satırında **write tools (ask every call)** kutusu (varsayılan kapalı; Composio'da yok, onun kendi sınıf tablosu var). Açınca sunucu yeniden bağlanır ve yıkıcı olmayan yazan araçları `external` riskle eklenir: **her çağrı Onaylar'dan birebir geçer**, kalıcı izin verilemez, plan onayına ve onaysız tarif adımına giremez. Yıkıcı (`destructiveHint`) araçlar açıkken de engelli kalır. Kapatınca yazan araçlar kalkar. Ayar `ops_state` `connectors.write_mode` içinde; uç `POST /api/connectors/write-mode` `{ name, mode: off | approve_each }` (yalnız yerel). Uzak HTTP ve yerel stdio sunucularının ikisine de uygulanır.
