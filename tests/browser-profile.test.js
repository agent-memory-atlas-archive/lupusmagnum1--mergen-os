require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const Browser = require('../services/core/browser');
const Policy = require('../services/core/browser-policy');
const { byName } = require('../services/core/tools');

test('Mergen browser policy allows public web, rejects private networks and blocks cross-origin loopback', () => {
  assert.equal(Policy.isBrowserUrlAllowed('https://example.com/path'), true);
  assert.equal(Policy.isBrowserUrlAllowed('http://example.com/path'), true);
  assert.equal(Policy.isBrowserUrlAllowed('http://127.0.0.1:3000/'), true);
  for (const url of [
    'file:///C:/Users/test/file.txt', 'https://user:secret@example.com/',
    'http://192.168.1.10/', 'http://10.0.0.1/', 'http://169.254.1.2/',
    'http://router.local/', 'https://service.internal/', 'http://evil.localhost/'
  ]) assert.equal(Policy.isBrowserUrlAllowed(url), false, url);
  assert.equal(Policy.isBrowserResourceAllowed('http://127.0.0.1:3000/', {
    fromUrl: 'https://example.com/', mainNavigation: false
  }), false);
  assert.equal(Policy.isBrowserResourceAllowed('http://127.0.0.1:3000/', {
    mainNavigation: true, expectedNavigationUrl: 'http://127.0.0.1:3000/'
  }), true);
  assert.equal(Policy.isBrowserResourceAllowed('http://127.0.0.1:3001/', {
    fromUrl: 'http://127.0.0.1:3000/', mainNavigation: false
  }), false);
});

test('browser page content needs profile consent or a one-time approval before cloud egress', async () => {
  const browser = new Browser({ emit() {} });
  let sharing = false;
  browser.setPermissionBroker({
    guardExec() {}, current() {},
    assertBrowserCloudRead(approved) {
      if (!sharing && !approved) throw new Error('browser content approval required');
    }
  });
  browser.navigate = async () => {
    browser.page = { waitForTimeout: async () => {} };
    return browser.page;
  };
  browser.snapshot = async () => 'page content';
  await assert.rejects(() => browser.open('https://example.com'), /approval required/);
  assert.equal(await browser.open('https://example.com', { approved: true }), 'page content');
  sharing = true;
  assert.equal(await browser.open('https://example.com'), 'page content');
  assert.equal(Browser.PROFILE_DIR.endsWith('browser-profile'), true);
});

test('browser content risk follows cloud provider and explicit profile consent', () => {
  const cloud = { llm: { isCloud: () => true }, pcuse: { browserCloudSharingAllowed: () => false } };
  assert.equal(byName.browser_open.risk(cloud, { url: 'https://example.com' }), 'external');
  assert.equal(byName.browser_snapshot.risk(cloud, {}), 'external');
  cloud.pcuse.browserCloudSharingAllowed = () => true;
  assert.equal(byName.browser_open.risk(cloud, {}), 'read');
  assert.equal(byName.browser_snapshot.risk({ llm: { isCloud: () => false } }, {}), 'read');
});

test('browser typing rejects password, payment, security-code and file fields', async () => {
  const browser = new Browser({ emit() {} });
  browser.setPermissionBroker({ guardExec() {}, current() {}, assertBrowserCloudRead() {} });
  browser.ensure = async () => ({ waitForTimeout: async () => {} });
  browser.loc = () => ({ evaluate: async () => true, fill: async () => assert.fail('sensitive field must not be filled') });
  await assert.rejects(() => browser.type(1, 'value'), /Sifre, odeme, guvenlik kodu veya dosya alanina/);
});
