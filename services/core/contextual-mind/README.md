# Contextual Mind (Bağlamsal Zihin)

Mevcut Node.js + SQLite + eventBus + agent + audit yapısı üzerine kuruludur. Harici servis, Docker, graf veya vektör veritabanı, ya da bellek API'si **yoktur**.

| Dosya | Görev |
|---|---|
| `index.js` | `ContextualMind` sınıfı: remember, recall, assemble, confirm, correct, forget, purge (2 adım), retention, timeline, knows, boundaries, debug |
| `sqlite-context-store.js` | SQLite deposu (eklemeli `context_*` tabloları) ve test modu için bellek içi depo |
| `context-gateway.js` | Tek yazma kapısı: politika → karantina → secret engeli → hassasiyet → çakışma/supersede → olay ve kanıt |
| `memory-policy.js` | Türler, durumlar, kaynaklar, hassasiyet sınıfları, saklama varsayılanları |
| `memory-redaction.js` | Secret/parola/çerez/IBAN tespiti; bulunursa yazma engellenir |
| `memory-quarantine.js` | Dış içerik karantinası; serbest bırakılan içerik yalnızca `episodic` olur |
| `memory-trust.js` | Güven puanı; kullanıcı onayı > model çıkarımı |
| `memory-retriever.js` | Anahtar kelime + güven + yakınlık; `asOf` ile tarihsel görünüm; eski `memories` tablosu salt-okunur aday olarak eklenir |
| `context-assembler.js` | Bütçe içinde seçim ve metadata (`selected_memory_ids`, `excluded_memory_ids`, `truncation_reason`, …) |
| `memory-extractor.js` | LLM kullanmayan kural tabanlı aday çıkarımı |
| `adapters/graphiti-adapter.js`, `adapters/mem0-adapter.js` | Yalnızca arayüz; kurulu değil, fail-closed |

**Türler:** working, episodic, semantic, procedural, project, connector, quarantine.
**Durumlar:** active, superseded, stale, quarantined, deleted_tombstone.

**Kurallar:**
- Gizli değer yazılmaz; güvenlik bulgusu oluşur.
- Dış içerik önce karantinaya girer.
- Çelişen eski bilgi silinmez, `superseded` olur.
- Kullanıcının onayladığı tercih, model çıkarımından üstündür.
- Hassas öğeler bulut bağlamına girmez.
- "Unut" isteği tombstone bırakır; kalıcı silme iki ayrı onay ister.
- Saklama süresi dolan öğeler `stale` olur, silinmez.
- Test modunda bellek içi depo kullanılır.
