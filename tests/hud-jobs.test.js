// Mergen OS - is bitti bildirimine tiklaninca sonuc dosyasi ve sayfasinin acilmasi (hud-jobs.test.js).
// M8 / Bolum 4: jobs._finish output/open, hud-jobs resultFor, kart tiklama & stopPropagation, hud-media video modal.
'use strict';
require('./helpers/env');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const J = require('../services/core/jobs.js');
const HJ = require('../apps/hud/assets/hud-jobs.js');
const HM = require('../apps/hud/assets/hud-media.js');
const O = require('../services/outputs.js');

function setupTestWorkspace() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mg-jobs-out-'));
  for (const d of ['images', 'videos', 'social', 'office']) {
    fs.mkdirSync(path.join(root, d), { recursive: true });
  }
  fs.writeFileSync(path.join(root, 'images/kedi.png'), 'PNGDATA');
  fs.writeFileSync(path.join(root, 'images/çiçek.jpg'), 'JPGDATA');
  fs.writeFileSync(path.join(root, 'videos/klip.mp4'), 'VIDEODATA');
  fs.writeFileSync(path.join(root, 'videos/anim.webm'), 'WEBMDATA');
  fs.writeFileSync(path.join(root, 'office/rapor.pdf'), 'PDFDATA');
  process.env.MERGEN_WORKSPACE = root;
  return root;
}

// Minimal DOM Mock for browser-side testing in Node.js
function createMockDOM() {
  function createEl(tag) {
    const el = {
      tagName: tag.toUpperCase(),
      className: '',
      classList: {
        _set: new Set(),
        add(c) { this._set.add(c); el.className = Array.from(this._set).join(' '); },
        remove(c) { this._set.delete(c); el.className = Array.from(this._set).join(' '); },
        contains(c) { return this._set.has(c); }
      },
      attributes: {},
      style: {},
      children: [],
      childNodes: [],
      parentNode: null,
      textContent: '',
      tabIndex: -1,
      paused: false,
      focusCalled: false,
      pauseCalled: false,
      setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'tabindex') this.tabIndex = Number(v); },
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; },
      removeAttribute(k) { delete this.attributes[k]; },
      appendChild(ch) {
        if (!ch) return ch;
        ch.parentNode = this;
        this.children.push(ch);
        this.childNodes.push(ch);
        return ch;
      },
      removeChild(ch) {
        const idx = this.children.indexOf(ch);
        if (idx !== -1) {
          this.children.splice(idx, 1);
          this.childNodes.splice(idx, 1);
          ch.parentNode = null;
        }
        return ch;
      },
      remove() {
        if (this.parentNode) {
          this.parentNode.removeChild(this);
        }
      },
      focus() {
        this.focusCalled = true;
        if (doc) doc.activeElement = this;
      },
      pause() {
        this.paused = true;
        this.pauseCalled = true;
      },
      querySelectorAll(sel) {
        const out = [];
        const matchTag = sel.toUpperCase();
        function walk(node) {
          for (const ch of node.children) {
            if (ch.tagName === matchTag || sel === '*') out.push(ch);
            walk(ch);
          }
        }
        walk(this);
        return out;
      },
      querySelector(sel) {
        const res = this.querySelectorAll(sel);
        return res.length ? res[0] : null;
      },
      get firstChild() { return this.children[0] || null; }
    };
    return el;
  }

  const listeners = {};
  const doc = {
    head: createEl('head'),
    body: createEl('body'),
    activeElement: null,
    createElement(tag) { return createEl(tag); },
    getElementById(id) {
      function search(node) {
        if (node.id === id) return node;
        for (const ch of node.children) {
          const f = search(ch);
          if (f) return f;
        }
        return null;
      }
      return search(doc.body) || search(doc.head);
    },
    addEventListener(ev, fn) {
      listeners[ev] = listeners[ev] || [];
      listeners[ev].push(fn);
    },
    dispatchEvent(ev) {
      const fns = listeners[ev.type] || [];
      for (const fn of fns) fn(ev);
    }
  };
  return { doc, listeners };
}

