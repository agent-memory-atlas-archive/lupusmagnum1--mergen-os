# Mergen OS — Contextual Mind (Bağlamsal Zihin)

Mevcut Node.js + SQLite + eventBus + agent + policy + audit üzerine kuruludur (`services/core/contextual-mind/`). Python servisi, Docker, graf veritabanı, vektör DB veya harici memory API yoktur. Graphiti ve Mem0 adapter'ları yalnızca arayüzdür ("kurulu değil") ve fail-closed çalışır.

## 1. Bileşenler

| Dosya | Görev |
|---|---|
| `index.js` | `ContextualMind`: remember, observe, recall, assemble, confirm, correct, forget, purgeStep1/2, applyRetention, timeline, knows, boundaries, debug |
| `context-gateway.js` | Tek yazma kapısı: politika → karantina → redaksiyon → kayıt |
| `memory-policy.js` | Türler, durumlar, yazma kararı, hassasiyet sınıflandırması |
| `memory-redaction.js` | Gizli değer tespiti; secret içeren yazma **engellenir** |
| `memory-quarantine.js` | Dış içerik için karantina (hold/release/reject) |
| `memory-trust.js` | Güven puanı; kullanıcı onayı model çıkarımından üstündür |
| `memory-retriever.js` | Workspace'e göre arama; tombstone ve karantina hariç |
| `context-assembler.js` | Bütçeli bağlam; `secret` hiçbir zaman, `sensitive` bulut bağlamına asla girmez |
| `sqlite-context-store.js` | `context_*` tabloları (test modunda bellek içi) |

**Türler:** working, episodic, semantic, procedural, project, connector, quarantine.
**Durumlar:** active, superseded, stale, quarantined, deleted_tombstone.

## 2. Kurallar

- Secret, token, parola, çerez veya özel anahtar hafızaya **yazılmaz**. Güvenlik bulgusu oluşur.
- Dış içerik (web, PDF, e-posta, pano, MCP, bağlayıcı) önce **karantinaya** girer. Karantinadaki içerik araç çağrısı, politika değişikliği veya kalıcı semantik hafıza üretemez.
- Çelişen eski bilgi silinmez; `superseded` veya `stale` olarak işaretlenir.
- "Bunu unut" → aktif aramadan hemen çıkar (`deleted_tombstone`), düzeltme ve denetim kaydı oluşur. Kalıcı silme iki ayrı onay ister (`purgeStep1` → `purgeStep2`).
- Zaman sorguları: `timeline({ from, to, asOf })` belirli bir anda hangi bilginin geçerli olduğunu gösterir.

## 3. Workspace / namespace

Her hafıza bir `workspace` alanı taşır. Arama yalnızca aktif workspace'te yapılır. Faz 8 namespace kaydı (`workspace_namespaces`): `personal`, `demo` (bulut bağlamı kapalı), `customer-<ad>`. Aktif namespace HUD > Gizlilik'te seçilir ve yeniden başlatmadan sonra geçerli olur.

## 4. Retention ve export

- `applyRetention()` saklama süresini aşan ve kullanıcı onaylı olmayan aktif öğeleri `stale` yapar; silmez.
- Export (HUD > Gizlilik): redakte, yerel `data/exports`. Tombstone ve `secret` hariç tutulur; `sensitive` yalnızca açık seçimle dahil edilir.

## 5. HUD ve araçlar

HUD `/mind`: bilinenler, zaman çizelgesi, sınırlar, karantina, bağlam hata ayıklama.
Araçlar: `memory_save` / `memory_search` (gateway üzerinden), `context_forget` (internal; tombstone), `context_correct` (write → onay), `context_debug` (read). Purge adımları yalnızca HUD'den oluşturulan onaylarla çalışır (`internalOnly`).
Bakım (2026-11-05, `memory-maintenance.js`): günde bir benzer kayıtları birleştirir (`superseded`), 120 gün kullanılmayan onaysız model çıkarımını eskitir (`stale`), tür saklama sürelerini uygular; silmez. Bağlama giren kayıtların kullanımı sayılır (`use_count`, `last_used`). Sohbet: `/hafıza`, `/hafıza bakım`, `/hafıza unut <no>`.
Skill'ler: contextual-memory, context-time-machine, knowledge-quarantine, workspace-isolation.
