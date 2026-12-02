# Dil modeli sağlayıcıları (çok sağlayıcılı katman)

> Durum (2026-10-09): kodda. Canlıda Mergen **yeniden başlatılınca** etkin olur. Varsayılan davranış **değişmedi** (seçim yapılmadıkça Gemini). OpenAI, Anthropic ve OpenAI uyumlu uçlar **gerçek anahtarla denenmedi**; yalnız sahte ağ yanıtlarıyla sınandı. `MASTER-PLAN.md` §16 Adım 5'in ilk sürümüdür.

## Ne değişti
Mergen artık tek sağlayıcıya bağlı değil. Altı sağlayıcı eşit statüde; birini siz seçersiniz, anahtarını siz girersiniz.

| Sağlayıcı | Tür | Gereken ayarlar (adlar) | Varsayılan model |
|---|---|---|---|
| Google Gemini | bulut | `GOOGLE_API_KEY` veya `GEMINI_API_KEY` | `gemini-2.5-flash` (zor görev: `gemini-2.5-pro`) |
| OpenAI | bulut | `OPENAI_API_KEY`, `OPENAI_MODEL` | yok (model adını siz verirsiniz) |
| Anthropic (Claude API) | bulut | `ANTHROPIC_API_KEY` (isteğe bağlı `ANTHROPIC_MODEL`) | `claude-opus-5-5` |
| OpenAI uyumlu uç (OpenRouter, LM Studio vb.) | adrese göre | `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_MODEL` (isteğe bağlı `OPENAI_COMPAT_API_KEY`) | yok |
| Ollama | yerel | isteğe bağlı `OLLAMA_BASE_URL`, `OLLAMA_MODEL` | `qwen3.5:4b` |
| Yerel sunucu | yerel | isteğe bağlı `LOCAL_LLM_URL`, `LOCAL_LLM_MODEL` | `qwen3.5-4b` |

"Yerel" sayılma ölçütü adrestir: sağlayıcının adresi bu bilgisayarsa yereldir. Uzak bir adrese yönlendirilmiş Ollama bulut sayılır; bu bilgisayardaki bir OpenAI uyumlu uç yerel sayılır.

## Kurallar
- **Sessiz geçiş yok.** Seçili model hata verirse Mergen başka modele kendiliğinden geçmez.
- **Yedek yalnız siz tanımlarsanız.** "Dil Modelleri" sayfasında en çok üç sağlayıcılık bir yedek sırası yazabilirsiniz. Tanımlıysa hata durumunda sırayla denenir; her geçiş günlükte "YEDEK MODELE GEÇİLİYOR" satırıyla ve sayfada "Son yedek geçişi" olarak görünür.
- OpenRouter'ın `openrouter/free` modeli için iki ayrı yol vardır: karmaşık görevler doğrudan zor-görev modeline yönlendirilir; sıradan görevlerde ise ücretli yedek yalnız HTTP 429 rate-limit yanıtında ve en fazla bir kez denenir. Diğer hata kodlarında (ör. 402/403/502) yedek çağrı yapılmaz. Yedek model `/llm` kalıcı seçiminde `openai_compat=model-id` biçimiyle yazılır; örneğin `openai_compat=deepseek/deepseek-v4-flash-0731`.
- Maliyet tavanı yerel token/fiyat tahminine göre her isteğin öncesinde denetlenir. Fiyatı girilmemiş bir ücretli model tavan tarafından güvenilir biçimde sınırlandırılamaz; OpenRouter anahtarına sağlayıcı tarafında ayrıca harcama limiti koyun.
- **Yerelden buluta yedek yok.** Seçili model yerelse yedek adayları da yalnız yerel olabilir; böyle bir sıra kaydedilemez ve çalışma anında da uygulanmaz.
- **Roller:** varsayılan, otomatik karmaşık-görev yönlendirmesi ve hassas içerik. Hassas içerik kuralı yalnız **yerel** bir sağlayıcıya bağlanabilir.
- **Gizli değer denetimi sağlayıcıdan bağımsızdır:** mesajınız anahtar, şifre veya kart numarası içeriyorsa ve seçili model bulutsa Mergen göndermez ve sizi uyarır.
- **Maliyet tavanı ve günlük çağrı sınırı** her sağlayıcı için geçerlidir.
- **Anahtarlar:** yalnız siz girersiniz. Sayfa ve uçlar anahtar değeri göstermez, almaz; yalnız gereken ayar **adlarını** listeler.
- Muse yolları kapalı kalır. Claude Code bir sağlayıcı değildir; köprüsü 2026-10-11'de kaldırıldı.

