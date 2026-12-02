// Mergen OS - Voice Foundation (Faz 1A / dilim 1): SAHTE ses adaptoru (yalniz test/gelistirme). Gercek sentez YOK.
// Ag, dosya, alt surec ve ses cihazi kullanmaz; yalnizca cagrilari kaydeder ve zamanlayiciyla "hazirlik/oynatma" taklidi yapar.
// Iptal sinyaline (AbortSignal) uyar. Uretim saglayicisi degildir; olcumleri gercek saglayici gecikmesini temsil etmez.
'use strict';

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) return reject(Object.assign(new Error('aborted'), { aborted: true }));
    const t = setTimeout(() => { if (signal) signal.removeEventListener('abort', onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(t); reject(Object.assign(new Error('aborted'), { aborted: true })); };
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

function createFakeAdapter({ prepareMs = 0, playMs = 0, failPrepareAt = -1, failPlay = false } = {}) {
  const calls = [];
  return {
    name: 'fake_test', fake: true, calls,
    async prepare(chunk, { signal, request } = {}) {
      calls.push({ op: 'prepare', index: chunk.index, length: chunk.length, requestId: request && request.requestId });
      await wait(prepareMs, signal);
      if (chunk.index === failPrepareAt) throw new Error('fake prepare failure');
      return { fake: true, index: chunk.index, bytes: 0 };
    },
    async play(handles, { signal, request } = {}) {
      calls.push({ op: 'play', count: handles.length, requestId: request && request.requestId });
      await wait(playMs, signal);
      if (failPlay) throw new Error('fake playback failure');
      return { played: handles.length, fake: true };
    },
  };
}

module.exports = { createFakeAdapter, wait };
