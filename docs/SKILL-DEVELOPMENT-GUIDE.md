# Mergen OS — Skill Geliştirme Rehberi

Skill'ler mevcut araç kaydını (`services/core/tools.js`) ve onay kuyruğunu genişletir. İkinci bir araç veya onay sistemi değildir.

## 1. Klasör yapısı

```text
skills/<skill-adi>/
  skill.json     manifest
  policy.json    çalışma politikası
  handler.js     { run(input, ctx), dryRun?(input, ctx), sample? }
  README.md
tests/<skill-adi>.test.js
```

Klasör adı ile `skill.json` içindeki `name` aynı olmalıdır (küçük harf, rakam, tire).

## 2. Manifest (`skill.json`)

Zorunlu alanların hepsi bulunmalı; bilinmeyen alan geçersizdir.

| Alan | Değer |
|---|---|
| `name` | `kucuk-harf-ad` |
| `version` | `x.y.z` |
| `description` | En az 10 karakter |
| `risk` | `read` · `internal` · `write` · `external` · `money` |
| `defaultMode` | `active` · `draft-only` · `passive` · `disabled` |
| `requiresApproval` | `write` ve üstü için `true` olmalı |
| `externalEffects` | `true` ise risk en az `external` ve onay zorunlu |
| `allowedTools` / `blockedTools` | Mevcut araç adları; yasak araçlar izinli olamaz |
| `inputs` / `outputs` / `evidence` | Diziler |
| `rollback` | Geri alma açıklaması |
| `testModeBehavior` | `run` (yalnızca read), `mock`, `block` |

`defaultMode: active` yalnızca `read/internal` ve dış etkisiz skill'ler için geçerlidir.

## 3. Politika (`policy.json`)

```json
{ "allowedModules": ["services/core/proof-pack"], "network": false, "fsWrite": false,
  "cloudLLM": false, "budgetUSD": 0, "maxRunMs": 10000, "scopes": [] }
```

- `allowedModules`: handler'ın `require` edebileceği repo modülleri (uzantısız, repo köküne göre). Bunların dışındaki her `require` Release Gate'te reddedilir. Yerleşik `fs`, `path` ve `crypto` serbesttir.
- `network` ve `cloudLLM` her zaman `false`. LLM gerekiyorsa mevcut yönlendirici ve onay üzerinden gelir.
- `fsWrite`: `false` veya şunlardan biri: `data/proofs`, `data/exports`, `data/skill-packages`, `workspace/research`, `workspace/runbooks`, `workspace/skill-drafts`.

## 4. Handler sözleşmesi

```js
const X = require('../../services/operator/cost-guard');
module.exports = {
  sample: {},                                  // Release Gate dry-run girdisi
  run(input, ctx) { return { scopes: X.status() }; },
  dryRun(input, ctx) { return { wouldWrite: false }; }, // read dışı skill'lerde zorunlu
};
```

`ctx` alanları: `services`, `dryRun`, `draftOnly`, `channel`, `workspace`, `calls`, `tool(name, args)`. `ctx.tool` yalnızca `allowedTools` içindeki, var olan ve `read/internal` riskli araçları çağırır.

Yasaklar (statik kontrol): `child_process`, `net`, `http(s)`, `dgram`, `tls`, `vm`, `worker_threads`; `fetch(`; `eval`/`new Function`; `process.env` yazma; `process.exit/kill`; eski riskli modüller; dinamik `require`; `fsWrite=false` iken dosya yazma.

## 5. Test

```js
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { contract } = require('./helpers/skill-contract');
const reg = require('../services/skills/registry');

test('ornek: sozlesme', async () => { await contract('ornek'); });
test('ornek: davranis', async () => { const r = await reg.run('ornek', {}); assert.equal(r.status, 'ok'); });
```

Testlerde ağ yasaktır; geçici DB kullanılır.

## 6. Yaşam döngüsü (Agent CI/CD)

```text
manifest lint → policy check → injection test → mock/dry-run
→ budget estimate → canary plan → approval → release
```

1. Taslak: HUD > Skill'ler > Skills Compiler (yalnızca `workspace/skill-drafts`).
2. İnsan handler'ı yazar, testi ekler ve klasörü `skills/` altına **elle** taşır.
3. HUD > Skill'ler > skill > **Release Gate**. Sonuç `blocked` veya `ready-for-approval` olur.
4. **Yayınla** (onay penceresi): sürüm onaylı olarak işaretlenir. Mod değişmez, deploy yapılmaz.
5. Mod yükseltme (onay penceresi): pasif skill en fazla `draft-only` olur.
6. İzleme: Trust Ledger (başarı, düzeltme, geri alma, onay kabul/ret) ve Shadow önerileri.

## 7. Paketleme

HUD > Gizlilik > Yerel skill paketleri: `data/skill-packages/<ad>-<sürüm>.json`. Dosya başına SHA-256 içerir; secret taraması geçmeyen paket yazılmaz. Yükleme veya mağaza bağlantısı yoktur.
