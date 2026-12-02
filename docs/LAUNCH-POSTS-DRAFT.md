# Lansman gönderi ve beta davet taslakları (TASLAK — hiçbiri yayınlanmadı)

Karar çerçevesi (`LAUNCH-PLAN.md` §0, 2026-11-06): önce dünya, İngilizce; ad **Mergen OS**; slogan **Asks. Acts. Proves.**; yüz yok, yalnız ekran + Mergen'in sesi; topluluk yalnız GitHub Discussions; lisans AGPL-3.0-only + ticari lisans + CLA.
Yayın, hesap ve gönderi **kullanıcının** işidir; bu dosya yalnız metindir. `<repo-url>`, `<site-url>`, `<demo-url>` yer tutucuları yayın günü doldurulur.

**Her gönderide uyulacak kurallar:** yalnız üründe doğrulanan iddia; "fully autonomous", "never makes mistakes", trade/yatırım özelliği, rakam uydurma yok; haftalık kendi kendini sınama sonucu yalnız uygulamanın gösterdiği gerçek sonuçla anılır; oy/yıldız isteme yok (HN ve Reddit kuralı).

---

## 1. Show HN

**Başlık (80 karakter altı):**
`Show HN: Mergen OS – a local-first AI assistant that asks before it acts`

**Gövde:**
```
I built Mergen OS, a personal AI assistant that runs on your own machine (Windows today) and treats every outward action as something that needs your approval.

How it works: you state a goal, it makes a plan, and anything that changes files, sends something, or spends money waits on a card you approve. Each step leaves a receipt with evidence, and most steps can be undone in one click. There is a kill switch that stops every tool.

What I tried to get right:
- Local-first: chats, memory, logs and the vault stay on disk. Nothing goes to a server of mine (there isn't one). A counter in the app shows exactly what left the machine and where.
- No silent model switching: if a fallback happens (for example a free model rate-limiting), it is visible in the log and in the reply, and it stays inside the cost caps you set.
- Untrusted content (web pages, email, PDFs) is quarantined and cannot trigger tools.
- It runs its own live trial every week against real requests and shows a regression card when something got worse.
- Bring your own model: Gemini, OpenAI, Anthropic, OpenRouter (including free models), Ollama/local. It also exposes an OpenAI-compatible local endpoint, so tools like Open WebUI can use it as a model with the approval queue intact.

Install is one double-click, no admin rights. License is AGPL-3.0-only, with a commercial license for companies that cannot use AGPL.

Rough edges: Windows only for now, the voice side is strongest in English and Turkish, and it is one developer's project. I would like to hear where the approval flow gets in your way or where a tool should have asked and did not.

<repo-url>  ·  <site-url>  ·  3-minute demo: <demo-url>
```

**İlk yorum (kendi gönderine, kısa):** "Happy to answer anything about the approval model or how untrusted input is handled. The part I'm least sure about is [en çok kuşkulandığın tasarım kararı: örn. plan onayı ne kadar adımı tek kartta toplamalı]."

---

## 2. Reddit

**r/LocalLLaMA** başlık: `Mergen OS: a local agent that asks before it acts, works with any model incl. Ollama (AGPL)`
**r/selfhosted** başlık: `I built a local-first personal AI OS with an approval queue, receipts and one-click undo (AGPL-3.0)`

Gövde (ikisine uyarlanır; subreddit kurallarını ve kendi tanıtım kuralını yayından önce oku):
```
Mergen OS is a personal assistant that runs on your PC. The idea: an AI that can really do things (files, calendar, email drafts, video, scripts) but never acts outward without your approval, and always leaves proof.

- Works with Ollama/local models or cloud providers you configure; any fallback is logged and visible, never silent
- OpenAI-compatible endpoint so Open WebUI etc. can sit on top, approvals included
- Everything stored locally; data-leaving counter in the app
- AGPL-3.0, commercial license available

What I'd like feedback on: [tek somut soru, örn. "Is a plan-level approval card (one approval for a multi-step job) acceptable, or do you want per-step approval?"]

<repo-url>
```