## Kullanım
`/llm` sayfası:
1. **Sağlayıcılar** tablosu: hangisinin ayarı tam, hangisinin eksik (eksik ayar adlarıyla). Model adını yazabilirsiniz.
2. **Dene:** kısa bir istek gönderir ve modelin araç çağırabildiğini sınar. Ücretli olabilir. Araç çağıramayan bir model Mergen'in araçlarını kullanamaz; sayfa bunu açıkça söyler.
3. **Bu oturum için seç:** yeniden başlatmaya kadar geçerlidir.
4. **Kalıcı seçim:** varsayılan, zor görev, hassas içerik ve yedek sırası. Onay penceresi çıkar.
5. **Varsayılana dön:** Gemini.

### OpenRouter ücretsiz-öncelikli seçim
OpenRouter, Mergen'in `openai_compat` sağlayıcısı olarak `https://openrouter.ai/api/v1` adresiyle kullanılır. Ücretsiz havuz için model adı `openrouter/free` seçilir; `openrouter/auto` ücretsiz model garantisi vermez. Anahtar `OPENAI_COMPAT_API_KEY` adıyla şifreli kasaya girilir. Ücretli yedek, sıradan görevlerde yalnız ücretsiz yönlendiriciden 429 alındığında devreye girer; karmaşık görevler doğrudan zor-görev modelini kullanır. Ücretsiz kota/rate limitleri OpenRouter tarafından belirlenir ve değişebilir.

## Karmaşık görev yönlendirme (2026-10-13)
Mergen basit soruları ve küçük tekil işleri varsayılan ücretsiz modelde tutar. Mimari/tasarım, refactor/migration, kapsamlı analiz, açıkça çok adımlı işler, en az iki bağlantılı eylem, üç veya daha fazla listelenmiş adım ve uzun kapsamlı geliştirme isteği otomatik olarak kalıcı seçimdeki **zor görev** modeline gönderilir. Bu eşleştirme yerel ve belirlenimlidir; ayrıca sınıflandırma için ücretli/ücretsiz bir LLM çağrısı yapılmaz. Kapsamı belirsiz kısa istekler varsayılan modelde kalır.

Ücretsiz OpenRouter yönlendiricisi için zor görev modeli `openai_compat=deepseek/deepseek-v4-flash-0731` olarak; aynı model 429 yedeği olarak da ayarlanabilir. Zor görev modelinin kendisi başarısız olursa aynı model ikinci kez denenmez. Ücretli çağrılar da günlük/haftalık/aylık maliyet denetimine tabidir; yerel fiyat tahmininin tek çağrıdaki aşımı engelleyemeyeceği unutulmamalıdır.

Continue 2.x, model kimlik doğrulamasını yerel `config.ts` kancasından güvenilir biçimde almıyorsa Continue'u `C:\Users\<kullanıcı>\.continue\Launch-Mergen-Continue.ps1` ile başlatın. Başlatıcı, anahtarı Mergen'in Windows DPAPI kasasından çözer ve yalnızca yeni VS Code sürecinin ortamına aktarır. `~/.continue/config.yaml` içindeki `${{ secrets.OPENAI_COMPAT_API_KEY }}` başvurusu bu süreç değişkeninden çözülür; anahtar dosyaya veya Continue bulutuna yazılmaz. Bu başlatıcı ayrı bir VS Code kullanıcı profili açar; OpenRouter isteklerini bu penceredeki Continue panelinden gönderin. Doğrudan `Code.exe` ile açılan eski pencereler bu geçici ortam anahtarını devralmaz.

## Bu sürümde olmayanlar
- **"Hassas içerik" rolü kendiliğinden devreye girmiyor.** Kural tanımlanabiliyor ve istek `sensitive` işaretliyse uygulanıyor, ama ajan bugün istekleri böyle işaretlemiyor; mevcut koruma (gizli değerli mesajı buluta göndermeme) aynen çalışıyor.
- Görsel analiz ve ses tanıma hâlâ yalnız Gemini anahtarıyla çalışır.
- Maliyet tahmini tablosunda yeni sağlayıcıların liste fiyatları yok; kullanım (çağrı ve token) kaydedilir.
- Anthropic bağdaştırıcısı akış (streaming), önbellek denetimi veya sunucu tarafı yedek kullanmaz; reddedilen istek hata olarak döner.
- Kurulum sayfasında yeni anahtarlar için alan yok; anahtar girme yolu `docs/YASIN-ACTIONS.md` 17. adımda.
- Sağlayıcı tablosundaki "hazır" yalnız ayarların tam olduğunu söyler; sunucunun çalıştığını değil (yerel sunucu sağlığı aynı sayfanın alt tablosunda).

