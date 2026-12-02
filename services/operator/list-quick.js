// Mergen OS - Liste hizli yolu (list-quick/1). Canli deneme 2026-11-09: ucretsiz model "Yapilacaklarimi goster" sorusunda
// todo_list aracini CAGIRMADAN sohbet gecmisinden uydurma liste yazdi (hatirlatici ve notu yapilacak diye gosterdi).
// intent() yalniz KESIN listeleme cumlesini (yapilacaklar / hatirlaticilar / notlar; tr + en) modelsiz tanir; quick() gercek
// kaydi daily-tools'tan okur. Belirsiz cumle ("en onemli yapilacagim ne") eslesmez ve modele gider. Salt-okunur; yazma yok.
'use strict';

const fold = s => String(s || '').toLocaleLowerCase('tr').replace(/[.!?…\s]+$/g, '').replace(/\s+/g, ' ').trim();

const TR_VERB = '(?:göster|listele|neler|ne|say|oku|nedir|nelerdir)?';
const PATTERNS = [
  { kind: 'todos', en: false, re: new RegExp('^(?:bana )?(?:yapılacaklar(?:ım(?:ı)?)?|yapılacak listem(?:i)?|yapılacaklar listem(?:i)?)(?: listesi(?:ni)?)? ?' + TR_VERB + '$') },
  { kind: 'reminders', en: false, re: new RegExp('^(?:bana )?(?:hatırlatıcılar(?:ım(?:ı)?)?|hatırlatmalar(?:ım(?:ı)?)?) ?' + TR_VERB + '$') },
  { kind: 'notes', en: false, re: new RegExp('^(?:bana )?(?:notlar(?:ım(?:ı)?)?) ?' + TR_VERB + '$') },
  { kind: 'todos', en: true, re: /^(?:show|list|what are)(?: me)? my (?:to-?dos?|todo list|tasks)$/ },
  { kind: 'reminders', en: true, re: /^(?:show|list|what are)(?: me)? my reminders$/ },
  { kind: 'notes', en: true, re: /^(?:show|list)(?: me)? my notes$/ }
];