---

## 3. Product Hunt

- **Ad:** Mergen OS
- **Tagline (60 karakter):** `The AI that asks first, acts, and proves it`
- **Kısa açıklama (260 karakter):** `A local-first personal AI OS for your PC. It plans, waits for your approval before anything outward, then leaves a receipt with evidence and a one-click undo. Bring your own model, keep your data, open source (AGPL-3.0).`
- **İlk yorum:** Hacker News gövdesinin kısaltılmışı + "Why I built it" iki cümle (kişisel sebebini sen yaz; Mergen yazmaz, uydurmaz).
- **Medya:** 30 sn ana sayfa döngüsü (`DEMO-SCRIPT.md` Video 2), 3 dk demo, 4 ekran görüntüsü (onay kartı, makbuz, Nixy, haftalık sınav sayfası).

---

## 4. X / sosyal (6 gönderilik dizi)

1. `Most AI assistants either do nothing or do too much. Mergen OS does one thing differently: it asks first. Local-first, open source. <demo-url>`
2. `Every outward action waits on an approval card. One card can cover a whole plan; you approve once.`
3. `Every action leaves a receipt: what ran, what it touched, the evidence. Most can be undone in one step.`
4. `Your data stays on your machine. A counter shows exactly what left, and where.`
5. `It tests itself every week against real requests and tells you when it got worse.`
6. `AGPL-3.0, commercial license for companies. Windows install is one double-click, no admin rights. <repo-url>`

Görsel/klip: kısa videolar `DEMO-SCRIPT.md` "Shorts" bölümünden (ilk üç).

---

## 5. Kapalı beta daveti (30–50 kişi; kişisel mesaj/e-posta olarak SEN gönderirsin)

```
Subject: Want to try Mergen OS before it's public?

Hi <name>,

I'm opening a small closed beta of Mergen OS: a local-first AI assistant for Windows that asks for your approval before it acts and leaves a receipt for everything it does.

It takes about 10 minutes to install (one double-click, no admin rights). I'm looking for people who will use it for a week and tell me honestly where it breaks or annoys you.

If you're in: <install-link or repo-invite>
Questions or problems: open a GitHub Discussion, or reply here.

Thank you,
<your name>
```

**Beta geri bildirim soruları (7 gün sonra, Discussions şablonu veya form):**
1. Kurulum ilk denemede çalıştı mı? Nerede takıldın?
2. Mergen'e ilk verdiğin görev neydi? Sonuç nasıldı?
3. Onay kartı ne zaman işini yavaşlattı? Hangi onaysız olmalıydı?
4. Güvenmediğin ya da şaşırdığın bir şey oldu mu?
5. En çok hangi özelliği kullandın, hangisini hiç açmadın?
6. Fiyat (Van Westendorp sadeleştirilmiş, sırayla sor): "Bu yazılım için hangi fiyat **çok ucuz, kalitesinden şüphe ettirir**? **Ucuz, iyi bir fırsat**? **Pahalı ama düşünürüm**? **O kadar pahalı ki almam**?" (tek seferlik lisans ve aylık hizmet için ayrı ayrı)
7. Bunu bir arkadaşına önerir miydin? Neden?

(Beta değerlendirme: hata listesi `SESSION-HANDOFF.md` §7'ye, fiyat cevapları `LAUNCH-PLAN.md` §9b'ye işlenir.)

---

## 6. Yayın sırası önerisi

1. Kapalı beta (hafta 1–2) → hata düzelt, fiyat sor.
2. Sessiz açılış: repo public, site yayında, GitHub Discussions açık.
3. Salı günü: Show HN, ardından 1–2 saat arayla r/LocalLLaMA ve r/selfhosted, aynı gün X dizisi.
4. Product Hunt ayrı bir gün (HN'den 1–2 hafta sonra, daha çok gönderi ve medya hazırken).
5. T+2–3 hafta: Türkçe dalga (Türk creator'lar, TR site metni, TR demo).
