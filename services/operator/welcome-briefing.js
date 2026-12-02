// Mergen OS - Açılış Sözlü Karşılama Brifingi (welcome-briefing/1).
// Bilgisayar ve Mergen açılışında: hava durumu, e-posta, takvim, planlanan işler ve bekleyen onayları sesli olarak sunar.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const { db } = require('../core/db');
const safety = require('../core/safety');

let _spokenThisBoot = false;

async function gatherData(services) {
  const data = {
    city: null,   // koda sehir yazilmaz: Ayarlar > Yasadigin sehir (profile.city) ya da kurulum sihirbazi
    weather: null,
    emails: null,
    calendar: null,
    schedules: [],
    pendingApprovals: 0
  };

  // 1. Şehir tespiti
  try {
    const row = db.prepare("SELECT v FROM ops_state WHERE k='homeCity'").get();
    if (row && row.v) data.city = JSON.parse(row.v);
  } catch (e) {}

  // 2. Hava durumu (Open-Meteo)
  try {
    const { tools } = require('../core/tools');
    const weatherTool = tools.find(t => t.name === 'weather');
    if (weatherTool && data.city) {
      const w = await weatherTool.run({ place: data.city });
      if (w && w.now) {
        data.weather = {
          temp: Math.round(w.now.temperatureC),
          feels: Math.round(w.now.feelsLikeC),
          sky: w.now.sky || 'açık',
          rain: w.days && w.days[0] ? w.days[0].rainChance : 0
        };
      }
    }
  } catch (e) {}

  // 3. Bekleyen Onaylar
  try {
    const p = db.prepare("SELECT COUNT(*) n FROM approvals WHERE status='pending'").get();
    data.pendingApprovals = p ? p.n : 0;
  } catch (e) {}

  // 4. Günün Planlanan Görevleri (schedules)
  try {
    const sch = db.prepare("SELECT name, daily_at FROM schedules WHERE enabled=1 AND daily_at IS NOT NULL AND daily_at != '' ORDER BY daily_at ASC").all() || [];
    data.schedules = sch.map(s => s.name);
  } catch (e) {}

  // 5. Takvim: onumuzdeki 24 saatin etkinlikleri ve cakismalar (bagli Google Takvim + CRM + yerel). Takvim bagli degilse "bos" denmez.
  try {
    const r = await require('./inbox-calendar-automator').checkCalendarConflicts({ daysAhead: 1 }, { services });
    if (r && r.ok) data.calendar = { connected: r.sources.length > 0, conflicts: r.conflictsFound, events: r.eventsCount };
  } catch (e) {}

  // 6. E-posta: bagli Gmail aracindan okunmamis sayisi (yalniz okur; okuyamazsa iddia yok)
  try {
    const { byName } = require('../core/tools'); const TN = require('../core/tool-names');
    const t = byName[TN.composioTool('GMAIL_FETCH_EMAILS')] || byName[TN.workspaceName('search_gmail_messages')];
    if (t) {
      const props = (t.parameters && t.parameters.properties) || {};
      const out = await t.run({ [('query' in props) ? 'query' : 'q']: 'is:unread in:inbox', [('max_results' in props) ? 'max_results' : 'page_size']: 25 }, { services });
      let o = out; if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { o = null; } }
      const list = o && (Array.isArray(o) ? o : (o.data && o.data.messages) || o.messages || null);
      data.emails = { connected: true, unread: Array.isArray(list) ? list.length : null };
    }
  } catch (e) {}

  // 7. Kisisel takip listeleri (life-trackers): yalniz kullanicinin girdigi/e-postadan gelen kayitlar
  try {
    const L = require('./life-trackers');
    const sub = L.status('subscriptions', { daysAhead: 3 }), mt = L.status('maintenance', { daysAhead: 3 }), ms = L.status('milestones', { daysAhead: 3 }), pk = L.status('packages');
    data.life = { renewals: sub.upcoming.map(x => x.name), trials: sub.trialsEnding.map(x => `${x.name} (${x.daysLeft} gün)`), increases: sub.priceIncreases.map(x => x.name),
      overdue: mt.overdue.map(x => x.name), dueSoon: mt.upcoming.map(x => x.name), milestones: ms.upcoming.map(x => `${x.person} ${x.event}${x.daysLeft === 0 ? ' bugün' : ` ${x.daysLeft} gün sonra`}`), arriving: pk.arrivingToday };
  } catch (e) {}

  return data;
}