function intent(text) {
  const t = fold(text); if (!t || t.length > 90 || t.includes('\n')) return null;
  for (const p of PATTERNS) if (p.re.test(t)) return { kind: p.kind, en: p.en };
  if (DIGEST_TODAY_TR.test(t)) return { kind: 'today_digest', en: false };
  if (DIGEST_TODAY_EN.test(t)) return { kind: 'today_digest', en: true };
  if (DAY_TR.test(t)) return { kind: 'yesterday', en: false };
  if (DAY_EN.test(t)) return { kind: 'yesterday', en: true };
  if (TOP_TR.test(t)) return { kind: 'today_top', en: false };
  if (TOP_EN.test(t)) return { kind: 'today_top', en: true };
  return null;
}
// 2026-11-09 canli deneme motoru: "Dunku islerimin ozeti" yanlis araca, "bugun en onemli 3 sey" aracsiz uydurmaya gidiyordu.
const DIGEST_TODAY_TR = /^(?:bana\s+)?(?:g[uü]n[uü]m[uü]\s+[oö]zetle|bug[uü]n[uü]\s+[oö]zetle|g[uü]n\s+sonu\s+[oö]zeti|bug[uü]n[uü]n\s+[oö]zeti|ak[sş]am\s+[oö]zeti|g[uü]n[uü]n\s+[oö]zeti)\??$/iu;
const DIGEST_TODAY_EN = /^(?:summarize\s+(?:my\s+)?today|today'?s\s+summary|evening\s+digest)\??$/iu;
const DAY_TR = /^(?:bana )?(?:dün(?:kü)?|dünün)(?![\p{L}]).{0,40}(?:özet|ne yaptın|neler yaptın|neler oldu)/u;
const DAY_EN = /^(?:summari[sz]e yesterday|what did you do yesterday|yesterday'?s summary)/;
const TOP_TR = /(?:^|\s)bugün(?![\p{L}]).{0,40}(?:en önemli|yapmam gereken|ne yapmalıyım|neler yapmalıyım|önceliklerim)|(?:en önemli|önceliklerim).{0,30}(?:^|\s)bugün(?![\p{L}])/u;
const TOP_EN = /\b(?:most important|top \d|priorities)\b.{0,30}\btoday\b|\btoday\b.{0,30}\b(?:most important|priorities|should i do)\b/;

function quick(it, D = require('./daily-tools')) {
  const en = !!it.en;
  if (it.kind === 'todos') {
    const l = (D.todoList() || {}).open || [];
    if (!l.length) return en ? 'Your to-do list is empty.' : 'Yapılacaklar listeniz boş.';
    return (en ? 'Your to-dos:' : 'Yapılacaklarınız:') + '\n' + l.map(x => `- ${x.text} (#${x.id})`).join('\n');
  }
  if (it.kind === 'reminders') {
    const l = D.reminderList() || [];
    if (!l.length) return en ? 'You have no upcoming reminders.' : 'Bekleyen hatırlatıcınız yok.';
    const when = at => { try { return new Date(at).toLocaleString(en ? 'en-GB' : 'tr-TR', { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return String(at); } };
    return (en ? 'Your reminders:' : 'Hatırlatıcılarınız:') + '\n' + l.map(x => `- ${when(x.at)}: ${x.text} (#${x.id})`).join('\n');
  }
  if (it.kind === 'notes') {
    const l = D.noteList({ limit: 20 }) || [];
    const arr = Array.isArray(l) ? l : (l.notes || []);
    if (!arr.length) return en ? 'You have no notes.' : 'Notunuz yok.';
    return (en ? 'Your latest notes:' : 'Son notlarınız:') + '\n' + arr.map(x => `- ${String(x.text).slice(0, 160)} (#${x.id})`).join('\n');
  }
  if (it.kind === 'today_digest') {
    const R = require('./review'); const t = R.TOOLS.find(x => x.name === 'evening_digest'); const o = (t && t.run({ day: 'today' })) || {};
    const lines = Array.isArray(o.summary) ? o.summary : [];
    return (en ? 'Today (' : 'Bugün (') + (o.date || '') + '):\n' + (lines.length ? lines.map(x => '- ' + x).join('\n') : (en ? '- No recorded work.' : '- Kayıtlı iş yok.'));
  }
  if (it.kind === 'yesterday') {
    const R = require('./review'); const t = R.TOOLS.find(x => x.name === 'evening_digest'); const o = t.run({ day: 'yesterday' }) || {};
    const lines = Array.isArray(o.summary) ? o.summary : [];
    return (en ? 'Yesterday (' : 'Dün (') + (o.date || '') + '):\n' + (lines.length ? lines.map(x => '- ' + x).join('\n') : (en ? '- No recorded work.' : '- Kayıtlı iş yok.'));
  }
  if (it.kind === 'today_top') {
    const today = new Date().toDateString();
    const rem = (D.reminderList() || []).filter(r => { try { return new Date(r.at).toDateString() === today; } catch (e) { return false; } });
    const todos = ((D.todoList() || {}).open || []);
    let pending = 0; try { pending = Number(require('../core/db').db.prepare("SELECT count(*) n FROM approvals WHERE status='pending'").get().n) || 0; } catch (e) {}
    const when = at => { try { return new Date(at).toLocaleTimeString(en ? 'en-GB' : 'tr-TR', { hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };
    const items = [...rem.map(r => `${when(r.at)} — ${r.text}`), ...todos.map(x => x.text)];
    if (pending) items.push(en ? `${pending} approval(s) waiting for you` : `Onayınızı bekleyen ${pending} iş`);
    if (!items.length) return en ? 'Nothing is recorded for today: no reminders, open to-dos or pending approvals.' : 'Bugün için kayıtlı bir şey yok: hatırlatıcı, açık yapılacak ya da bekleyen onay yok.';
    return (en ? 'From your records, today:' : 'Kayıtlarınıza göre bugün öne çıkanlar:') + '\n' + items.slice(0, 3).map((x, i) => `${i + 1}. ${x}`).join('\n') + (items.length > 3 ? (en ? `\n(+${items.length - 3} more)` : `\n(+${items.length - 3} madde daha)`) : '');
  }
  throw new Error('LIST_KIND');
}

const TOOL_OF = { todos: 'todo_list', reminders: 'reminder_list', notes: 'note_list', yesterday: 'evening_digest', today_top: 'day_start', today_digest: 'evening_digest' };

module.exports = { VERSION: 'list-quick/1', intent, quick, TOOL_OF };
