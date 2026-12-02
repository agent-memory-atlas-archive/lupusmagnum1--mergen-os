---
title: Tailscale Funnel'ı kapatma / uzak erişimi geri alma
risk: external
requiresApproval: true
---
Funnel bir hizmeti **herkese açık internete** yayınlar ve Mergen'de yasaktır. Serve ise yalnızca tailnet içindir.

1. Durumu görün: `tailscale serve status` ve `tailscale funnel status`
2. Funnel açıksa kapatın: `tailscale funnel --https=443 off`
3. HUD'yi tailnet'ten de kaldırmak isterseniz: `tailscale serve --https=8443 off`
4. HUD > Uzak Erişim > "Tüm uzak oturumları kapat".

Doğrulama: HUD > Uzak Erişim sayfasında "Funnel: kapalı" yazmalı.
Geri alma (yalnızca Serve, tailnet içi): `tailscale serve --bg --https=8443 http://127.0.0.1:3000`
