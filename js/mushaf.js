// Renders Madinah Mushaf pages (QCF4 glyph fonts, 15 lines) as DOM.
import { META, loadPage, loadFont, fontFamily, glyph, ar, surahName, juzOfGid, quarterOfGid, firstGidOfPage, surahsOfPage } from './quran.js';

const REF = 100; // reference font-size used for measuring

export async function buildPage(p, counter = new Map()) {
  const data = await loadPage(p);
  const needed = new Set([data.f]);
  for (const l of data.l) { if (l.h) needed.add(0); if (l.b) needed.add(l.f); }
  await Promise.all([...needed].map(loadFont));

  const page = document.createElement('div');
  page.className = 'mpage' + (p <= 2 ? ' opening' : '');
  page.dataset.p = p;
  const g0 = firstGidOfPage(p);
  const q = quarterOfGid(g0);
  const surahs = surahsOfPage(p);
  page.innerHTML = `
    <div class="mhead"><span class="mjuz">الجزء ${ar(juzOfGid(g0))}</span><span class="msurah">${surahName(surahs[surahs.length - 1])}</span></div>
    <div class="mlines" style="font-family:${fontFamily(data.f)}"></div>
    <div class="mfoot"><span>الحزب ${ar(Math.ceil(q / 4))}</span><span class="mpno">${ar(p)}</span></div>`;
  const linesEl = page.querySelector('.mlines');
  for (const l of data.l) {
    const ln = document.createElement('div');
    ln.className = 'mln';
    if (l.h) {
      ln.classList.add('mhdr');
      ln.innerHTML = `<span style="font-family:${fontFamily(0)}">${String.fromCharCode(l.c)}</span>`;
      ln.dataset.s = l.h;
    } else if (l.b) {
      ln.classList.add('mbism');
      ln.innerHTML = `<span style="font-family:${fontFamily(l.f)}">${String.fromCharCode(l.b)}</span>`;
    } else {
      let html = '';
      for (let i = 0; i < l.c.length; i++) {
        const g = l.a + l.d[i];
        const t = l.t[i];
        let k = 0;
        if (t === 'w') { k = (counter.get(g) || 0) + 1; counter.set(g, k); }
        html += `<span class="w ${t}" data-g="${g}"${t === 'w' ? ` data-k="${k}"` : ''}>${glyph(l.c[i])}</span>`;
      }
      ln.innerHTML = html;
    }
    linesEl.appendChild(ln);
  }
  return page;
}

// Fit glyph size to the container width. Call after the page is attached.
export function fitPage(page) {
  const linesEl = page.querySelector('.mlines');
  const avail = linesEl.clientWidth;
  if (!avail) return;
  linesEl.style.fontSize = REF + 'px';
  linesEl.classList.add('measure');
  let max = 0;
  const widths = [];
  for (const ln of linesEl.querySelectorAll('.mln:not(.mhdr):not(.mbism)')) {
    let w = 0;
    for (const s of ln.children) if (s.classList.contains('w')) w += s.getBoundingClientRect().width;
    widths.push([ln, w]);
    max = Math.max(max, w);
  }
  linesEl.classList.remove('measure');
  // lines much shorter than a full line (e.g. end of a short sura) are centred, as in the print
  for (const [ln, w] of widths) ln.classList.toggle('short', w < max * 0.8);
  const p = +page.dataset.p;
  // opening pages have short lines; size them like a normal page
  const ref = p <= 2 ? max * 1.45 : max;
  const fs = Math.min(REF * (avail / (ref || 1)) * 0.985, 42);
  linesEl.style.fontSize = fs.toFixed(2) + 'px';
  page.style.setProperty('--fs', fs.toFixed(2) + 'px');
}

// Draw highlight boxes (review range / mistakes / current ayah) behind word groups.
// deco(g) -> class string or ''
export function decorate(page, deco) {
  for (const ln of page.querySelectorAll('.mln')) {
    ln.querySelectorAll('.hl').forEach((e) => e.remove());
    const spans = [...ln.querySelectorAll('.w')];
    if (!spans.length) continue;
    const lr = ln.getBoundingClientRect();
    let i = 0;
    while (i < spans.length) {
      const g = spans[i].dataset.g;
      let j = i;
      while (j + 1 < spans.length && spans[j + 1].dataset.g === g) j++;
      const cls = deco(+g);
      if (cls) {
        let left = Infinity, right = -Infinity;
        for (let x = i; x <= j; x++) {
          const r = spans[x].getBoundingClientRect();
          left = Math.min(left, r.left); right = Math.max(right, r.right);
        }
        const box = document.createElement('i');
        box.className = 'hl ' + cls;
        box.style.left = (left - lr.left - 3) + 'px';
        box.style.width = (right - left + 6) + 'px';
        ln.prepend(box);
      }
      i = j + 1;
    }
  }
}

// Hide words: hide(g, k) -> boolean for each word span (ayah markers stay visible)
export function applyHidden(root, hide) {
  for (const s of root.querySelectorAll('.w.w')) {
    if (!s.classList.contains('w') || s.classList.contains('e') || s.classList.contains('q')) continue;
    s.classList.toggle('hid', !!hide(+s.dataset.g, +s.dataset.k));
  }
}

export function pagesForRanges(ranges) {
  const set = new Set();
  for (const [a, b] of ranges) {
    for (let p = META.ayahPage[a - 1]; p <= META.ayahPage[b - 1]; p++) set.add(p);
  }
  return [...set].sort((x, y) => x - y);
}
