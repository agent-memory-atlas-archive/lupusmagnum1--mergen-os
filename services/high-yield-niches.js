// Mergen OS - High-Yield Niches & Hook Library Integration
const HookLib = require('./video/hook-library');

const NICHES = {
  AI_AUTOMATION: {
    id: "ai_automation",
    name: "AI & Otonom Sistemler",
    cpm_tier: "ULTRA_HIGH",
    broll_keywords: ["artificial intelligence", "futuristic technology", "cyberpunk code", "autonomous agents"],
    viral_hooks: [
      "İşinizi haftada 20 saat hafifletecek 3 yapay zekâ aracı...",
      "Bu AI sistemi bilgisayarınızı sizin yerinize kontrol ediyor.",
      "2026'da kod yazmadan yapay zekâ ajanı kurmanın en kolay yolu.",
      ...HookLib.getHooks({ tag: 'ai' }).map(h => h.pattern)
    ],
    frameworks: HookLib.FRAMEWORK_KEYS
  },
  FINANCE_CRYPTO: {
    id: "finance_crypto",
    name: "Finans & Borsa Makro Trendleri",
    cpm_tier: "VERY_HIGH",
    broll_keywords: ["stock market trading", "financial charts", "bitcoin gold", "on-chain analytics"],
    viral_hooks: [
      "Borsalarda Korku Endeksi 74'e fırladı, işte bilmeniz gerekenler...",
      "Pasif gelir için otomatik trading botları nasıl çalışır?",
      ...HookLib.getHooks({ tag: 'crypto' }).map(h => h.pattern)
    ],
    frameworks: HookLib.FRAMEWORK_KEYS
  }
};

// Define helper methods as non-enumerable to maintain complete compatibility with Object.values/Object.keys
Object.defineProperty(NICHES, 'selectHook', {
  value: (niche, history) => HookLib.selectHook(niche, history),
  enumerable: false,
  writable: true
});
Object.defineProperty(NICHES, 'hookLibrary', {
  value: HookLib,
  enumerable: false,
  writable: true
});
Object.defineProperty(NICHES, 'getHooksForNiche', {
  value: (nicheId) => {
    const key = Object.keys(NICHES).find(k => NICHES[k].id === nicheId || k === nicheId);
    return key ? NICHES[key].viral_hooks : HookLib.HOOKS.map(h => h.pattern);
  },
  enumerable: false,
  writable: true
});

module.exports = NICHES;