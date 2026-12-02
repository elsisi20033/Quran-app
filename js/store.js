// App state (persisted in localStorage) and the review-schedule logic.
import { META, gid, fromGid, ayahCount, weightOf, rangesToSurahParts } from './quran.js';

const KEY = 'taahud.v1';

export const DEFAULTS = {
  cycleDays: 15,
  dayStartHour: 4,
  minutesPerPage: 0,
  newDays: 14,
  randomOrder: false,
  scope: null, // null = all known surahs, else array of surah numbers
  recitationMode: true,
  highlightReview: true,
  showMistakes: true,
  reciter: 'Alafasy_128kbps',
  ayahRepeat: 1,
  rangeRepeat: 3,
  hijriFirst: true,
  edition: '1441',
};

function fresh() {
  return {
    v: 1,
    settings: { ...DEFAULTS },
    known: {},        // surah -> [[fromAyah, toAyah], ...]
    newItems: [],     // {id, s, a, b, date}
    graduated: [],    // history of new items that joined the program
    plan: null,       // {s, next, daily, paused}
    cycles: [],       // {n, start, days, periods, segs:[[ [g1,g2], ... ], ...], pages}
    done: {},         // "cycle:seg" -> date completed
    newDone: {},      // "date:itemId" -> 1
    memLog: {},       // date -> number of ayahs memorized
    mistakes: [],     // {g, date}
    lastPage: 1,
  };
}

export let S = load();
function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      const f = fresh();
      return { ...f, ...s, settings: { ...DEFAULTS, ...(s.settings || {}) } };
    }
  } catch (e) { /* ignore */ }
  return fresh();
}
const listeners = new Set();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full / blocked */ }
  listeners.forEach((f) => f());
}
export const onChange = (f) => listeners.add(f);
export function replaceState(obj) {
  S = { ...fresh(), ...obj, settings: { ...DEFAULTS, ...(obj.settings || {}) } };
  save();
}
export function resetAll() { S = fresh(); save(); }

/* ---------- dates ---------- */
export const pad = (n) => String(n).padStart(2, '0');
export const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); };
export const diffDays = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 86400000); // b - a
export function today() {
  const d = new Date(Date.now() - S.settings.dayStartHour * 3600000);
  return keyOf(d);
}

/* ---------- known ayahs ---------- */
export function knownRangesGid(scope = S.settings.scope) {
  const out = [];
  for (let s = 1; s <= 114; s++) {
    if (scope && !scope.includes(s)) continue;
    const rs = S.known[s];
    if (!rs) continue;
    for (const [a, b] of rs) out.push([gid(s, a), gid(s, b)]);
  }
  return normalize(out);
}
function normalize(ranges) {
  ranges.sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const r of ranges) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}
export function addKnown(s, a, b) {
  const rs = (S.known[s] || []).map((r) => [gid(s, r[0]), gid(s, r[1])]);
  rs.push([gid(s, a), gid(s, b)]);
  S.known[s] = normalize(rs).map(([x, y]) => [fromGid(x)[1], fromGid(y)[1]]);
}
export function knownStats() {
  const rs = knownRangesGid(null);
  let pages = 0, ayahs = 0;
  const surahs = new Set();
  for (const [a, b] of rs) { pages += weightOf(a, b); ayahs += b - a + 1; }
  for (let s = 1; s <= 114; s++) {
    const r = S.known[s];
    if (r && r.length === 1 && r[0][0] === 1 && r[0][1] === ayahCount(s)) surahs.add(s);
  }
  return { pages, ayahs, surahs: surahs.size, pct: (ayahs / META.total) * 100 };
}
export function isKnownGid(g) {
  const [s, a] = fromGid(g);
  return (S.known[s] || []).some(([x, y]) => a >= x && a <= y);
}