function composeBriefing(data) {
  const parts = [];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Günaydın' : (hour < 18 ? 'İyi günler' : 'İyi akşamlar');
  parts.push(`${greeting} Efendim.`);
  parts.push('Mergen OS komuta merkezi devrede.');

  // Hava durumu
  if (!data.city) parts.push('Yaşadığınız şehri söylerseniz hava durumunu da özetlerim; "şehrim İzmir" demeniz yeterli.');
  if (data.weather) {
    let wText = `${data.city}'de hava ${data.weather.temp} derece ve ${data.weather.sky}.`;
    if (data.weather.rain && data.weather.rain > 30) {
      wText += ` Gün içinde yağış ihtimali yüzde ${data.weather.rain}.`;
    }
    parts.push(wText);
  }

  // Takvim (yalniz okunan veriye dayanir)
  if (data.calendar) {
    if (data.calendar.events > 0) parts.push(`Önümüzdeki 24 saatte ${data.calendar.events} planlı etkinliğiniz var.`);
    else if (data.calendar.connected) parts.push('Önümüzdeki 24 saatte takviminizde etkinlik görünmüyor.');
    if (data.calendar.conflicts > 0) parts.push(`Dikkat: ${data.calendar.conflicts} etkinlik aynı saate denk geliyor.`);
  }

  // E-posta
  if (data.emails && data.emails.connected && data.emails.unread != null) {
    parts.push(data.emails.unread > 0 ? `Gelen kutunuzda ${data.emails.unread >= 25 ? "25'ten fazla" : data.emails.unread} okunmamış e-posta var.` : 'Okunmamış e-postanız yok.');
  }

  // Planlanan İşler
  if (data.schedules && data.schedules.length) {
    const trMap = {
      'Morning briefing': 'sabah brifingi',
      'Daily Markets video': 'piyasa video üretimi',
      'Daily AI video': 'yapay zeka video üretimi',
      'Opportunity scan': 'fırsat taraması',
      'End-of-day learning': 'gün sonu öğrenme turu',
      'Weekly self-improvement': 'haftalık sistem geliştirme',
      'Weekly performance report': 'haftalık performans raporu',
      'Comment sweep': 'sosyal yorum taraması'
    };
    const friendly = data.schedules.slice(0, 3).map(s => trMap[s] || s);
    const topSch = friendly.slice(0, 2).join(' ve ');
    parts.push(`Günün akışında ${topSch} gibi otomatik görevler planlandı.`);
  }

  // Takip listeleri
  const L = data.life;
  if (L) {
    if (L.trials.length) parts.push(`Deneme süresi bitiyor: ${L.trials.join(', ')}.`);
    if (L.renewals.length) parts.push(`Üç gün içinde yenilenecek abonelik: ${L.renewals.join(', ')}.`);
    if (L.increases.length) parts.push(`Fiyatı artan abonelik: ${L.increases.join(', ')}.`);
    if (L.overdue.length) parts.push(`Geciken bakım: ${L.overdue.join(', ')}.`);
    if (L.milestones.length) parts.push(`Yaklaşan özel gün: ${L.milestones.join(', ')}.`);
    if (L.arriving.length) parts.push(`Bugün gelmesi beklenen kargo: ${L.arriving.join(', ')}.`);
  }

  // Bekleyen Onay
  if (data.pendingApprovals > 0) {
    parts.push(`İncelemenizi bekleyen ${data.pendingApprovals} sistem onayı mevcut.`);
  }

  return parts.join(' ');
}

async function playWavOnWindows(wavBuffer) {
  const tmpPath = path.join(os.tmpdir(), `mergen_brief_${Date.now()}.wav`);
  try {
    fs.writeFileSync(tmpPath, wavBuffer);
    const psCmd = `(New-Object System.Media.SoundPlayer '${tmpPath.replace(/'/g, "''")}').PlaySync()`;
    const child = spawn('powershell.exe', ['-NoProfile', '-WindowStyle', 'Hidden', '-Command', psCmd], {
      windowsHide: true,
      stdio: 'ignore'
    });
    child.on('exit', () => {
      try { fs.unlinkSync(tmpPath); } catch (e) {}
    });
  } catch (e) {
    try { fs.unlinkSync(tmpPath); } catch (x) {}
  }
}

async function deliver({ services = {}, eventBus, log = console.log } = {}) {
  if (safety.TEST_MODE) return { ok: false, reason: 'TEST_MODE' };
  if (safety.blocked && safety.blocked('ses')) return { ok: false, reason: 'VOICE_BLOCKED' };
  if (_spokenThisBoot) return { ok: true, reason: 'ALREADY_SPOKEN' };
  _spokenThisBoot = true;

  try {
    log('[BRIEFING] Açılış karşılama brifingi verileri toplanıyor...');
    const data = await gatherData(services);
    const speechText = composeBriefing(data);
    log(`[BRIEFING] Brifing metni: ${speechText}`);

    // HUD ve Sistem Olayları Yayınla
    if (eventBus) {
      eventBus.emit('system:briefing', { text: speechText });
    }

    // TTS Ses Sentezi
    const VoiceTr = require('../voice-tr');
    const vt = new VoiceTr();
    const res = await vt.speak(speechText, 'tr');

    if (res && res.wav) {
      if (eventBus) {
        eventBus.emit('voice:speaking', { text: speechText, duration: res.seconds || 8 });
      }
      log(`[BRIEFING] Ses üretildi (${res.seconds || 0} sn), Windows hoparlöründen seslendiriliyor...`);
      await playWavOnWindows(res.wav);
    }

    // Veritabanına kaydet
    try {
      db.prepare("INSERT INTO briefings (day, payload) VALUES (?, ?)").run(
        new Date().toISOString().slice(0, 10),
        JSON.stringify({ kind: 'welcome_speech', text: speechText, ts: new Date().toISOString() })
      );
    } catch (e) {}

    return { ok: true, text: speechText };
  } catch (err) {
    log(`[BRIEFING] Karşılama brifingi hatası: ${err.message}`);
    return { ok: false, error: err.message };
  }
}

module.exports = { deliver, gatherData, composeBriefing };