test('jobs._finish: basarili iste guvenli goreli output ve open alanlari rec nesnesine eklenir', async () => {
  const root = setupTestWorkspace();
  const got = [];
  const j = new J.Jobs({ now: () => 1000, killed: () => false, durations: {} });
  j.deliver = rec => got.push(rec);

  // 1. Gecerli gorsel ciktisi (string olarak goreli yol)
  const t1 = j.submit({ tool: 'image_generate', args: {} }, () => 'images/kedi.png');
  await t1.promise;
  assert.equal(got[0].status, 'done');
  assert.equal(got[0].output, 'images/kedi.png');
  assert.equal(got[0].open, undefined);

  // 2. Gecerli video ciktisi ve open sayfa hedefi (nesne olarak)
  const t2 = j.submit({ tool: 'video_studio_render', args: {} }, () => ({ file: 'videos/klip.mp4', open: '/longform' }));
  await t2.promise;
  assert.equal(got[1].status, 'done');
  assert.equal(got[1].output, 'videos/klip.mp4');
  assert.equal(got[1].open, '/longform');

  // 3. submit icinde open belirtilmis is
  const t3 = j.submit({ tool: 'image_generate', args: {}, open: '/gallery' }, () => 'images/çiçek.jpg');
  await t3.promise;
  assert.equal(got[2].status, 'done');
  assert.equal(got[2].output, 'images/çiçek.jpg');
  assert.equal(got[2].open, '/gallery');

  // 4. JSON dizgisi icinden donen cikti ve open
  const t4 = j.submit({ tool: 'office_doc', args: {} }, () => JSON.stringify({ output: 'office/rapor.pdf', open: '/approvals' }));
  await t4.promise;
  assert.equal(got[3].status, 'done');
  assert.equal(got[3].output, 'office/rapor.pdf');
  assert.equal(got[3].open, '/approvals');

  // 5. status().recent icinde de output ve open yer alir
  const st = j.status();
  const recent1 = st.recent.find(r => r.id === got[1].id);
  assert.ok(recent1);
  assert.equal(recent1.output, 'videos/klip.mp4');
  assert.equal(recent1.open, '/longform');
});

test('jobs._finish guvenlik: yol kacisi, mutlak yol, ters egik cizgi, olmayan dosya ve gecersiz open reddedilir', async () => {
  setupTestWorkspace();
  const got = [];
  const j = new J.Jobs({ now: () => 1000, killed: () => false, durations: {} });
  j.deliver = rec => got.push(rec);

  // 1. Yol kacisi (path traversal)
  const t1 = j.submit({ tool: 'image_generate', args: {} }, () => '../kedi.png');
  await t1.promise;
  assert.equal(got[0].output, undefined, 'yol kacisi reddedilmeli');

  // 2. Mutlak yol
  const t2 = j.submit({ tool: 'image_generate', args: {} }, () => 'C:/Windows/win.png');
  await t2.promise;
  assert.equal(got[1].output, undefined, 'mutlak yol reddedilmeli');

  // 3. Ters egik cizgi
  const t3 = j.submit({ tool: 'image_generate', args: {} }, () => 'images\\kedi.png');
  await t3.promise;
  assert.equal(got[2].output, undefined, 'ters egik cizgi reddedilmeli');

  // 4. Olmayan dosya
  const t4 = j.submit({ tool: 'image_generate', args: {} }, () => 'images/olmayan.png');
  await t4.promise;
  assert.equal(got[3].output, undefined, 'var olmayan dosya cikti olamaz');

  // 5. Gecersiz open hedefleri (GO kaliplarina uymayanlar)
  for (const badOpen of ['https://evil.com', '/../../bad', 'javascript:alert(1)', 'gallery', '/sub/deep/path/nested']) {
    const tBad = j.submit({ tool: 'image_generate', args: {}, open: badOpen }, () => 'images/kedi.png');
    await tBad.promise;
    const lastRec = got.at(-1);
    assert.equal(lastRec.open, undefined, 'Gecersiz open reddedilmeli: ' + badOpen);
  }

  // 6. Basarisiz olan is cikti eklemez
  const tFail = j.submit({ tool: 'image_generate', args: {}, open: '/gallery' }, () => { throw new Error('render failed'); });
  await assert.rejects(tFail.promise, /render failed/);
  const failRec = got.at(-1);
  assert.equal(failRec.status, 'failed');
  assert.equal(failRec.output, undefined);
  assert.equal(failRec.open, undefined);
});

