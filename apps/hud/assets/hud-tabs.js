// Mergen OS - ortak sekme seridi (hud-tabs/1). Plan 8c (docs/IS-PLANI-2026-11-06-AKSAM.md §8b; kullanici karari 2026-11-08
// "once store, sonra 8c"): menude tek girisi olan sayfa gruplarinin sayfalari arasinda sayfanin basindan gecis. Sayfa, route ve URL
// silinmez; yalniz gorunum ve baglanti. Ag istegi yok, depolama yok, is baslatmaz. video-path.js deseni: basliktan (h1) sonra eklenir,
// sayfa dili (<html lang>) degisince yeniden cizilir; ceviri motoru bu seridi atlar (data-i18n-skip), metinler burada cevrilir.
// Etiketler: sayfa adlari ana katalogdan (MergenI18n.t, menudeki Ingilizce adla ayni anahtar); grup adlari asagidaki 12 dilli tablodan.
// Kullanim: <script src="/assets/hud-tabs.js" defer></script>. Yeni grup/sayfa yalniz GROUPS'a yazilir.
(function () {
  'use strict';
  var LANGS = ['en', 'tr', 'es', 'fr', 'de', 'it', 'pt', 'ru', 'ar', 'ja', 'ko', 'zh-CN'];
  // Grup adlari ve katalogda olmayan sayfa adlari (LANGS sirasiyla)
  var W = {
    approvals: ['Approvals', 'Onaylar', 'Aprobaciones', 'Approbations', 'Freigaben', 'Approvazioni', 'Aprovações', 'Одобрения', 'الموافقات', '承認', '승인', '审批'],
    summary: ['Daily summary', 'Günün özeti', 'Resumen del día', 'Résumé du jour', 'Tagesübersicht', 'Riepilogo del giorno', 'Resumo do dia', 'Итоги дня', 'ملخص اليوم', '今日のまとめ', '오늘 요약', '今日摘要'],
    products: ['Products & revenue', 'Ürünler ve gelir', 'Productos e ingresos', 'Produits et revenus', 'Produkte & Umsatz', 'Prodotti e entrate', 'Produtos e receita', 'Продукты и доход', 'المنتجات والإيرادات', '製品と収益', '제품과 수익', '产品与收入'],
    skills: ['Skills', 'Beceriler', 'Habilidades', 'Compétences', 'Fähigkeiten', 'Abilità', 'Habilidades', 'Навыки', 'المهارات', 'スキル', '스킬', '技能'],
    automations: ['Automations', 'Otomasyonlar', 'Automatizaciones', 'Automatisations', 'Automatisierungen', 'Automazioni', 'Automações', 'Автоматизации', 'الأتمتة', '自動化', '자동화', '自动化'],
    permissions: ['Permissions', 'İzinler', 'Permisos', 'Autorisations', 'Berechtigungen', 'Permessi', 'Permissões', 'Разрешения', 'الأذونات', '権限', '권한', '权限'],
    accounts: ['Accounts', 'Hesaplar', 'Cuentas', 'Comptes', 'Konten', 'Account', 'Contas', 'Аккаунты', 'الحسابات', 'アカウント', '계정', '账户'],
    privacy: ['Privacy', 'Gizlilik', 'Privacidad', 'Confidentialité', 'Datenschutz', 'Privacy', 'Privacidade', 'Конфиденциальность', 'الخصوصية', 'プライバシー', '개인정보', '隐私'],
    launch: ['Revenue launch', 'Gelir başlangıcı', 'Lanzamiento de ingresos', 'Lancement des revenus', 'Umsatzstart', 'Avvio delle entrate', 'Lançamento de receita', 'Запуск дохода', 'إطلاق الإيرادات', '収益の立ち上げ', '수익 시작', '收入启动'],
    library: ['Library', 'Kitaplık', 'Biblioteca', 'Bibliothèque', 'Bibliothek', 'Libreria', 'Biblioteca', 'Библиотека', 'المكتبة', 'ライブラリ', '라이브러리', '技能库'],
    queue: ['Approval queue', 'Onay kuyruğu', 'Cola de aprobación', 'File d\'approbation', 'Freigabewarteschlange', 'Coda di approvazione', 'Fila de aprovação', 'Очередь одобрения', 'قائمة الموافقات', '承認キュー', '승인 대기열', '审批队列'],
    store: ['Store', 'Mağaza', 'Tienda', 'Boutique', 'Store', 'Negozio', 'Loja', 'Магазин', 'المتجر', 'ストア', '스토어', '商店'],
    nav: ['Pages in this section', 'Bu bölümdeki sayfalar', 'Páginas de esta sección', 'Pages de cette section', 'Seiten in diesem Bereich', 'Pagine di questa sezione', 'Páginas desta seção', 'Страницы этого раздела', 'صفحات هذا القسم', 'このセクションのページ', '이 섹션의 페이지', '本部分的页面']
  };
  // [grup, [[yol, menudeki Ingilizce ad ya da '=' + W anahtari], ...]] — ilk sayfa menudeki giristir
  var GROUPS = [
    ['approvals', [['/approvals', '=queue'], ['/activation', 'Activation Requests']]],
    ['summary', [['/receipt', 'Daily receipt'], ['/review', 'Summaries & quiet hours']]],
    ['products', [['/operations', 'Revenue & Operations'], ['/products', 'Product Factory'], ['/creator', 'Creator & Revenue'], ['/performance', 'Performance'], ['/launch', '=launch']]],
    ['skills', [['/skills', '=library'], ['/store', '=store'], ['/factory', 'Skill workshop']]],
    ['automations', [['/automation', 'Automatable tasks'], ['/operator', 'Daily operations'], ['/workflow-cost', 'Workflow Cost']]],
    ['permissions', [['/permissions', 'Your permissions'], ['/pcuse', 'Computer use'], ['/safety', 'Security & audit']]],
    ['accounts', [['/integrations', 'Accounts & connections'], ['/accounts', 'Accounts & passwords']]],
    ['privacy', [['/privacy', 'Privacy & my data'], ['/mind', 'What Mergen remembers']]]
  ];
  // Kendi seridi olan sayfa (video yolu) bu seridi gostermez; sayfa yine gruptaki diger sayfalarin seridinde baglanti olarak kalir (K1, kullanici karari 2026-11-08)
  var OWN_STRIP = ['/creator'];
  function lang() { var l = document.documentElement.getAttribute('lang') || 'en'; if (LANGS.indexOf(l) >= 0) return l; l = l.split('-')[0]; return LANGS.indexOf(l) >= 0 ? l : 'en'; }
  function word(key, l) { var r = W[key]; return r[LANGS.indexOf(l)] || r[0]; }
  function name(label, l) {
    if (label.charAt(0) === '=') return word(label.slice(1), l);
    var M = window.MergenI18n; return (M && typeof M.t === 'function' && l !== 'en') ? M.t(label, l) : label;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function here() { return location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/'; }
  function groupOf(p) { for (var i = 0; i < GROUPS.length; i++) for (var j = 0; j < GROUPS[i][1].length; j++) if (GROUPS[i][1][j][0] === p) return GROUPS[i]; return null; }
  function draw(nav, grp) {
    var l = lang(), p = here();
    nav.setAttribute('aria-label', word('nav', l));
    nav.innerHTML = '<span class="muted">' + esc(word(grp[0], l)) + ':</span> ' + grp[1].map(function (s) {
      var t = esc(name(s[1], l));
      return s[0] === p ? '<b aria-current="page">' + t + '</b>' : '<a href="' + s[0] + '">' + t + '</a>';
    }).join('<span aria-hidden="true">·</span>');
  }
  function init() {
    var grp = groupOf(here()); var h1 = document.querySelector('h1');
    if (!grp || !h1 || document.getElementById('hudTabs') || OWN_STRIP.indexOf(here()) >= 0) return;
    var nav = document.createElement('nav'); nav.id = 'hudTabs'; nav.setAttribute('data-i18n-skip', '');
    nav.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:6px 0 12px;font-size:13px';
    var after = document.getElementById('videoPath') || h1; after.parentNode.insertBefore(nav, after.nextSibling); draw(nav, grp);
    try { new MutationObserver(function () { draw(nav, grp); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); } catch (e) {}
  }
  if (typeof module === 'object' && module.exports) { module.exports = { GROUPS: GROUPS, W: W, LANGS: LANGS, OWN_STRIP: OWN_STRIP }; return; }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
