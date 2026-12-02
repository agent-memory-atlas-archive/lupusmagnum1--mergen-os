# Teknik borç haritası — "aynı bilgi birden çok yerde" taraması

Tarih: 2026-10-18 · Yöntem: yalnız okuma (kod değişmedi, commit yok) · Kapsam: bağlantı/araç katmanı (integrations, connectors, composio, workspace, crew, core/capabilities, core/agent, core/guard, scheduler, health-scan) ve ilgili testler.
Yeniden yazma önerilmiyor (CLAUDE.md §2); her madde mevcut dosyada "tek kaynak" çıkarma işidir. Boyut: S ≤ yarım gün, M ≈ 1 gün, L > 1 gün. Öncelik: P1 gerçek/yakın hata, P2 sıradaki özellikte kırılır, P3 hijyen.
Satır numaraları bu taramadaki dosya durumuna aittir. "Doğrulanmadı" yazanlar yalnız okumaya dayanır, çalıştırılmadı.

## En çok can yakan ilk 10 (öncelik sırası)

| # | Bulgu | Öncelik | Boyut | Durum (2026-10-18) |
|---|---|---|---|---|
| 1 | Zamanlayıcı ve sağlık taraması "e-posta var mı" sorusunu yalnız `gw_` ile soruyor (Composio Gmail yok sayılıyor) | P1 | S | BİTTİ `e3a497d` |
| 2 | Risk sınıfı/onay kümesi 4+ yerde tanımlı; ölü ama farklı bir `Workspace.ALLOW` tablosu var; üç ayrı fiil listesi | P1 | M | BİTTİ `7968077` + `4d0cee4` (`connector-governance.js` doğrudan `integrations.js` `WORKSPACE_MAP`/`READ_VERBS`/`APPROVAL_VERBS`/`classifyComposio` tek kaynağına bağlandı) |
| 3 | `cx_composio_` öneki ve araç adı dönüşümü 6 yerde elle yazılı | P1 | M | BİTTİ `5707b74` |
| 4 | Servis adı/liste sabitleri dağınık (composio.js, connections-overview, workspace, HUD metni) | P1 | S | BİTTİ `7ddea16` |
| 5 | `dynamicNames` süzgeci 3 kopya; `capabilities` aracı ile sistem talimatı farklı döküm veriyor | P1 | S | BİTTİ `899aa93` |
| 6 | Orkestratör araç sınırı tam sınırda (34/34); sayı 3 yerde, kök neden model davranışı | P2 | S | BÜYÜK ÖLÇÜDE (2026-10-19, mcptoon deseni): `core/tool-catalog.js` — 17 çekirdek araç tam şemayla, 17'si `tool_call`/`tool_inspect` kataloğunda (tek satır imza); kapılar gerçek adla çalışır; her turda araç metni 13 895 → 10 543 karakter. `MERGEN_TOOL_CATALOG=0` eski davranış; `1a4616d` ile >14 aracı olan uzmanlarda da devreye alındı |
| 7 | Composio allowlist: elle yazılmış katalog adları, tek yanlış ad 4 servisi birden düşürür; 24/20 sayıları kopya | P2 | M | BİTTİ `d5aae13` + `4d0cee4` (`scripts/composio-audit.js` ile çevrimdışı + isteğe bağlı `--live` katalog, slug-roundtrip, uzman yönlendirme ve governance uyumu denetimi eklendi) |
| 8 | Kesme sınırları (120/200/280/500/2000/6000…) dağınık; hata metni kesme hatası tekrar edebilir | P2 | S–M | BİTTİ `d5aae13` + `8cf8f02` (`services/core/limits.js` tek kaynağında toplandı) |
| 9 | Uzman kadrosu bilgisi (ad, dizi, regex, brief, EXTRA çakışmaları) 5 yerde; Relay brief'i eskimiş | P2 | M | BİTTİ `569751d` (Relay e-posta hariç; adlar kadrodan) |
| 10 | Test sahte verileri gerçek biçimi taklit etmiyor ve allowlist'ten türetilmiyor | P2 | M | BİTTİ `edebb0d` (sahte MCP + parametrik test) |

