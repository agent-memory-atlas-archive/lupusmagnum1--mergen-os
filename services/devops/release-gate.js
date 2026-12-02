// Mergen OS - Release Readiness Gate (Faz 6). Yayina/yeniden baslatmaya hazir mi? Kontrol listesini salt-okunur toplar.
// Karar: ready | not-ready. Hicbir seyi duzeltmez/calistirmaz.
function evaluate({ repo, drift = [], restartPending = true } = {}) {
  const items = []; const add = (id, ok, label, detail = '', blocking = true) => items.push({ id, ok, label, detail, blocking });
  const t = repo.tests || {};
  add('tests', t.fail === 0 && t.tests > 0 && (t.ageHours == null || t.ageHours < 24), 'Testler gecti (son 24 saat)', t.data || `${t.pass}/${t.tests} gecti, ${t.fail} basarisiz, ${t.ageHours} sa once`);
  add('secrets-staged', repo.secrets.staged === 0, 'Staged degisikliklerde gizli deger yok', `${repo.secrets.staged} bulgu`);
  add('secrets-repo', repo.secrets.repo === 0, 'Repoda gizli deger yok', `${repo.secrets.repo} bulgu / ${repo.secrets.scanned} dosya`);
  add('uncommitted', repo.git.uncommitted === 0, 'Commit edilmemis degisiklik yok', `${repo.git.uncommitted} dosya`, false);
  add('deps', repo.dependencies.problems.length === 0, 'Bagimliliklar kurulu ve package.json ile uyumlu', repo.dependencies.problems.map(p => `${p.name}: ${p.status}`).join(', ') || 'ok', false);
  add('backup', !!(repo.dbBackup && repo.dbBackup.integrity === 'ok'), 'Dogrulanmis guncel DB yedegi var', repo.dbBackup.latest || repo.dbBackup.data);
  const high = drift.filter(d => d.severity === 'high'); add('drift', high.length === 0, 'Yuksek onemli yapilandirma kaymasi yok', high.map(d => d.id).join(', ') || 'ok');
  add('big-files', repo.bigTrackedFiles.length === 0, 'Git\'te buyuk ikili dosya yok', repo.bigTrackedFiles.map(b => `${b.file} ${b.sizeMB}MB`).join(', ') || 'ok', false);
  add('restart', !restartPending, 'Calisan surec guncel kodla calisiyor', restartPending ? 'Yeniden baslatma bekliyor (kullanici onayi)' : 'ok', false);
  const blockers = items.filter(i => !i.ok && i.blocking);
  return { verdict: blockers.length ? 'not-ready' : 'ready', blockers: blockers.map(b => b.id), items,
    nextSteps: blockers.map(b => ({ tests: 'npm run test:report', 'secrets-staged': 'node scripts/secret-scan.js --staged ve bulgulari giderin', 'secrets-repo': 'node scripts/secret-scan.js --repo', backup: 'node scripts/db-backup.js pre-release', drift: 'HUD > Guvenlik > Yapilandirma kaymasi' }[b.id] || b.label)) };
}
module.exports = { evaluate };
