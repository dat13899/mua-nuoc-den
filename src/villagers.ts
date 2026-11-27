// Dân làng: the people who live in the village houses. By day they walk out to work (the rice fields,
// the river bank, the square), at dusk they walk home, and at night they are shut in behind their
// doors. The drowned batter at a door they find; if it breaks, someone is taken.

export type Job = 'FARM' | 'FISH' | 'SQUARE';

export interface Villager {
  x: number;
  y: number;
  house: number;
  job: Job;
  jx: number;
  jy: number;
  role: string;
  state: 'OUT' | 'HOME' | 'TAKEN';
  seed: number;
}

export interface Door {
  x: number;
  y: number;
  /** Seconds of battering left before it gives */
  hp: number;
}

const ROLE: Record<Job, string> = { FARM: 'HEALER', FISH: 'FISHER', SQUARE: 'LAMPWRIGHT' };

export function placeVillagers(
  houses: { x: number; y: number; w: number; h: number }[],
  jobSpot: (job: Job, i: number) => { x: number; y: number }
): { people: Villager[]; doors: Door[] } {
  const doors = houses.map((h) => ({ x: h.x + h.w / 2, y: h.y + h.h + 14, hp: 8 }));
  const people: Villager[] = [];
  houses.forEach((_h, i) => {
    const n = 1 + (i % 3 === 0 ? 1 : 0);
    for (let k = 0; k < n && people.length < 24; k++) {
      const job: Job = (['FARM', 'FISH', 'SQUARE'] as Job[])[(i + k) % 3];
      const s = jobSpot(job, people.length);
      people.push({ x: doors[i].x, y: doors[i].y, house: i, job, jx: s.x, jy: s.y, role: ROLE[job], state: 'OUT', seed: Math.random() * 100 });
    }
  });
  return { people, doors };
}

/** Work hours are 0.08..0.46 of the day; the rest of the time they are home */
export function updateVillagers(people: Villager[], doors: Door[], dt: number, t01: number) {
  const working = t01 > 0.08 && t01 < 0.46;
  for (const v of people) {
    if (v.state === 'TAKEN') continue;
    const door = doors[v.house];
    if (v.state === 'HOME') {
      if (working) v.state = 'OUT';
      else continue;
    }
    const tx = working ? v.jx + Math.sin(t01 * 200 + v.seed) * 10 : door.x;
    const ty = working ? v.jy : door.y;
    const dx = tx - v.x;
    const dy = ty - v.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      const sp = Math.min(d, 46 * dt);
      v.x += (dx / d) * sp;
      v.y += (dy / d) * sp;
    } else if (!working) v.state = 'HOME';
  }
}
