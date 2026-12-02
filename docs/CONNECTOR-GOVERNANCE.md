# Connector Governance

> Durum (2026-10-05): Google Workspace ve Composio **bağlı**. Bu görevde hiçbir bağlayıcı yazımı yapılmadı. Bu belgede gizli değer, hesap adı veya araç şeması bulunmaz.

## Sınıflandırma (`services/connector-governance.js`)
Araçlar adlarına göre sınıflandırılır (`gw_*`, `cx_*`). Belirsiz her ad **yazma** sayılır.
| Sınıf | Örnek ad kalıbı | Kural |
|---|---|---|
| read | `get`, `list`, `search`, `read`, `fetch` | Bütçe içinde kullanılabilir |
| write | `create`, `update`, `upload` ve tanınmayanlar | Birebir hedef + birebir içerik + tek kullanımlık onay + günlük limit (1) + kill switch kapalı + denetim kaydı |
| communication | `send`, `reply`, `post`, `comment`, `message` | Test modunda engelli (e-posta/DM/gönderi limiti 0) |
| destructive | `delete`, `remove`, `archive`, `merge` | Engelli |
| financial | `payment`, `invoice`, `refund`, `order` | Engelli |
| credential | `share`, `collaborator`, `token`, `webhook`, `permission` | Engelli |

## Canlı durum (2026-10-05 12:53, yalnız sayılar)
34 bağlayıcı aracı: **24 okuma · 5 yazma · 5 iletişim · 0 yıkıcı · 0 finans · 0 kimlik**.

## Uygulama
- Test modu etkinken sınıf kuralları araç kapısında (`agent.runTool`) uygulanır.
- Test modu dışında mevcut davranış geçerlidir: yazma/dış riskli araçlar onay kuyruğundan geçer; Composio'da politikayla engellenen araçlar engelli kalır.
- Hedefi, alıcıyı veya belgeyi belirsiz olan istek için onay önerilmez.

## Sınırlar
- Sınıflandırma ada dayalıdır; aracın gerçek etkisini doğrulamaz.
- Araç izinleri bu görevde genişletilmedi veya daraltılmadı.

## Güncelleme — 2026-10-05 18:45
- Sınıflandırma değişmedi: 34 araç (24 okuma, 5 yazma, 5 iletişim; yıkıcı, finansal ve kimlik bilgisi sınıfında araç yok). Durum `ACTIVE_APPROVAL_GATED`; `/capabilities` sayfasında gösterilir. Bağlayıcı yazımı yapılmadı.