test('hud-jobs resultFor: output ve open alanlarini kart veri nesnesine tasir', () => {
  const r1 = { id: 10, tool: 'image_generate', status: 'done', sec: 12, output: 'images/kedi.png', open: '/gallery' };
  const res1 = HJ.resultFor(r1);
  assert.equal(res1.status, 'ok');
  assert.equal(res1.title, 'Job finished');
  assert.equal(res1.text, '#10 image_generate · 12s');
  assert.equal(res1.output, 'images/kedi.png');
  assert.equal(res1.open, '/gallery');

  const r2 = { id: 11, tool: 'video_studio_render', status: 'cancelled', sec: 5 };
  const res2 = HJ.resultFor(r2);
  assert.equal(res2.status, 'wait');
  assert.equal(res2.title, 'Job cancelled');
  assert.equal(res2.output, undefined);
  assert.equal(res2.open, undefined);

  const r3 = { id: 12, tool: 'live_trial', status: 'failed', sec: 45 };
  const res3 = HJ.resultFor(r3);
  assert.equal(res3.status, 'fail');
  assert.equal(res3.title, 'Job failed');
});

test('hud-jobs result: bildirim kartina role="button", tabindex="0", tiklama olayi ve stopPropagation baglanir', () => {
  const { doc } = createMockDOM();
  let openedMedia = null;
  let openedSheet = null;
  const mockWindow = {
    document: doc,
    MergenMedia: {
      openBox: (src, name, trigger) => { openedMedia = { src, name, trigger }; }
    },
    openSheet: target => { openedSheet = target; }
  };
  doc.defaultView = mockWindow;
  HJ.setRoot(mockWindow);

  // 1. m.output olan kart: role="button", tabindex="0", tiklayinca openBox cagirir
  const m1 = { status: 'ok', title: 'Job finished', text: '#1 image_generate · 5s', output: 'images/kedi.png' };
  const c1 = HJ.result.call(mockWindow, m1);
  assert.ok(c1, 'kart olusturulmali');
  assert.equal(c1.getAttribute('role'), 'button');
  assert.equal(c1.getAttribute('tabindex'), '0');
  assert.equal(c1.style.cursor, 'pointer');

  // Karta tiklama testi
  c1.onclick();
  assert.ok(openedMedia, 'MergenMedia.openBox cagrilmali');
  assert.equal(openedMedia.src, 'images/kedi.png');
  assert.equal(openedMedia.trigger, c1);

  // Enter tus testi
  openedMedia = null;
  let prevented = false;
  c1.onkeydown({ key: 'Enter', preventDefault: () => { prevented = true; } });
  assert.ok(openedMedia);
  assert.ok(prevented);

  // 2. Yalnizca m.open olan kart: tiklayinca openSheet cagirir
  const m2 = { status: 'ok', title: 'Job finished', text: '#2 longform_create · 20s', open: '/longform' };
  const c2 = HJ.result.call(mockWindow, m2);
  assert.equal(c2.getAttribute('role'), 'button');
  assert.equal(c2.getAttribute('tabindex'), '0');
  c2.onclick();
  assert.equal(openedSheet, '/longform');

  // 3. Ne output ne open olan kart: role="status", tiklanamaz
  const m3 = { status: 'ok', title: 'Job finished', text: '#3 simple · 1s' };
  const c3 = HJ.result.call(mockWindow, m3);
  assert.equal(c3.getAttribute('role'), 'status');
  assert.equal(c3.getAttribute('tabindex'), null);
  assert.equal(c3.onclick, undefined);

  // 4. Kapatma butonu (✕) tiklandiginda stopPropagation cagrilir ve sonuc acilmaz
  openedMedia = null;
  openedSheet = null;
  const closeBtn = c1.querySelector('button');
  assert.ok(closeBtn);
  assert.equal(closeBtn.textContent, '✕');

  let stopped = false;
  closeBtn.onclick({
    stopPropagation: () => { stopped = true; }
  });
  assert.ok(stopped, '✕ dugmesi e.stopPropagation cagirmalidir');
  assert.equal(openedMedia, null, '✕ dugmesi sonuclari acmamalidir');
  assert.equal(c1.parentNode, null, 'kart DOM dan kaldirilmalidir');
});

