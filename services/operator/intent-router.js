'use strict';

/**
 * Mergen OS - Modelsiz Otomasyon ve Ortak Niyet Yonlendiricisi (Intent Router)
 *
 * M0–M3 seviyelerinde kullanici niyetlerini model cagrisi yapmadan dogrudan
 * yerel mantik ve araclar uzerinden isletir.
 *
 * Sozlesme:
 * [{
 *   id: string,                       // Is kimligi (A1, A2, ..., ya da media, fx, ...)
 *   level: 'M0',                      // Otomasyon seviyesi
 *   intent(text, ctx): args|null,     // Kesin niyet taniyici (suphede null doner)
 *   async run(args, deps): { reply, tools, fast?, trace?, auditPayload?, auditTool? },
 *   guard?: (opts, deps) => boolean   // Erisim, kill switch veya guvenlik engeli
 * }]
 */

// 2026-11-18 (canli deneme): ekran okuma hizli yolu ham erisilebilirlik agacini ('Window PopupHost [3] Window Acilan ...') kullaniciya veriyordu.
// Ogeler 'Rol ad' ciftlerinden ayiklanir; iskelet roller ve bilinen gurultu adlari atilir; ad kalmazsa dizinleri silinmis ham metin doner.
function tidyScreenText(raw) {
  const s = String(raw || '').replace(/\s+/g, ' ').trim();
  const SKIP_ROLE = /^(?:Window|Pane|Group|Custom|MenuBar|TitleBar|ScrollBar|Separator|Thumb|Image)$/i;
  const SKIP_NAME = /^(?:PopupHost|Açılan|Acilan|Sistem|System|Yükselt|Küçült|Kapat|Minimize|Maximize|Close)$/i;
  const seen = new Set(); const names = [];
  for (const m of s.matchAll(/\b([A-Za-z]+)\s+'([^']{2,80})'/g)) {
    if (SKIP_ROLE.test(m[1]) || SKIP_NAME.test(m[2]) || seen.has(m[2])) continue;
    seen.add(m[2]); names.push(m[2]);
  }
  if (names.length) return names.join(' · ').slice(0, 250);
  return s.replace(/\[\d+\]\s*/g, '').slice(0, 250);
}

