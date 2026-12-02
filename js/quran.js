// Quran data helpers: metadata, page layout loading, QCF4 font loading, numbering.
export let META = null;

const FONT_CDNS = [
  'https://cdn.jsdelivr.net/npm/quran-qcf4@1.1.0/fonts-woff2/',
  'https://unpkg.com/quran-qcf4@1.1.0/fonts-woff2/',
];

export const PERIOD_NAMES = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'];

export let EDITION = '1441';
export const EDITIONS = {
  1441: { name: 'المدينة (١٤٤١هـ)', sub: 'خط مجمع الملك فهد · الإصدار الحديث' },
  1405: { name: 'المدينة (١٤٠٥هـ)', sub: 'الإصدار القديم · خط مشكول مطابق للأسطر' },
};
const edMeta = {};
export async function setEdition(e) {
  if (!EDITIONS[e]) e = '1441';
  if (!edMeta[e]) {
    if (e === '1441') edMeta[e] = { ayahPage: META.ayahPage1441, ayahWords: META.ayahWords1441 };
    else edMeta[e] = await (await fetch(`data/${e}/meta.json`)).json();
  }
  META.ayahPage = edMeta[e].ayahPage;
  META.ayahWords = edMeta[e].ayahWords;
  EDITION = e;
}

export async function loadMeta() {
  if (META) return META;
  const r = await fetch('data/meta.json');
  META = await r.json();
  META.ayahPage1441 = META.ayahPage;
  META.ayahWords1441 = META.ayahWords;
  META.total = META.offsets[114];
  // prefix sums of weights for fast range weights
  const pw = new Float64Array(META.total + 1);
  for (let i = 0; i < META.total; i++) pw[i + 1] = pw[i] + META.ayahWeight[i];
  META.prefixW = pw;
  return META;
}

export const surahName = (s) => META.surahs[s - 1].n;
export const ayahCount = (s) => META.surahs[s - 1].c;
export const gid = (s, a) => META.offsets[s - 1] + a;
export function fromGid(g) {
  let lo = 0, hi = 113;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (META.offsets[mid] < g) lo = mid; else hi = mid - 1;
  }
  return [lo + 1, g - META.offsets[lo]];
}
export const pageOf = (g) => META.ayahPage[g - 1];
export const weightOf = (a, b) => META.prefixW[b] - META.prefixW[a - 1];
export const surahStartPage = (s) => pageOf(gid(s, 1));

export function juzOfGid(g) {
  let j = 0;
  while (j < 30 && META.juz[j] <= g) j++;
  return j;
}
export function quarterOfGid(g) {
  let q = 0;
  while (q < 240 && META.quarters[q] <= g) q++;
  return q; // 1..240
}
export function firstGidOfPage(p) {
  // ayahPage is monotonic
  let lo = 0, hi = META.total - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (META.ayahPage[mid] < p) lo = mid + 1; else hi = mid;
  }
  return lo + 1;
}
export function surahsOfPage(p) {
  const g1 = firstGidOfPage(p);
  const g2 = p === 604 ? META.total : firstGidOfPage(p + 1) - 1;
  const [s1] = fromGid(g1), [s2] = fromGid(Math.max(g1, g2));
  const out = [];
  for (let s = s1; s <= s2; s++) out.push(s);
  return out;
}

const AR = '٠١٢٣٤٥٦٧٨٩';
export const ar = (n) => String(n).replace(/[0-9]/g, (d) => AR[d]);
export function arNum(n, digits = 1) {
  const v = Math.round(n * 10 ** digits) / 10 ** digits;
  return ar(String(v)).replace('.', '٫');
}

const pageCache = new Map();
export function loadPage(p, ed = EDITION) {
  const key = ed + ':' + p;
  if (!pageCache.has(key)) {
    const url = ed === '1441' ? `data/pages/${p}.json` : `data/${ed}/pages/${p}.json`;
    pageCache.set(key, fetch(url).then((r) => {
      if (!r.ok) throw new Error('page ' + p);
      return r.json();
    }).catch((e) => { pageCache.delete(key); throw e; }));
  }
  return pageCache.get(key);
}

// 1405H: DigitalKhatt-based font (OFL) bundled with the app
let oldFont = null;
export const OLD_FAMILY = 'QMH Old Madina';
export function loadOldFont() {
  if (!oldFont) {
    const ff = new FontFace(OLD_FAMILY, 'url(fonts/oldmadina-qmh.woff2) format("woff2")', { display: 'block' });
    oldFont = ff.load().then((f) => { document.fonts.add(f); return OLD_FAMILY; }).catch((e) => { oldFont = null; throw e; });
  }
  return oldFont;
}
// "jp04=3,z12k" -> '"q043", "z12k"' (on/off twins of the font's stretch alternates)
export function featureCss(f) {
  if (!f) return '';
  return f.split(',').filter(Boolean).map((kv) => {
    const [k, v] = kv.split('=');
    if (k.slice(0, 2) !== 'jp') return `"${k}"`;
    return `"q${k.slice(2)}${Number(v || 1).toString(36)}"`;
  }).join(', ');
}
export const plainFeatures = (tk) => (tk[4] !== undefined ? tk[4] : (tk[3] || '').split(',').filter((t) => t[0] === 'z').join(','));

const fontCache = new Map();
export const fontFamily = (n) => (n === 0 ? 'QCF4_QBSML' : 'QCF4_' + String(n).padStart(2, '0'));
export function loadFont(n) {
  if (fontCache.has(n)) return fontCache.get(n);
  const file = n === 0 ? 'QCF4_QBSML.woff2' : `QCF4_Hafs_${String(n).padStart(2, '0')}_W.woff2`;
  const fam = fontFamily(n);
  const src = FONT_CDNS.map((b) => `url(${b}${file}) format("woff2")`).join(', ');
  const ff = new FontFace(fam, src, { display: 'block' });
  const pr = ff.load().then((f) => { document.fonts.add(f); return fam; })
    .catch((e) => { fontCache.delete(n); throw e; });
  fontCache.set(n, pr);
  return pr;
}

export const glyph = (code) => String.fromCharCode(0xF000 + code);

// Group a sorted gid list / ranges to human ranges by surah: [{s, a, b}]
export function rangesToSurahParts(ranges) {
  const parts = [];
  for (const [g1, g2] of ranges) {
    let g = g1;
    while (g <= g2) {
      const [s, a] = fromGid(g);
      const endG = Math.min(g2, gid(s, ayahCount(s)));
      const b = fromGid(endG)[1];
      const last = parts[parts.length - 1];
      if (last && last.s === s && last.b + 1 === a) last.b = b;
      else parts.push({ s, a, b });
      g = endG + 1;
    }
  }
  return parts;
}
export const partLabel = (p) => `${surahName(p.s)} ${ar(p.a)}–${ar(p.b)}`;
export function audioUrl(reciter, g) {
  const [s, a] = fromGid(g);
  return `https://everyayah.com/data/${reciter}/${String(s).padStart(3, '0')}${String(a).padStart(3, '0')}.mp3`;
}
