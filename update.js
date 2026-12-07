const fs = require('fs');

const META = {
  hsr: { g: 'HSR', c: '#f72585', cur: 'нефрита', cost: 160, defRew: 500 },
  zzz: { g: 'ZZZ', c: '#ff9e00', cur: 'полихромов', cost: 160, defRew: 480 },
  wuwa: { g: 'WuWa', c: '#38bdf8', cur: 'астрита', cost: 160, defRew: 600 }
};

function extractDates(text) {
  const clean = text.replace(/<[^>]+>/g, ' ');
  const m = clean.match(/(\d{2}\.\d{2}\.\d{4}|\d{4}[./-]\d{2}[./-]\d{2})\s*(?:[-–—~]|по|to)\s*(\d{2}\.\d{2}\.\d{4}|\d{4}[./-]\d{2}[./-]\d{2})/i);
  if (!m) return null;

  const parseOne = (s) => {
    if (s.includes('.')) {
      const [d, mo, y] = s.split('.');
      return new Date(`${y}-${mo}-${d}T10:00:00Z`).getTime();
    }
    return new Date(s.replace(/\//g, '-') + 'T10:00:00Z').getTime();
  };

  const sTs = parseOne(m[1]);
  const eTs = parseOne(m[2]);
  if (isNaN(sTs) || isNaN(eTs)) return null;
  return { sTs, eTs };
}

async function fetchHoyoNews(gid, gameId) {
  const resList = [];
  const now = Date.now();
  const m = META[gid];
  try {
    const base = ['https://bbs-api-os', 'hoyolab.com', 'community', 'painter', 'wapi', 'getNewsList'].join('/').replace('os/', 'os.');
    const url = `${base}?gids=${gameId}&page_size=20&type=1`;
    const res = await fetch(url, {
      headers: {
        'x-rpc-language': 'ru-ru',
        'User-Agent': 'Mozilla/5.0'
      }
    });
    const json = await res.json();
    const posts = json?.data?.list || [];

    for (const item of posts) {
      const post = item.post || {};
      const title = (post.subject || '').trim();
      const desc = post.content || '';
      if (!/событи|ивент|испытани|версии|акци|наград/i.test(title)) continue;

      const dates = extractDates(title + ' ' + desc);
      if (!dates || dates.eTs <= now) continue;

      const pulls = +(m.defRew / m.cost).toFixed(1);
      resList.push({
        id: `hoyo_${gid}_${post.post_id}`,
        gid,
        g: m.g,
        c: m.c,
        t: title.slice(0, 65),
        s: dates.sTs > now ? new Date(dates.sTs).toISOString().slice(0, 19) : '',
        e: new Date(dates.eTs).toISOString().slice(0, 19),
        w: `~${m.defRew} ${m.cur} (~${pulls} кр.)`,
        pulls,
        rewCur: m.defRew
      });
    }
  } catch (e) {
    console.log(`Ошибка HoYoLAB (${gid}):`, e.message);
  }
  return resList;
}

async function fetchWuwaNews() {
  const resList = [];
  const now = Date.now();
  const m = META.wuwa;
  try {
    const url = ['https://hw-media-cdn-mingchao', 'kurogame.com', 'akiwebsite', 'website2.0', 'json', 'G152', 'en', 'MainMenu.json'].join('/').replace('mingchao/', 'mingchao.');
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const json = await res.json();
    const news = json?.News || json?.news || [];

    for (const item of news.slice(0, 20)) {
      const title = (item.title || item.Title || '').trim();
      const desc = item.content || item.summary || '';
      if (!/event|challenge|commemorative|version|reward/i.test(title)) continue;

      const dates = extractDates(title + ' ' + desc);
      if (!dates || dates.eTs <= now) continue;

      const pulls = +(m.defRew / m.cost).toFixed(1);
      resList.push({
        id: `kuro_wuwa_${item.id || Date.now()}`,
        gid: 'wuwa',
        g: m.g,
        c: m.c,
        t: title.slice(0, 65),
        s: dates.sTs > now ? new Date(dates.sTs).toISOString().slice(0, 19) : '',
        e: new Date(dates.eTs).toISOString().slice(0, 19),
        w: `~${m.defRew} ${m.cur} (~${pulls} кр.)`,
        pulls,
        rewCur: m.defRew
      });
    }
  } catch (e) {
    console.log('Ошибка Kuro News (WuWa):', e.message);
  }
  return resList;
}

async function run() {
  let manual = [];
  try {
    manual = JSON.parse(fs.readFileSync('manual_events.json', 'utf8'));
  } catch (e) {}

  const now = Date.now();
  const activeManual = manual.filter(ev => !ev.e || new Date(ev.e).getTime() > now);

  const [hsr, zzz, wuwa] = await Promise.all([
    fetchHoyoNews('hsr', 6),
    fetchHoyoNews('zzz', 8),
    fetchWuwaNews()
  ]);

  const combined = [...activeManual, ...hsr, ...zzz, ...wuwa];
  fs.writeFileSync('events.json', JSON.stringify(combined, null, 2), 'utf8');
  console.log(`Готово! Всего: ${combined.length} (ручных: ${activeManual.length}, HSR: ${hsr.length}, ZZZ: ${zzz.length}, WuWa: ${wuwa.length})`);
}

run();
