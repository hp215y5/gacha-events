const fs = require('fs');

const META = {
  hsr: { g: 'HSR', c: '#f72585', cur: 'нефрита', cost: 160, defRew: 500 },
  zzz: { g: 'ZZZ', c: '#ff9e00', cur: 'полихромов', cost: 160, defRew: 480 },
  wuwa: { g: 'WuWa', c: '#38bdf8', cur: 'астрита', cost: 160, defRew: 600 }
};

function getFallbackEnd(days = 21) {
  return new Date(Date.now() + days * 864e5).toISOString().slice(0, 19);
}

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
  const seen = new Set();
  const now = Date.now();
  const m = META[gid];
  try {
    const base = ['https://bbs-api-os', 'hoyolab.com', 'community', 'post', 'wapi', 'getNewsList'].join('/').replace('os/', 'os.');
    const url = `${base}?gids=${gameId}&page_size=25&type=1`;
    const res = await fetch(url, {
      headers: { 'x-rpc-language': 'ru-ru', 'User-Agent': 'Mozilla/5.0' }
    });
    if (!res.ok) return resList;
    const json = await res.json();
    const posts = json?.data?.list || [];

    for (const item of posts) {
      const post = item.post || {};
      const title = (post.subject || '').trim();
      const desc = post.content || '';
            if (!/о событи|временные каналы|прыжок события|ивент|испытани|планарн/i.test(title)) continue;
      if (/итоги|победител|фан-арт|конкурс|ошибки|фонд риду|магазин|предварительн|объявление о версии/i.test(title)) continue;
      if (seen.has(title)) continue;

      const dates = extractDates(title + ' ' + desc);
      if (dates && dates.eTs <= now) continue;

      const createdTs = (post.created_at || 0) * 1000;
      if (!dates && createdTs && (now - createdTs > 25 * 864e5)) continue;

      seen.add(title);
      const pulls = +(m.defRew / m.cost).toFixed(1);
      resList.push({
        id: `hoyo_${gid}_${post.post_id}`,
        gid,
        g: m.g,
        c: m.c,
        t: title.slice(0, 65),
        s: (dates && dates.sTs > now) ? new Date(dates.sTs).toISOString().slice(0, 19) : '',
        e: dates ? new Date(dates.eTs).toISOString().slice(0, 19) : getFallbackEnd(18),
        w: `~${m.defRew} ${m.cur}`,
        pulls,
        rewCur: m.defRew
      });
    }
  } catch (e) {}
  return resList;
}

async function fetchWuwaNews() {
  const resList = [];
  const seen = new Set();
  const now = Date.now();
  const m = META.wuwa;
  const files = ['Article.json', 'News.json', 'MainMenu.json'];

  for (const file of files) {
    try {
      const url = ['https://hw-media-cdn-mingchao', 'kurogame.com', 'akiwebsite', 'website2.0', 'json', 'G152', 'en', file].join('/').replace('mingchao/', 'mingchao.');
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!res.ok) continue;

      const json = await res.json();
      const news = Array.isArray(json) ? json : (json?.Article || json?.News || json?.list || json?.data || Object.values(json).flat());
      if (!Array.isArray(news) || !news.length) continue;

      for (const item of news.slice(0, 30)) {
        if (!item || typeof item !== 'object') continue;
        const title = (item.title || item.Title || item.articleTitle || '').trim();
        const desc = item.content || item.summary || '';
        if (!/event|challenge|commemorative|convene|upcoming/i.test(title)) continue;
        if (/winner|fanart|fan creation|cosplay|wallpaper|patch notes|known issues/i.test(title)) continue;
        if (seen.has(title)) continue;

        const dates = extractDates(title + ' ' + desc);
        if (dates && dates.eTs <= now) continue;

        seen.add(title);
        const pulls = +(m.defRew / m.cost).toFixed(1);
        resList.push({
          id: `kuro_wuwa_${item.id || item.articleId || seen.size}`,
          gid: 'wuwa',
          g: m.g,
          c: m.c,
          t: title.slice(0, 65),
          s: (dates && dates.sTs > now) ? new Date(dates.sTs).toISOString().slice(0, 19) : '',
          e: dates ? new Date(dates.eTs).toISOString().slice(0, 19) : getFallbackEnd(21),
          w: `~${m.defRew} ${m.cur}`,
          pulls,
          rewCur: m.defRew
        });
      }
      if (resList.length > 0) break;
    } catch (e) {}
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
  console.log(`ИТОГО: ${combined.length} (ручных: ${activeManual.length}, HSR: ${hsr.length}, ZZZ: ${zzz.length}, WuWa: ${wuwa.length})`);
}

run();