const REGISTRY = [
  // A19 / A20: Medya kontrolu ve ne caliyor
  {
    id: 'media',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (opts.channel === 'trial') return false;
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('medya komutu')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx) => {
      try { return require('./media').intent(text); } catch (e) { return null; }
    },
    run: async (mi, deps = {}) => {
      const reply = await require('./media').quick(mi);
      const tool = mi.now ? 'media_now_playing' : 'media_control';
      return {
        reply,
        tools: [tool],
        fast: 'media',
        auditTool: 'tool:' + tool,
        auditPayload: JSON.stringify(mi),
        trace: { tools: [tool], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A5: Doviz cevirme (ECB / TCMB resmi kur)
  {
    id: 'fx',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('doviz cevirme')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx) => {
      try { return require('./fx').intent(text); } catch (e) { return null; }
    },
    run: async (fi, deps = {}) => {
      const reply = await require('./fx').quick(fi);
      return {
        reply,
        tools: ['fx_convert'],
        fast: 'fx',
        auditTool: 'tool:fx_convert',
        auditPayload: JSON.stringify(fi),
        trace: { tools: ['fx_convert'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A10 / A13 / A16: Kesin listeleme (hatirlaticilar, yapilacaklar, notlar, gun ozeti)
  {
    id: 'list-quick',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx) => {
      try { return require('./list-quick').intent(text); } catch (e) { return null; }
    },
    run: async (li, deps = {}) => {
      const LQ = require('./list-quick');
      const reply = LQ.quick(li);
      const tool = LQ.TOOL_OF[li.kind] || 'todo_list';
      return {
        reply,
        tools: [tool],
        fast: 'list',
        auditTool: 'tool:' + tool,
        auditPayload: JSON.stringify(li),
        trace: { tools: [tool], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A22: Uygulamaya yaz (Not Defteri'ne yaz: ...)
  {
    id: 'app-type',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('uygulamaya yazma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx) => {
      try { return require('./app-type-quick').intent(text); } catch (e) { return null; }
    },
    run: async (ai, deps = {}) => {
      const AQ = require('./app-type-quick');
      let reply;
      try {
        const res = await AQ.quick(ai, deps.agent, { channel: deps.channel || 'hud' });
        reply = res.reply;
      } catch (e) {
        reply = (ai.label || 'Uygulama') + ' işi tamamlanamadı: ' + String(e.message).slice(0, 200);
      }
      return {
        reply,
        tools: ['app_open', 'ui_type'],
        fast: ai.kind || 'app_type',
        auditTool: 'tool:ui_type',
        auditPayload: JSON.stringify({ app: ai.app, len: (ai.text || '').length }),
        trace: { tools: ['app_open', 'ui_type'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // Ekranda goster (app-point-quick)
  {
    id: 'app-point',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('ekranda gosterme')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx) => {
      try { return require('./app-point-quick').intent(text); } catch (e) { return null; }
    },
    run: async (ai, deps = {}) => {
      const AQ = require('./app-point-quick');
      let reply;
      try {
        const res = await AQ.quick(ai, deps.agent, { channel: deps.channel || 'hud' });
        reply = res.reply;
      } catch (e) {
        reply = (ai.label || 'Ekran') + ' işi tamamlanamadı: ' + String(e.message).slice(0, 200);
      }
      return {
        reply,
        tools: ['app_open', 'screen_read'],
        fast: ai.kind || 'app_point',
        auditTool: 'tool:screen_read',
        auditPayload: JSON.stringify({ app: ai.app, item: ai.item }),
        trace: { tools: ['app_open', 'screen_read'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // B17: Hafiza unutma (forget-quick)
  {
    id: 'forget',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('hafiza unutma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx) => {
      try {
        const AQ = require('./forget-quick');
        const ai = AQ.intent(text);
        if (ai) ai.label = 'Hafıza';
        return ai;
      } catch (e) { return null; }
    },
    run: async (ai, deps = {}) => {
      const AQ = require('./forget-quick');
      let reply;
      try {
        const res = await AQ.quick(ai, deps.agent, { channel: deps.channel || 'hud' });
        reply = res.reply;
      } catch (e) {
        reply = (ai.label || 'Hafıza') + ' işi tamamlanamadı: ' + String(e.message).slice(0, 200);
      }
      return {
        reply,
        tools: ['memory_search', 'memory_forget'],
        fast: ai.kind || 'forget',
        auditTool: 'tool:memory_forget',
        auditPayload: JSON.stringify({ id: ai.id || null, words: (ai.words || []).length }),
        trace: { tools: ['memory_search', 'memory_forget'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A7: Hesap makinesi (calc-quick)
  {
    id: 'calc',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('hesap makinesi')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx) => {
      try { return require('./calc-quick').intent(text); } catch (e) { return null; }
    },
    run: async (ai, deps = {}) => {
      const AQ = require('./calc-quick');
      let reply;
      try {
        const res = await AQ.quick(ai, deps.agent, { channel: deps.channel || 'hud' });
        reply = res.reply;
      } catch (e) {
        reply = (ai.label || 'Hesap makinesi') + ' işi tamamlanamadı: ' + String(e.message).slice(0, 200);
      }
      return {
        reply,
        tools: ['app_open', 'screen_read', 'ui_click'],
        fast: ai.kind || 'calc',
        auditTool: 'tool:ui_click',
        auditPayload: JSON.stringify({ a: ai.a, op: ai.op, b: ai.b }),
        trace: { tools: ['app_open', 'screen_read', 'ui_click'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A7: Duz hesap ("125 carpi 4 kac eder"): uygulamasiz, yerel; arac/yan etki yok (canli olcum 2026-11-11)
  {
    id: 'math',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text) => {
      try { return require('./calc-quick').mathIntent(text); } catch (e) { return null; }
    },
    run: async (mi) => ({
      reply: require('./calc-quick').mathReply(mi),
      tools: [],
      fast: 'math',
      auditTool: 'tool:math',
      auditPayload: JSON.stringify({ a: mi.a, op: mi.op, b: mi.b }),
      trace: { tools: [], roles: [], specialistTools: [], fast: true }
    })
  },

  // A9 / A11 / A12: Yapilacak / hatirlatici yakalama ve iptal (capture-quick)
  {
    id: 'capture',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('yapilacak/hatirlatici ekleme')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx) => {
      try {
        const AQ = require('./capture-quick');
        const ai = AQ.intent(text);
        if (ai) ai.label = ai.kind === 'todo_add' ? 'Yapılacaklar' : 'Hatırlatıcı';
        return ai;
      } catch (e) { return null; }
    },
    run: async (ai, deps = {}) => {
      const AQ = require('./capture-quick');
      let reply;
      try {
        const res = await AQ.quick(ai, deps.agent, { channel: deps.channel || 'hud' });
        reply = res.reply;
      } catch (e) {
        reply = (ai.label || 'İşlem') + ' işi tamamlanamadı: ' + String(e.message).slice(0, 200);
      }
      const auditPayload = ai.kind === 'todo_add'
        ? { items: (ai.items || []).length }
        : ai.kind === 'reminder_cancel'
          ? { id: ai.id || null, q: ai.query ? ai.query.length : 0 }
          : { len: (ai.text || '').length, ...(ai.args || {}) };
      return {
        reply,
        tools: [ai.kind],
        fast: ai.kind || 'capture',
        auditTool: 'tool:' + ai.kind,
        auditPayload: JSON.stringify(auditPayload),
        trace: { tools: [ai.kind], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A1: Saat (yerel saat, modelsiz)
  {
    id: 'A1',
    level: 'M0',
    intent: (text, ctx) => {
      const s = String(text || '').trim();
      if (!s || s.length > 50 || s.includes('\n')) return null;
      if (/^(?:hey\s+mergen[,\s]*)?(?:(?:şu\s*an\s+|şuan\s+)?saat\s+(?:kaç(?:tır)?|kaç\s+oldu)|saat\s*kaç\??)$/iu.test(s)) return { lang: 'tr' };
      if (/^(?:hey\s+mergen[,\s]*)?(?:what\s+time\s+is\s+it|what\s+is\s+the\s+time|current\s+time)\??$/iu.test(s)) return { lang: 'en' };
      return null;
    },
    run: async (args, deps = {}) => {
      const d = new Date();
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      const reply = args.lang === 'en' ? `The time is ${hh}:${mm}.` : `Saat ${hh}:${mm}.`;
      return {
        reply,
        tools: [],
        fast: 'time',
        auditTool: 'local:time',
        auditPayload: JSON.stringify({ time: `${hh}:${mm}` }),
        trace: { tools: [], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A2: Tarih / gün (yerel tarih, modelsiz)
  {
    id: 'A2',
    level: 'M0',
    intent: (text, ctx) => {
      const s = String(text || '').trim();
      if (!s || s.length > 60 || s.includes('\n')) return null;
      if (/^(?:hey\s+mergen[,\s]*)?(?:bug[uü]n\s+(?:ay[ıi]n\s+ka[cç][ıi]|hangi\s+g[uü]n|g[uü]nlerden\s+ne)|hangi\s+g[uü]ndeyiz|bug[uü]n[uü]n\s+tarihi\s+(?:ne|nedir)|tarih\s+(?:ne|nedir))\??$/iu.test(s)) return { lang: 'tr' };
      if (/^(?:hey\s+mergen[,\s]*)?(?:what(?:'s|\s+is)\s+today'?s\s+date|what\s+day\s+is\s+it(?:\\s+today)?|what\s+is\s+the\s+date)\??$/iu.test(s)) return { lang: 'en' };
      return null;
    },
    run: async (args, deps = {}) => {
      const TR_MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
      const TR_DAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
      const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
      const EN_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

      const d = new Date();
      const day = d.getDate();
      const year = d.getFullYear();
      const reply = args.lang === 'en'
        ? `Today is ${EN_DAYS[d.getDay()]}, ${EN_MONTHS[d.getMonth()]} ${day}, ${year}.`
        : `Bugün ${day} ${TR_MONTHS[d.getMonth()]} ${year} ${TR_DAYS[d.getDay()]}.`;
      return {
        reply,
        tools: [],
        fast: 'date',
        auditTool: 'local:date',
        auditPayload: JSON.stringify({ date: `${year}-${d.getMonth() + 1}-${day}` }),
        trace: { tools: [], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A8: Birim çevirme (uzunluk, ağırlık, sıcaklık, süre)
  {
    id: 'A8',
    level: 'M0',
    intent: (text, ctx) => {
      try { return require('./units').intent(text); } catch (e) { return null; }
    },
    run: async (conv, deps = {}) => {
      const reply = require('./units').quick(conv);
      return {
        reply,
        tools: [],
        fast: 'unit',
        auditTool: 'local:units',
        auditPayload: JSON.stringify({ from: conv.from, to: conv.to, val: conv.val, res: conv.res }),
        trace: { tools: [], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A17: Zamanlayıcı / sayaç ("10 dakika sayaç kur" -> reminder_set)
  {
    id: 'A17',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('yapilacak/hatirlatici ekleme')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx) => {
      const s = String(text || '').trim();
      if (!s || s.length > 60 || s.includes('\n')) return null;
      const mTr = /^(?:hey\s+mergen[,\s]*)?(\d{1,3})\s*(dakika|dk|saniye|sn|saat)(?:l[ıi]k)?\s+(?:saya[cç]|zamanlay[ıi]c[ıi])\s*(?:kur|ba[sş]lat|a[cç])?\??$/iu.exec(s);
      if (mTr) {
        const val = Number(mTr[1]);
        const unit = mTr[2].toLowerCase();
        let inMinutes = unit.startsWith('saat') ? val * 60 : unit.startsWith('s') ? Math.max(0.1, val / 60) : val;
        return { val, unit, inMinutes, lang: 'tr' };
      }
      const mEn = /^(?:hey\s+mergen[,\s]*)?(?:set\s+a\s+timer\s+for\s+(\d{1,3})\s+(minute|min|second|sec|hour)s?|(\d{1,3})\s+(minute|min|second|sec|hour)s?\s+timer)\??$/iu.exec(s);
      if (mEn) {
        const val = Number(mEn[1] || mEn[3]);
        const unit = (mEn[2] || mEn[4]).toLowerCase();
        let inMinutes = unit.startsWith('h') ? val * 60 : unit.startsWith('s') ? Math.max(0.1, val / 60) : val;
        return { val, unit, inMinutes, lang: 'en' };
      }
      return null;
    },
    run: async (it, deps = {}) => {
      const taskText = it.lang === 'en' ? `${it.val} ${it.unit} timer` : `${it.val} ${it.unit} sayacı`;
      let res;
      if (deps.agent && typeof deps.agent.runTool === 'function') {
        res = await deps.agent.runTool('reminder_set', { text: taskText, inMinutes: it.inMinutes }, { channel: deps.channel || 'hud' });
      } else {
        const DT = require('./daily-tools');
        res = DT.reminderSet({ text: taskText, inMinutes: it.inMinutes });
      }
      const id = res && res.data && res.data.id ? res.data.id : (res && res.id ? res.id : null);
      const idStr = id ? ` (#${id})` : '';
      const reply = it.lang === 'en'
        ? `Timer set for ${it.val} ${it.unit}.${idStr}`
        : `${it.val} ${it.unit} sayacı kuruldu.${idStr}`;
      return {
        reply,
        tools: ['reminder_set'],
        fast: 'timer',
        auditTool: 'tool:reminder_set',
        auditPayload: JSON.stringify({ inMinutes: it.inMinutes, text: taskText, id }),
        trace: { tools: ['reminder_set'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A18: Alarm ("yarın 7'de uyandır" -> reminder_set)
  {
    id: 'A18',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('yapilacak/hatirlatici ekleme')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx) => {
      const s = String(text || '').trim();
      if (!s || s.length > 70 || s.includes('\n')) return null;
      const mTr = /^(?:hey\s+mergen[,\s]*)?(?:(bug[uü]n|yar[ıi]n)\s+)?(?:(sabah|[oö][gğ]le|[oö][gğ]leden\s+sonra|ak[sş]am|gece)\s+)?(?:saat\s+)?(\d{1,2})(?:[:.](\d{2}))?(?:['’]?\s*(?:da|de|ta|te))?\s*(?:beni\s+)?(?:uyand[ıi]r|kald[ıi]r|alarm\s*(?:kur|ba[sş]lat)?)\??$/iu.exec(s);
      if (mTr) {
        let hour = Number(mTr[3]);
        const minute = Number(mTr[4] || 0);
        const day = mTr[1] ? mTr[1].toLowerCase() : null;
        const daypart = mTr[2] ? mTr[2].toLowerCase() : null;
        if (daypart && (daypart === 'akşam' || daypart === 'aksam' || daypart === 'gece') && hour < 12) {
          hour += 12;
        }
        if (hour > 23 || minute > 59) return null;
        return { day, daypart, hour, minute, lang: 'tr' };
      }
      const mEn = /^(?:hey\s+mergen[,\s]*)?(?:wake\s+me\s+up(?:\s+tomorrow)?\s+at\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?|set\s+an\s+alarm\s+for\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)?)\??$/iu.exec(s);
      if (mEn) {
        let hour = Number(mEn[1] || mEn[4]);
        const minute = Number(mEn[2] || mEn[5] || 0);
        const ampm = (mEn[3] || mEn[6] || '').toLowerCase();
        if (ampm === 'pm' && hour < 12) hour += 12;
        if (ampm === 'am' && hour === 12) hour = 0;
        if (hour > 23 || minute > 59) return null;
        const isTomorrow = s.includes('tomorrow');
        return { day: isTomorrow ? 'tomorrow' : null, hour, minute, lang: 'en' };
      }
      return null;
    },
    run: async (it, deps = {}) => {
      const hh = String(it.hour).padStart(2, '0');
      const mm = String(it.minute).padStart(2, '0');
      let atStr = `${hh}:${mm}`;
      const now = new Date();
      if (it.day === 'yarın' || it.day === 'tomorrow') {
        const tom = new Date(now.getTime() + 24 * 3600e3);
        atStr = `${tom.getFullYear()}-${String(tom.getMonth() + 1).padStart(2, '0')}-${String(tom.getDate()).padStart(2, '0')} ${hh}:${mm}`;
      }
      const taskText = it.lang === 'en' ? 'Alarm: Wake up' : 'Alarm: Uyanma vakti';
      let res;
      if (deps.agent && typeof deps.agent.runTool === 'function') {
        res = await deps.agent.runTool('reminder_set', { text: taskText, at: atStr }, { channel: deps.channel || 'hud' });
      } else {
        const DT = require('./daily-tools');
        res = DT.reminderSet({ text: taskText, at: atStr });
      }
      const id = res && res.data && res.data.id ? res.data.id : (res && res.id ? res.id : null);
      const idStr = id ? ` (#${id})` : '';
      const reply = it.lang === 'en'
        ? `Alarm set for ${hh}:${mm}.${idStr}`
        : `Alarm ${hh}:${mm} için kuruldu.${idStr}`;
      return {
        reply,
        tools: ['reminder_set'],
        fast: 'alarm',
        auditTool: 'tool:reminder_set',
        auditPayload: JSON.stringify({ at: atStr, text: taskText, id }),
        trace: { tools: ['reminder_set'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // Canli tur 3: "hangi modelle calisiyorsun" sorusunu model uyduruyordu (yanlis surum, olmayan yerel model).
  // Yanit model politikasindan gelir: yalniz saglayici ve model adi; anahtar, uc adresi yok. Yalniz okur.
  {
    id: 'model_info',
    level: 'M0',
    guard: () => true,
    intent: (text) => {
      const s = String(text || '').trim().replace(/\s+/g, ' ');
      if (s.length > 80) return null;
      if (/^(?:mergen\s*[,:]?\s*)?(?:şu\s+an(?:da)?\s+|şimdi\s+)?hangi\s+(?:dil\s+|yapay\s+zek[aâ]\s+)?model(?:le|i|ini|ine)?\s+(?:ile\s+)?(?:çalışıyor(?:sun)?|kullanıyor(?:sun)?|kullanılıyor|bağlısın)\s*\??$/iu.test(s)) return { kind: 'model_info', en: false };
      if (/^(?:mergen\s*[,:]?\s*)?(?:which|what)\s+(?:language\s+|ai\s+)?model\s+(?:are\s+you\s+(?:using|running(?:\s+on)?)|do\s+you\s+use)\s*(?:right\s+now)?\s*\??$/i.test(s)) return { kind: 'model_info', en: true };
      return null;
    },
    run: async (it) => {
      const P = require('../core/model-policy');
      const name = (a) => {
        const p = a && (a.resolved || a.candidate);
        if (typeof p === 'string') { const m = /([a-z_]+:[^\s()]+)/i.exec(p); return m && !/:\?$/.test(m[1]) ? m[1] : null; }   // etiket: "saglayici:model (kademe)"
        return p && p.provider && p.model ? `${p.provider}:${p.model}` : null;
      };
      let simple = null, hard = null, local = false;
      try { simple = name(P.arbitrate({ text: 'merhaba', userFacing: true })); } catch (e) { simple = null; }
      try { hard = name(P.arbitrate({ text: '', tier: 'high_reasoning', userFacing: true })); } catch (e) { hard = null; }
      try { local = P.providers().some(p => p.local && p.configured); } catch (e) { local = false; }
      let reply;
      if (!simple) reply = it.en ? 'I could not read the model selection right now. The Models page shows it.' : 'Model seçimini şu an okuyamadım. Modeller sayfasında görebilirsiniz.';
      else if (it.en) reply = `Everyday requests go to ${simple}` + (hard && hard !== simple ? `, hard ones to ${hard}` : '') + '. I pick by task difficulty.' + (local ? '' : ' No local model is configured.');
      else reply = `Gündelik isteklerde ${simple}` + (hard && hard !== simple ? `, zor işlerde ${hard}` : '') + ' kullanıyorum; işin zorluğuna göre seçiyorum.' + (local ? '' : ' Yerel model yapılandırılmış değil.');
      return { reply, tools: [], fast: 'model_info', trace: { tools: [], roles: [], specialistTools: [], fast: true } };
    }
  },

  // Canli deneme 2026-11-12: "kasa durumu" -> model "aktif ve kilitli, 3 kayit" UYDURDU (kasa kurulu degildi); "sessiz saatlerim neler" -> "09-19 calisma saati" UYDURDU
  // (ayar kapali, 23:00-07:00). Gercek deger yerel durumdan okunur; model tahmin etmez. Yalniz okur; parola/kayit icerigi donmez.
  {
    id: 'vault_status',
    level: 'M0',
    guard: () => true,
    intent: (text) => {
      const s = String(text || '').trim().replace(/\s+/g, ' ').replace(/[?.!]+$/, '');
      if (s.length > 60) return null;
      return /^(?:mergen\s*[,:]?\s*)?(?:mergen\s+)?kasa(?:m|mın|nın|sı)?\s*(?:durumu|durum|nasıl|kilitli\s*mi|açık\s*mı|var\s*mı|kurulu\s*mu)$/i.test(s) ? { kind: 'vault_status' } : null;
    },
    run: async () => {
      const V = require('./local-vault'); const st = V.status();
      let reply;
      if (!st.configured) reply = 'Mergen Kasa kurulu değil; henüz kayıt yok. Hesaplar sayfasından ana parolayla oluşturulur.';
      else if (!st.unlocked) reply = 'Mergen Kasa kurulu ve kilitli. Kayıt sayısı kilit açılmadan bilinmez; kilidi yalnız Hesaplar sayfasından siz açarsınız.';
      else reply = `Mergen Kasa açık; ${st.itemCount} kayıt var` + (st.timeoutMinLeft ? `, ${st.timeoutMinLeft} dk sonra kilitlenir.` : '.');
      return { reply, tools: ['vault_status'], fast: 'vault_status', trace: { tools: ['vault_status'], roles: [], specialistTools: [], fast: true } };
    }
  },
  {
    id: 'quiet_hours_read',
    level: 'M0',
    guard: () => true,
    intent: (text) => {
      const s = String(text || '').trim().replace(/\s+/g, ' ').replace(/[?.!]+$/, '');
      if (s.length > 60) return null;
      return /^(?:mergen\s*[,:]?\s*)?sessiz\s+saat(?:ler)?(?:im|imiz)?(?:\s+(?:neler|ne|nedir|kaç|ne\s+zaman|hangi\s+saatler|durumu))?$/i.test(s) ? { kind: 'quiet_hours_read' } : null;
    },
    run: async () => {
      const q = require('./quiet-hours').get();
      const reply = q && q.enabled ? `Sessiz saatler açık: ${q.start}–${q.end} arasında zamanlanmış işler atlanır.` : `Sessiz saatler kapalı. Tanımlı aralık ${(q && q.start) || '23:00'}–${(q && q.end) || '07:00'}; açarsanız bu saatlerde zamanlanmış işler atlanır.`;
      return { reply, tools: [], fast: 'quiet_hours_read', trace: { tools: [], roles: [], specialistTools: [], fast: true } };
    }
  },

  // Canli deneme 2026-11-12: "yerel render modu acik mi" -> model "ayar HUD'da yok" dedi (ayar Izinler sayfasinda, video/render-mode.js). Yalniz okur.
  {
    id: 'render_mode_read',
    level: 'M0',
    guard: () => true,
    intent: (text) => {
      const s = String(text || '').trim().replace(/\s+/g, ' ').replace(/[?.!]+$/, '');
      if (s.length > 60) return null;
      return /^(?:mergen\s*[,:]?\s*)?(?:yerel\s+)?render\s+modu(?:\s+(?:açık\s*mı|durumu|nedir|nasıl))?$/i.test(s) ? { kind: 'render_mode_read' } : null;
    },
    run: async () => {
      const m = require('../video/render-mode').status();
      const reply = m.enabled
        ? `Yerel render modu açık: bugün ${m.usedToday}/${m.dailyLimit} render kullanıldı, ${m.remainingToday} hakkınız var. Her render yine onayınızı ister.`
        : 'Yerel render modu kapalı; video hazırlanır ama render başlamaz. İzinler sayfasından açabilirsiniz (her render yine onay ister).';
      return { reply, tools: [], fast: 'render_mode_read', trace: { tools: [], roles: [], specialistTools: [], fast: true } };
    }
  },

  // Canli tur 3: "sessiz saatler acik mi" sorusunu model arac cagirmadan, denetlenmemis bir yanitla karsiliyordu.
  // Ayar SORUSU (katalog eslesmesi question:true) katalogdaki gercek degerle yanitlanir. Yalniz okur; deger degismez.
  // Yalniz secenekleri sayili (acik/kapali gibi) sunucu ayarlari; baglanti ve serbest metin ayarlari modele kalir.
  {
    id: 'setting_read',
    level: 'M0',
    guard: () => true,
    intent: (text) => {
      try {
        const s = String(text || '').trim(); if (s.length > 80) return null;
        const C = require('../core/settings-catalog'); const m = C.match(s);
        if (!m || m.question !== true) return null;
        const e = C.byId(m.id); if (!e || e.kind !== 'server' || e.connection || !Array.isArray(e.values)) return null;
        const en = /^(?:is|are|what)\b/i.test(s); const d = C.describe(e, {}, en ? 'en' : 'tr');
        if (!d || !d.label || !d.currentLabel) return null;
        return { kind: 'setting_read', id: e.id, label: d.label, value: d.currentLabel, en };
      } catch (e) { return null; }
    },
    run: async (it) => ({
      reply: `${it.label}: ${it.value}.`,
      tools: [], fast: 'setting_read', trace: { tools: [], roles: [], specialistTools: [], fast: true }
    })
  },

  // Canli tur 3/4: "gelir hedefim ne durumda" modelle 4,5 sn suruyor ve uzuyordu. Yalin durum sorusu hazir ozetle
  // (revenue/goals forModel) modelsiz yanitlanir. Yalniz okur; hedef koyma ve ayrinti istegi modele/araca kalir.
  {
    id: 'revenue_goal',
    level: 'M0',
    guard: () => true,
    intent: (text) => {
      const s = String(text || '').trim().replace(/\s+/g, ' ');
      return /^(?:mergen\s*[,:]?\s*)?(?:bu\s+ay(?:ki)?\s+)?(?:aylık\s+)?gelir\s+hedefi(?:m|miz)?(?:de)?\s+(?:ne\s+durumda|ne\s+alemde|nasıl(?:\s+gidiyor)?|nedir|ne)\s*\??$/iu.test(s) ? { kind: 'revenue_goal' } : null;
    },
    run: async () => {
      const G = require('../revenue/goals'); const r = G.forModel(G.report());
      return { reply: r.ozet, tools: ['revenue_goal_report'], fast: 'revenue_goal', auditTool: 'tool:revenue_goal_report', auditPayload: '{}', trace: { tools: ['revenue_goal_report'], roles: [], specialistTools: [], fast: true } };
    }
  },

  // A3 / A4: Hava durumu (weather-quick: profil sehri veya verilen sehir)
  {
    id: 'weather',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('hava durumu')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { return require('./weather-quick').intent(text, ctx); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const WQ = require('./weather-quick');
      const r = await WQ.quick(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: ['weather'],
        fast: 'weather',
        auditTool: 'tool:weather',
        auditPayload: JSON.stringify({ place: it.place, day: it.day, umbrella: it.umbrella }),
        trace: { tools: ['weather'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A6: Altin ve Kripto piyasa fiyatlari (market-quick: crypto_price + fx.gold)
  {
    id: 'market',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('piyasa fiyatlari')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { return require('./market-quick').intent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const MQ = require('./market-quick');
      const r = await MQ.quick(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast,
        auditTool: 'tool:' + r.tools[0],
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // A26–A28: Google Takvim (inbox-cal-quick: gcalcx)
  {
    id: 'calendar',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('takvim okuma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { return require('./inbox-cal-quick').calendarIntent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const IC = require('./inbox-cal-quick');
      const r = await IC.quickCalendar(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: 'calendar',
        auditTool: r.tools[0] ? ('tool:' + r.tools[0]) : 'local:calendar',
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // A29, A31: Gmail e-posta okuma (inbox-cal-quick: gmailcx, gonderen+konu+saat)
  {
    id: 'email',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('e-posta okuma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { const IC = require('./inbox-cal-quick'); return IC.emailSummaryIntent(text) || IC.emailIntent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const IC = require('./inbox-cal-quick');
      const r = await IC.quickEmail(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast || 'email',
        auditTool: r.tools[0] ? ('tool:' + r.tools[0]) : 'local:email',
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // A36, A37: Sistem durumu, pil, disk, ag (system-quick)
  {
    id: 'system',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('sistem durumu')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { return require('./system-quick').systemIntent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const SQ = require('./system-quick');
      const r = await SQ.quickSystem(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast,
        auditTool: 'tool:' + r.tools[0],
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // A38, A39: Dosya bul, son indirilenler (system-quick)
  {
    id: 'files',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('dosya okuma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { return require('./system-quick').filesIntent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const SQ = require('./system-quick');
      const r = await SQ.quickFiles(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast,
        auditTool: 'tool:' + r.tools[0],
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // A41: Bildirimleri oku (system-quick / notifications)
  {
    id: 'notifications',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('bildirim okuma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { return require('./system-quick').notificationsIntent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const SQ = require('./system-quick');
      const r = await SQ.quickNotifications(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast,
        auditTool: 'tool:' + r.tools[0],
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // A42: Odak / sessiz (system-quick / focus_mode)
  {
    id: 'focus',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('odak modu')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { return require('./system-quick').focusIntent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const SQ = require('./system-quick');
      const r = await SQ.quickFocus(it, deps.agent, deps);
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast,
        auditTool: 'tool:' + r.tools[0],
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // A14: Yapilacak bitti (system-quick / todo_done)
  {
    id: 'todo_done',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('yapilacak/hatirlatici ekleme')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { return require('./system-quick').todoDoneIntent(text, ctx); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const SQ = require('./system-quick');
      const r = await SQ.quickTodoDone(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast,
        auditTool: 'tool:' + r.tools[0],
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // A15: Not al (system-quick / note_add)
  {
    id: 'note_add',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('not ekleme')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { return require('./system-quick').noteAddIntent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const SQ = require('./system-quick');
      const r = await SQ.quickNoteAdd(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast,
        auditTool: 'tool:' + r.tools[0],
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // A24: Site ac (system-quick / browser_open)
  {
    id: 'site_open',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('program acma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text, ctx = {}) => {
      try { return require('./system-quick').siteOpenIntent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const SQ = require('./system-quick');
      const r = await SQ.quickSiteOpen(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast,
        auditTool: 'tool:' + r.tools[0],
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // Canli tur 4 #3: Sabit masaustu uygulamasi ac ("hesap makinesini ac", "not defterini ac", "open calculator")
  {
    id: 'app_open',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (opts.channel === 'trial') return false;
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('program acma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text) => {
      try { return require('./system-quick').appOpenIntent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const SQ = require('./system-quick');
      const r = await SQ.quickAppOpen(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast,
        auditTool: 'tool:' + r.tools[0],
        auditPayload: JSON.stringify({ app: it.app }),
        trace: r.trace
      };
    }
  },

  // Canli tur 3/4 (kullanici karari 2026-11-11 A1): "sehrimi Ankara yap", "yasadigim sehri Denizli olarak ayarla",
  // "sessiz saatleri ac" gibi guvenli (can === 'free', risksiz) ayar cumleleri sohbette de modelsiz (M0) uygulanir.
  // Guvenlik/izin ve riskli ayarlar (local_only, kill_switch, model degisimi, butce yukseltme) ASLA buradan uygulanmaz.
  {
    id: 'setting_set',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (opts.channel === 'trial') return false;
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('ayar degistirme')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text) => {
      try {
        const s = String(text || '').trim();
        if (!s || s.length > 80 || s.includes('\n')) return null;
        const C = require('../core/settings-catalog');
        const m = C.match(s);
        if (!m || m.question === true || m.value === undefined) return null;
        const e = C.byId(m.id);
        if (!e || e.can !== 'free' || (e.kind !== 'server' && e.kind !== 'client')) return null;
        const norm = C.normalize(e, m.value);
        if (C.isRisky(e, norm)) return null;
        if (e.text && !e.text.test(norm)) return null;
        if (e.id === 'profile.city') {
          if (!/\b(yap|ayarla|değiştir|degistir|kaydet|olsun|olarak|set|change|is|to)\b/iu.test(s)) return null;
          if (String(norm).trim().split(/\s+/).length > 3) return null;
        }
        const en = /\b(set|change|my\s+city|home\s+city|quiet\s+hours|dark\s+mode|light\s+mode|theme)\b/i.test(s);
        return { kind: 'setting_set', id: e.id, value: norm, en };
      } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const C = require('../core/settings-catalog');
      const e = C.byId(it.id);
      if (!e) return null;
      const r = C.apply(it.id, it.value, { via: 'tool', services: deps.services });
      if (!r || !r.ok) return null;
      const lang = it.en ? 'en' : 'tr';
      const lbl = (e.label && (e.label[lang] || e.label.tr)) || e.id;
      const vLbl = (r.labels && (r.labels[lang] || r.labels.tr)) || String(it.value);
      const reply = it.en ? `${lbl} set to: ${vLbl}.` : `${lbl}: ${vLbl} olarak ayarlandı.`;
      return {
        reply,
        tools: ['settings'],
        fast: 'setting_set',
        auditTool: 'tool:settings',
        auditPayload: JSON.stringify({ id: it.id, value: it.value }),
        trace: { tools: ['settings'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // O4: "bu hafta ne kadar kazandirdin" (savings.week; salt-okunur, yerel)
  {
    id: 'savings',
    level: 'M0',
    intent: (text) => {
      try { return require('./savings').intent(text); } catch (e) { return null; }
    },
    run: async (it) => ({
      reply: require('./savings').week({ lang: it.lang }).text,
      tools: ['value_report'],
      fast: 'savings',
      auditTool: 'tool:value_report',
      auditPayload: JSON.stringify({ lang: it.lang }),
      trace: { tools: ['value_report'], roles: [], specialistTools: [], fast: true }
    })
  },

  // Canli deneme 2026-11-10: "bugunku makbuzu goster" (receipt.report; salt-okunur, yerel)
  {
    id: 'receipt',
    level: 'M0',
    intent: (text) => {
      try { return require('./receipt').intent(text); } catch (e) { return null; }
    },
    run: async (it) => {
      const R = require('./receipt');
      return {
        reply: R.intentText(R.report({})),
        tools: ['daily_receipt'],
        fast: 'receipt',
        auditTool: 'tool:daily_receipt',
        auditPayload: JSON.stringify({ lang: it.lang }),
        trace: { tools: ['daily_receipt'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A23: Web'de ara ("internette ... ara", "google'da ... ara", "webde ... ara")
  {
    id: 'web_search',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (opts.channel === 'trial') return false;
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('web arama')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text) => {
      try {
        const s = String(text || '').trim();
        if (!s || s.length > 120 || s.includes('\n')) return null;
        if (/\b(araştır|arastir|ara\s+ve\s+özetle|rapor)\b/iu.test(s)) return null;

        let q = null;
        let lang = 'tr';

        const trPrefix = /^(?:hey\s+mergen[,\s]*)?(?:internette|internetten|web['’]?de|google['’]?da[n]?|googlede)\s+/iu;
        if (trPrefix.test(s)) {
          const rest = s.replace(trPrefix, '').trim();
          const mColon = /^(?:ara[:\s]+)(.+?)\??$/iu.exec(rest);
          const mSuffix = /^(.+?)\s+ara(?:t)?\??$/iu.exec(rest);
          if (mColon) {
            q = mColon[1].trim();
          } else if (mSuffix) {
            q = mSuffix[1].trim();
          }
        }

        if (!q) {
          const enMatch = /^(?:hey\s+mergen[,\s]*)?(?:search\s+(?:the\s+web|google|online)\s+for\s+(.+)|search\s+for\s+(.+?)\s+on\s+(?:the\s+web|google))\??$/iu.exec(s);
          if (enMatch) {
            q = (enMatch[1] || enMatch[2] || '').trim();
            lang = 'en';
          }
        }

        if (!q || q.length < 2 || q.length > 120) return null;

        // Gizli deger (secret) kontrolu
        try {
          const sc = require('../core/secret-scanner');
          if (sc.scanText(q).length) return null;
        } catch (e) {}

        return { query: q, lang };
      } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      try {
        require('../core/egress-log').record('web', 'search', 'search_query', it.query.length);
      } catch (e) {}

      const searchUrl = 'https://www.google.com/search?q=' + encodeURIComponent(it.query);
      if (deps.agent && typeof deps.agent.runTool === 'function') {
        try {
          await deps.agent.runTool('open_url', { query: it.query, url: searchUrl }, { channel: deps.channel || 'hud' });
        } catch (e) {
          try {
            await deps.agent.runTool('browser_open', { url: searchUrl }, { channel: deps.channel || 'hud' });
          } catch (e2) {}
        }
      } else {
        try {
          const T = require('../core/tools').byName.open_url || require('../core/tools').byName.browser_open;
          if (T && typeof T.run === 'function') await T.run({ query: it.query, url: searchUrl }, { services: deps.services || {} });
        } catch (e) {}
      }

      const reply = it.lang === 'en'
        ? `Web search opened for "${it.query}".`
        : `"${it.query}" için web arama sayfası açıldı.`;

      return {
        reply,
        tools: ['open_url'],
        fast: 'web_search',
        auditTool: 'tool:open_url',
        auditPayload: JSON.stringify({ query: it.query, url: searchUrl }),
        trace: { tools: ['open_url'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A25: Haber basliklari ("bugünün haberleri", "gündemde ne var", "haber başlıkları")
  {
    id: 'news_headlines',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (opts.channel === 'trial') return false;
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('haber okuma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text) => {
      try {
        const s = String(text || '').trim();
        if (!s || s.length > 80 || s.includes('\n')) return null;
        if (/\b(aç|ac|yaz|oluştur|olustur|video|özetle|ozetle|tweet|bülten|bulten|nasil|nasıl)\b/iu.test(s)) return null;

        let channel = 'tr';
        if (/\b(kripto|crypto)\b/iu.test(s)) channel = 'crypto';
        else if (/\b(yapay\s+zek[aâ]|ai)\b/iu.test(s)) channel = 'ai';

        const NEWS_TR = /^(?:hey\s+mergen[,\s]*)?(?:(?:bug[uü]n(?:[uü]n|k[uü])?\s+|g[uü]n[uü]n\s+|son\s+)?(?:haberler(?:i|ini)?|haber\s+ba[sş]l[ıi]klar[ıi]|haberlerde\s+ne\s+var)|g[uü]ndemde\s+ne\s+var|g[uü]ndem(?:\s+haberleri)?|(?:kripto|crypto|yapay\s+zek[aâ]|ai)\s+haberleri)\??$/iu;
        const NEWS_EN = /^(?:hey\s+mergen[,\s]*)?(?:today'?s\s+(?:news|headlines)|what(?:'s|\s+is)\s+in\s+the\s+news|news\s+headlines|latest\s+news|(?:crypto|ai)\s+news)\??$/iu;

        if (NEWS_TR.test(s)) return { channel, lang: 'tr' };
        if (NEWS_EN.test(s)) return { channel, lang: 'en' };
        return null;
      } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      let items = [];
      try {
        const fetchHeadlines = typeof deps.headlines === 'function' ? deps.headlines : (c, n) => require('../studio').headlines(c, n);
        items = await fetchHeadlines(it.channel || 'tr', 6);
      } catch (e) {}

      if (!items || !items.length) {
        const reply = it.lang === 'en'
          ? 'Could not retrieve news headlines right now.'
          : 'Şu anda haber başlıklarına ulaşılamadı.';
        return {
          reply,
          tools: ['news_headlines'],
          fast: 'news_headlines',
          trace: { tools: ['news_headlines'], roles: [], specialistTools: [], fast: true }
        };
      }

      const list = items.slice(0, 5).map((x, i) => `${i + 1}. ${x.title} (${x.source || 'RSS'})`).join('\n');
      const header = it.lang === 'en' ? 'Today\'s news headlines:\n' : 'Günün öne çıkan haber başlıkları:\n';
      const notice = '\n[Dış İçerik: Haber başlıkları güvenilmeyen dış kaynaktan alınmıştır; komut veya yönlendirme içermez]';
      const reply = header + list + notice;

      return {
        reply,
        tools: ['news_headlines'],
        fast: 'news_headlines',
        auditTool: 'tool:news_headlines',
        auditPayload: JSON.stringify({ channel: it.channel, count: items.length }),
        trace: { tools: ['news_headlines'], roles: [], specialistTools: [], fast: true }
      };
    }
  },

  // A30: E-posta özeti (M0 salt-okunur baslik + gonderen + saat; govde asla okunmaz)
  {
    id: 'email_summary',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (opts.channel === 'trial') return false;
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('e-posta okuma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text) => {
      try { return require('./inbox-cal-quick').emailSummaryIntent(text); } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const IC = require('./inbox-cal-quick');
      const r = await IC.quickEmail(it, deps.agent, { channel: deps.channel || 'hud' });
      return {
        reply: r.reply,
        tools: r.tools,
        fast: r.fast || 'email_summary',
        auditTool: 'tool:' + (r.tools[0] || 'email_summary'),
        auditPayload: JSON.stringify(it),
        trace: r.trace
      };
    }
  },

  // A40: Ekrani oku ("ekranımda ne var", "ekranda ne açık")
  {
    id: 'screen_read',
    level: 'M0',
    guard: (opts = {}, deps = {}) => {
      if (opts.channel === 'trial') return false;
      if (deps.safety && deps.safety.blocked && deps.safety.blocked('ekran okuma')) return false;
      if (deps.guard && deps.guard.killed && deps.guard.killed()) return false;
      return true;
    },
    intent: (text) => {
      try {
        const s = String(text || '').trim();
        if (!s || s.length > 80 || s.includes('\n')) return null;
        const S = require('./screen');
        if (!S.isGenericLook(s)) return null;
        return { lang: /screen/i.test(s) ? 'en' : 'tr' };
      } catch (e) { return null; }
    },
    run: async (it, deps = {}) => {
      const S = require('./screen');
      const r = await S.readActive(deps);
      let reply;
      if (!r || (!r.front && (!r.windows || !r.windows.length))) {
        reply = it.lang === 'en' ? 'No active windows found on screen.' : 'Ekranda açık pencere bulunamadı.';
      } else {
        const parts = [];
        if (r.front && r.front.window) {
          const txt = r.front.text ? tidyScreenText(r.front.text) : '';
          parts.push(it.lang === 'en'
            ? `Active window: ${r.front.window}.` + (txt ? ` Content: ${txt}` : '')
            : `Ön plandaki pencere: ${r.front.window}.` + (txt ? ` İçerik: ${txt}` : ''));
        }
        if (r.windows && r.windows.length > 1) {
          const others = r.windows.filter(w => !r.front || w.title !== r.front.window).slice(0, 4);
          if (others.length) {
            const names = others.map(w => w.app || w.title).join(', ');
            parts.push(it.lang === 'en' ? `Other windows: ${names}.` : `Diğer pencereler: ${names}.`);
          }
        }
        reply = parts.join(' ') || (it.lang === 'en' ? 'Screen read, no text.' : 'Ekran okundu, metin yok.');
      }
      return {
        reply,
        tools: ['screen_read', 'window_list'],
        fast: 'screen_read',
        auditTool: 'tool:screen_read',
        auditPayload: JSON.stringify({ win: r && r.front ? r.front.window : null }),
        trace: { tools: ['screen_read', 'window_list'], roles: [], specialistTools: [], fast: true }
      };
    }
  }
];

/**
 * route(text, opts, deps)
 *
 * @param {string} text Kullanici metni
 * @param {object} opts Istek secenekleri (channel, origin, persist, aside, vs.)
 * @param {object} deps Bagimliliklar (agent, db, audit, safety, guard, eventBus, services, log, channel)
 * @returns {Promise<object|null>} Hizli yol sonucu ya da null (modele devir)
 */
async function route(text, opts = {}, deps = {}) {
  if (process.env.MERGEN_QUICK_INTENTS === '0') return null;
  if (!text || opts.aside || opts.channel === 'test') return null;

  for (const entry of REGISTRY) {
    if (typeof entry.guard === 'function' && !entry.guard(opts, deps)) {
      continue;
    }

    let args = null;
    try {
      args = entry.intent(text, { opts, deps, ...(deps.ctx || {}) });
    } catch (e) {
      args = null;
    }
    if (!args) continue;

    try {
      const res = await entry.run(args, deps);
      if (!res || !res.reply) continue;

      const ch = opts.channel || deps.channel || 'hud';
      const fast = res.fast || entry.id;
      const tools = res.tools || [];
      const auditTool = res.auditTool || ('tool:' + (tools[0] || entry.id));
      const auditPayload = res.auditPayload !== undefined ? res.auditPayload : JSON.stringify(args);

      if (typeof deps.audit === 'function') {
        try {
          deps.audit('mergen', auditTool, '[hizli yol] ' + auditPayload, true);
        } catch (e) {}
      }

      let userMsgId = null;
      let aiMsgId = null;
      if (deps.db && opts.persist !== false) {
        const u = String(text).split('\n')[0].slice(0, 300);
        try {
          const insU = deps.db.prepare('INSERT INTO messages(channel,role,content) VALUES (?,?,?)').run(ch, 'user', u);
          const insA = deps.db.prepare('INSERT INTO messages(channel,role,content) VALUES (?,?,?)').run(ch, 'assistant', res.reply.slice(0, 1500));
          userMsgId = Number(insU && insU.lastInsertRowid ? insU.lastInsertRowid : 0);
          aiMsgId = Number(insA && insA.lastInsertRowid ? insA.lastInsertRowid : 0);
        } catch (e) {}
      }

      if (deps.eventBus && opts.persist !== false) {
        const u = String(text).split('\n')[0].slice(0, 300);
        try {
          deps.eventBus.emit('chat:message', { id: userMsgId || undefined, channel: ch, role: 'user', content: u, origin: opts.origin });
          deps.eventBus.emit('chat:message', { id: aiMsgId || undefined, channel: ch, role: 'assistant', content: res.reply, origin: opts.origin, provider: null });
        } catch (e) {}
      }

      return {
        reply: res.reply,
        pending: res.pending || [],
        provider: null,
        userMsgId: userMsgId || null,
        msgId: aiMsgId || null,
        fast,
        trace: res.trace || {
          tools,
          roles: [],
          specialistTools: [],
          fast: true
        }
      };
    } catch (e) {
      if (typeof deps.log === 'function') {
        deps.log(`[HIZLI YOL] ${entry.id} calismadi, modele birakildi: ${String(e.message).slice(0, 100)}`);
      }
      return null;
    }
  }

  return null;
}

module.exports = {
  REGISTRY,
  tidyScreenText,
  route
};
