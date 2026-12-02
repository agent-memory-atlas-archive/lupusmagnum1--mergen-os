'use strict';

fetch('/api/edition', { cache: 'no-store' })
  .then(response => {
    if (!response.ok) throw new Error(`Edition request failed (${response.status})`);
    return response.json();
  })
  .then(edition => {
    window.MergenEdition = edition;
    const apply = () => {
      document.documentElement.dataset.mergenEdition = edition.name;
      if (!edition.trade) {
        document.querySelectorAll('[data-mergen-feature="trade"]').forEach(element => {
          element.hidden = true;
          element.style.setProperty('display', 'none', 'important');
        });
      }
      document.dispatchEvent(new CustomEvent('mergen:edition', { detail: edition }));
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply, { once: true });
    else apply();
  })
  .catch(error => console.error('Could not load Mergen edition policy:', error));