## Teknik
`services/core/model-policy.js` (sürüm 2: sağlayıcı kaydı, kalıcı seçim `ops_state` içinde, roller, açık yedek sırası), `services/core/llm.js` (Anthropic Messages API bağdaştırıcısı ham HTTP ile, sağlayıcı kurucu, sıralı ve görünür yedek, yetenek denemesi), `services/hud/routes-ops.js` (`/api/llm/select`, `/api/llm/configure`, `/api/llm/probe`; hepsi yalnız yerel), `apps/hud/llm.html`. Yeni paket ve yeni tablo yok.

## Doğrulama
- `tests/llm-multi-provider.test.js` (5 test): sağlayıcı kaydı, seçim ve roller, Anthropic istek/yanıt biçimi, sessiz geçişin olmaması ve açık yedek, yetenek denemesi ve bağlantılar. `tests/f3-ops-llm.test.js` yeni politikaya göre güncellendi. Tam paket 590/590.
- Test modunda ayrı portta açılış: durum ucu altı sağlayıcıyı listeledi, etkin model Gemini, yanıtta anahtar değeri yok.

## Geri alma
`/llm` → "Varsayılana dön (Gemini)". Kod için ilgili commit'in `git revert`'i.

## Anahtar girişi ve fiyatlar (2026-10-10)

### Anahtar ve ayar girişi
`/llm` sayfasındaki "Anahtar ve ayar girişi" bölümünden bir sağlayıcının anahtarını, model adını veya adresini Mergen'in şifreli kasasına kaydedebilirsiniz. Değer kaydedildikten sonra hiçbir sayfada veya yanıtta gösterilmez; yalnız "hazır / eksik" durumu görünür. Kayıt bir onay penceresi ister ve yeni anahtar Mergen yeniden başlatılınca kullanılır. Adres alanları `http://` veya `https://` ile başlamalıdır.

### Fiyatlar
Maliyet tahmini ve bütçe koruması "sağlayıcı:model" başına 1 milyon token fiyatına (USD, giriş / çıkış) dayanır.

- Yerleşik listede yalnız Gemini modelleri vardır. **Başka bir bulut modelinin fiyatını siz girersiniz** (`/llm` → Fiyatlar). Mergen fiyat aramaz ve uydurmaz.
- Yerel sağlayıcılar (Ollama, yerel sunucu) ücretsiz sayılır.
- **Fiyatı girilmemiş bir bulut modelinin harcaması toplamda görünmez ve bütçe koruması onu göremez.** Bu durum panoda "fiyat girilmedi" olarak listelenir; bütçe tanımlıysa her istekte uyarı verilir. Başka bir sağlayıcıya geçtiğinizde fiyatını girmeyi unutmayın.
- Girdiğiniz fiyat yerleşik fiyatın üstüne yazar. Gerçek tutar için her zaman sağlayıcı faturasına bakın.

Teknik: `services/core/llm-prices.js` (`ops_state` içinde), `GET /api/llm/prices`, `POST /api/llm/prices` (yalnız yerel), `services/operator/cost-guard.js`, `services/ops-dashboard.js`. Testler: `tests/llm-prices.test.js`.

## Hassas içeriğin yerel modele yönlendirilmesi (2026-10-10)
Önceden gizli değer biçimi içeren (anahtar, parola, kart numarası) veya sizin "hassas" işaretlediğiniz bir mesaj, bulut modeli seçiliyken **gönderilmiyor ve engelleniyordu**; ya gizli kısmı çıkarmanız ya da buluta gönderimi açıkça onaylamanız gerekiyordu.

Artık `/llm` → Kalıcı seçim bölümünde bir **hassas içerik modeli** tanımladıysanız (yalnız yerel bir sağlayıcı seçilebilir: Ollama, yerel sunucu veya bu bilgisayardaki OpenAI uyumlu uç) ve o sağlayıcı hazırsa:

- Böyle bir mesaj engellenmek yerine **kendiliğinden o yerel modele** gider; buluta gönderilmez.
- **Mesajın kendisi ve yanıtı sohbet geçmişine yazılmaz**; yerlerine birer yer tutucu satır kaydedilir. Bunun nedeni, sonraki sıradan mesajlarda geçmişin bulut modeline gönderilmesidir. Yanıtı ekranda o an görürsünüz; sayfayı yenilerseniz yer tutucuyu görürsünüz.
- Mesaj hafızaya da kaydedilmez.

Tanımlamadıysanız veya yerel model hazır değilse davranış eskisi gibidir: mesaj gönderilmez.

Sınırlar: yerel küçük modellerin yanıt kalitesi bulut modellerinden düşüktür ve araç çağırmayı beceremeyebilir. Yerel model bir araç çağırırsa, araca verdiği bilgiler o aracın gittiği yere gider (örneğin bir web isteği); gizli bir değeri araçlara taşımasını engelleyen ayrı bir denetim yoktur. Gerçek bir yerel modelle denenmedi.

Teknik: `services/core/agent.js` (`handle`), testler `tests/sensitive-routing.test.js`.

