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
      if (!res.ok) continue;
      const data = await res.json();
      const list = Array.isArray(data) ? data : (data.events || data.list || []);

      const m = META[f.gid];
      list.forEach((ev, idx) => {
        const endStr = ev.end || ev.end_time || ev.endTime;
        if (!endStr) return;
        const endTs = typeof endStr === 'number' ? (endStr < 1e12 ? endStr * 1000 : endStr) : new Date(endStr).getTime();
        if (isNaN(endTs) || endTs <= now) return;

        const rewCur = Number(ev.gems || ev.reward || m.defRew);
        const pulls = +(rewCur / m.cost).toFixed(1);

        autoEvents.push({
          id: `auto_${f.gid}_${ev.id || idx}`,
          gid: f.gid,
          g: m.g,
          c: m.c,
          t: ev.title || ev.name || 'Событие патча',
          e: new Date(endTs).toISOString().slice(0, 19),
          w: `${rewCur} ${m.cur} (~${pulls} кр.)`,
          pulls,
          rewCur
        });
      });
    } catch (err) {
      console.log(`Пропуск ${f.gid}:`, err.message);
    }
  }
  return autoEvents;
}

async function run() {
  let manual = [];
  try {
    manual = JSON.parse(fs.readFileSync('manual_events.json', 'utf8'));
  } catch (e) {
    console.log('manual_events.json не найден или пуст');
  }

  const auto = await fetchGameEvents();
  const combined = [...manual, ...auto];

  fs.writeFileSync('events.json', JSON.stringify(combined, null, 2), 'utf8');
  console.log(`Успешно записано событий: ${combined.length}`);
}

run();

