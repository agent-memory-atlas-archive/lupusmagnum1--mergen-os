# controlled-pc-use

Kontrollu PC Use durumunu gosterir ve yalnizca izin listesindeki eylemler icin PLAN onerir; her yurutme ayri onay ister.

| Alan | Deger |
|---|---|
| Risk | write |
| Varsayilan mod | passive |
| Onay | gerekir (onay kuyrugu) |
| Dis etki | yok |
| Test modu | block |
| Yazma | yok |

Girdiler: action: status|propose_edit|propose_browser|propose_screenshot, path, content, url, steps, reason

Ciktilar: plan ve onay numarasi

Geri alma: Duzenlemeler yedekten geri alinir; silme karantinadan geri yuklenir; global kill switch tum oturumlari durdurur.