## Üç kademeli otomatik yönlendirme (kullanıcı kararı 2026-10-23)
Seçili model Google (Gemini / Vertex) ya da OpenRouter'ın ücretsiz modeliyse, Mergen her isteğin zorluğunu yerel ve belirlenimli bir puanla ölçer (`model-policy.classifyComplexity`; sınıflandırma için dil modeli çağrılmaz) ve kademeyi kendisi seçer:

| Kademe | Ne zaman | Model | Yedek sırası (yalnız HTTP 429'da, günlükte görünür) |
|---|---|---|---|
| 1 · basit | puan < 40 | OpenRouter ücretsiz (`openrouter/free`; anahtar yoksa Gemini 2.5 Flash) | Gemini Flash → Vertex → kullandıkça öde → kullanıcının ilk yedeği; gecikmede bir kez ücretli (2026-10-17) |
| 2 · orta | puan 40–89 ve Vertex kredisi var | Vertex AI (aylık 10 $ Google AI Pro kredisi) | kullandıkça öde Gemini 2.5 Pro → Gemini 2.5 Flash |
| 3 · en zor | puan ≥ 90 ya da konsey / kendini geliştirme / uzun video gibi iş türleri | Gemini 2.5 Pro (kullandıkça öde anahtarı) | Vertex → kullanıcının kendi zor-görev modeli → Gemini 2.5 Flash |

- **Ücretsiz modelin zorluk eşiği (2026-10-23):** orta kademe eşiği 25'ten 40'a çekildi. Kısa bir istekte tek bir sıradan eylem sözcüğü ("yaz", "oku", "dosya", "fiyat") artık Vertex'e gitmez; sözcük + orta uzunluk (120+ karakter) ya da uzun istek gerekir. Zor kademe eşiği değişmedi.
- Yalnız yapılandırılmış adaylar zincire girer: anahtarı olmayan sağlayıcıya istek gitmez; Pro kademesi yalnız kullandıkça öde anahtarıyla çağrılır (`paid_tier`); Vertex kredisi bitince Vertex atlanır.
- Kullanıcı başka bir sağlayıcı seçtiyse (Anthropic, OpenAI, Ollama, yerel sunucu, OpenRouter'ın ücretli bir modeli) üç kademe **devreye girmez**; seçim aynen kullanılır (eşit statü). Oturum seçimi ve hassas içerik kuralı da kademelerin önüne geçer.
- Yedeğe geçiş sessiz değildir: her geçiş `auto_on_429` / `paid_tier` etiketiyle günlüğe yazılır, karar `/llm` sayfasındaki hakem günlüğünde görünür. 429 dışındaki hatalarda yedeğe gidilmez. Maliyet tavanları her kademede geçerlidir.
- **Kademe sırası (kullanıcı kararı 2026-10-23, ikinci söz):** "basit işler OpenRouter, orta işler Vertex, en zor işler Gemini." Seçim Gemini olsa da OpenRouter anahtarı ve adresi hazırsa basit iş OpenRouter ücretsize gider.
- **Yerel model:** bu bilgisayarda Ollama kurulu ve `qwen3.5:2b` indirilmiş (2026-10-23; kod varsayılanı `qwen3.5:4b`). Mergen Ollama'yı başlatmaz; Ollama kendi Windows başlangıç kısayoluyla açılır ve yerel modeli kullanmak için çalışıyor olmalıdır. En basit işlerin yerel modele gitmesi ve hassas olmayan isteklerde "yerelden buluta yedek yok" kuralının gevşetilmesi **kullanıcı kararı bekliyor**; karar verilene kadar yerel model yalnız açıkça seçilirse ya da hassas içerik kuralıyla kullanılır.

Teknik: `services/core/model-policy.js` (`classifyComplexity`, `arbitrate`, `layeredStatus`), `services/core/llm.js` (`auto_on_429`, `paid_tier`, flash-lite alt kademesi), `services/operator/cost-guard.js` (`vertexCreditStatus`). Testler: `tests/crew-status.test.js` (eşik), `tests/llm-multi-provider.test.js`, `tests/f3-ops-llm.test.js`.

## Ücretsiz model bekleme süresi (kullanıcı kararı 2026-10-17)
Seçili model `openrouter/free` ise ve bekleme süresinde yanıt başlamazsa istek bir kez ücretli modele gider (zor görev rolü; yoksa ilk ücretli yedek; yoksa beklenir). Süre `.env` içinde `MERGEN_FREE_TIMEOUT_SEC` (5–300, varsayılan 20; akışsız çağrıda iki katı). Geçiş günlükte `YEDEK MODELE GECILIYOR (otomatik: ucretsiz model N sn icinde yanit vermedi)` olarak görünür; maliyet tavanı doluysa geçilmez.
