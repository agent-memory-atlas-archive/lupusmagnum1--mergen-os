# Phase 7 Report: Hybrid AI Routing

## Durum
- **Google AI Connector:** `services/google-ai-connector.js` dosyası oluşturuldu. Gemini modelleri ile haberleşmek üzere REST API (fetch) tabanlı, sıfır bağımlılıklı bir istemci yazıldı.
- **AI Router:** `services/ai-router.js` oluşturuldu. Görevin zorluk derecesine (complexity: 'low' | 'high') göre trafiği yerel Ollama'ya veya Google AI'a yönlendiren karar mekanizması eklendi.
- **Flow Şablonu:** `flows/templates/ai-test-flow.js` oluşturularak Router'ın test edileceği mantıksal iş akışı tanımlandı.
- **Güvenlik (Çevre Değişkenleri):** `.env.example` dosyasına `GOOGLE_API_KEY` alanı gizli bir şekilde (***) eklendi.

## Mimari Kararlar
- Yönlendirme (Routing) mantığı, doğrudan modüllerin içine yazılmak yerine `AIRouter` isimli merkezi bir sınıfa taşındı (Separation of Concerns).
- Google REST API bağlantısı, SDK yükü olmadan yalın JavaScript ile (fetch üzerinden) yapıldı. Bu sayede OS çok hafif tutuldu.

*Tarih: 17 Eylül 2026*
