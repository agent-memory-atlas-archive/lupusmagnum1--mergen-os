# Ters yön kontrolü: Mergen başka kodlama ajanlarını çalıştırabilir mi?

> Kontrol tarihi 2026-10-23. Kaynaklar sağlayıcıların kendi resmî sayfaları (aşağıda). Koşullar değişebilir: uygulamadan önce ve ticari dağıtımdan önce yeniden okunur. Hukuki görüş değildir.

## Sonuç tablosu

| Araç | Kişisel kullanım (Mergen, kullanıcının kendi bilgisayarında, kullanıcının kendi girişiyle) | Ticari Mergen'de (başkalarına dağıtılan) | Karar |
|---|---|---|---|
| **Claude Code** | **İzinli**, şu şartlarla: Anthropic'in yayınladığı **değiştirilmemiş** `claude` programı; giriş Anthropic'in kendi akışıyla (kullanıcı `claude` içinde kendisi giriş yapar); Mergen oturum anahtarlarını **okumaz, saklamaz, aracılık etmez**. Pro/Max limitleri "olağan, bireysel kullanım" varsayar → arka planda sürekli/zamanlanmış döngü yok. | Ticari Koşulların kabulü gerekir; program değiştirilemez, giriş yöntemleri kısıtlanamaz; her kullanıcı kendi anahtarı/aboneliğiyle; ücreti Mergen ödeyemez/yeniden satamaz; "Claude Code" adı/logosu ürün adında kullanılamaz (yalnız "Claude Code'u çalıştırır" denebilir). | **Yapılabilir** (varsayılan kapalı, yalnız kullanıcı başlatır) |
| **Codex (OpenAI)** | ChatGPT girişi yerel kullanım için destekleniyor. OpenAI **programatik iş akışları için API anahtarını** öneriyor; `~/.codex/auth.json` parola gibi korunmalı. | Her kullanıcı kendi girişi/anahtarıyla; Mergen kimlik bilgisini okumaz. | **Yapılabilir** (kullanıcı başlattığında ChatGPT girişi; zamanlanmış/otomatik işte yalnız kullanıcının API anahtarı) |
| **Google Antigravity** (ve Gemini CLI hesabı) | **Yasak.** Koşullar açıkça: "Using third party software, tools, or services to access the Service (e.g. using OpenClaw with Antigravity OAuth) is a breach". Yaptırım: Antigravity ve/veya Gemini CLI hesabının askıya alınması. | Aynı. | **Yapılmaz.** Yalnız Antigravity'nin Mergen'i MCP ile kullanması (yapıldı, `docs/MCP-SERVER.md`). Gemini modelleri zaten kullanıcının API anahtarıyla bağlı. |
| **VS Code** | Bir model aboneliği değil; çalıştırılacak bir ajan yok. | — | MCP yönü yapıldı. İleride isteğe bağlı VS Code eklentisi. GitHub Copilot koşulları **kontrol edilmedi**: Copilot oturumunu Mergen'den kullanmak gündemde değil. |

## Mergen'de nasıl kurulur (UYGULANDI 2026-10-24, kullanıcı kararı; `services/devbridge/external-agent.js`)

1. **Ayrı ve varsayılan kapalı "harici ajan" seçeneği** Mergen Code içinde: `claude` / `codex` kullanıcının bilgisayarında kuruluysa listelenir (`winget`/npm kurulumu kullanıcı onayıyla, Mergen kurmaz).
2. **Yalnız kullanıcı başlatır** (HUD Developer görünümü ya da sohbet). Zamanlanmış, arka plan, `mcp` ve `workflow` kanallarında çalışmaz (abonelik limiti + güvenlik).
3. **Yalıtım:** iş ayrı bir git çalışma ağacında (`mergen/agent-…` dalı) yapılır; ana çalışma kopyasına dokunulmaz. Sonuç Mergen'in mevcut diff + birebir onay akışından geçer; commit/push yok (Mergen Code kuralı).
4. **Ajanın kendi izin kipi** kısıtlı başlatılır (Claude Code plan/sorarak kipi; Codex `--sandbox workspace-write`, ağ kapalı). Mergen bu programları **değiştirmez**, giriş yöntemlerine dokunmaz.
5. **Kimlik bilgisi yok:** Mergen `~/.claude`, `~/.codex/auth.json` gibi dosyaları okumaz; alt sürece kendi anahtarlarını da geçirmez (`safety.childEnv` gizli değerleri eler). Kullanıcı girişini kendi terminalinde yapar.
6. **Kanıt ve maliyet:** her çalıştırma denetim kaydı + makbuz; süre ve dosya sınırı; kill switch alt süreci öldürür.
7. **CLAUDE.md §5 güncellemesi:** "Claude Code köprüsü kaldırıldı; geri getirilmez" satırı, kullanıcı kararıyla yukarıdaki sınırlara çevrilir.

## Kaynaklar

- Anthropic, Claude Code "Legal and compliance": https://code.claude.com/docs/en/legal-and-compliance (OAuth yalnız abonelere ve Anthropic'in kendi uygulamalarına; üçüncü taraf geliştiriciler Claude.ai girişini kendi uygulamalarına koyamaz ve kimlik bilgisine aracılık edemez; değiştirilmemiş Claude Code programına kullanıcının kendi aboneliğiyle girmesi kısıtlanmaz; ürüne gömme Ticari Koşullar ister.)
- OpenAI, Codex "Authentication": https://developers.openai.com/codex/auth (ChatGPT ve API anahtarı girişi; programatik iş akışı için API anahtarı; `auth.json` parola gibi.)
- Google Antigravity Terms of Service: https://antigravity.google/terms (üçüncü taraf yazılımla erişim ihlal; hesap askıya alma.)
