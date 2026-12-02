# MERGEN OS — FEATURE STATUS REPORT · Discovery (pre-Phase-1)

> Immutable tarihli rapor. Faz 1–5 yetenek genişletme planı için salt-okunur keşif sonuçları.
> Güncel durum için `docs/FEATURE-STATUS.md`.

## Report header
- **Timestamp:** 2026-10-02 14:57
- **Phase:** Discovery (pre-Phase-1) — yalnızca salt-okunur envanter ve planlama
- **Commit hashes:** yok (keşif sırasında commit yapılmadı; HEAD `9616ac5`)
- **Baseline and final system state:** 14:54 ve 14:57 anlık görüntüleri birebir aynı (aşağıda)
- **Kill switch:** false → false
- **Trader:** paper / enabled → paper / enabled (ayar özeti aynı)
- **Scheduler/workflow state:** 18 workflow, gecikmiş 0; `last_run`/`next_run` değişmedi
- **External action count:** 0 (lisans bilgisi için 4 web araması yapıldı; indirme yok)

Sayaçlar başta ve sonda aynı: approvals 58 · proofs 309 · audit 2006 · commands 1488 · schedulerRuns 1074 · trade_orders 10.

## Bulgular (doğrulanmış)
| Alan | Durum |
|---|---|
| TTS | İngilizce: Kokoro-82M ONNX (yerel, `studio/voice.py`, 127.0.0.1:8769). Diğer diller: `edge-tts` (bulut, Microsoft); video seslendirmede de kullanılıyor. Akış, cümle bölme, önbellek ve iptal yok. Ses ve STT sunucuları keşif sırasında çalışmıyordu → tüm diller edge-tts'e düşüyor. |
| Görsel | FLUX.1-schnell Q4_0 GGUF + stable-diffusion.cpp (CUDA), yalnızca metinden görsel. Düzenleme (img2img/inpaint/arka plan/büyütme) yok. |
| GPU paylaşımı | `studio/studio.py` `llm_pause`: `schtasks /End` + `taskkill llama-server`, sonra `schtasks /Run`. |
| PC Use | Proje içi metin okuma/onaylı düzenleme, iki onaylı silme (karantina), localhost tarayıcı, yerel ekran görüntüsü. Masaüstü GUI girişi yok. |
| Belge | Belge kütüphanesi yok; `skills/file-reader.js` taslak. Office kaydı var ama çalıştırılabilir dosyalar yok; LibreOffice/Krita/Photoshop/GIMP/Tesseract yok. |
| Skill platformu | 38 skill, Release Gate, trust ledger; `automation-opportunity-miner` (pasif, gözlem kapsamı boş), `skills-compiler` (yalnız taslak). Skill'ler Python çalıştıramaz. |
| Araç kaydı | 145 araç (65 read, 36 internal, 32 write, 10 external, 1 money). |
| Donanım | GTX 1650 4 GB VRAM, Ryzen 5 5600H, 15,4 GB RAM. Tek ağır GPU işi sığar. |
| Yerel LLM | llama.cpp b11200 + Qwen3.5-4B-Q4_K_M (dosya kaynağı kayıtlı değil). |
| Lisans takibi | Çalışma zamanı model kaydı yoktu (P0'da eklendi). |

## Önerilen faz sırası ve bağımlılıklar
`P0 Temel → Faz 1 Voice → Faz 3 Automation Candidates → Faz 2 Image Edit → Faz 4 Skill Factory → Faz 5A Doküman → Faz 5B Masaüstü`

- P0: rapor şablonu, model/lisans kaydı, sandbox/fixture kökleri, GPU kira tasarımı.
- Faz 1 ve 2: lisans kaydı ve GPU kirasına bağlı.
- Faz 3: salt-okunur; mevcut shadow-observer'ı genişletir; GPU gerektirmez.
- Faz 4: taslak skill standardı; Faz 3'ün terfi yolunu ve onay kuyruğunu kullanır.
- Faz 5A: Faz 4 standardı ve Python iş birimi kararı (yeni servis veya paket → ayrı onay).
- Faz 5B: Faz 4 + 5A + PC Use denetimi.

## ACTIVE — Production Ready
Keşif anındaki durum `docs/FEATURE-STATUS.md` ilk sürümünde kayıtlıdır.

## ACTIVE — Sandbox / Local Only
Aynı şekilde `docs/FEATURE-STATUS.md`.

## IN PROGRESS
- HUD rounded-bracket paketi (keşif anında commit edilmemişti; sonradan `90a2613`).

## PLANNED — Not Implemented
- P0, Faz 1, 2, 3, 4, 5A, 5B.

## EXPLICITLY EXCLUDED
| Capability | Reason | Rationale |
|---|---|---|
| Ses klonlama / referans ses | Kullanıcı kararı | Politika |
| XTTS-v2, F5-TTS, Fish/OpenAudio | Ticari olmayan model lisansları | Lisans |
| FLUX.1 dev / Kontext dev / Fill dev (varsayılan olarak) | FLUX Non-Commercial License | Lisans |
| BRIA RMBG | Ticari olmayan lisans | Lisans |
| PyMuPDF | AGPL-3.0 | Lisans |
| OpenInterpreter | AGPL + geniş yürütme yetkisi | Güvenlik / lisans |
| 12B+ görsel düzenleme modelleri (ör. Qwen-Image-Edit) | 4 GB VRAM | Donanım |
| Otomatik workflow oluşturma / skill terfisi / yayın-yükleme | İnsan onayı zorunlu | Politika |

## Changes this phase
- Yok. Hiçbir dosya, kod, paket, model, servis, workflow, skill, endpoint, veritabanı, politika veya dış eylem değiştirilmedi.

## Tests
- Keşifte kod değişmediği için test koşulmadı; mevcut paket son koşuda yeşildi.

## Secret scan
- Keşifte diff yoktu.

## License state
- Keşif anında çalışma zamanı kaydı yoktu. Lisans bulguları P0 kaydına (`config/model-registry.json`) aktarıldı.

## Risk
- edge-tts: metin makineden çıkıyor; video/yayın için lisansı doğrulanmadı (karar kaydı: `docs/EDGE-TTS-DECISION-RECORD.md`).
- `llm_pause`: işletim sistemi düzeyinde zamanlanmış görev ve süreç kontrolü (tasarım: `docs/GPU-LEASE-DESIGN.md`).
- GPL bileşenleri (phonemizer, espeak-ng, ffmpeg tam derleme, Piper): yerel kullanım uygun; dağıtımda yükümlülük.

## Approval requirements
- edge-tts için herhangi bir kısıtlama, GPU kira geçişi, yeni Python iş birimi, model/paket indirme: ayrı açık onay.

## Known limitations
- Lisans bilgileri yukarı akış belgelerinden alındı; her model dosyasının kesin kaynağı uygulama fazında doğrulanacak.

## Rollback
- Değişiklik yok.

## No-change guarantees
- Scheduler, workflows, trade, kill switch, connectors, OAuth ve external actions: değişmedi (anlık görüntüler birebir aynı).

## Next safe phase
- P0 Foundation (onaylandı ve uygulandı; bkz. `2026-10-02-p0-foundation.md`).