test('hud-media openBox & closeBox: video dosyasi icin video modal oynatici, Esc/✕ ile durdurma ve odak iadesi', () => {
  const { doc, listeners } = createMockDOM();
  HM.setDocument(doc);

  // Trigger dugmesi (odağın geri döneceği kart / buton)
  const triggerBtn = doc.createElement('div');
  triggerBtn.id = 'jobCard1';
  doc.body.appendChild(triggerBtn);
  triggerBtn.focus();
  assert.equal(doc.activeElement, triggerBtn);

  // 1. Video modal acilisi (.mp4)
  const videoBox = HM.openBox('videos/klip.mp4', 'klip.mp4', triggerBtn);
  assert.ok(videoBox, 'videoBox olusturulmali');
  assert.equal(videoBox.id, 'mmBox');

  const videoEl = videoBox.querySelector('video');
  assert.ok(videoEl, 'video elementi olusturulmali');
  assert.match(videoEl.src, /videos(\/|%2F)klip\.mp4/);
  assert.equal(videoEl.controls, true);
  assert.equal(videoEl.autoplay, true);
  assert.equal(videoEl.getAttribute('playsinline'), '');

  // Video tiklamasinda stopPropagation olmali (modal kapanmasin)
  let vStopped = false;
  videoEl.onclick({ stopPropagation: () => { vStopped = true; } });
  assert.ok(vStopped, 'videoya tiklandiginda stopPropagation cagrilmali');

  // Kapatma dugmesi (✕) olmali
  const closeBtn = videoBox.querySelector('button');
  assert.ok(closeBtn);
  assert.equal(closeBtn.textContent, '✕');

  // 2. closeBox: video durdurulmali, modal kaldirilmali, odak tetikleyiciye donmeli
  triggerBtn.focusCalled = false;
  HM.closeBox();
  assert.equal(videoEl.pauseCalled, true, 'video.pause() cagrilmis olmali');
  assert.equal(videoBox.parentNode, null, 'modal DOM dan cikarilmis olmali');
  assert.equal(triggerBtn.focusCalled, true, 'odak tetikleyici karta geri donmeli');

  // 3. WebM video destegi
  const webmBox = HM.openBox('videos/anim.webm', 'anim.webm', triggerBtn);
  const webmEl = webmBox.querySelector('video');
  assert.ok(webmEl, '.webm dosyasi icin de video elementi olusmali');
  HM.closeBox();

  // 4. Gorsel destegi (.png)
  const imgBox = HM.openBox('images/kedi.png', 'kedi.png', triggerBtn);
  const imgEl = imgBox.querySelector('img');
  assert.ok(imgEl, 'gorsel dosyasi icin img elementi olusmali');
  assert.match(imgEl.src, /images(\/|%2F)kedi\.png/);
  assert.equal(imgBox.querySelector('video'), null, 'gorselde video elementi olmamali');
  HM.closeBox();

  // 5. Esc tusuna basildiginda closeBox calismasi
  const escBox = HM.openBox('videos/klip.mp4', 'klip.mp4', triggerBtn);
  const vidEsc = escBox.querySelector('video');
  let escStopped = false;
  // doc listeners tetikle
  const keyListeners = listeners['keydown'] || [];
  for (const fn of keyListeners) {
    fn({ key: 'Escape', stopPropagation: () => { escStopped = true; } });
  }
  assert.equal(vidEsc.pauseCalled, true, 'Esc basildiginda video durdurulmali');
  assert.equal(escBox.parentNode, null, 'Esc basildiginda modal kapanmali');
  assert.ok(escStopped, 'Esc tusu stopPropagation cagirmali');
});
