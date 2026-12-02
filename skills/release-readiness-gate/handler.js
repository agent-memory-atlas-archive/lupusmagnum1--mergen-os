// Skill: release-readiness-gate (Faz 7). Varsayilan aktif; read riskli. Dogrudan ag, kabuk veya yayin yok.
const G = require('../../services/devops/repo-guardian');
const RG = require('../../services/devops/release-gate');
const D = require('../../services/core/config-drift');
module.exports = { sample: {}, run(input, ctx) { let drift = []; try { drift = D.check({ services: ctx.services }); } catch (e) {} return RG.evaluate({ repo: G.report(), drift, restartPending: true }); } };