---

## 1. Posta erişilebilirliği `gw_` ile tanımlı (zamanlayıcı + sağlık taraması) — P1, S
- `services/core/scheduler.js:18`: `mail: () => ... authorized === true && Object.keys(byName).some(n => n.startsWith('gw_'))`
- `services/operator/health-scan.js:85`: `mail: () => Object.keys(byName).some(n => n.startsWith('gw_'))`
- Doğru tanım zaten var: `crew.js:20` `dynTools(['gw_','cx_composio_gmail_'])` + `googleOk` (crew.js:19).
- Uyuşmazlık: kullanıcı yalnız Composio Gmail'i bağladığında (2026-10-18 kararı) Iris çalışır ama "e-posta ön koşulu gerektiren" zamanlanmış işler sessizce atlanır ("fail-closed: iş atlanır" yorumu, scheduler.js:12); sağlık taraması "mail yok" der. Hata görünmez: iş hiç çalışmaz.
- Tek kaynak: `crew.mailAvailable(services)` (= `dynTools(Crew.SPECIALISTS.mail.dynamic).length > 0`) ya da `integrations` içinde `mailReady()`; üç tüketici bunu çağırır. Test: yalnız `cx_composio_gmail_*` kayıtlıyken ön koşul geçer.

## 2. Risk sınıfı tanımları — P1, M
Aynı kavram ("hangi risk onay ister", "bu araç yazma mı") şu yerlerde ayrı ayrı:
- Onay kümesi `new Set(['write','external','money'])`: `core/agent.js:9`, `core/capabilities.js:7`, `core/policy-simulator.js:7`, `core/standing-approvals.js:10`; satır içi `['write','external','money']`: `operator/approval-explainer.js:29`.
- "Salt serbest" `['read','internal']` literali: `crew.js:118,123`, `policy-simulator.js:26`, `connector-auditor.js:19`, `skills/manifest-v2.js:55,60`, `skills/registry.js:76`, `skills/release-gate.js:116,117`.
- Risk adı listesi: `skills/manifest.js:2`, `automation/candidate-engine.js:26` (+ `unclassified`).
- **Ölü ama farklı tablo:** `workspace.js:13-19` `ALLOW` yalnız dışa aktarılıyor (`:93`), hiçbir yerde okunmuyor. Değerleri gerçek kaynakla (`integrations.js` `WORKSPACE_MAP`+`CLASS_RISK`) uyuşmuyor: `modify_gmail_message_labels` ALLOW'da `write`, gerçekte `external`; `manage_task` ALLOW'da `internal`, gerçekte `external`; `create_drive_file`/`import_to_google_doc` `write` ↔ `external`; `start_google_auth` ALLOW'da var, WORKSPACE_MAP'te bilerek yok (integrations.js:47). Biri yanlış okursa bir yazma aracı `internal` sanılıp onaysız çalıştırılabilir (crew.js:118 `internal` onaysız geçirir).
- Üçüncü bir sınıflama: `connector-governance.js` (read/write/communication/destructive/financial/credential, regex ile) ve dördüncüsü `connector-auditor.js` `WRITE_VERB`; `integrations.js:51-52` `READ_VERBS`/`APPROVAL_VERBS`. Aynı fiil, üç liste: örn. `COMMENT`, `STAR`, `SET`, `OPEN`, `CLOSE` integrations'ta onaylı yazma; governance'ta `close` "destructive" (bloklu), `comment` "communication". Aynı araç iki modülde farklı sınıf alır; yalnız `integrations` kayıt kararını verir, diğerleri yalnız gösterim/denetim → sapma sessiz kalır.
- Tek kaynak: `core/risk.js` — `RISKS`, `APPROVAL_RISKS`, `needsApproval(risk)`, `isFreeRisk(risk)`; fiil sınıfları `integrations.js`ten türetilir (governance/auditor onu kullanır). `Workspace.ALLOW` silinir (ölü kod; önce `grep` ile tüketici olmadığı doğrulanmış). Test: tüm `WORKSPACE_MAP` girdileri için kayıtlı aracın riski = `CLASS_RISK[sınıf]`.

