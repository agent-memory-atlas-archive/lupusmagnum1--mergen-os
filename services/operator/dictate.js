// Mergen OS - Dikte ve Aktif Belgeye Yazma Servisi (dictate/1)
// Konusulan veya verilen metni dolgu seslerinden, takilmalardan ve "yok/pardon" duzeltmelerinden arindirarak
// kullanicinin o anda odakta olan aktif penceresine (Not Defteri, Word, tarayici kutusu vb.) dogrudan yazar.
'use strict';

const path = require('path');
const { spawn } = require('child_process');
const stt = require('../voice/stt-corrections');

const PYTHON = process.env.MERGEN_PYTHON || 'python';
const DESK_CTL = path.resolve(__dirname, '..', '..', 'sidecars', 'desk_ctl.py');

function clean(text) {
  if (!text) return '';
  return stt.apply(String(text));
}

async function typeToActive(rawText, { cleanInput = true } = {}) {
  const text = cleanInput ? clean(rawText) : String(rawText || '');
  if (!text.trim()) {
    return { ok: false, reason: 'EMPTY_TEXT', text: '' };
  }

  const b64 = Buffer.from(text, 'utf-8').toString('base64');
  return new Promise((resolve) => {
    const child = spawn(PYTHON, [DESK_CTL, 'type_active', b64], {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'ignore']
    });

    let buf = '';
    child.stdout.on('data', d => { buf += d; });
    child.on('close', code => {
      try {
        const out = JSON.parse(buf.trim() || '{}');
        resolve({
          ok: !!out.ok && code === 0,
          text,
          charsWritten: out.length || text.length,
          code
        });
      } catch (e) {
        resolve({ ok: false, error: e.message, text });
      }
    });

    child.on('error', err => {
      resolve({ ok: false, error: err.message, text });
    });
  });
}

const TOOL = {
  name: 'dictate_type_active',
  risk: 'internal',
  description: 'Kullanicinin konusmasini veya verilen metni dolgu seslerinden ve konusma hatalarindan arindirarak su an odakta olan aktif pencereye (Word, Not Defteri, tarayici kutusu vb.) dogrudan yazar.',
  parameters: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'Aktif pencereye yazilacak metin veya dikte ciktisi.' }
    },
    required: ['text']
  },
  run: async (args) => {
    return await typeToActive(args && args.text);
  }
};

module.exports = {
  clean,
  typeToActive,
  TOOL
};
