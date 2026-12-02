require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fflate = require('fflate');

function mockRouter() {
  const routes = [];
  return {
    hud: {
      services: {},
      file: () => {}
    },
    add(method, pathPattern, handler, opts = {}) {
      routes.push({ method, pathPattern, handler, opts });
      return this;
    },
    find(method, url) {
      return routes.find(r => {
        if (r.method !== method) return false;
        if (typeof r.pathPattern === 'string') return r.pathPattern === url;
        if (r.pathPattern instanceof RegExp) return r.pathPattern.test(url);
        return false;
      });
    },
    routes
  };
}

test('skills-api: tum skill rotalari tanimli ve POST rotalari yereldir', () => {
  const router = mockRouter();
  require('../services/hud/routes-skills')(router);

  const postRoutes = router.routes.filter(r => r.method === 'POST');
  for (const r of postRoutes) {
    assert.equal(r.opts.local, true, `${r.pathPattern} yerel olmali`);
  }

  assert.ok(router.find('GET', '/skills'), '/skills rotasi olmali');
  assert.ok(router.find('POST', '/api/store/skill-md/preview'), '/api/store/skill-md/preview olmali');
  assert.ok(router.find('POST', '/api/store/skill-md/import'), '/api/store/skill-md/import olmali');
  assert.ok(router.find('POST', '/api/store/zip/preview'), '/api/store/zip/preview olmali');
  assert.ok(router.find('POST', '/api/store/zip/import'), '/api/store/zip/import olmali');
});

test('skills-api: zip preview handler uzerinden cozumleme yapar', async () => {
  const router = mockRouter();
  require('../services/hud/routes-skills')(router);

  const route = router.find('POST', '/api/store/zip/preview');
  assert.ok(route);

  const md = `---\nname: api-zip-skill\ndescription: API testi icin zip paketi\nmergen-tools: news_headlines\n---\n\n1. Adim: news_headlines aracini kullanarak gunun onemli basliklarini topla.`;
  const zipU8 = fflate.zipSync({ 'SKILL.md': fflate.strToU8(md) });
  const b64 = Buffer.from(zipU8).toString('base64');

  let statusSent = null, jsonSent = null;
  const ctx = {
    body: async () => ({ zip: b64 }),
    json: (status, data) => { statusSent = status; jsonSent = data; }
  };

  await route.handler(ctx);
  assert.equal(statusSent, 200);
  assert.equal(jsonSent.name, 'api-zip-skill');
  assert.equal(jsonSent.isZip, true);
  assert.equal(jsonSent.canImport, true);
});
