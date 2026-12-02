# MERGEN OS — FEATURE STATUS REPORT · P0 Foundation

> Immutable tarihli rapor. P0 yalnızca yönetişim, belge, metadata kaydı, sandbox temeli ve tasarım belgesi ekledi.
> **Faz 1–5 yetenek uygulaması yapılmadı.** Güncel durum: `docs/FEATURE-STATUS.md`.

## Report header
- **Timestamp:** 2026-10-02 16:51
- **Phase:** P0 Foundation
- **Commit hashes:** `90a2613` style(hud): align rounded overlay brackets and refine action gradients (P0 öncesi kapanış) · `220e6f2` docs(mergen): add feature status and phase reporting baseline · P0 commit 2 = bu raporun eklendiği commit (`git log -1 -- docs/PHASE-REPORTS/2026-10-02-p0-foundation.md`)
- **Baseline and final system state:** 16:39 ve 16:51 anlık görüntüleri birebir aynı · Mergen PID 9928 (08:40'tan beri) · portlar 3000/3100 (9928), 8012
- **Kill switch:** false → false
- **Trader:** paper / enabled → paper / enabled (ayar özeti aynı)
- **Scheduler/workflow state:** 18 workflow, gecikmiş 0; workflow kayıtları birebir aynı
- **External action count:** 0

Sayaçlar başta ve sonda aynı: approvals 58 · proofs 309 · audit 2006 · commands 1488 · messages 2724 · schedulerRuns 1074 · trade_orders 10.

## ACTIVE — Production Ready
| Feature | Evidence / test | Risk level | Approval requirement | Known limitations |
|---|---|---|---|---|
| Durum raporlama temeli (FEATURE-STATUS, faz raporu şablonu, tarihli raporlar) | `tests/docs-reporting.test.js` | Yok (belge) | Yok | Faz raporları elle güncellenir |

## ACTIVE — Sandbox / Local Only
| Feature | Allowed scope | Prohibited scope | Promotion criteria |
|---|---|---|---|
| Model/lisans kaydı + politika simülasyonu | Metadata, şema doğrulama, karar önerisi (`enforced: false`) | Canlı TTS/video/görsel hattında engelleme veya yönlendirme | Faz 1 başında ayrı açık onay |
| Sandbox kökleri + yol güvenliği yardımcısı | `workspace/{voice,image,doc}-sandbox/`, saf yol çözümü | Gerçek ses/görsel/belge işleme, silme, taşıma, yükleme | İlgili fazın onayı |

## IN PROGRESS
| Feature | Completed work | Remaining work | Blocker / dependency |
|---|---|---|---|
| — | P0 tamamlandı | — | Sonraki faz için açık onay |

## PLANNED — Not Implemented
| Feature | Target phase | Prerequisite | Risk and license notes |
|---|---|---|---|
| Automation Candidate Engine | Faz 3 (önerilen sıradaki) | Gözlem kapsamı kullanıcı seçimi | Salt-okunur; workflow terfisi onaylı |
| Mergen Voice 12 dil + düşük gecikme | Faz 1 | edge-tts kararı, Chatterbox değerlendirmesi (indirme onayı), GPU kira onayı | Kayıt: chatterbox-multilingual (MIT, PerTh), piper (GPL, ses bazında) |
| Image Edit Studio | Faz 2 | GPU kira | Yalnız ticari kullanıma açık modeller |
| Skill Factory | Faz 4 | Faz 3 terfi yolu | Kendi yetkisini genişletemez |
| Belge yetkinliği | Faz 5A | Faz 4 + Python iş birimi kararı | PyMuPDF yasaklı |
| Denetimli masaüstü | Faz 5B | 4 + 5A + PC Use denetimi | Uygulamalar kurulu değil |
| GPU kira yöneticisi (çalışma zamanı) | Faz 1 öncesi | `docs/GPU-LEASE-DESIGN.md` | Süreç öldürme yok ilkesi |

## EXPLICITLY EXCLUDED
| Feature or capability | Reason | Security / license / cost / policy rationale |
|---|---|---|
| Ses klonlama | Kullanıcı kararı | Politika |
| XTTS-v2, F5-TTS, Fish/OpenAudio, FLUX dev ailesi, BRIA RMBG | Ticari olmayan lisans | Kayıtta `prohibited` |
| PyMuPDF, OpenInterpreter | AGPL / geniş yürütme | Kayıtta `prohibited` |
| P0'da: canlı lisans zorlaması, edge-tts değişikliği, GPU süreç/görev değişikliği | Kullanıcı direktifi | Ayrı onay |

## Changes this phase
- **Commits:** `220e6f2` (belgeler), P0 commit 2 (kayıt + sandbox + tasarım).
- **Files (commit 1):** `docs/FEATURE-STATUS.md`, `docs/PHASE-REPORTS/PHASE-REPORT-TEMPLATE.md`, `docs/PHASE-REPORTS/2026-10-02-discovery-pre-phase-1.md`, `docs/SANDBOX-AND-FIXTURE-POLICY.md`, `tests/docs-reporting.test.js`, `docs/IMPLEMENTATION-STATUS.md`.
- **Files (commit 2):** `config/model-registry.schema.json`, `config/model-registry.json`, `services/governance/model-registry.js`, `services/governance/sandbox-paths.js`, `workspace/{voice,image,doc}-sandbox/.gitkeep`, `tests/fixtures/{voice,image,docs}/README.md`, `docs/GPU-LEASE-DESIGN.md`, `docs/EDGE-TTS-DECISION-RECORD.md`, `tests/governance-p0.test.js`, `docs/FEATURE-STATUS.md` (güncelleme), bu rapor, `docs/IMPLEMENTATION-STATUS.md`.

## Tests
- `tests/docs-reporting.test.js` (4) ve `tests/governance-p0.test.js` (11) yeşil; tam paket her commit öncesi yeşil (`npm run test:report`).

## Secret scan
- Her commit öncesi `--staged`: 0 bulgu; depo taraması: 0 bulgu.

## License state
- 45 giriş: approved 20 · unverified 3 (edge-tts, Qwen3.5-4B GGUF, Vosk Türkçe modeli) · evaluate 15 · prohibited 7.
- Yerel model dosyaları için SHA-256 kaydedildi (salt-okunur hesaplandı): FLUX schnell, VAE, CLIP-L, T5-XXL, sd-cli, Kokoro model ve sesler, Qwen3.5-4B GGUF.
- Nicemlenmiş GGUF dosyalarının indirildiği kaynaklar kayıtlı değil; ilgili fazın başında doğrulanacak.

## Risk
- Azaltılan: lisans durumu artık görünür ve test edilir; sandbox ve yol kuralları tanımlı.
- Değişmeyen (bilerek): edge-tts bulut yedeği ve `llm_pause` süreç/görev kontrolü aynen çalışıyor (karar/geçiş ayrı onay).

## Approval requirements
- edge-tts A/B/C uygulaması · kayıt zorlaması · GPU kira çalışma zamanı · model/paket indirme · yeni Python iş birimi · Faz 1–5 uygulaması: her biri ayrı açık onay.

## Known limitations
- Kayıt yalnızca metadata; canlı hatlar onu okumaz.
- Bazı girişlerde hash yok (pip paketleri, llama.cpp ikilisi, Whisper ve open_clip önbellek ağırlıkları).
- Lisans bilgileri yukarı akış belgelerine dayanır; kesin dosya kaynağı doğrulaması ilgili fazda.

## Rollback
- `git revert <P0 commit 2> 220e6f2` (yeniden başlatma gerekmez; çalışma zamanı etkisi yok).
- HUD kapanışı ayrı: `git revert 90a2613`.

## No-change guarantees
- Scheduler, workflows, trade, kill switch, connectors, OAuth, external actions: değişmedi.
- edge-tts yönlendirmesi, `studio/studio.py` `llm_pause` (`schtasks`/`taskkill`), `agent.handle`/`llm.js`, TTS/görsel motorları: değişmedi.
- Paket/model indirme, servis başlatma, endpoint, DB tablosu: yok.

## Next safe phase
- **Faz 3 — Automation Candidate Engine** önerilir. Gerekçe: salt-okunur; GPU, model indirme, yeni bağımlılık veya bekleyen
  karar gerektirmez; mevcut `shadow-observer` ve onay kuyruğu üzerine kurulur; Faz 4'ün terfi yolunu hazırlar.
  Faz 1A (TTS temeli) ise canlı TTS yolunu (`app.js`, `studio/voice.py`) etkiler ve edge-tts kararı ile Chatterbox
  değerlendirmesine (indirme onayı) bağlı olduğu için ikinci sırada önerilir.
