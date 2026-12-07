const fs = require('fs');

const META = {
  hsr: { g: 'HSR', c: '#f72585', cur: 'нефрита', cost: 160, defRew: 500 },
  zzz: { g: 'ZZZ', c: '#ff9e00', cur: 'полихромов', cost: 160, defRew: 480 },
  wuwa: { g: 'WuWa', c: '#38bdf8', cur: 'астрита', cost: 160, defRew: 600 }
};

async function fetchGameEvents() {
  let autoEvents = [];
  const now = Date.now();

  const feeds = [
    { gid: 'hsr', url: 'https://githubusercontent.com' },
    { gid: 'zzz', url: 'https://githubusercontent.com' }
  ];

  for (const f of feeds) {
    try {
      const res = await fetch(f.url);
      if (!res.ok) {
        console.log(`Источник ${f.gid} недоступен: ${res.status}`);
        continue;
      }
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data.events || data.list || Object.values(data));

      const m = META[f.gid];
      list.forEach((ev, idx) => {
        if (!ev || typeof ev !== 'object') return;
        const endRaw = ev.end_time || ev.end || ev.endTime || ev.time_end;
        if (!endRaw) return;

        const endTs = typeof endRaw === 'number'
          ? (endRaw < 1e12 ? endRaw * 1000 : endRaw)
          : new Date(endRaw).getTime();

        if (isNaN(endTs) || endTs <= now) return;

        const title = ev.title || ev.name || ev.act_name || '';
        if (!title || title.includes('Пополнение') || title.includes('Боевой пропуск')) return;

        const rewCur = Number(ev.gems || ev.reward || m.defRew);
        const pulls = +(rewCur / m.cost).toFixed(1);

        autoEvents.push({
          id: `auto_${f.gid}_${ev.id || idx}`,
          gid: f.gid,
          g: m.g,
          c: m.c,
          t: title,
          e: new Date(endTs).toISOString().slice(0, 19),
          w: `${rewCur} ${m.cur} (~${pulls} кр.)`,
          pulls,
          rewCur
        });
      });
    } catch (err) {
      console.log(`Ошибка ${f.gid}:`, err.message);
    }
  }
  return autoEvents;
}

async function run() {
  let manual = [];
  try {
    manual = JSON.parse(fs.readFileSync('manual_events.json', 'utf8'));
  } catch (e) {
    console.log('Ошибка чтения manual_events.json:', e.message);
  }

  const auto = await fetchGameEvents();
  const combined = [...manual, ...auto];

  fs.writeFileSync('events.json', JSON.stringify(combined, null, 2), 'utf8');
  console.log(`Записано событий: ${combined.length} (ручных: ${manual.length}, авто: ${auto.length})`);
}

run();

