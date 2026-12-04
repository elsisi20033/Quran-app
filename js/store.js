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
  learnListen: 3, // guided memorization: listen to each ayah
  learnLook: 5,   // read it looking at the mushaf
  learnRecite: 3, // recite it from memory without a mistake
  learnWhole: 3,  // recite the whole portion from memory
  pageFlip: true, // review pages flip sideways one at a time (false = vertical scroll)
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
    learn: null,      // guided memorization in progress {g1, g2, i, ph, n, date}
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
// opts.remote: the state came from the cloud (keep its timestamp, don't push it back)
export function save(opts = {}) {
  if (!opts.remote) S.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage full / blocked */ }
  listeners.forEach((f) => f(opts));
}
export const onChange = (f) => listeners.add(f);
export function replaceState(obj, opts = {}) {
  S = { ...fresh(), ...obj, settings: { ...DEFAULTS, ...(obj.settings || {}) } };
  save(opts);
}
// true when this device holds no real progress yet (safe to replace with the account's data)
export const isBlank = () => !Object.keys(S.known).length && !S.newItems.length && !Object.keys(S.done).length && !S.plan && !S.mistakes.length;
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
// split ordered gid ranges into n portions of (about) equal page weight, at ayah boundaries
function splitRanges(ranges, nSeg) {
  const segs = Array.from({ length: nSeg }, () => []);
  if (!nSeg) return segs;
  const total = ranges.reduce((t, [a, b]) => t + weightOf(a, b), 0);
  const target = total / nSeg;
  let acc = 0, k = 0, seen = 0;
  const totalAyahs = ranges.reduce((t, [a, b]) => t + b - a + 1, 0);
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
  return segs;
}

// fromG: the cycle is already under way and today's Fajr starts at this ayah. The memorized
// part before it counts as reviewed during the cycle's earlier days (c.carried portions).
export function buildCycle(start, fromG = null) {
  const days = S.settings.cycleDays;
  let ranges = knownRangesGid();
  if (!ranges.length) return null;
  const nSeg = days * PERIODS;
  const total = ranges.reduce((t, [a, b]) => t + weightOf(a, b), 0);
  const n = (S.cycles[S.cycles.length - 1]?.n || 0) + 1;
  if (fromG) {
    const after = [], before = [];
    for (const [a, b] of ranges) {
      if (b < fromG) before.push([a, b]);
      else if (a >= fromG) after.push([a, b]);
      else { before.push([a, fromG - 1]); after.push([fromG, b]); }
    }
    const wB = before.reduce((t, [a, b]) => t + weightOf(a, b), 0);
    if (before.length && after.length) {
      // whole days only, and at least one day left
      const daysB = Math.min(days - 1, Math.max(1, Math.round((days * wB) / total)));
      const nB = daysB * PERIODS;
      const segs = [...splitRanges(before, nB), ...splitRanges(after, nSeg - nB)];
      return { n, start: addDays(start, -daysB), days, periods: PERIODS, segs, pages: Math.round(total), carried: nB };
    }
  }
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
  return { n, start, days, periods: PERIODS, segs: splitRanges(ranges, nSeg), pages: Math.round(total) };
}
export const segWeight = (seg) => seg.reduce((t, [a, b]) => t + weightOf(a, b), 0);
export const segParts = (seg) => rangesToSurahParts(seg);

/* The review program is a queue: every day has 5 slots (الفجر … العشاء) that take the next
   unfinished portions in order. A missed portion is not skipped: everything after it moves
   one slot later (a whole missed day moves the cycle one day), and the next cycle starts in
   the slot right after the last portion of the current one. */
export function queue() {
  const q = [];
  for (const c of S.cycles) c.segs.forEach((seg, idx) => { if (seg.length) q.push({ cycle: c, idx, seg, key: `${c.n}:${idx}` }); });
  return q;
}
const doneBefore = (q, date) => q.filter((x) => S.done[x.key] && S.done[x.key] < date).length;
const firstStart = () => S.cycles[0]?.start;

// keep completed portions a prefix of the queue (older versions could leave gaps)
function compactDone() {
  const q = queue();
  const k = Object.keys(S.done).length;
  if (q.slice(0, k).every((x) => S.done[x.key])) return false; // already in order
  const dates = q.map((x) => S.done[x.key]).filter(Boolean).sort();
  const want = {};
  dates.forEach((d, i) => { want[q[i].key] = d; });
  const same = Object.keys(want).length === Object.keys(S.done).length && Object.entries(want).every(([k, v]) => S.done[k] === v);
  if (!same) { S.done = want; return true; }
  return false;
}