/* ---------- cycles ---------- */
const PERIODS = 5;
function seededShuffle(arr, seed) {
  let x = seed || 1;
  const rnd = () => { x = (x * 1103515245 + 12345) & 0x7fffffff; return x / 0x7fffffff; };
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
export function buildCycle(start) {
  const days = S.settings.cycleDays;
  let ranges = knownRangesGid();
  if (!ranges.length) return null;
  if (S.settings.randomOrder) {
    // split by surah blocks then shuffle the blocks; ayah order inside each block is kept
    const blocks = [];
    for (const [g1, g2] of ranges) {
      let g = g1;
      while (g <= g2) {
        const [s] = fromGid(g);
        const e = Math.min(g2, gid(s, ayahCount(s)));
        blocks.push([g, e]);
        g = e + 1;
      }
    }
    ranges = seededShuffle(blocks, (S.cycles.length + 1) * 7919 + days);
  }
  const total = ranges.reduce((t, [a, b]) => t + weightOf(a, b), 0);
  const nSeg = days * PERIODS;
  const target = total / nSeg;
  const segs = Array.from({ length: nSeg }, () => []);
  let acc = 0, k = 0;
  const totalAyahs = ranges.reduce((t, [a, b]) => t + b - a + 1, 0);
  let seen = 0;
  for (const [a, b] of ranges) {
    for (let g = a; g <= b; g++) {
      const w = weightOf(g, g);
      // move to next segment when this one reached its share (keep enough ayahs for later segments)
      if (k < nSeg - 1 && segs[k].length && acc + w / 2 > target * (k + 1)) k++;
      // if there are fewer ayahs than segments, spread one by one
      if (totalAyahs - seen <= nSeg - 1 - k && k < nSeg - 1 && segs[k].length) k++;
      const seg = segs[k];
      const last = seg[seg.length - 1];
      if (last && last[1] + 1 === g) last[1] = g; else seg.push([g, g]);
      acc += w; seen++;
    }
  }
  const n = (S.cycles[S.cycles.length - 1]?.n || 0) + 1;
  return { n, start, days, periods: PERIODS, segs, pages: Math.round(total) };
}
export const segWeight = (seg) => seg.reduce((t, [a, b]) => t + weightOf(a, b), 0);
export const segParts = (seg) => rangesToSurahParts(seg);

export function cycleFor(date) {
  for (let i = S.cycles.length - 1; i >= 0; i--) {
    const c = S.cycles[i];
    const d = diffDays(c.start, date);
    if (d >= 0 && d < c.days) return c;
  }
  return null;
}
export const cycleEnd = (c) => addDays(c.start, c.days - 1);

// graduate new items and roll over cycles. Call on startup / day change.
export function tick() {
  const t = today();
  let changed = false;
  const keep = [];
  for (const it of S.newItems) {
    if (diffDays(it.date, t) >= S.settings.newDays) {
      addKnown(it.s, it.a, it.b);
      S.graduated.push({ ...it, joined: t });
      changed = true;
    } else keep.push(it);
  }
  S.newItems = keep;
  const last = S.cycles[S.cycles.length - 1];
  if (!last || diffDays(last.start, t) >= last.days) {
    const start = last ? (diffDays(cycleEnd(last), t) > 0 ? t : addDays(cycleEnd(last), 1)) : t;
    const c = buildCycle(start);
    if (c) { S.cycles.push(c); changed = true; }
  }
  if (changed) save();
}
export function restartCycle() {
  const t = today();
  const last = S.cycles[S.cycles.length - 1];
  if (last && diffDays(last.start, t) < last.days) {
    // shorten the current cycle so that it ends yesterday (keeps history)
    last.days = Math.max(0, diffDays(last.start, t));
    if (last.days === 0) {
      S.cycles.pop();
      for (const k of Object.keys(S.done)) if (k.startsWith(last.n + ':')) delete S.done[k];
    }
  }
  const c = buildCycle(t);
  if (c) S.cycles.push(c);
  save();
}

export function dayPeriods(date) {
  const c = cycleFor(date);
  if (!c) return null;
  const d = diffDays(c.start, date);
  const list = [];
  for (let p = 0; p < c.periods; p++) {
    const idx = d * c.periods + p;
    const seg = c.segs[idx] || [];
    list.push({ cycle: c, idx, p, seg, key: `${c.n}:${idx}`, done: !!S.done[`${c.n}:${idx}`], empty: !seg.length });
  }
  return list;
}
export function dayStatus(date) {
  const ps = dayPeriods(date);
  if (!ps) return null;
  const real = ps.filter((x) => !x.empty);
  if (!real.length) return null;
  const n = real.filter((x) => x.done).length;
  if (n === real.length) return 'done';
  if (n > 0) return 'partial';
  return date < today() ? 'missed' : 'upcoming';
}
export function mistakesIn(seg) {
  return S.mistakes.filter((m) => seg.some(([a, b]) => m.g >= a && m.g <= b)).length;
}
export function toggleMistake(g) {
  const i = S.mistakes.findIndex((m) => m.g === g);
  if (i >= 0) S.mistakes.splice(i, 1); else S.mistakes.push({ g, date: today() });
  save();
  return i < 0;
}
export const hasMistake = (g) => S.mistakes.some((m) => m.g === g);

/* ---------- new memorization ---------- */
export function activeNewItems(date = today()) {
  return S.newItems.filter((it) => it.date <= date && diffDays(it.date, date) < S.settings.newDays);
}
export function registerNew(s, a, b, date) {
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  S.newItems.push({ id, s, a, b, date });
  S.memLog[date] = (S.memLog[date] || 0) + (b - a + 1);
  if (S.plan && S.plan.s === s && b >= S.plan.next - 1) {
    if (b >= ayahCount(s)) { S.plan.s = Math.min(114, s + 1); S.plan.next = 1; }
    else S.plan.next = b + 1;
  }
  save();
  return id;
}
