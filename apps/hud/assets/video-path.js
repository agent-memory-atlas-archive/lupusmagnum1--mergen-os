// Mergen OS - video isleri icin tek giris yolu (video-path/1). Sadelestirme D (2026-11-06): creator, longform, social ve backlog
// sayfalari ayni sirayi gosterir: Fikirler (bekleyen, sayisiyla) -> Uzun video studyosu -> Kalite -> Sosyal taslaklar.
// Salt-okunur: yalniz GET /api/render-backlog sayisini okur, hicbir is baslatmaz. Metinler 12 dilde burada (sozluk dosyalarindan bagimsiz);
// sayfa dili <html lang> degisince yeniden cizilir. Kullanim: <script src="/assets/video-path.js" defer></script>
(function () {
  'use strict';
  var L = {
    en: ['Video work', 'Ideas', 'waiting', 'Review now', 'Long video studio', 'Quality', 'Social drafts'],
    tr: ['Video işleri', 'Fikirler', 'bekliyor', 'Şimdi incele', 'Uzun video stüdyosu', 'Kalite', 'Sosyal taslaklar'],
    es: ['Trabajo de vídeo', 'Ideas', 'en espera', 'Revisar ahora', 'Estudio de vídeo largo', 'Calidad', 'Borradores sociales'],
    fr: ['Vidéos', 'Idées', 'en attente', 'Examiner', 'Studio vidéo longue', 'Qualité', 'Brouillons sociaux'],
    de: ['Videoarbeit', 'Ideen', 'wartend', 'Jetzt prüfen', 'Langvideo-Studio', 'Qualität', 'Social-Entwürfe'],
    it: ['Lavoro video', 'Idee', 'in attesa', 'Rivedi ora', 'Studio video lunghi', 'Qualità', 'Bozze social'],
    pt: ['Trabalho de vídeo', 'Ideias', 'aguardando', 'Revisar agora', 'Estúdio de vídeo longo', 'Qualidade', 'Rascunhos sociais'],
    ru: ['Работа с видео', 'Идеи', 'ждут', 'Проверить', 'Студия длинных видео', 'Качество', 'Черновики для соцсетей'],
    ar: ['أعمال الفيديو', 'الأفكار', 'بانتظار', 'راجع الآن', 'استوديو الفيديو الطويل', 'الجودة', 'مسودات التواصل'],
    ja: ['動画の作業', 'アイデア', '件待ち', '今すぐ確認', '長尺動画スタジオ', '品質', 'SNS下書き'],
    ko: ['영상 작업', '아이디어', '대기 중', '지금 검토', '긴 영상 스튜디오', '품질', '소셜 초안'],
    'zh-CN': ['视频工作', '想法', '待处理', '立即查看', '长视频工作室', '质量', '社交草稿']
  };
  var STEPS = [['/backlog', 1], ['/longform', 4], ['/creator', 5], ['/social', 6]];
  var waiting = null;
  function lang() { var l = (document.documentElement.getAttribute('lang') || 'en'); if (L[l]) return l; l = l.split('-')[0]; return L[l] ? l : 'en'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function draw(nav) {
    var t = L[lang()], here = location.pathname.replace(/\.html$/, '').replace(/\/$/, '') || '/';
    var parts = STEPS.map(function (s, i) {
      var label = t[s[1]] + (s[0] === '/backlog' && waiting ? ' (' + waiting + ' ' + t[2] + ')' : '');
      var cur = here === s[0];
      return (i ? '<span aria-hidden="true">→</span>' : '') + (cur ? '<b aria-current="page">' + esc(label) + '</b>' : '<a href="' + s[0] + '">' + esc(label) + '</a>');
    });
    if (waiting && here !== '/backlog') parts.push('<a class="hx-go" href="/backlog">' + esc(t[3]) + '</a>');
    nav.setAttribute('aria-label', t[0]);
    nav.innerHTML = '<span class="muted">' + esc(t[0]) + ':</span> ' + parts.join(' ');
  }
  function init() {
    var h1 = document.querySelector('h1'); if (!h1 || document.getElementById('videoPath')) return;
    var nav = document.createElement('nav'); nav.id = 'videoPath'; nav.setAttribute('data-i18n-skip', '');
    nav.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0 12px;font-size:13px';
    h1.parentNode.insertBefore(nav, h1.nextSibling); draw(nav);
    try { new MutationObserver(function () { draw(nav); }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); } catch (e) {}
    fetch('/api/render-backlog').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      if (!j || !j.available) return; var n = (j.counts && j.counts.awaiting_approval) || 0; waiting = n || null; draw(nav);
    }).catch(function () {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