export function cycleFor() { return currentCycle(); }
export function currentCycle() {
  const q = queue();
  const next = q.find((x) => !S.done[x.key]);
  return next ? next.cycle : S.cycles[S.cycles.length - 1] || null;
}
// where (date + period) a cycle ends if every slot from today on is completed
export function cycleProjection(c) {
  const q = queue();
  const own = q.filter((x) => x.cycle === c);
  if (!own.length) return null;
  const last = own[own.length - 1];
  if (S.done[last.key]) return { date: S.done[last.key], p: null, finished: true };
  const t = today();
  const base = doneBefore(q, t);
  const pos = q.indexOf(last) - base;
  return { date: addDays(t, Math.floor(pos / PERIODS)), p: pos % PERIODS, finished: false };
}
export const cycleEnd = (c) => cycleProjection(c)?.date || c.start;
// how many portions the cycle is behind its original timetable (5 = one day)
export function cycleLateSlots(c) {
  const t = today();
  const own = queue().filter((x) => x.cycle === c);
  const doneEarlier = own.filter((x) => S.done[x.key] && S.done[x.key] < t).length;
  const expected = Math.min(own.length, Math.max(0, diffDays(c.start, t)) * PERIODS);
  return Math.max(0, expected - doneEarlier);
}
export function cycleCounts(c) {
  const own = queue().filter((x) => x.cycle === c);
  return { total: own.length, done: own.filter((x) => S.done[x.key]).length };
}

// graduate new items and make sure the queue holds today's slots. Call on startup / day change.
export function tick() {
  const t = today();
  let changed = compactDone();
  const keep = [];
  for (const it of S.newItems) {
    if (diffDays(it.date, t) >= S.settings.newDays) {
      addKnown(it.s, it.a, it.b);
      S.graduated.push({ ...it, joined: t });
      changed = true;
    } else keep.push(it);
  }
  S.newItems = keep;
  for (let guard = 0; guard < 3; guard++) {
    const q = queue();
    const left = q.filter((x) => !S.done[x.key]).length;
    if (left >= PERIODS) break;
    const c = buildCycle(t);
    if (!c) break;
    S.cycles.push(c);
    changed = true;
  }
  if (changed) save();
}
export function restartCycle(fromG = null) {
  // drop the unfinished portions of the program and start a new cycle today
  for (const c of S.cycles) c.segs = c.segs.map((seg, idx) => (S.done[`${c.n}:${idx}`] ? seg : []));
  S.cycles = S.cycles.filter((c) => c.segs.some((x) => x.length));
  const c = buildCycle(today(), fromG);
  if (c) {
    S.cycles.push(c);
    // the part before the start position counts as done on the cycle's earlier days
    for (let i = 0; i < (c.carried || 0); i++) if (c.segs[i].length) S.done[`${c.n}:${i}`] = addDays(c.start, Math.floor(i / PERIODS));
  }
  save();
  tick();
}

// The 5 slots of a day. Today and future days are scheduled from the queue; past days show what
// was completed then, the rest of their slots marked as postponed.
export function dayPeriods(date) {
  const start = firstStart();
  if (!start || date < start) return null;
  const q = queue();
  const t = today();
  if (date < t) {
    const doneThen = q.filter((x) => S.done[x.key] === date);
    const list = doneThen.map((x, p) => ({ ...x, p: Math.min(p, PERIODS - 1), done: true, empty: false }));
    for (let p = list.length; p < PERIODS; p++) list.push({ p, seg: [], key: `past:${date}:${p}`, done: false, empty: false, postponed: true });
    return list;
  }
  const base = doneBefore(q, t) + PERIODS * diffDays(t, date);
  const list = [];
  for (let p = 0; p < PERIODS; p++) {
    const x = q[base + p];
    if (x) list.push({ ...x, p, done: !!S.done[x.key], empty: false });
  }
  return list.length ? list : null;
}
export function dayStatus(date) {
  const ps = dayPeriods(date);
  if (!ps) return null;
  const n = ps.filter((x) => x.done).length;
  if (date >= today()) return n === ps.length ? 'done' : (date === today() && n ? 'partial' : 'upcoming');
  if (n >= PERIODS) return 'done';
  return n > 0 ? 'partial' : 'missed';
}
// portions must be completed in order; only the latest one can be undone
export function toggleDone(key) {
  const q = queue();
  if (S.done[key]) {
    const last = [...q].reverse().find((x) => S.done[x.key]);
    if (!last || last.key !== key || S.done[key] !== today()) return 'not-last';
    delete S.done[key];
  } else {
    const next = q.find((x) => !S.done[x.key]);
    if (!next || next.key !== key) return 'out-of-order';
    const todays = dayPeriods(today()) || [];
    if (!todays.some((x) => x.key === key)) return 'not-today';
    S.done[key] = today();
  }
  save();
  tick();
  return S.done[key] ? 'done' : 'undone';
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