## 3. `cx_composio_` öneki ve araç adı dönüşümü — P1, M
Ad üretimi: `connectors.js:42` `cx_${name}_${toolSlug(t.name)}` (name='composio' `composio.js:25`'te sabit). Ters çözümleme/öneki elle yazan yerler:
- `integrations.js:204` (`unregister`: `startsWith('gw_')` / `'cx_composio_'` + `.slice`)
- `operator/connector-auditor.js:9-10` (aynı mantığın ikinci kopyası)
- `operator/approval-explainer.js:14-15` (regex'te `cx_composio_slack_send`, `cx_composio_github_(merge|push)` — allowlist'te `GITHUB_MERGE…` yok, desen hiç eşleşmez)
- `crew.js:32` (`'cx_composio_gmail_'`), `crew.js:95,185` (`includes('gw_')`)
- `core/capabilities.js:24-25` (`dynamic: 'gw_'`/`'cx_'`, gruplar rolü önekle bulur: `specialists[r].dynamic.includes(g.dynamic)`, :55)
- `core/guard.js:28` `gw_draft_gmail_message`, `gw_manage_task` elle; cx_ eşdeğerleri yok
- Test literalleri: `composio-scope.test.js:158-194`, `f2-integrations.test.js:68-81`.
Uyuşmazlık örnekleri: bağlayıcı adı değişir/ikinci Composio bağlayıcısı eklenirse `unregister` ve denetçi araçları bulamaz (araç kapatılsa bile bellekte kalır); `toolSlug` kuralı değişirse (zaten bir kez 20→60 değişti) `classifyComposio(slug.slice(...))` ters dönüşümü bozulur — kayıtlı ad büyük harfe geri çevrilirken `_` ile bölünmüş toolkit önekine (`S.startsWith(v.toolkit+'_')`) güveniyor.
Tek kaynak: `core/tool-names.js` — `workspaceName(t)`, `composioName(connector, slug)`, `parse(name) -> {provider, connector, service, slug}`, `PREFIX = {workspace:'gw_', connector:'cx_'}`. Kayıt `connectors.js`/`workspace.js`'te, çözümleme integrations/auditor/crew/capabilities'te bunu kullanır.

## 4. Servis ve toolkit adı sabitleri — P1, S
`integrations.SERVICES` tek kaynak olmalıydı (composioServices ile kısmen oldu), ama:
- `composio.js:35` `['notion','github','slack','gmail']` beyaz liste (SERVICES'ten türetilmeli: `composioToolkits` benzeri, `def.toolkit.toLowerCase()`; not: `gmailcx` servisi ↔ `gmail` toolkit adı farkı da burada ayrıca çevriliyor).
- `composio.js:6` `POPULAR` (durum görünümü için; `status()` içinde `def.toolkit` aranıyor, listede yoksa servis "hesap bağlı değil" görünür — yeni servis eklenince unutulursa).
- `connections-overview.js:76` `['notion','github','slack','gmailcx']` — tam 2026-10-18'de düzeltilen `connectors.js` hatasının aynısı.
- `workspace.js:35,86` ve `integrations.js:211` `['gmail','calendar','drive']`.
- Metin/Arayüz: `apps/hud/integrations.html:43` ("Notion, GitHub and Slack connect through Composio" — Gmail yok), `:57-58` ikon tablosu, `core/capabilities.js:25` etiketi `(Notion, GitHub, Slack)`, `crew.js:33` Relay brief'i ("Slack, Notion, GitHub, Linear, CRMs"), `connections-overview.js:59` metni, `welcome.html:114`, `setup.html:96`.
Öneri: `SERVICES` üzerinden `servicesBy(provider)` yardımcıları (`composioServices` gibi `workspaceServices`); metinler `def.label` listesinden üretilir. Boyut S.

## 5. Dinamik araç adı süzgeci üç kopya — P1, S
- `core/agent.js:39` `dynamicNames: ...filter(n => /^(gw_|cx_)/.test(n) && (gOk || !n.startsWith('gw_')))`
- `core/tools.js:277` (`capabilities` aracı) `filter(n => /^(gw_|cx_)/.test(n))` — **`googleOk` yok**
- `crew.js:20` `dynTools`
- `capabilities.js:71` `!/^(gw_|cx_)/.test` (denetim)
Uyuşmazlık: Google izni yokken sistem talimatı `gw_` araçlarını gizler, ama modelin sorduğu `capabilities` aracı onları "bağlı" döker; model iki farklı cevap görür (2026-10-18'deki "izin gerekli" tekrarının aynı kök nedeni). Tek kaynak: `Crew.visibleDynamicNames(services)`; üç çağıran onu kullanır.

## 6. Orkestratör araç sınırı — P2, S
- Liste: `crew.js:58-60` (34 ad sayıldı), sınır `capabilities.js:46` `LIMITS.orchestrator: 34`, yorum `crew.js:55-57` (33'te sorun yok, 49'da Gemini boş yanıt), testte ayrıca üst sınır.
- 34/34 doluluk: bir sonraki günlük araç testi kırar; çözüm olarak sınır yükseltilirse gerçek sorun (model boş yanıtı) geri gelir. Kök neden ölçümü (2026-10-11) kodda yok, yalnız yorumda; sınır modele özel olabilir (sağlayıcı eşit statüde, CLAUDE.md §5).
- Öneri: sınırı `model-policy` ya da tek `LIMITS` sabitinden oku, boş-yanıt tespitini (agent) günlüğe "araç sayısı N" ile bağla; yeni araçlar için "uzmana ver" kuralı zaten var. Boyut S (sayı kaynağı) / L (gerçek çözüm: araç şemasını talep üzerine daraltma).

## 7. Composio allowlist ve sınırlar — P2, M
- `integrations.js:113-118` slug'lar katalogdan elle yazılmış (`NOTION_SEARCH_NOTION_PAGE`, `GMAIL_FETCH_EMAILS`…). Composio katalogda olmayan slug'ı oturumda reddeder (yorum :111-112) → modül tamamı `degraded`; yani tek yazım/katalog değişikliği Notion+GitHub+Slack+Gmail'i birlikte düşürür. Slug ↔ toolkit eşleşmesi yalnız çalışma anında anlaşılır.
- `COMPOSIO_MAX_TOOLS = 24` (:119); toplam allowlist = 4+7+7+4 = 22. Test literalleri: `composio-scope.test.js:70,113` (`<= 24`), yorum "20 → 24" (:119). Bir servise 3 araç eklemek oturumu reddeder; sınırın nedeni (1000 sınırı) ile 24 arasında bağ yok.
- `connectors.js:41` `list.slice(0, 300)` ayrı bir sınır; `:56` `slice(0, 50)`.
- Öneri: sınır `ALLOWLIST` toplamından +marj türetilir (ya da kaldırılıp yalnız "preload 'all' yasak" kuralı kalır); slug doğrulaması `composio.start` başarısında servis bazlı degrade (hangi servis reddedildi günlüğe) — sınıflama zaten servis bazlı. Katalog sapması için `scripts/` içinde elle çalıştırılan slug denetimi (ağ gerektirir, test paketine girmez).

## 8. Kesme ve zaman aşımı sınırları — P2, S–M
Örnekler (aynı "ne kadar tutulur" bilgisi, bağımsız sayılar):
- `core/mcp.js:7` zaman aşımı 120000; `:11` HTTP gövdesi 200; `:25` resource 2000; `:27` hata 500 (+`e.full`).
- `connectors.js:39` 120, `:48` açıklama 280, `:45` ad 80; `crew.js:130` araç çıktısı 6000, `:97` görev 4000, `:60`/`:104` log 80/200; `core/agent.js:97` 1500, `:111` 6000; `integrations.js:241` 160, `:259-260` 120/4000.
- Geçmişte kanıtlı hata: mcp.js 500 kesmesi izin bağlantısını bozdu (~1300 karakter, düzeltildi: `e.full`). Aynı bozulma sınıfı `integrations.js:241` (`e.message.slice(0,160)` → test sonucu mesajı) ve `connectors.js:39` (`status` 120) için de var: kesilmiş hata ayıklamayı zorlaştırır ama artık işlevi bozmuyor (doğrulanmadı: tüketicilerin `full` kullanıp kullanmadığı).
- Öneri: `core/limits.js` (`MCP_ERR_SHORT`, `MCP_ERR_FULL`, `TOOL_OUT_MODEL`, `TASK_IN`, `RPC_TIMEOUT_MS`) ve adlandırılmış kullanım; "URL içerebilecek alanlar kesilmez" kuralı yorum olarak tek yerde. Uyarı: kapsam geniş; yalnız mcp/connectors/crew/agent zinciri ele alınmalı.

## 9. Uzman kadrosu bilgisi — P2, M
- Ad/dizi: `crew.js:21-34` `SPECIALISTS`; ad→rol eşlemesi `core/agent.js:54-59` `DIRECT` + `:56` regex'te adlar elle; `capabilities.js:47` `short()` ad ayrıştırması (`' · '`); HUD Ekip kartı `crew.status` (`crew.js:185`) aynı ayrıştırmayı bir kez daha yapıyor. Yeni uzman = 4 yerde düzenleme; `kara` (markets) ayrıca `Edition.tradeEnabled` ile 3 yerde (`crew.js:52`, `agent.js:58`, `capabilities.js:23`).
- Çakışan atamalar (aynı araç iki uzmanda): `local_ask` (research+review), `file_find`/`files_ask` (research+operator), `guard_status`/`proof_list` (system temel+EXTRA; Set ile tekilleştirilir, crew.js:51), `performance_report` (studio+revenue), `trend_recent`, `crosspost_pack`, `content_list` (3 uzman). Zararsız ama "kim sahibi" sorusunun cevabı `capabilities` çıktısında birden çok ad döner.
- Brief eskimiş: Relay `crew.js:33` Slack/Notion/GitHub/"Linear, CRMs" diyor; allowlist 4 toolkit. Relay `dynamic: 'cx_'` olduğu için `cx_composio_gmail_*` araçlarını da görür (Iris'e ek olarak): e-posta gönderme iki uzmandan yapılabilir; Relay brief'i Gmail'den söz etmez. `crew.js:95` "e-posta hesabı bağlı değil" iletisi `includes('gw_')` ile seçiliyor, ama Iris artık Composio'dan da beslenir.
- Öneri: `SPECIALISTS[role].alias` alanı (DIRECT ve regex buradan üretilir); `dynamic` önekleri `tool-names.js` ile (madde 3); Relay için "mail araçları hariç" süzgeci.

## 10. Test sahte verileri — P2, M
- `tests/f2-integrations.test.js:60-63` `FAKE_TOOLS` elle yazılmış, çoğunda `annotations` yok; gerçek Composio MCP yanıtı (annotations, `nextCursor`, `isError`, `COMPOSIO_*` meta araçları, oturum başına katalog sapması) taklit edilmiyor; yalnız bir kez `COMPOSIO_SEARCH_TOOLS` var.
- `tests/composio-scope.test.js:159,167,179` araç adları elle (`cx_composio_gmail_fetch_emails`); allowlist'ten (`I.COMPOSIO_ALLOWLIST`) türetilen tek test :193. Yani allowlist'e bir araç eklenip Iris öneki/risk haritası unutulursa çoğu test yeşil kalır.
- `connections-overview.test.js:61-62` `composioApps` doğrudan sayı; `connections-overview.js:76` gerçek `accountVerified` yolunu hiç çalıştırmaz (madde 4'teki sabit liste testle yakalanmaz).
- `d3-daily-operator.test.js:54` sahte araçlar `byName`'e ekleniyor ve elle siliniyor (`:59`): test sırası/bölünmesine duyarlı kirlenme riski (doğrulanmadı: testler ayrı süreçte mi).
- Öneri: `tests/helpers/fake-mcp.js` — gerçek biçimli yanıt üretici (annotations, sayfalama, `isError`, uzun hata gövdesi), allowlist'ten otomatik araç listesi; "her allowlist slug'ı → kayıtlı ad → risk → bir uzmana atanmış" tek parametrik test.

---

## Daha küçük bulgular (P3)
- `core/guard.js:28` `TAINT_ESCALATE` yalnız `gw_draft_gmail_message`, `gw_manage_task`: cx_ yazma araçları `external` olduğu için zaten onaya düşer, sorun yok; ama kural "etkili iş" listesi elle ve `gw_` önekine bağlı (madde 3 ile birlikte `tool-names` üzerinden kural: "provider yazma sınıfı").
- `core/guard.js:26` `UNTRUSTED` + `workspace.js:20` `UNTRUSTED` iki liste; `connectors.js:50` her cx_ aracı `markUntrusted` yapıyor, gw_ için `workspace.js:88` ayrı döngü. Tek `markExternal(provider)` yeterli.
- `skills/manifest.js:8` `FORBIDDEN_TOOLS` regex'i `gw_send` içerir, `cx_composio_*send*` içermez; yine de `release-gate.js:116` yalnız read/internal araca izin verdiği için etkisi yok (savunma derinliği tutarsızlığı).
- Dil tabloları: `core/agent.js:44` `LANG_NAMES` (Türkçe) ve `:51` `LANG_EN` (İngilizce) aynı 12 dil kodunun iki tablosu; `voice/lang.js` ayrı algılayıcı; HUD `config/companion-i18n.json` on iki dil. Tek `core/languages.js`.
- `crew.js:47-48` EXTRA içinde araç adları elle; `capabilities.audit` ORPHAN/GHOST yakalıyor — iyi, korunmalı (bu koruma örnek alınabilecek desen: kayıttan türetme + açılış denetimi).
- `integrations.js:98-107` `composioTool` allowlist denetimi `Object.values(COMPOSIO_ALLOWLIST).some(l => l.includes(S))` her çağrıda tarama; servis bilgisi zaten allowlist anahtarında (`gmailcx`↔`GMAIL_` çevirisi iki yerde).

## Önerilen uygulama sırası (küçük, ayrı commit'ler, testle)
1. Madde 1 (S): `mailAvailable` + iki tüketici + test.
2. Madde 5 (S): `visibleDynamicNames`.
3. Madde 4 (S): sabit listelerin `SERVICES`'ten türetilmesi (connections-overview, composio.link, metinler).
4. Madde 3 (M): `core/tool-names.js`, ardından madde 9'daki önek bağımlılıkları.
5. Madde 2 (M): `core/risk.js`, `Workspace.ALLOW` silme (önce son bir tüketici taraması).
6. Madde 10 (M): fake-mcp yardımcısı ve parametrik allowlist testi — 3. ve 5. adımlardan önce yazılırsa onları korur; **tercih: önce bu**.
7. Maddeler 6–8: ölçüm ve sabit toplama, sonra.

Not: CLAUDE.md §2b dondurma gereği bunların hepsi "iç iyileştirme/hata düzeltme"dir, yeni özellik değildir; ancak 1. ve 5. maddeler gerçek kullanıcı hatalarıdır ve ilk sıraya alınmalıdır.
