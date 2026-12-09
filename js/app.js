import { firstGidOfPage, quarterOfGid, META, EDITION, EDITIONS, setEdition, loadOldFont, OLD_FAMILY, plainFeatures, featureCss, loadMeta, surahName, ayahCount, gid, fromGid, pageOf, ar, arNum, PERIOD_NAMES, partLabel, rangesToSurahParts, loadPage, loadFont, fontFamily, glyph, audioUrl, surahStartPage } from './quran.js';
import { S, save, today, addDays, diffDays, keyOf, parseKey, tick, dayPeriods, dayStatus, segWeight, segParts, cycleFor, cycleEnd, cycleProjection, cycleCounts, cycleLateSlots, currentCycle, toggleDone, mistakesIn, toggleMistake, hasMistake, MIS_STEPS, misDue, dueMistakes, reviewMistake, pageWeakness, weakPagesFor, toggleWeakDone, isKnownGid, activeNewItems, registerNew, knownStats, knownRangesGid, restartCycle, replaceState, resetAll, onChange } from './store.js';
import { icon, esc, openSheet, closeSheet, sheetOpen, toast, stepper, toggle, confirmSheet } from './ui.js';
import { sync, onSync, initSync, signIn, signUp, signOutSync, resetPassword, resolveConflict, syncNow } from './sync.js';
import { buildPage, fitPage, decorate, applyHidden, pagesForRanges } from './mushaf.js';

const app = document.getElementById('app');
const V = {}; // views
const A = {}; // actions
let homeDate = null;

/* ================= helpers ================= */
const hijriFmt = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-arab', { day: 'numeric', month: 'long', year: 'numeric' });
const gregFmt = new Intl.DateTimeFormat('ar-EG-u-nu-arab', { day: 'numeric', month: 'long', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('ar-EG-u-nu-arab', { day: 'numeric', month: 'long' });
const hijri = (k) => hijriFmt.format(parseKey(k)).replace(' هـ', '');
const greg = (k) => gregFmt.format(parseKey(k));
const pagesLabel = (w) => (w < 1 ? arNum(w) : ar(Math.round(w)));
const dayWord = (n) => (n === 1 ? 'يوم' : n === 2 ? 'يومان' : n <= 10 ? `${ar(n)} أيام` : `${ar(n)} يومًا`);
const ayahWord = (n) => (n === 1 ? 'آية' : n === 2 ? 'آيتان' : n <= 10 ? `${ar(n)} آيات` : `${ar(n)} آية`);

function topbar(title, { back = true, right = '' } = {}) {
  return `<header class="topbar">
    ${back ? `<button class="cbtn" data-act="back" aria-label="رجوع">${icon('chevR')}</button>` : '<span></span>'}
    <h2>${title}</h2>
    <div class="tb-right">${right}</div>
  </header>`;
}
function tabbar(active) {
  const remaining = (dayPeriods(today()) || []).filter((p) => !p.empty && !p.done).length;
  const t = (id, ic, label, badge = 0) => `<a href="#/${id}" class="tab ${active === id ? 'on' : ''}">
    <span class="tic">${icon(ic)}${badge ? `<em>${ar(badge)}</em>` : ''}</span><span>${label}</span></a>`;
  return `<nav class="tabbar">${t('home', 'home', 'الرئيسية', remaining)}${t('mushaf', 'book', 'المصحف')}${t('hifz', 'brain', 'الحفظ')}${t('settings', 'gear', 'الإعدادات')}</nav>`;
}
function surahOptions(sel) {
  let h = '';
  for (let s = 1; s <= 114; s++) h += `<option value="${s}" ${s === sel ? 'selected' : ''}>${ar(s)}. ${surahName(s)}</option>`;
  return h;
}
const segFirstLast = (seg) => {
  const parts = segParts(seg);
  if (!parts.length) return '';
  const f = parts[0], l = parts[parts.length - 1];
  if (parts.length === 1) return partLabel(f);
  return `${partLabel(f)} ← ${partLabel(l)}`;
};
function lateLabel(n) {
  const d = Math.floor(n / 5), r = n % 5;
  const parts = [];
  if (d) parts.push(dayWord(d));
  if (r) parts.push(r === 1 ? 'وِرد واحد' : r === 2 ? 'وِردان' : `${ar(r)} أوراد`);
  return parts.join(' و');
}
const minutesLabel = (w) => {
  const m = S.settings.minutesPerPage;
  if (!m) return '';
  const t = Math.round(w * m);
  return t >= 60 ? `≈ ${ar(Math.floor(t / 60))} س ${t % 60 ? ar(t % 60) + ' د' : ''}` : `≈ ${ar(t)} دقيقة`;
};

/* ================= router ================= */
function parseHash() {
  const h = location.hash.replace(/^#\/?/, '') || 'home';
  const [path, qs] = h.split('?');
  return { path, q: Object.fromEntries(new URLSearchParams(qs || '')) };
}
let current = null;
let navDepth = 0;
function render() {
  tick();
  const { path, q } = parseHash();
  if (path !== 'plan') planForm = null;
  if (path !== 'register') regForm = null;
  if (path !== 'known') knownDraft = null;
  if (path !== 'misrev') MR = null;
  const view = V[path] || V.home;
  current = { path, q };
  if (readerCleanup) { readerCleanup(); readerCleanup = null; }
  app.classList.remove('enter');
  app.innerHTML = view(q);
  app.dataset.view = path;
  void app.offsetWidth;
  app.classList.add('enter');
  window.scrollTo(0, 0);
  view.after && view.after(q);
}
const go = (h) => { if (location.hash === '#/' + h) render(); else location.hash = '/' + h; };
const rerender = () => {
  const y = window.scrollY;
  const view = V[current.path] || V.home;
  app.classList.remove('enter');
  app.innerHTML = view(current.q);
  view.after && view.after(current.q);
  window.scrollTo(0, y);
};
window.addEventListener('hashchange', () => { navDepth++; closeSheet(true); stopAudio(); render(); });

/* ================= home ================= */
V.home = () => {
  const t = today();
  const d = homeDate || t;
  const periods = dayPeriods(d);
  const real = periods || [];
  const doneN = real.filter((p) => p.done).length;
  const cur = real.find((p) => !p.done);
  const news = activeNewItems(d);
  const dateA = S.settings.hijriFirst ? hijri(d) : greg(d);
  const dateB = S.settings.hijriFirst ? greg(d) : hijri(d);
  let reviewHtml = '';

  if (!periods || !real.length) {
    const st = knownStats();
    reviewHtml = `<div class="card welcome">
      <h3>${st.ayahs ? 'لا توجد مراجعة في هذا اليوم' : 'أهلًا بك 👋'}</h3>
      <p>${st.ayahs ? 'هذا اليوم خارج الدورة الحالية.' : 'ابدأ بتحديد ما تحفظه من القرآن، وسيُقسَّم على أيام الدورة وخمس فترات يوميًا (الفجر، الظهر، العصر، المغرب، العشاء).'}</p>
      ${st.ayahs ? '' : `<a class="btn primary wide" href="#/known">حدّد محفوظك</a>
      <a class="btn ghost wide" href="#/plan">ابدأ خطة حفظ جديد</a>`}
    </div>`;
  } else {
    let main;
    const past = d < t;
    if (past) {
      const doneList = periods.filter((p) => p.done);
      const post = periods.filter((p) => p.postponed).length;
      main = `<h3 class="pname">${doneList.length === periods.length ? 'اكتمل اليوم' : `${ar(doneList.length)} من ${ar(periods.length)}`}</h3>
        <div class="parts">${doneList.map((p) => `<div>${icon('check')} ${segFirstLast(p.seg)}</div>`).join('') || '<div class="muted">لم تُراجَع أي فترة.</div>'}</div>
        ${post ? `<p class="muted">أُجِّل ${ar(post)} ${post === 1 ? 'ورد' : 'أوراد'} فتأخّر البرنامج ${post === 5 ? 'يومًا كاملًا' : `${ar(post)} ${post === 1 ? 'فترة' : 'فترات'}`}.</p>` : ''}`;
    } else if (cur) {
      const w = segWeight(cur.seg);
      const parts = segParts(cur.seg);
      const mis = mistakesIn(cur.seg);
      main = `<div class="rv-top">
          <div><h3 class="pname">${PERIOD_NAMES[cur.p]}</h3>
          <div class="parts">${parts.slice(0, 4).map((x) => `<div>${partLabel(x)}</div>`).join('')}${parts.length > 4 ? `<div class="muted">و${ar(parts.length - 4)} مقاطع أخرى</div>` : ''}</div></div>
          <div class="rv-badges"><span class="pill dark">${pagesLabel(w)} صفحة</span>${minutesLabel(w) ? `<span class="pill dark sm">${minutesLabel(w)}</span>` : ''}${mis ? `<span class="pill red sm">${icon('alertC')} ${ar(mis)}</span>` : ''}</div>
        </div>
        <div class="rv-actions">
          <button class="btn lav grow" data-act="seg-done" data-key="${cur.key}">${icon('check')} تحديد كمكتمل</button>
          <button class="circ" data-act="open-seg" data-key="${cur.key}" data-mode="test" aria-label="تسميع">${icon('brain')}</button>
          <button class="circ" data-act="open-seg" data-key="${cur.key}" data-mode="read" aria-label="فتح في المصحف">${icon('book')}</button>
        </div>`;
    } else {
      main = `<div class="alldone">${icon('check', 'big')}<h3>أتممت مراجعة ${d === t ? 'اليوم' : 'هذا اليوم'}</h3><p class="muted">بارك الله فيك وثبّتك.</p></div>`;
    }
    const newRows = past ? '' : groupNew(news).map((g) => newRow(g, d)).join('');
        const remainingW = real.filter((p) => !p.done).reduce((s, p) => s + segWeight(p.seg), 0);
    reviewHtml = `<div class="card review ${cur && !past ? `pc${cur.p}` : ''}"><div class="rv-main">${main}</div>${newRows ? `<div class="rv-news">${newRows}</div>` : ''}</div>
      <button class="card daybar" data-act="daily">
        <span class="dots">${periods.map((p) => `<i class="pc${p.p} ${p.done ? 'd' : ''} ${cur && !past && p.key === cur.key ? 'c' : ''} ${p.postponed ? 'x' : ''}"></i>`).join('')}</span>
        <span class="muted">${past ? 'تفاصيل اليوم' : remainingW > 0 ? `تبقّى ${pagesLabel(remainingW)} ص ${d === t ? 'اليوم' : ''}` : 'اكتملت الفترات'}</span>
        ${icon('chevL')}
      </button>`;
  }

  // memorization section
  const memToday = S.memLog[t] || 0;
  let memRow;
  if (S.plan) {
    const pl = S.plan;
    const pg = planGoal(pl);
    const goal = pg ? `اليوم: ${pl.unit === 'rub' ? `${quarterWord(pl.daily)} · ` : ''}${gRangeLabel(pg[0], pg[1])}` : 'احفظ اليوم ما تشاء';
    memRow = `<div class="card row-card">
      <span class="ricon teal">${icon('book')}</span>
      <a class="grow" href="#/register"><b>${pl.paused ? 'الخطة متوقفة مؤقتًا' : `ابتداءً من ${surahName(pl.s)} ${ar(pl.next)}`}</b><small class="muted">${pl.paused ? 'استأنفها من صفحة الخطة' : goal}</small></a>
      ${pg && !pl.paused && !S.learn ? `<button class="circ" data-act="learn-start" data-g1="${pg[0]}" data-g2="${pg[1]}" aria-label="جلسة حفظ">${icon('brain')}</button>` : ''}
      <a class="check ${memToday ? 'on' : ''}" href="#/register" aria-label="تسجيل">${memToday ? icon('check') : ''}</a>
    </div>`;
  } else {
    memRow = `<a class="card row-card" href="#/plan"><span class="ricon teal">${icon('plus')}</span><span class="grow"><b>ابدأ خطة حفظ جديد</b><small class="muted">حدد من أين تبدأ وكم آية يوميًا</small></span>${icon('chevL')}</a>`;
  }

  // progress
  const c = currentCycle();
  let prog = '';
  if (c) {
    const dayN = diffDays(c.start, t) + 1;
    const { total, done } = cycleCounts(c);
    const pct = total ? Math.round((done / total) * 100) : 0;
    const pr = cycleProjection(c);
    const lateN = cycleLateSlots(c);
    prog = `<div class="sec-h"><h2>التقدّم</h2><a href="#/history" class="muted link">السجل ${icon('chevL')}</a></div>
      <div class="tiles">
        <a class="card tile" href="#/history"><small class="muted">الدورة الحالية</small><div class="ring" style="--p:${pct}"><span>${ar(pct)}٪</span></div><b>اليوم ${ar(dayN)}</b>${pr && !pr.finished ? `<small class="muted">تنتهي ${shortFmt.format(parseKey(pr.date))} · ${PERIOD_NAMES[pr.p]}</small>` : ''}${lateN ? `<small class="late-t">متأخرة ${lateLabel(lateN)}</small>` : ''}</a>
        <a class="card tile" href="#/history"><small class="muted">الفترات المنجزة</small><div class="big-num">${ar(done)}</div><b class="muted">من ${ar(total)}</b></a>
      </div>`;
  }

  return `<div class="page-pad">
    <header class="home-top">
      <div class="brand"><img src="icons/icon.svg" alt=""><span>تعاهُد</span></div>
      <div class="pill-group">
        <a class="cbtn ${dueMistakes().length ? 'warn' : ''}" href="#/mistakes" aria-label="أخطائي">${icon('alert')}</a>
        <a class="cbtn" href="#/history" aria-label="السجل">${icon('cal')}</a>
      </div>
    </header>
    ${sync.conflict ? `<a class="note warn-note" href="#/sync">${icon('alertC')} حسابك فيه بيانات أخرى، اختر أيهما تريد الإبقاء عليه</a>` : ''}
    <h1 class="hero">مراجعات ${d === t ? 'اليوم' : 'يوم'}</h1>
    <div class="dateline">
      <button class="cbtn sm" data-act="day" data-d="-1" aria-label="اليوم السابق">${icon('chevR')}</button>
      <button class="dtxt" data-act="date-swap">${dateA} · ${dateB} ${icon('updown')}</button>
      <button class="cbtn sm" data-act="day" data-d="1" aria-label="اليوم التالي">${icon('chevL')}</button>
      ${d !== t ? '<button class="pill teal" data-act="day" data-d="0">اليوم</button>' : ''}
    </div>
    <div class="sec-h"><h2>للمراجعة</h2><span class="muted">${ar(doneN)} من ${ar(real.length || 0)} مكتملة</span></div>
    ${reviewHtml}
    ${d === t ? extraCards() : ''}
    <div class="sec-h"><h2>الحفظ</h2><a class="muted link" href="#/hifz">${ar(memToday ? 1 : 0)}/${ar(1)} اليوم ${icon('chevL')}</a></div>
    ${learnResumeCard()}
    ${memRow}
    ${prog}
  </div>${tabbar('home')}`;
};
// new-memorization items grouped per surah (in mushaf order) with their ranges merged
function groupNew(items) {
  const by = new Map();
  for (const it of items) { if (!by.has(it.s)) by.set(it.s, []); by.get(it.s).push(it); }
  return [...by.entries()].sort((x, y) => x[0] - y[0]).map(([s, its]) => {
    its.sort((x, y) => x.a - y.a || x.b - y.b);
    const ranges = [];
    for (const it of its) {
      const l = ranges[ranges.length - 1];
      if (l && it.a <= l[1] + 1) l[1] = Math.max(l[1], it.b); else ranges.push([it.a, it.b]);
    }
    return { s, items: its, label: `${surahName(s)} ${ranges.map(([x, y]) => (x === y ? ar(x) : `${ar(x)}–${ar(y)}`)).join('، ')}` };
  });
}
function newRow(grp, d) {
  const lefts = grp.items.map((it) => S.settings.newDays - diffDays(it.date, d));
  const lo = Math.min(...lefts), hi = Math.max(...lefts);
  const keys = grp.items.map((it) => `${d}:${it.id}`);
  const on = keys.every((k) => S.newDone[k]);
  const left = lo === hi ? dayWord(lo) : `${ar(lo)}–${ar(hi)} ${hi <= 10 ? 'أيام' : 'يومًا'}`;
  return `<div class="nrow">
    <span class="ricon gold">${icon('book')}</span>
    <span class="grow"><b>${grp.label}</b></span>
    <span class="pill gold">حديث · ${left}</span>
    <button class="check ${on ? 'on' : ''}" data-act="new-done" data-k="${keys.join(',')}" aria-label="تمت مراجعته">${on ? icon('check') : ''}</button>
  </div>`;
}

A.day = (el) => {
  const n = +el.dataset.d;
  homeDate = n === 0 ? null : addDays(homeDate || today(), n);
  if (homeDate === today()) homeDate = null;
  rerender();
};
A['date-swap'] = () => { S.settings.hijriFirst = !S.settings.hijriFirst; save(); rerender(); };
A['seg-done'] = (el) => {
  const k = el.dataset.key;
  const r = toggleDone(k);
  const msg = { 'not-last': 'يمكن إلغاء آخر فترة أكملتها اليوم فقط', 'out-of-order': 'أكمل الفترات بالترتيب', 'not-today': 'هذه الفترة ليست من أوراد اليوم' }[r];
  if (msg) { toast(msg); return; }
  closeSheet(true);
  if (current.path === 'home') rerender(); else go('home');
  if (S.done[k]) { toast('تقبّل الله ✓'); try { navigator.vibrate && navigator.vibrate(15); } catch (e) { /* unsupported */ } }
};
A['new-done'] = (el) => {
  const keys = el.dataset.k.split(',');
  const on = keys.every((k) => S.newDone[k]);
  for (const k of keys) { if (on) delete S.newDone[k]; else S.newDone[k] = 1; }
  save();
  if (sheetOpen()) A.daily(); else rerender();
};
A['open-seg'] = (el) => go(`reader?key=${el.dataset.key}&mode=${el.dataset.mode}`);

/* ================= daily sheet ================= */
A.daily = () => {
  const d = homeDate || today();
  const ps = dayPeriods(d) || [];
  const news = d < today() ? [] : activeNewItems(d);
  let firstOpen = d === today();
  const past = d < today();
  const rows = ps.map((p) => {
    if (p.postponed) {
      return `<div class="card prow postponed"><span class="diamond">${icon('undo')}</span><span class="grow"><b>${PERIOD_NAMES[p.p]}</b><small>أُجِّل الورد إلى الفترة التالية</small></span><span class="pill red">مؤجَّل</span></div>`;
    }
    if (past) {
      return `<div class="card prow isdone"><span class="diamond">${icon('check')}</span><span class="grow"><b>${PERIOD_NAMES[p.p]}</b><small>${segFirstLast(p.seg)}</small></span><span class="pcol"><small class="muted">${pagesLabel(segWeight(p.seg))} ص</small></span></div>`;
    }
    const locked = !p.done && !firstOpen;
    const isCur = !p.done && firstOpen;
    if (!p.done) firstOpen = false;
    const mis = mistakesIn(p.seg);
    return `<button class="card prow pc${p.p} ${locked ? 'locked' : ''} ${p.done ? 'isdone' : ''} ${isCur ? 'iscur' : ''}" data-act="${locked ? 'locked' : 'period-menu'}" data-key="${p.key}">
      <span class="diamond ${isCur ? 'cur' : ''}">${p.done ? icon('check') : locked ? icon('lock') : '<i></i>'}</span>
      <span class="grow"><b>${PERIOD_NAMES[p.p]}</b><small>${segFirstLast(p.seg)}</small></span>
      <span class="pcol">${isCur ? '<span class="pill lav">للمراجعة</span>' : ''}${p.done ? '<span class="pill teal">مكتملة</span>' : ''}${mis ? `<span class="pill red">${icon('alertC')} ${ar(mis)}</span>` : ''}<small class="muted">${pagesLabel(segWeight(p.seg))} ص</small></span>
    </button>`;
  }).join('');
  openSheet(`${groupNew(news).map((g) => `<div class="card">${newRow(g, d)}</div>`).join('')}
    <h3 class="sub">المراجعة</h3>${rows || '<p class="muted">لا توجد فترات.</p>'}
    ${d > today() ? '<p class="muted small">أوراد الأيام القادمة تقديرية: تتأخر إذا فات ورد قبلها.</p>' : ''}`, { title: 'يومي' });
};
A.locked = () => toast('أكمل الفترة السابقة أولًا');
A['period-menu'] = (el) => {
  const k = el.dataset.key;
  const done = !!S.done[k];
  const d = homeDate || today();
  const p = (dayPeriods(d) || []).find((x) => x.key === k);
  if (!p || p.postponed) return;
  openSheet(`<div class="parts big">${segParts(p.seg).map((x) => `<div>${partLabel(x)}</div>`).join('')}</div>
    <p class="muted">${pagesLabel(segWeight(p.seg))} صفحة ${minutesLabel(segWeight(p.seg))}</p>
    <button class="btn lav wide" data-act="seg-done" data-key="${k}">${done ? `${icon('undo')} إلغاء الإكمال` : `${icon('check')} تحديد كمكتمل`}</button>
    <div class="two">
      <button class="btn ghost" data-act="open-seg" data-key="${k}" data-mode="test">${icon('brain')} تسميع ذاتي</button>
      <button class="btn ghost" data-act="open-seg" data-key="${k}" data-mode="read">${icon('book')} قراءة في المصحف</button>
    </div>`, { title: PERIOD_NAMES[p.p], cls: `pc${p.p}` });
};

/* ================= reader (mushaf) ================= */
let readerCleanup = null;
let R = null; // reader state

function segByKey(key) {
  const [n, idx] = key.split(':').map(Number);
  const c = S.cycles.find((x) => x.n === n);
  return c ? { c, idx, seg: c.segs[idx] || [], p: idx % c.periods } : null;
}

V.mushaf = (q) => readerShell({ mode: 'browse', page: +(q.p || S.lastPage || 1) });
V.mushaf.after = () => readerAfter();
V.reader = (q) => {
  const sb = segByKey(q.key || '');
  if (q.pg) { // a weak page to strengthen
    const pg = Math.min(604, Math.max(1, +q.pg));
    return readerShell({ mode: q.mode === 'test' ? 'test' : 'read', weak: pg, seg: [[firstGidOfPage(pg), pg === 604 ? META.total : firstGidOfPage(pg + 1) - 1]] });
  }
  if (!sb) return readerShell({ mode: 'browse', page: S.lastPage || 1 });
  return readerShell({ mode: q.mode === 'test' ? 'test' : 'read', key: q.key, seg: sb.seg, title: PERIOD_NAMES[sb.p], p: sb.p });
};
V.reader.after = () => readerAfter();
V.mistake = (q) => readerShell({ mode: 'browse', page: pageOf(+q.g), focus: +q.g });
V.mistake.after = () => readerAfter();

// the "mark as done" target of the open reader: a review period or a weak page
const rDone = () => (R.weak ? (S.weakDone[today()] || []).includes(R.weak) : !!S.done[R.key]);
const rDoneAttr = () => (R.weak ? `data-act="weak-done" data-p="${R.weak}"` : `data-act="seg-done" data-key="${R.key}"`);
function readerShell(opts) {
  R = { ...opts, order: new Map(), list: [], revealed: 0, hint: 0, sessionMistakes: 0 };
  if (opts.seg) {
    for (const [a, b] of opts.seg) for (let g = a; g <= b; g++) { R.order.set(g, R.list.length); R.list.push(g); }
    R.revealed = opts.mode === 'test' ? 1 : R.list.length;
  }
  const isBrowse = opts.mode === 'browse';
  let bar;
  if (opts.mode === 'test') {
    bar = `<div class="rbar">
      <button class="fab teal" data-act="t-next" aria-label="الآية التالية">${icon('chevL')}</button>
      <button class="fab" data-act="t-hint" aria-label="تلميح">${icon('bulb', 'gold')}<em class="mini" data-act="t-audio">${icon('speaker')}</em></button>
      <button class="counter" data-act="t-jump"></button>
      <button class="fab" data-act="t-menu" aria-label="المزيد">${icon('dots')}<em class="badge" hidden></em></button>
    </div>`;
  } else if (opts.mode === 'learn') {
    bar = '<div class="lpanel" id="lpanel"></div>';
  } else if (opts.mode === 'read') {
    bar = `<div class="rbar"><button class="btn lav grow" ${rDoneAttr()}>${rDone() ? 'مكتملة ✓ (إلغاء)' : `${icon('check')} تحديد كمكتمل`}</button>
      <button class="fab" data-act="play-range" aria-label="استماع">${icon('speaker')}</button></div>`;
  } else {
    bar = `<div class="rbar browse">
      <button class="fab" data-act="pg" data-d="1" aria-label="الصفحة التالية">${icon('chevL')}</button>
      <button class="counter" data-act="index"></button>
      <button class="fab" data-act="pg" data-d="-1" aria-label="الصفحة السابقة">${icon('chevR')}</button>
    </div>`;
  }
  return `<div class="reader ${opts.mode} ${opts.p !== undefined ? `pc${opts.p}` : ''}">
    ${isBrowse ? '' : `<button class="cbtn close" data-act="back" aria-label="إغلاق">${icon('x')}</button>`}
    ${!isBrowse && S.settings.pageFlip ? '<div class="pgind" id="pgind"></div>' : ''}
    <div class="pages ${!isBrowse && S.settings.pageFlip ? 'paged' : ''}" id="pages"><div class="loading">جارٍ تحميل المصحف…</div></div>
    ${bar}
  </div>${isBrowse ? tabbar('mushaf') : ''}`;
}

async function readerAfter() {
  const host = document.getElementById('pages');
  const pages = R.seg ? pagesForRanges(R.seg) : [R.page];
  const counter = new Map();
  if (R.seg) {
    // continue word counters for ayahs that started on a previous page
    const first = pages[0];
    if (first > 1) { try { const prev = await buildPage(first - 1, counter); prev.remove(); } catch (e) { /* ignore */ } }
  }
  let els;
  try {
    els = [];
    for (const p of pages) els.push(await buildPage(p, counter));
  } catch (e) {
    host.innerHTML = `<div class="loading err">تعذّر تحميل خط المصحف. تأكد من الاتصال بالإنترنت ثم أعد المحاولة.<br><button class="btn ghost" data-act="reload">إعادة المحاولة</button></div>`;
    return;
  }
  if (!host.isConnected) return;
  host.innerHTML = '';
  els.forEach((e) => host.appendChild(e));
  R.els = els;
  if (R.mode === 'browse') { S.lastPage = R.page; save(); }
  layoutReader();
  // horizontal page flipping: keep the page indicator in step with the visible page
  const paged = host.classList.contains('paged');
  const ind = document.getElementById('pgind');
  const updInd = () => {
    if (!ind) return;
    const i = Math.min(els.length - 1, Math.round(Math.abs(host.scrollLeft) / (host.clientWidth || 1)));
    ind.innerHTML = `صفحة ${ar(els[i].dataset.p)}${els.length > 1 ? ` <span class="muted">(${ar(i + 1)} من ${ar(els.length)})</span>` : ''}`;
  };
  if (paged) { host.addEventListener('scroll', updInd, { passive: true }); updInd(); }
  const onResize = () => layoutReader();
  window.addEventListener('resize', onResize);
  // swipe for browse mode
  let sx = null, sy = null;
  const ts = (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; };
  const te = (e) => {
    if (sx === null || R.mode !== 'browse') return;
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) A.pg({ dataset: { d: dx > 0 ? 1 : -1 } });
    sx = null;
  };
  host.addEventListener('touchstart', ts, { passive: true });
  host.addEventListener('touchend', te);
  const onKey = (e) => {
    if (R.mode === 'browse' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) A.pg({ dataset: { d: e.key === 'ArrowLeft' ? 1 : -1 } });
    if (R.mode === 'test' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); A['t-next'](); }
    else if (R.mode === 'learn' && e.key === 'Enter' && !sheetOpen()) { e.preventDefault(); A['learn-ok'](); }
    else if (paged && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); flipPage(e.key === 'ArrowLeft' ? 1 : -1); }
  };
  window.addEventListener('keydown', onKey);
  readerCleanup = () => { window.removeEventListener('resize', onResize); window.removeEventListener('keydown', onKey); stopAudio(); };
  if (R.focus) scrollToAyah(R.focus);
  else if (R.mode === 'test') scrollToAyah(R.list[0]);
  else if (R.mode === 'learn') scrollToAyah(R.list[S.learn.i]);
  else if (R.seg) scrollToAyah(R.list[0]);
}

function layoutReader() {
  if (!R || !R.els) return;
  for (const el of R.els) fitPage(el);
  refreshReader();
}
function refreshReader() {
  if (!R || !R.els) return;
  const st = S.settings;
  for (const el of R.els) {
    if (R.mode === 'learn') applyHidden(el, learnHidden);
    if (R.mode === 'test') {
      applyHidden(el, (g, k) => {
        const i = R.order.get(g);
        if (i === undefined) return false;
        if (i < R.revealed) return false;
        if (i === R.revealed && k <= R.hint) return false;
        return true;
      });
    }
    el.querySelectorAll('.w').forEach((s) => s.classList.toggle('out', !!R.seg && !R.order.has(+s.dataset.g)));
    decorate(el, (g) => {
      const cls = [];
      if (st.showMistakes && hasMistake(g)) cls.push('mis');
      if (R.mode === 'read' && st.highlightReview && R.order.has(g)) cls.push('rev');
      if (R.mode === 'test' && R.order.get(g) === R.revealed - 1) cls.push('cur');
      if (R.mode === 'learn' && S.learn && R.order.get(g) === S.learn.i && !['link', 'whole'].includes(S.learn.ph)) cls.push('cur');
      if (R.focus === g) cls.push('focus');
      return cls.join(' ');
    });
  }
  const c = document.querySelector('.reader .counter');
  if (c) {
    if (R.mode === 'test') c.textContent = `${ar(R.revealed)} / ${ar(R.list.length)}`;
    else if (R.mode === 'browse') c.textContent = `صفحة ${ar(R.page)}`;
  }
  if (R.mode === 'learn') learnPanel();
  const b = document.querySelector('.reader .badge');
  if (b) { b.hidden = !R.sessionMistakes; b.textContent = ar(R.sessionMistakes); }
}
function flipPage(d) {
  const host = document.getElementById('pages');
  if (!host) return;
  host.scrollBy({ left: -d * host.clientWidth, behavior: 'smooth' }); // RTL: next page is to the left
}
function scrollToAyah(g) {
  const s = document.querySelector(`.reader .w[data-g="${g}"]`);
  if (!s) return;
  const host = document.getElementById('pages');
  if (host && host.classList.contains('paged')) {
    const pg = s.closest('.mpage');
    const hr = host.getBoundingClientRect(), pr = pg.getBoundingClientRect();
    if (Math.abs(pr.left - hr.left) > 4) host.scrollBy({ left: pr.left - hr.left, behavior: 'smooth' });
  }
  const r = s.getBoundingClientRect();
  if (r.top < 70 || r.bottom > window.innerHeight - 120) window.scrollTo({ top: window.scrollY + r.top - window.innerHeight * 0.35, behavior: 'smooth' });
}

A.pg = (el) => {
  const p = Math.min(604, Math.max(1, R.page + +el.dataset.d));
  if (p === R.page) return;
  history.replaceState(null, '', `#/mushaf?p=${p}`);
  current = { path: 'mushaf', q: { p } };
  render();
};
A.reload = () => render();
A.index = () => {
  let h = '<div class="idx-tabs"><input id="gopage" type="number" min="1" max="604" inputmode="numeric" placeholder="رقم الصفحة"><button class="btn primary" data-act="gopage">انتقال</button></div><div class="idx-list">';
  for (let s = 1; s <= 114; s++) h += `<button class="irow" data-act="gosurah" data-s="${s}"><span class="num">${ar(s)}</span><b class="grow">${surahName(s)}</b><small class="muted">${ayahWord(ayahCount(s))} · ص ${ar(surahStartPage(s))}</small></button>`;
  openSheet(h + '</div>', { title: 'الفهرس', cls: 'tall' });
};
A.gopage = () => { const v = +document.getElementById('gopage').value; if (v >= 1 && v <= 604) { closeSheet(true); go(`mushaf?p=${v}`); } };
A.gosurah = (el) => { closeSheet(true); go(`mushaf?p=${surahStartPage(+el.dataset.s)}`); };

// test-mode actions
A['t-next'] = () => {
  if (!R || R.mode !== 'test') return;
  if (R.revealed < R.list.length) { R.revealed++; R.hint = 0; refreshReader(); scrollToAyah(R.list[R.revealed - 1]); }
  if (R.revealed >= R.list.length) finishTest();
};
A['t-hint'] = (el, e) => {
  if (e && e.target.closest('[data-act="t-audio"]')) return;
  if (R.revealed >= R.list.length) return;
  const g = R.list[R.revealed];
  R.hint++;
  if (R.hint >= META.ayahWords[g - 1]) { A['t-next'](); return; }
  refreshReader();
  scrollToAyah(g);
};
A['t-audio'] = () => {
  const g = R.list[Math.min(R.revealed, R.list.length - 1)];
  playAyahs([g], S.settings.ayahRepeat);
};
A['t-menu'] = () => {
  const g = R.list[Math.max(0, R.revealed - 1)];
  const [s, a] = fromGid(g);
  openSheet(`
    <button class="mrow" data-act="t-mistake">${icon('alertC')} ${hasMistake(g) ? 'إزالة الخطأ من' : 'تسجيل خطأ في'} ${surahName(s)} ${ar(a)}</button>
    <button class="mrow" data-act="t-prev">${icon('undo')} الرجوع آية</button>
    <button class="mrow" data-act="t-all">${icon('eye')} إظهار الكل</button>
    <button class="mrow" data-act="t-restart">${icon('undo')} إعادة التسميع من البداية</button>
    <button class="mrow" data-act="play-range">${icon('speaker')} استماع للمقطع</button>
    <button class="mrow" ${rDoneAttr()}>${icon('check')} ${rDone() ? 'إلغاء الإكمال' : R.weak ? 'تحديد التقوية كمكتملة' : 'تحديد الفترة كمكتملة'}</button>`);
};
A['t-mistake'] = () => {
  const g = R.list[Math.max(0, R.revealed - 1)];
  const added = toggleMistake(g);
  R.sessionMistakes += added ? 1 : -1;
  if (R.sessionMistakes < 0) R.sessionMistakes = 0;
  closeSheet(); refreshReader();
  toast(added ? 'سُجّل الخطأ' : 'أُزيل الخطأ');
};
A['t-prev'] = () => { R.revealed = Math.max(1, R.revealed - 1); R.hint = 0; closeSheet(); refreshReader(); };
A['t-all'] = () => { R.revealed = R.list.length; closeSheet(); refreshReader(); };
A['t-restart'] = () => { R.revealed = 1; R.hint = 0; closeSheet(); refreshReader(); window.scrollTo({ top: 0 }); };
A['t-jump'] = () => A['t-menu']();
function finishTest() {
  setTimeout(() => openSheet(`<div class="done-sheet ${R.p !== undefined ? `pc${R.p}` : ''}"><span class="okc">${icon('check')}</span><h2>أحسنت!</h2>
    ${R.sessionMistakes ? `<p class="muted">سجّلت ${ar(R.sessionMistakes)} ${R.sessionMistakes === 1 ? 'خطأ' : 'أخطاء'} في هذا التسميع.</p>` : ''}
    ${rDone() ? '' : `<button class="btn lav wide" ${rDoneAttr()}>${icon('check')} ${R.weak ? 'تحديد التقوية كمكتملة' : 'تحديد الفترة كمكتملة'}</button>`}
    <button class="btn primary wide" data-act="back">رجوع</button></div>`), 250);
}

// tapping words in the mushaf
function onWordTap(span) {
  if (!R) return;
  const g = +span.dataset.g;
  if (R.mode === 'test') {
    const i = R.order.get(g);
    if (i !== undefined && i >= R.revealed) { R.revealed = i + 1; R.hint = 0; refreshReader(); if (R.revealed >= R.list.length) finishTest(); return; }
  }
  if (!S.settings.recitationMode && R.mode === 'browse') return;
  const [s, a] = fromGid(g);
  openSheet(`<p class="muted center">${surahName(s)} · الآية ${ar(a)} · صفحة ${ar(pageOf(g))}</p>
    <button class="mrow" data-act="w-mistake" data-g="${g}">${icon('alertC')} ${hasMistake(g) ? 'إزالة من الأخطاء' : 'إضافة إلى أخطائي'}</button>
    <button class="mrow" data-act="w-play" data-g="${g}">${icon('speaker')} استماع للآية</button>
    ${simFor(g).length ? `<button class="mrow" data-act="sim" data-g="${g}">${icon('list')} المتشابهات (${ar(simFor(g).length)})</button>` : ''}`, { title: 'الآية' });
}
A['w-mistake'] = (el) => { const added = toggleMistake(+el.dataset.g); if (R && R.mode === 'test') R.sessionMistakes = Math.max(0, R.sessionMistakes + (added ? 1 : -1)); closeSheet(); refreshReader(); toast(added ? 'أُضيفت إلى أخطائي' : 'أُزيلت من أخطائي'); };
A['w-play'] = (el) => { closeSheet(); playAyahs([+el.dataset.g], S.settings.ayahRepeat); };
A['play-range'] = () => { closeSheet(); if (R && R.list.length) playAyahs(R.list, S.settings.ayahRepeat, S.settings.rangeRepeat); };

/* ================= audio ================= */
let audio = null, audioQueue = [];
function playAyahs(list, ayahRepeat = 1, rangeRepeat = 1, onEnd = null) {
  stopAudio();
  audioQueue = [];
  for (let r = 0; r < rangeRepeat; r++) for (const g of list) for (let i = 0; i < ayahRepeat; i++) audioQueue.push(g);
  audio = new Audio();
  const next = () => {
    if (!audioQueue.length) { stopAudio(); if (onEnd) onEnd(); return; }
    const g = audioQueue.shift();
    audio.src = audioUrl(S.settings.reciter, g);
    audio.play().catch(() => { toast('تعذّر تشغيل الصوت'); stopAudio(); });
  };
  audio.addEventListener('ended', next);
  audio.addEventListener('error', () => { toast('تعذّر تحميل الصوت'); stopAudio(); });
  next();
  showAudioBar();
}
function stopAudio() {
  if (audio) { audio.pause(); audio = null; }
  audioQueue = [];
  document.querySelector('.audiobar')?.remove();
}
function showAudioBar() {
  document.querySelector('.audiobar')?.remove();
  const b = document.createElement('div');
  b.className = 'audiobar';
  b.innerHTML = `${icon('speaker')}<span>جارٍ التشغيل…</span><button class="cbtn sm" data-act="stop-audio" aria-label="إيقاف">${icon('stop')}</button>`;
  document.body.appendChild(b);
}
A['stop-audio'] = () => stopAudio();

/* ================= memorization ================= */
V.hifz = () => {
  const pl = S.plan;
  const news = S.newItems.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
  let planCard;
  if (pl) {
    const pct = Math.round(((pl.next - 1) / ayahCount(pl.s)) * 100);
    planCard = `<a class="card plan" href="#/plan">
      <div class="row"><b>القرآن · ${surahName(pl.s)}</b>${pl.paused ? '<span class="pill gold">متوقفة</span>' : '<span class="pill teal">نشطة</span>'}${icon('chevL')}</div>
      <div class="muted">الاستئناف من ${surahName(pl.s)} ${ar(pl.next)} · ${planDailyLabel(pl)}</div>
      ${pl.unit === 'rub' ? `<small class="muted">${rubLabel(quarterOfGid(gid(pl.s, Math.min(pl.next, ayahCount(pl.s)))))}</small>` : ''}
      <div class="bar"><i style="width:${pct}%"></i></div>
      <small class="muted">السورة الحالية ${ar(pl.next - 1)}/${ar(ayahCount(pl.s))} آية</small>
    </a>`;
  } else {
    planCard = `<a class="card plan" href="#/plan"><div class="row"><b>لا توجد خطة حفظ</b>${icon('chevL')}</div><div class="muted">أنشئ خطة لتحديد نقطة البداية والكمية اليومية.</div></a>`;
  }
  const list = groupNew(news).map((g) => `<div class="card nitem grp-new"><div class="row"><b class="grow">${g.label}</b>
      <button class="cbtn sm" data-act="open-ayah" data-g="${gid(g.s, g.items[0].a)}" aria-label="فتح">${icon('book')}</button></div>
      ${g.items.map((it) => {
        const left = S.settings.newDays - diffDays(it.date, today());
        return `<div class="sub-item"><span class="grow"><span>${ar(it.a)}–${ar(it.b)}</span>
          <small class="muted">حُفظ ${shortFmt.format(parseKey(it.date))} · ${left > 0 ? `بقي ${dayWord(left)}` : 'ينضم للبرنامج'}</small></span>
          <button class="cbtn sm" data-act="del-new" data-id="${it.id}" aria-label="حذف">${icon('trash')}</button></div>`;
      }).join('')}</div>`).join('');
  const grads = S.graduated.slice(-5).reverse().map((it) => `<div class="mini-row">${surahName(it.s)} ${ar(it.a)}–${ar(it.b)} <span class="muted">· انضم ${shortFmt.format(parseKey(it.joined))}</span></div>`).join('');
  const week = Array.from({ length: 7 }, (_, i) => addDays(today(), i - 6));
  const maxv = Math.max(1, ...week.map((k) => S.memLog[k] || 0));
  const weekSum = week.reduce((n, k) => n + (S.memLog[k] || 0), 0);
  const learnTop = learnResumeCard() || (pl && !pl.paused && planGoal(pl) ? `<button class="btn lav wide big" data-act="learn-start" data-g1="${planGoal(pl)[0]}" data-g2="${planGoal(pl)[1]}">${icon('brain')} احفظ ورد اليوم · ${gRangeLabel(...planGoal(pl))}</button>` : '');
  return `<div class="page-pad">
    <header class="topbar"><span></span><h2>الحفظ</h2><div class="tb-right"><button class="cbtn" data-act="how" aria-label="كيف يعمل">${icon('info')}</button></div></header>
    ${planCard}
    ${learnTop}
    <a class="btn ${learnTop ? 'ghost' : 'primary big'} wide" href="#/register">${icon('plus')} تسجيل حفظ جديد</a>
    <div class="sec-h"><h2>آيات هذا الأسبوع</h2><span class="muted">${ar(weekSum)}</span></div>
    ${weekSum ? `<div class="card week">${week.map((k) => `<div><i style="height:${((S.memLog[k] || 0) / maxv) * 100}%"></i><small>${ar(S.memLog[k] || 0)}</small><span>${new Intl.DateTimeFormat('ar-EG', { weekday: 'narrow' }).format(parseKey(k))}</span></div>`).join('')}</div>` : '<p class="muted pad">لم تسجّل حفظًا هذا الأسبوع بعد. ما تسجّله يظهر هنا يومًا بيوم.</p>'}
    <div class="sec-h"><h2>الجديد</h2><span class="muted">${ar(S.newItems.length)}</span></div>
    ${list || '<p class="muted pad">لا يوجد حفظ جديد قيد المراجعة اليومية.</p>'}
    ${grads ? `<div class="sec-h"><h2>انضم إلى برنامجك</h2></div><div class="card">${grads}</div>` : ''}
  </div>${tabbar('hifz')}`;
};
A['del-new'] = (el) => confirmSheet('حذف هذا المقطع من الحفظ الجديد؟', 'حذف', () => {
  S.newItems = S.newItems.filter((x) => x.id !== el.dataset.id); save(); closeSheet(true); rerender();
});
A['open-ayah'] = (el) => go(`mistake?g=${el.dataset.g}`);
A.how = () => openSheet(`<p class="muted">كل مقطع تحفظه يمرّ بثلاث مراحل، كما في الطريقة المعروفة للحفظ.</p>
  <div class="stage teal"><b>١ · المقطع الجديد</b><p>كل يوم يقترح عليك التطبيق ما يلي حسب خطتك، وتسجّل ما حفظته فعلًا: كلّه أو بعضه أو أكثر.</p></div><div class="arrow">↓</div>
  <div class="stage gold"><b>٢ · الجديد</b><p>يعود المقطع كل يوم حتى يُراجَع ${dayWord(S.settings.newDays)}.</p></div><div class="arrow">↓</div>
  <div class="stage gray"><b>٣ · القديم</b><p>تنضم الآيات إلى محفوظك وإلى برنامج مراجعتك من الدورة القادمة، وتوزَّع على أيام الدورة وفتراتها الخمس.</p></div>
  <h3 class="sub">جلسة الحفظ الموجّهة</h3>
  <p class="muted">أنجح طرق الحفظ تقوم على: الاستماع الصحيح أولًا، ثم التكرار نظرًا، ثم التسميع غيبًا، وربط كل آية بما قبلها، ثم تسميع المقطع كاملًا. وتتولّى الجلسة ذلك خطوة خطوة:</p>
  <ol class="muted lsteps">
    <li><b>استماع</b> للآية ${timesWord(S.settings.learnListen)} من قارئ متقن.</li>
    <li><b>نظرًا</b>: قراءتها من المصحف ${timesWord(S.settings.learnLook)}.</li>
    <li><b>غيبًا</b>: تُخفى الآية فتسمّعها ${timesWord(S.settings.learnRecite)} دون خطأ (الخطأ يُعيد العدّ).</li>
    <li><b>ربط</b>: تسميع من أول المقطع حتى الآية الحالية.</li>
    <li><b>المقطع كاملًا</b> غيبًا ${timesWord(S.settings.learnWhole)} متتالية، ثم يُسجَّل في «الجديد».</li>
  </ol>
  <p class="muted small">نصيحة: احفظ في وقت صفاء كبعد الفجر، والتزم مصحفًا واحدًا، وسمّع ورد الأمس قبل الحفظ الجديد، واقرأ الجديد في صلاتك.</p>
  <h3 class="sub">يوم في التبويب</h3><p class="muted">تعرض الرئيسية «الحفظ» ثم «للمراجعة» بهذا الترتيب: الفترة الحالية، ثم الجديد، ثم بقية فترات اليوم.</p>`, { title: 'كيف يعمل الحفظ' });

/* quarters (أرباع الحزب) */
const RUB_NAMES = ['الأول', 'الثاني', 'الثالث', 'الرابع'];
const qStart = (q) => META.quarters[q - 1];
const qEnd = (q) => META.quarters[q] - 1;
const rubLabel = (q) => `الحزب ${ar(Math.ceil(q / 4))} · الربع ${RUB_NAMES[(q - 1) % 4]}`;
const quarterWord = (n) => (n === 1 ? 'ربع' : n === 2 ? 'ربعان' : n === 4 ? 'حزب (٤ أرباع)' : n === 8 ? 'جزء من الحزبين (٨ أرباع)' : `${ar(n)} أرباع`);
function gRangeLabel(g1, g2) {
  const [s1, a1] = fromGid(g1), [s2, a2] = fromGid(g2);
  return s1 === s2 ? `${surahName(s1)} ${ar(a1)}–${ar(a2)}` : `${surahName(s1)} ${ar(a1)} ← ${surahName(s2)} ${ar(a2)}`;
}
// today's suggested portion of a plan as [g1, g2], or null when free
function planGoal(pl) {
  if (!pl || !pl.daily) return null;
  const g1 = gid(pl.s, Math.min(pl.next, ayahCount(pl.s)));
  if (pl.unit === 'rub') return [g1, qEnd(Math.min(240, quarterOfGid(g1) + pl.daily - 1))];
  return [g1, Math.min(gid(pl.s, ayahCount(pl.s)), g1 + pl.daily - 1)];
}
const planDailyLabel = (pl) => (!pl.daily ? 'حرّ · على راحتك' : pl.unit === 'rub' ? `${quarterWord(pl.daily)} يوميًا` : `${ayahWord(pl.daily)} يوميًا`);

// first ayah after everything memorized (old + new); if that is past An-Nas, the first gap
function nextToMemorize() {
  const have = (g) => isKnownGid(g) || S.newItems.some((it) => g >= gid(it.s, it.a) && g <= gid(it.s, it.b));
  let last = 0;
  for (const [, b] of knownRangesGid(null)) last = Math.max(last, b);
  for (const it of S.newItems) last = Math.max(last, gid(it.s, it.b));
  let g = last + 1;
  if (g > META.total) { g = 1; while (g <= META.total && have(g)) g++; }
  return g > META.total ? [1, 1] : fromGid(g);
}

// plan
let planForm = null;
V.plan = () => {
  const pl = S.plan;
  if (!planForm) { const [ns, na] = nextToMemorize(); planForm = pl ? { unit: 'ayah', ...pl } : { s: ns, next: na, daily: 0, paused: false, dir: 1, unit: 'ayah' }; }
  const f = planForm;
  return `<div class="page-pad">${topbar(pl ? `القرآن · ${surahName(f.s)}` : 'خطة حفظ جديدة')}
    <div class="card form">
      <label class="frow"><span><b>الاستئناف من</b><small class="muted">من هنا يبدأ الجزء التالي</small></span>
        <select data-act-change="plan-surah">${surahOptions(f.s)}</select></label>
      <div class="frow"><span>الآية</span>${stepper('plan-next', ar(f.next), { min: f.next <= 1, max: f.next >= ayahCount(f.s) })}</div>
      <div class="frow"><span>اتجاه الحفظ بعد ختم السورة</span>
        <select data-act-change="plan-dir"><option value="1" ${f.dir !== -1 ? 'selected' : ''}>السورة التالية</option><option value="-1" ${f.dir === -1 ? 'selected' : ''}>السورة السابقة (من جزء عمّ)</option></select></div>
    </div>
    <div class="card form"><div class="frow"><span>السورة الحالية</span><span class="muted">${ar(f.next - 1)}/${ar(ayahCount(f.s))} آية</span></div>
      <div class="frow"><span>الربع الحالي</span><span class="muted">${rubLabel(quarterOfGid(gid(f.s, Math.min(f.next, ayahCount(f.s)))))}</span></div></div>
    <h3 class="sub">مقدار الحفظ اليومي</h3>
    <div class="seg"><button class="${f.unit !== 'rub' ? 'on' : ''}" data-act="plan-unit" data-u="ayah">بالآيات</button><button class="${f.unit === 'rub' ? 'on' : ''}" data-act="plan-unit" data-u="rub">بالأرباع</button></div>
    <div class="card slider-card">
      <div class="sv">${f.daily ? (f.unit === 'rub' ? quarterWord(f.daily) : ayahWord(f.daily)) : 'حرّ · على راحتك'}</div>
      <small class="muted">${f.daily ? (f.unit === 'rub' ? `اليوم: ${gRangeLabel(...planGoal(f))}. يكتمل الربع الحالي ثم ما بعده.` : 'يقترح عليك التطبيق هذا القدر كل يوم.') : 'احفظ كل يوم ما تشاء. في المصحف تُضاف الآية التالية مع تكرارك.'}</small>
      <input type="range" min="0" max="${f.unit === 'rub' ? 8 : 30}" value="${f.daily}" data-act-input="plan-daily" style="--v:${(f.daily / (f.unit === 'rub' ? 8 : 30)) * 100}%">
    </div>
    <button class="btn primary wide" data-act="plan-save">حفظ الخطة</button>
    ${pl ? `<div class="card"><button class="mrow" data-act="plan-pause">${pl.paused ? 'استئناف الخطة' : 'إيقاف الخطة مؤقتًا'}</button>
      <button class="mrow danger" data-act="plan-del">حذف الخطة</button></div>` : ''}
  </div>`;
};
V.plan.after = () => {};
A['plan-unit'] = (el) => { planForm.unit = el.dataset.u; planForm.daily = el.dataset.u === 'rub' ? (planForm.daily ? 1 : 0) : (planForm.daily ? 5 : 0); rerender(); };
A['plan-save'] = () => { S.plan = { ...planForm }; planForm = null; save(); toast('حُفظت الخطة'); go('hifz'); };
A['plan-pause'] = () => { S.plan.paused = !S.plan.paused; planForm = null; save(); rerender(); };
A['plan-del'] = () => confirmSheet('حذف خطة الحفظ؟ لن يُحذف ما سجّلته.', 'حذف الخطة', () => { S.plan = null; planForm = null; save(); closeSheet(true); go('hifz'); });

// register
let regForm = null;
V.register = () => {
  if (!regForm) {
    const pl = S.plan && !S.plan.paused ? S.plan : null;
    const [s, a] = pl ? [pl.s, Math.min(pl.next, ayahCount(pl.s))] : nextToMemorize();
    const g1 = gid(s, a);
    const mode = pl && pl.unit === 'rub' ? 'rub' : 'ayah';
    const b = pl && pl.daily && mode === 'ayah' ? Math.min(ayahCount(s), a + pl.daily - 1) : ayahCount(s);
    regForm = { mode, s, a, b, g1, q: quarterOfGid(g1), n: mode === 'rub' && pl.daily ? pl.daily : 1, off: 0, pre: true };
  }
  const f = regForm;
  const when = f.off === 0 ? 'اليوم' : f.off === -1 ? 'أمس' : `قبل ${dayWord(-f.off)}`;
  let body, count, label, openG;
  if (f.mode === 'rub') {
    const g2 = qEnd(Math.min(240, f.q + f.n - 1));
    count = g2 - f.g1 + 1;
    label = gRangeLabel(f.g1, g2);
    openG = f.g1;
    body = `<h3 class="sub">الربع</h3>
    <div class="card form">
      <div class="frow"><span><b>${rubLabel(f.q)}</b><small class="muted">يبدأ من ${gRangeLabel(qStart(f.q), qStart(f.q)).replace(/–.*/, '')}</small></span>${stepper('reg-q', ar(f.q), { min: f.q <= 1, max: f.q >= 240 })}</div>
      <div class="frow"><span>عدد الأرباع</span>${stepper('reg-n', quarterWord(f.n), { min: f.n <= 1, max: f.q + f.n - 1 >= 240 || f.n >= 8 })}</div>
    </div>
    <div class="card dd-range"><small class="muted">المقطع</small><div>من <b>${surahName(fromGid(f.g1)[0])} ${ar(fromGid(f.g1)[1])}</b> إلى <b>${surahName(fromGid(g2)[0])} ${ar(fromGid(g2)[1])}</b></div>
      ${f.g1 !== qStart(f.q) ? `<button class="link teal-t" data-act="reg-qstart">ابدأ من أول الربع</button>` : ''}</div>`;
  } else {
    count = f.b - f.a + 1;
    label = `${surahName(f.s)} ${ar(f.a)}–${ar(f.b)}`;
    openG = gid(f.s, f.a);
    body = `<h3 class="sub">السورة</h3>
    <div class="card"><select class="wide-sel" data-act-change="reg-surah">${surahOptions(f.s)}</select></div>
    <h3 class="sub">الآيات</h3>
    <div class="card form">
      <div class="frow"><span>من</span>${stepper('reg-a', ar(f.a), { min: f.a <= 1, max: f.a >= f.b })}</div>
      <div class="frow"><span>إلى</span>${stepper('reg-b', ar(f.b), { min: f.b <= f.a, max: f.b >= ayahCount(f.s) })}</div>
    </div>`;
  }
  return `<div class="page-pad">${topbar('تسجيل')}
    ${f.pre ? `<div class="note">${icon('info')} عُبّئ مسبقًا بما يلي. عدّله إن لزم.</div>` : ''}
    <div class="seg" style="margin-top:12px"><button class="${f.mode === 'ayah' ? 'on' : ''}" data-act="reg-mode" data-m="ayah">بالآيات</button><button class="${f.mode === 'rub' ? 'on' : ''}" data-act="reg-mode" data-m="rub">بالأرباع</button></div>
    ${body}
    <h3 class="sub">متى</h3>
    <div class="card form"><div class="frow"><span>${when}</span>${stepper('reg-off', when, { max: f.off >= 0, min: f.off <= -30 })}</div></div>
    <p class="muted small">${ayahWord(count)}. ستُراجَع كل يوم حتى ${dayWord(S.settings.newDays)} مراجعة.</p>
    <button class="card row-card" data-act="learn-start" data-g1="${openG}" data-g2="${openG + count - 1}"><span class="ricon teal">${icon('brain')}</span><span class="grow"><b>احفظه الآن بطريقة موجّهة</b><small class="muted">استماع ← نظرًا ← غيبًا ← ربط، ثم يُسجَّل تلقائيًا</small></span>${icon('chevL')}</button>
    <a class="card row-card" href="#/mushaf?p=${pageOf(openG)}"><span class="grow">فتح الموضع في المصحف</span>${icon('chevL')}</a>
    <div class="floating"><button class="btn primary big" data-act="reg-save">حفظ · ${label}</button></div>
  </div>`;
};
A['reg-mode'] = (el) => {
  const f = regForm;
  if (el.dataset.m === f.mode) return;
  if (el.dataset.m === 'rub') { f.g1 = gid(f.s, f.a); f.q = quarterOfGid(f.g1); f.n = 1; }
  else { [f.s, f.a] = fromGid(f.g1); f.b = Math.min(ayahCount(f.s), fromGid(Math.min(qEnd(f.q + f.n - 1), gid(f.s, ayahCount(f.s))))[1]); }
  f.mode = el.dataset.m; f.pre = false; rerender();
};
A['reg-qstart'] = () => { regForm.g1 = qStart(regForm.q); rerender(); };
A['reg-save'] = () => {
  const f = regForm;
  const dir = S.plan?.dir || 1;
  const date = addDays(today(), f.off);
  let lastS = f.s;
  if (f.mode === 'rub') {
    const parts = rangesToSurahParts([[f.g1, qEnd(Math.min(240, f.q + f.n - 1))]]);
    for (const p of parts) registerNew(p.s, p.a, p.b, date);
    lastS = parts[parts.length - 1].s;
  } else registerNew(f.s, f.a, f.b, date);
  if (S.plan && dir === -1 && S.plan.s === lastS + 1 && S.plan.next === 1) S.plan.s = Math.max(1, lastS - 1), save();
  regForm = null;
  toast('بارك الله لك ✓');
  go('hifz');
};

/* ================= guided memorization (جلسة الحفظ) ================= */
// Each ayah: listen → read looking (نظرًا) → recite from memory (غيبًا) → link it to the ayahs before it;
// then the whole portion from memory. Progress is kept in S.learn so a session can be resumed.
const LEARN_STEPS = [['listen', 'استماع'], ['look', 'نظرًا'], ['recite', 'غيبًا'], ['link', 'ربط']];
const timesWord = (n) => (n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتين' : `${ar(n)} مرات`);
function learnResumeCard() {
  const L = S.learn;
  if (!L) return '';
  const stepName = L.ph === 'whole' ? 'تسميع المقطع كاملًا' : `الآية ${ar(L.i + 1)} من ${ar(L.g2 - L.g1 + 1)}`;
  return `<a class="card row-card learn-card" href="#/learn"><span class="ricon lav">${icon('brain')}</span><span class="grow"><b>متابعة جلسة الحفظ</b><small class="muted">${gRangeLabel(L.g1, L.g2)} · ${stepName}</small></span>${icon('chevL')}</a>`;
}
function learnTarget(ph) {
  const st = S.settings;
  return { listen: 1, look: st.learnLook, recite: st.learnRecite, link: 1, whole: st.learnWhole }[ph] || 1;
}
function learnHidden(g, k) {
  const L = S.learn, i = R.order.get(g);
  if (!L || i === undefined) return false;
  if (i > L.i) return true; // ayahs not reached yet stay hidden
  if (R.peek) return false;
  if (L.ph === 'recite') return i === L.i && k > R.hint;
  if (L.ph === 'link' || L.ph === 'whole') return true;
  return false;
}
A['learn-start'] = (el) => {
  const g1 = +el.dataset.g1, g2 = +el.dataset.g2;
  if (!S.learn || S.learn.g1 !== g1 || S.learn.g2 !== g2) { S.learn = { g1, g2, i: 0, ph: 'listen', n: 0, date: today() }; save(); }
  closeSheet(true);
  go('learn');
};
V.learn = () => {
  const L = S.learn;
  if (!L) return V.hifz();
  return readerShell({ mode: 'learn', seg: [[L.g1, L.g2]] });
};
V.learn.after = () => { if (S.learn) readerAfter(); else V.hifz.after && V.hifz.after(); };

function learnPanel() {
  const host = document.getElementById('lpanel');
  const L = S.learn;
  if (!host || !L) return;
  const N = R.list.length, g = R.list[L.i], [s, a] = fromGid(g);
  const st = S.settings, target = learnTarget(L.ph);
  const chips = L.ph === 'whole'
    ? '<span class="lchip on">المقطع كاملًا</span>'
    : LEARN_STEPS.filter(([k]) => k !== 'link' || L.i > 0).map(([k, t]) => `<span class="lchip ${k === L.ph ? 'on' : ''}">${t}</span>`).join('');
  const title = L.ph === 'whole' ? `${gRangeLabel(L.g1, L.g2)}` : L.ph === 'link' ? `من أول المقطع حتى ${surahName(s)} ${ar(a)}` : `${surahName(s)} · الآية ${ar(a)}`;
  const tip = {
    listen: `استمع إلى الآية ${timesWord(st.learnListen)} بإنصات، وتابع بعينك في المصحف.`,
    look: 'اقرأها نظرًا بصوت مسموع وتأنٍّ وتجويد، وانتبه لأول كلمة وآخر كلمة.',
    recite: R.peek ? 'راجع الآية جيدًا ثم أخفِها وأعد المحاولة.' : 'أُخفيت الآية. سمّعها غيبًا ثم اكشفها وتحقق. التلميح يكشف كلمة.',
    link: R.peek ? 'راجع موضع الخطأ ثم أخفِ الآيات وأعد الربط.' : 'سمّع غيبًا من أول المقطع حتى هذه الآية، لتتصل بما قبلها.',
    whole: R.peek ? 'راجع موضع الخطأ ثم أخفِ المقطع وأعد.' : `سمّع المقطع كله غيبًا ${timesWord(target)} متتالية دون خطأ.`,
  }[L.ph];
  const dots = target > 1 ? `<span class="ldots">${Array.from({ length: target }, (_, j) => `<i class="${j < L.n ? 'on' : ''}"></i>`).join('')}</span>` : '';
  let btns;
  if (L.ph === 'listen') {
    btns = `<button class="btn ghost" data-act="learn-play">${icon('speaker')} استمع</button>
      <button class="btn primary grow" data-act="learn-ok">التالي ${icon('chevL')}</button>`;
  } else if (L.ph === 'look') {
    btns = `<button class="fab" data-act="learn-play" aria-label="استماع">${icon('speaker')}</button>
      <button class="btn primary grow" data-act="learn-ok">${icon('check')} قرأتها ${ar(L.n + 1)}/${ar(target)}</button>`;
  } else if (R.peek) {
    btns = `<button class="btn lav grow" data-act="learn-hide">${icon('eye')} أخفِها وأعد المحاولة</button>`;
  } else {
    btns = `<button class="btn ghost" data-act="learn-miss">${icon('x')} أخطأت</button>
      ${L.ph === 'recite' ? `<button class="fab" data-act="learn-hint" aria-label="تلميح">${icon('bulb', 'gold')}</button>` : ''}
      <button class="btn primary grow" data-act="learn-ok">${icon('check')} صحيحة${target > 1 ? ` ${ar(L.n + 1)}/${ar(target)}` : ''}</button>`;
  }
  host.innerHTML = `<div class="lhead"><span class="lchips">${chips}</span>
      ${L.ph !== 'whole' && simFor(g).length ? `<button class="pill gold" data-act="sim" data-g="${g}">${icon('alertC')} متشابهات</button>` : ''}
      <span class="muted small">${L.ph === 'whole' ? ayahWord(N) : `${ar(L.i + 1)} / ${ar(N)}`}</span>
      <button class="cbtn sm" data-act="learn-menu" aria-label="المزيد">${icon('dots')}</button></div>
    <b class="ltitle">${title}</b>${dots}
    <p class="ltip">${tip}</p>
    <div class="lbtns">${btns}</div>`;
}
function learnUpdate() {
  save();
  refreshReader();
  const L = S.learn;
  if (L) scrollToAyah(R.list[L.ph === 'link' || L.ph === 'whole' ? 0 : L.i]);
}
function learnAdvance() {
  const L = S.learn, N = R.list.length;
  L.n = 0; R.hint = 0; R.peek = false;
  const nextAyah = () => {
    if (L.i < N - 1) { L.i++; L.ph = 'listen'; learnUpdate(); A['learn-play'](); }
    else if (N > 1) { L.ph = 'whole'; learnUpdate(); toast('حفظت آيات المقطع، بقي تسميعه كاملًا'); }
    else { L.ph = 'whole'; save(); learnFinish(); }
  };
  if (L.ph === 'listen') L.ph = 'look';
  else if (L.ph === 'look') L.ph = 'recite';
  else if (L.ph === 'recite') { if (L.i > 0) L.ph = 'link'; else return nextAyah(); }
  else if (L.ph === 'link') return nextAyah();
  else if (L.ph === 'whole') return learnFinish();
  learnUpdate();
}
A['learn-ok'] = () => {
  const L = S.learn;
  if (!L || !R || R.mode !== 'learn' || R.peek) return;
  stopAudio();
  if (L.ph === 'listen') return learnAdvance();
  if (L.ph === 'recite' && R.hint) { R.hint = 0; learnUpdate(); toast('أعدها دون تلميح لتُحتسب'); return; }
  L.n++;
  try { navigator.vibrate && navigator.vibrate(10); } catch (e) { /* unsupported */ }
  if (L.n >= learnTarget(L.ph)) learnAdvance(); else learnUpdate();
};
A['learn-miss'] = () => { const L = S.learn; L.n = 0; R.hint = 0; R.peek = true; learnUpdate(); };
A['learn-hide'] = () => { R.peek = false; learnUpdate(); };
A['learn-hint'] = () => {
  const g = R.list[S.learn.i];
  R.hint++;
  if (R.hint >= META.ayahWords[g - 1]) { R.hint = 0; R.peek = true; S.learn.n = 0; }
  learnUpdate();
};
A['learn-play'] = () => {
  const L = S.learn;
  if (!L || !R || R.mode !== 'learn') return;
  closeSheet(true);
  if (L.ph === 'link' || L.ph === 'whole') { playAyahs(R.list.slice(0, L.i + 1), 1, 1); return; }
  const onEnd = L.ph === 'listen' ? () => { if (S.learn === L && L.ph === 'listen' && R && R.mode === 'learn') learnAdvance(); } : null;
  playAyahs([R.list[L.i]], L.ph === 'listen' ? S.settings.learnListen : 1, 1, onEnd);
};
A['learn-menu'] = () => {
  const L = S.learn;
  openSheet(`<button class="mrow" data-act="learn-play">${icon('speaker')} استماع</button>
    <button class="mrow" data-act="learn-redo">${icon('undo')} إعادة هذه الآية من الاستماع</button>
    ${L.i > 0 ? `<button class="mrow" data-act="learn-prev">${icon('chevR')} الآية السابقة</button>` : ''}
    ${L.ph !== 'whole' && R.list.length > 1 ? `<button class="mrow" data-act="learn-whole">${icon('chevL')} الانتقال إلى تسميع المقطع كاملًا</button>` : ''}
    <button class="mrow" data-act="learn-finish">${icon('check')} إنهاء الجلسة وتسجيل الحفظ</button>
    <button class="mrow danger" data-act="learn-cancel">${icon('trash')} إلغاء الجلسة</button>`, { title: 'جلسة الحفظ' });
};
A['learn-redo'] = () => { closeSheet(true); Object.assign(S.learn, { ph: 'listen', n: 0 }); R.hint = 0; R.peek = false; learnUpdate(); };
A['learn-prev'] = () => { closeSheet(true); Object.assign(S.learn, { i: S.learn.i - 1, ph: 'look', n: 0 }); R.hint = 0; R.peek = false; learnUpdate(); };
A['learn-whole'] = () => { closeSheet(true); Object.assign(S.learn, { i: R.list.length - 1, ph: 'whole', n: 0 }); R.hint = 0; R.peek = false; learnUpdate(); };
A['learn-finish'] = () => { closeSheet(true); learnFinish(); };
A['learn-cancel'] = () => confirmSheet('إلغاء جلسة الحفظ؟ لن يُسجَّل شيء.', 'إلغاء الجلسة', () => { S.learn = null; save(); closeSheet(true); go('hifz'); });
function learnFinish() {
  const L = S.learn;
  // register only the ayahs actually reached in this session
  const last = L.ph === 'whole' ? L.g2 : L.ph === 'link' ? R.list[L.i] : R.list[L.i] - 1;
  stopAudio();
  setTimeout(() => openSheet(`<div class="done-sheet"><span class="okc">${icon('check')}</span><h2>${L.ph === 'whole' ? 'أتممت الحفظ، بارك الله لك' : 'إنهاء الجلسة'}</h2>
    ${last >= L.g1 ? `<p class="muted">${gRangeLabel(L.g1, last)}</p>
      <p class="muted small">يُسجَّل في الحفظ الجديد ويُراجَع كل يوم ${dayWord(S.settings.newDays)}، ثم ينضم إلى برنامج المراجعة.</p>
      <button class="btn primary wide" data-act="learn-save" data-g2="${last}">${icon('check')} تسجيل الحفظ</button>`
    : '<p class="muted">لم تُكمل حفظ أي آية بعد.</p>'}
    <button class="btn ghost wide" data-act="close-sheet">متابعة الجلسة</button></div>`), 200);
}
A['learn-save'] = (el) => {
  const L = S.learn, g2 = +el.dataset.g2;
  for (const p of rangesToSurahParts([[L.g1, g2]])) registerNew(p.s, p.a, p.b, today());
  const dir = S.plan?.dir || 1;
  const lastS = fromGid(g2)[0];
  if (S.plan && dir === -1 && S.plan.s === lastS + 1 && S.plan.next === 1) S.plan.s = Math.max(1, lastS - 1);
  S.learn = g2 < L.g2 ? { g1: g2 + 1, g2: L.g2, i: 0, ph: 'listen', n: 0, date: today() } : null;
  save();
  closeSheet(true);
  toast('بارك الله لك ✓');
  go('hifz');
};

/* ================= mistakes ================= */
const openGroups = new Set();
V.mistakes = () => {
  const by = new Map();
  for (const m of S.mistakes) { const [s] = fromGid(m.g); if (!by.has(s)) by.set(s, []); by.get(s).push(m); }
  const keys = [...by.keys()].sort((a, b) => a - b);
  const html = keys.map((s) => {
    const items = by.get(s).sort((a, b) => a.g - b.g);
    const open = openGroups.has(s);
    return `<button class="grp ${open ? 'open' : ''}" data-act="grp" data-s="${s}">${icon(open ? 'chevD' : 'chevL')}<span class="grow">${ar(s)}. ${surahName(s)}</span><span class="pill teal">${ar(items.length)}</span></button>
      ${open ? items.map((m) => {
        const [, a] = fromGid(m.g);
        return `<div class="card mcard"><div class="row"><span class="pill teal">${ar(s)}:${ar(a)}</span><span class="muted">صفحة ${ar(pageOf(m.g))}</span>
          <span class="grow"></span>
          ${simFor(m.g).length ? `<button class="pill gold" data-act="sim" data-g="${m.g}">متشابهات ${ar(simFor(m.g).length)}</button>` : ''}
          <button class="cbtn sm" data-act="del-mis" data-g="${m.g}" aria-label="حذف">${icon('x')}</button></div>
          <small class="muted mstage">${stageLabel(m)} · ${misDue(m) ? '<b class="red-t">مستحقة اليوم</b>' : `المراجعة ${dueLabel(m)}`}${m.lapses ? ` · نُسيت ${ar(m.lapses)}×` : ''}</small>
          <a class="ayah-glyphs" href="#/mistake?g=${m.g}" data-ayah="${m.g}"><span class="muted">…</span></a></div>`;
      }).join('') : ''}`;
  }).join('');
  const due = dueMistakes().length;
  const weak = [...pageWeakness().entries()].filter(([, v]) => v >= 2).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 5);
  const head = S.mistakes.length || S.misDone.length ? `
    ${due ? `<a class="btn lav wide big" href="#/misrev">${icon('undo')} راجع أخطاء اليوم · ${ar(due)}</a>` : `<div class="note">${icon('check')} لا أخطاء مستحقة اليوم${S.mistakes.length ? ` · القادمة ${dueLabel(S.mistakes.slice().sort((a, b) => ((a.due || a.date) < (b.due || b.date) ? -1 : 1))[0])}` : ''}</div>`}
    <div class="stats3 card"><div><b>${ar(S.mistakes.length)}</b><small>قيد المراجعة</small></div><div><b>${ar(due)}</b><small>مستحقة اليوم</small></div><div><b>${ar(S.misDone.length)}</b><small>أتقنتها</small></div></div>
    <p class="muted small">كل خطأ يُراجَع بعد ${MIS_STEPS.map((n) => ar(n)).join('، ')} يومًا كلما سمّعته صحيحًا، فإذا تجاوز المرحلة الأخيرة خرج من أخطائك. وإذا أخطأت فيه عاد إلى البداية.</p>
    ${weak.length ? `<div class="sec-h"><h2>الصفحات الأضعف</h2></div><div class="card">${weak.map(([p, v]) => `<a class="nrow" href="#/reader?pg=${p}&mode=test"><span class="num">${ar(p)}</span><span class="grow"><b>صفحة ${ar(p)}</b><small class="muted">${pageRangeLabel(p)}</small></span><span class="pill red">${arNum(v)}</span>${icon('chevL')}</a>`).join('')}</div>` : ''}
    <div class="sec-h"><h2>حسب السورة</h2></div>` : '';
  return `<div class="page-pad">${topbar('أخطائي', { right: S.mistakes.length ? `<button class="cbtn" data-act="del-all-mis" aria-label="حذف الكل">${icon('trash', 'red')}</button>` : '' })}
    ${head}
    ${html || `<div class="empty">${icon('check', 'big')}<p>لا توجد أخطاء مسجّلة.</p><small class="muted">اضغط على أي آية في المصحف لإضافتها إلى أخطائك، أو سجّل الخطأ أثناء التسميع.</small></div>`}
  </div>`;
};
V.mistakes.after = () => {
  if (!SIM) loadSimilar().then(() => { if (current.path === 'mistakes') rerender(); }).catch(() => {});
  document.querySelectorAll('[data-ayah]').forEach(async (el) => {
    const g = +el.dataset.ayah;
    try { el.innerHTML = await ayahGlyphHtml(g); } catch (e) { el.innerHTML = '<span class="muted">تعذّر التحميل</span>'; }
  });
};
// mark: optional Set of word indices (0-based, words only) to highlight, as computed on the 1405 text
async function ayahGlyphHtml(g, mark = null) {
  if (EDITION === '1405') {
    const p = pageOf(g);
    await loadOldFont();
    let html = '', k = 0;
    for (const pp of p < 604 ? [p, p + 1] : [p]) {
      const d = await loadPage(pp);
      for (const l of d.l) for (const tk of l.t) {
        if (tk[0] !== g) continue;
        const f = featureCss(plainFeatures(tk));
        const cls = tk[1] === 'e' ? 'e' : mark && mark.has(k) ? 'df' : '';
        if (tk[1] !== 'e') k++;
        html += `<span class="${cls}"${f ? ` style='font-feature-settings:${f}'` : ''}>${esc(tk[2])}</span>`;
      }
    }
    return `<span class="old" style="font-family:'${OLD_FAMILY}'">${html}</span>`;
  }
  const p = pageOf(g);
  const pages = [p];
  if (p < 604) { const d2 = await loadPage(p + 1); if (d2.l.some((l) => l.c && l.a <= g && l.d.some((x) => l.a + x === g))) pages.push(p + 1); }
  let html = '', k = 0;
  if (mark && mark.n !== META.ayahWords[g - 1]) mark = null; // the two editions split this ayah differently
  for (const pp of pages) {
    const d = await loadPage(pp);
    await loadFont(d.f);
    let words = '';
    for (const l of d.l) {
      if (!l.c) continue;
      for (let i = 0; i < l.c.length; i++) {
        if (l.a + l.d[i] !== g) continue;
        const e = l.t[i] === 'e';
        words += `<span class="${e ? 'e' : mark && mark.has(k) ? 'df' : ''}">${glyph(l.c[i])}</span>`;
        if (!e) k++;
      }
    }
    html += `<span style="font-family:${fontFamily(d.f)}">${words}</span>`;
  }
  return html;
}
A.grp = (el) => { const s = +el.dataset.s; openGroups.has(s) ? openGroups.delete(s) : openGroups.add(s); rerender(); };
A['del-mis'] = (el) => { toggleMistake(+el.dataset.g); rerender(); };
A['del-all-mis'] = () => confirmSheet('حذف جميع الأخطاء المسجّلة؟', 'حذف الكل', () => { S.mistakes = []; save(); closeSheet(true); rerender(); });

/* ================= similar ayahs (المتشابهات) ================= */
let SIM = null, SIMP = null;
function loadSimilar() {
  if (!SIMP) {
    SIMP = fetch('data/similar.json').then((r) => r.json()).then((j) => {
      SIM = new Map();
      for (const [g, ...rest] of j.s) SIM.set(g, rest);
      return SIM;
    }).catch((e) => { SIMP = null; throw e; });
  }
  return SIMP;
}
const simFor = (g) => (SIM && SIM.get(g)) || [];
const DIAC = /[ً-ٰٟۖ-ۭـࣰ-ࣿ]/g;
const normWord = (w) => w.replace(DIAC, '').replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^ء-ي]/g, '');
// the words of an ayah, normalized, from the 1405 text
async function ayahWordsN(g) {
  const p = pageOf(g), out = [];
  for (const pp of p < 604 ? [p, p + 1] : [p]) {
    const d = await loadPage(pp, '1405');
    for (const l of d.l) for (const tk of l.t || []) if (tk[0] === g && tk[1] === 'w') out.push(normWord(tk[2]));
  }
  return out;
}
// indices of the words of b that are not part of the longest common subsequence with a
function diffMarks(a, b) {
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const keep = new Set();
  for (let i = 0, j = 0; i < n && j < m;) {
    if (a[i] === b[j]) { keep.add(j); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++;
  }
  const mark = new Set();
  for (let j = 0; j < m; j++) if (!keep.has(j)) mark.add(j);
  mark.n = m;
  return mark;
}
const ayahRef = (g) => { const [s, a] = fromGid(g); return `${surahName(s)} ${ar(a)}`; };
// html for the similar ayahs of g, the words that differ from g highlighted
async function similarHtml(g, { open = true } = {}) {
  await loadSimilar();
  const sims = simFor(g);
  if (!sims.length) return '';
  const base = await ayahWordsN(g);
  const rows = await Promise.all(sims.map(async (h) => {
    const mark = diffMarks(base, await ayahWordsN(h));
    return `<div class="simrow"><div class="row"><span class="pill teal">${ayahRef(h)}</span><span class="muted small">صفحة ${ar(pageOf(h))}</span>${mark.size || mark.n !== base.length ? '' : '<span class="pill sm">مطابقة تمامًا</span>'}
      ${open ? `<a class="cbtn sm" href="#/mistake?g=${h}" aria-label="فتح في المصحف">${icon('book')}</a>` : ''}</div>
      <div class="ayah-glyphs">${await ayahGlyphHtml(h, mark)}</div></div>`;
  }));
  return rows.join('');
}
A.sim = async (el) => {
  const g = +el.dataset.g;
  openSheet(`<div class="simrow base"><div class="row"><span class="pill gold">${ayahRef(g)}</span><span class="muted small">صفحة ${ar(pageOf(g))}</span></div>
    <div class="ayah-glyphs" id="simbase"><span class="muted">…</span></div></div>
    <p class="muted small">الكلمات المختلفة ملوّنة في كل آية مشابهة.</p><div id="simlist"><p class="muted">جارٍ التحميل…</p></div>`, { title: 'المتشابهات', cls: 'tall' });
  try {
    const [b, l] = await Promise.all([ayahGlyphHtml(g), similarHtml(g)]);
    const bEl = document.getElementById('simbase'), lEl = document.getElementById('simlist');
    if (bEl) bEl.innerHTML = b;
    if (lEl) lEl.innerHTML = l || '<p class="muted">لا توجد آيات مشابهة.</p>';
  } catch (e) { const lEl = document.getElementById('simlist'); if (lEl) lEl.innerHTML = '<p class="muted">تعذّر التحميل.</p>'; }
};

/* ================= mistakes review (spaced repetition) ================= */
let MR = null;
const stageLabel = (m) => `المرحلة ${ar((m.lv || 0) + 1)} من ${ar(MIS_STEPS.length)}`;
function dueLabel(m) {
  const n = diffDays(today(), m.due || m.date);
  return n <= 0 ? 'مستحقة اليوم' : n === 1 ? 'غدًا' : `بعد ${dayWord(n)}`;
}
V.misrev = () => {
  if (!MR) MR = { list: dueMistakes().map((m) => m.g), i: 0, shown: false, hint: 0, ok: 0, bad: 0, mastered: 0 };
  const top = topbar('مراجعة الأخطاء', { right: MR.i < MR.list.length ? `<span class="muted">${ar(MR.i + 1)} / ${ar(MR.list.length)}</span>` : '' });
  if (MR.i >= MR.list.length) {
    const next = S.mistakes.map((m) => m.due || m.date).sort()[0];
    return `<div class="page-pad">${top}<div class="done-sheet"><span class="okc">${icon('check')}</span>
      <h2>${MR.list.length ? 'أتممت مراجعة أخطائك' : 'لا أخطاء مستحقة اليوم'}</h2>
      ${MR.list.length ? `<div class="stats3 card"><div><b>${ar(MR.ok)}</b><small class="muted">صحيحة</small></div><div><b class="red-t">${ar(MR.bad)}</b><small class="muted">أخطأت</small></div><div><b>${ar(MR.mastered)}</b><small class="muted">أتقنتها</small></div></div>` : ''}
      ${next ? `<p class="muted">المراجعة القادمة ${next <= today() ? 'اليوم' : shortFmt.format(parseKey(next))}.</p>` : ''}
      <a class="btn primary wide" href="#/mistakes">أخطائي</a></div></div>`;
  }
  const g = MR.list[MR.i];
  const m = S.mistakes.find((x) => x.g === g) || { lv: 0 };
  const [s, a] = fromGid(g);
  const prev = a > 1 ? g - 1 : null;
  return `<div class="page-pad">${top}
    <div class="bar"><i style="width:${(MR.i / MR.list.length) * 100}%"></i></div>
    <div class="card mrcard">
      <div class="row"><span class="pill teal">${surahName(s)} ${ar(a)}</span><span class="muted small">صفحة ${ar(pageOf(g))}</span><span class="grow"></span><span class="pill">${stageLabel(m)}</span></div>
      ${prev ? `<small class="muted">ما قبلها</small><div class="ayah-glyphs dim" data-ayah="${prev}"><span class="muted">…</span></div>` : `<small class="muted">أول آية في سورة ${surahName(s)}</small>`}
      <small class="muted">${MR.shown ? 'الآية' : 'سمّع الآية التالية غيبًا، ثم اكشفها'}</small>
      <div class="ayah-glyphs mr-target ${MR.shown ? '' : 'cover'}" data-ayah="${g}" data-hint="${MR.hint}"><span class="muted">…</span></div>
    </div>
    ${MR.shown ? '<div id="mrsim"></div>' : ''}
    <div class="floating mrbar">${MR.shown
      ? `<button class="btn ghost grow" data-act="mr-ans" data-ok="0">${icon('x')} أخطأت</button><button class="btn primary grow" data-act="mr-ans" data-ok="1">${icon('check')} صحيحة</button>`
      : `<button class="fab" data-act="mr-play" aria-label="استماع">${icon('speaker')}</button><button class="fab" data-act="mr-hint" aria-label="تلميح">${icon('bulb', 'gold')}</button><button class="btn lav grow" data-act="mr-show">${icon('eye')} اكشف الآية</button>`}</div>
    <div style="height:110px"></div>
  </div>`;
};
V.misrev.after = () => {
  document.querySelectorAll('[data-ayah]').forEach(async (el) => {
    try {
      el.innerHTML = await ayahGlyphHtml(+el.dataset.ayah);
      const h = +(el.dataset.hint || 0);
      if (h) [...el.querySelectorAll('span > span:not(.e)')].slice(0, h).forEach((x) => x.classList.add('show'));
    } catch (e) { el.innerHTML = '<span class="muted">تعذّر التحميل</span>'; }
  });
  const host = document.getElementById('mrsim');
  if (host) {
    const g = MR.list[MR.i];
    similarHtml(g).then((h) => { if (h && host.isConnected) host.innerHTML = `<h3 class="sub">${icon('alertC')} انتبه للمتشابه</h3><div class="card">${h}</div>`; }).catch(() => {});
  }
};
A['mr-show'] = () => { MR.shown = true; rerender(); };
A['mr-hint'] = () => {
  const g = MR.list[MR.i];
  MR.hint = Math.min(MR.hint + 1, META.ayahWords[g - 1]);
  const el = document.querySelector('.mr-target');
  if (el) { el.dataset.hint = MR.hint; [...el.querySelectorAll('span > span:not(.e)')].slice(0, MR.hint).forEach((x) => x.classList.add('show')); }
};
A['mr-play'] = () => playAyahs([MR.list[MR.i]], S.settings.ayahRepeat);
A['mr-ans'] = (el) => {
  const ok = el.dataset.ok === '1' && !MR.hint; // a hinted recitation does not count as correct
  const r = reviewMistake(MR.list[MR.i], ok);
  if (ok) MR.ok++; else MR.bad++;
  if (r === 'mastered') { MR.mastered++; toast('أتقنتها ✓ خرجت من أخطائك'); }
  else if (el.dataset.ok === '1' && MR.hint) toast('استعنت بالتلميح فتُعاد غدًا');
  MR.i++; MR.shown = false; MR.hint = 0;
  stopAudio();
  rerender();
};

/* ================= weak pages ================= */
function pageRangeLabel(p) {
  const g1 = firstGidOfPage(p), g2 = p === 604 ? META.total : firstGidOfPage(p + 1) - 1;
  return gRangeLabel(g1, g2);
}
function weakRow(p, d = today()) {
  const on = (S.weakDone[d] || []).includes(p);
  const w = pageWeakness().get(p) || 0;
  return `<div class="nrow">
    <span class="ricon red">${icon('alertC')}</span>
    <span class="grow"><b>تقوية · صفحة ${ar(p)}</b><small class="muted">${pageRangeLabel(p)} · ضعف ${arNum(w)}</small></span>
    <a class="cbtn sm" href="#/reader?pg=${p}&mode=test" aria-label="تسميع">${icon('brain')}</a>
    <button class="check ${on ? 'on' : ''}" data-act="weak-done" data-p="${p}" aria-label="تمت التقوية">${on ? icon('check') : ''}</button>
  </div>`;
}
A['weak-done'] = (el) => {
  const p = +el.dataset.p;
  toggleWeakDone(p);
  const on = (S.weakDone[today()] || []).includes(p);
  closeSheet(true);
  if (current.path === 'reader') go('home'); else rerender();
  if (on) toast('قوّاك الله ✓');
};
// the extra daily cards on the home screen: due mistakes and pages to strengthen
function extraCards() {
  const due = dueMistakes().length;
  const weak = weakPagesFor();
  if (!due && !weak.length) return '';
  return `<div class="card extra">
    ${due ? `<a class="nrow" href="#/misrev"><span class="ricon red">${icon('undo')}</span><span class="grow"><b>مراجعة الأخطاء</b><small class="muted">${ar(due)} ${due === 1 ? 'آية مستحقة' : due === 2 ? 'آيتان مستحقتان' : 'آيات مستحقة'} اليوم</small></span>${icon('chevL')}</a>` : ''}
    ${weak.map((p) => weakRow(p)).join('')}
  </div>`;
}

/* ================= history ================= */
let histTab = 'cal', histMonth = null, histDay = null;
const weekdayFmt = new Intl.DateTimeFormat('ar-EG', { weekday: 'long' });
function dayDetails(k) {
  const t = today();
  const ps = dayPeriods(k);
  const head = `<div class="dd-h"><div><b>${weekdayFmt.format(parseKey(k))} ${greg(k)}</b><small class="muted">${hijri(k)}</small></div>`;
  if (!ps) return `<div class="card dday">${head}</div><p class="muted">لا توجد أوراد في هذا اليوم.</p></div>`;
  const st = dayStatus(k);
  const stLabel = { done: ['teal', 'مكتمل'], partial: ['gold', 'جزئي'], missed: ['red', 'فائت · مؤجَّل'], upcoming: ['lav', k === t ? 'اليوم' : 'قادم'] }[st] || ['', ''];
  const real = ps.filter((p) => p.seg.length);
  let range = '';
  if (real.length) {
    const [s1, a1] = fromGid(real[0].seg[0][0]);
    const lastSeg = real[real.length - 1].seg;
    const [s2, a2] = fromGid(lastSeg[lastSeg.length - 1][1]);
    const w = real.reduce((x, p) => x + segWeight(p.seg), 0);
    range = `<div class="dd-range"><small class="muted">${k < t ? 'ما رُوجع' : 'أوراد اليوم'}</small>
      <div>من <b>${surahName(s1)} ${ar(a1)}</b> إلى <b>${surahName(s2)} ${ar(a2)}</b></div><small class="muted">${pagesLabel(w)} صفحة</small></div>`;
  }
  const rows = ps.map((p) => `<div class="dd-row pc${p.p} ${p.done ? 'ok' : ''} ${p.postponed ? 'post' : ''}"><span class="dd-p">${PERIOD_NAMES[p.p]}</span>
    <span class="grow">${p.postponed ? 'أُجِّل إلى الفترة التالية' : segFirstLast(p.seg)}</span>${p.done ? icon('check') : p.postponed ? icon('undo') : ''}</div>`).join('');
  const note = k > t ? '<small class="muted">تقديرية: تتأخر إذا فات ورد قبلها.</small>' : '';
  return `<div class="card dday">${head}<span class="pill ${stLabel[0]}">${stLabel[1]}</span></div>${range}${rows}${note}</div>`;
}
V.history = () => {
  const t = today();
  if (!histMonth) histMonth = t.slice(0, 7);
  const [y, m] = histMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1);
  const startOffset = first.getDay(); // 0 = Sunday
  const gridStart = new Date(y, m - 1, 1 - startOffset);
  let cells = '';
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart); d.setDate(gridStart.getDate() + i);
    const k = keyOf(d);
    const inMonth = d.getMonth() === m - 1;
    const st = dayStatus(k);
    const cls = st === 'done' ? 'ok' : st === 'partial' ? 'part' : st === 'missed' ? 'miss' : st === 'upcoming' ? 'up' : '';
    cells += `<button class="cell ${cls} ${inMonth ? '' : 'dim'} ${k === t ? 'today' : ''} ${k === (histDay || t) ? 'sel' : ''}" data-act="cal-day" data-k="${k}">${ar(d.getDate())}</button>`;
    if (i === 34 && new Date(gridStart.getTime() + 35 * 86400000).getMonth() !== m - 1) break;
  }
  const monthName = new Intl.DateTimeFormat('ar-EG', { month: 'long' }).format(first);
  const cycles = S.cycles.slice().reverse().map((c) => {
    const { total, done } = cycleCounts(c);
    const pct = total ? Math.round((done / total) * 100) : 0;
    const active = c === currentCycle() && done < total;
    const pr = cycleProjection(c);
    const lateN = active ? cycleLateSlots(c) : 0;
    return `<div class="card cyc"><div class="row"><b>الدورة ${ar(c.n)}</b><span class="pill">${dayWord(c.days)}</span><span class="pill">حفص</span>${active ? '<span class="pill green">نشط</span>' : ''}<span class="grow"></span><b class="teal-t">${ar(pct)}٪</b></div>
      <small class="muted">${shortFmt.format(parseKey(c.start))} ← ${shortFmt.format(parseKey(cycleEnd(c)))}${pr && !pr.finished ? ` (${PERIOD_NAMES[pr.p]})` : ''} · ${ar(c.pages)} صفحة</small>
      ${lateN ? `<small class="late">متأخرة ${lateLabel(lateN)} عن موعدها، فتأجّل الختم</small>` : ''}
      <div class="bar"><i style="width:${pct}%"></i></div></div>`;
  }).join('');

  let body;
  if (histTab === 'cal') {
    body = `<div class="card cal">
      <div class="cal-h"><button class="cbtn" data-act="mon" data-d="-1" aria-label="الشهر السابق">${icon('chevR')}</button>
        <div><b>${monthName}</b><small class="muted">${ar(y)}</small></div>
        <button class="cbtn" data-act="mon" data-d="1" aria-label="الشهر التالي">${icon('chevL')}</button></div>
      <div class="wk">${['أح', 'إث', 'ثل', 'أر', 'خم', 'جم', 'سب'].map((x) => `<span>${x}</span>`).join('')}</div>
      <div class="grid">${cells}</div>
      <div class="legend"><span><i class="ok"></i>مكتمل بالكامل</span><span><i class="part"></i>جزئي</span><span><i class="miss"></i>فائت (مؤجَّل)</span><span><i class="up"></i>قادم</span></div>
    </div>${dayDetails(histDay || t)}${cycles}`;
  } else {
    let periods = 0, pages = 0;
    for (const k of Object.keys(S.done)) {
      const sb = segByKey(k); if (!sb) continue;
      periods++; pages += segWeight(sb.seg);
    }
    let streak = 0; let k = t;
    if (dayStatus(k) !== 'done') k = addDays(k, -1);
    while (dayStatus(k) === 'done') { streak++; k = addDays(k, -1); }
    const memAyahs = Object.values(S.memLog).reduce((a, b) => a + b, 0);
    const st = knownStats();
    const stat = (v, l) => `<div class="card stat"><b>${v}</b><small class="muted">${l}</small></div>`;
    body = `<div class="stats">${stat(ar(periods), 'فترة منجزة')}${stat(ar(Math.round(pages)), 'صفحة روجعت')}${stat(ar(streak), 'أيام متتالية')}
      ${stat(ar(S.mistakes.length), 'خطأ مسجّل')}${stat(ar(memAyahs), 'آية حُفظت')}${stat(ar(Math.round(st.pages)), 'صفحة محفوظة')}</div>${cycles}`;
  }
  return `<div class="page-pad">${topbar('السجل', { right: `<button class="pill teal" data-act="mon" data-d="0">اليوم</button>` })}
    <div class="seg"><button class="${histTab === 'cal' ? 'on' : ''}" data-act="htab" data-t="cal">التقويم</button><button class="${histTab === 'stats' ? 'on' : ''}" data-act="htab" data-t="stats">الإحصائيات</button></div>
    ${body}</div>`;
};
A.htab = (el) => { histTab = el.dataset.t; rerender(); };
A.mon = (el) => {
  const d = +el.dataset.d;
  if (!d) { histMonth = today().slice(0, 7); histDay = null; }
  else { const [y, m] = histMonth.split('-').map(Number); const n = new Date(y, m - 1 + d, 1); histMonth = keyOf(n).slice(0, 7); }
  histTab = 'cal'; rerender();
};
A['cal-day'] = (el) => { histDay = el.dataset.k; rerender(); };

/* ================= settings ================= */
V.settings = () => {
  const st = knownStats();
  const row = (href, ic, title, sub = '') => `<a class="srow" href="#/${href}"><span class="ricon">${icon(ic)}</span><span class="grow"><b>${title}</b>${sub ? `<small class="muted">${sub}</small>` : ''}</span>${icon('chevL')}</a>`;
  return `<div class="page-pad">
    <header class="topbar"><span></span><h2>الإعدادات</h2><span></span></header>
    <div class="card list">
      ${row('program', 'cal', 'برنامجي', `دورة ${dayWord(S.settings.cycleDays)} · ${ar(Math.round(st.pages))} صفحة`)}
      ${row('known', 'list', 'معارفي', `${ar(st.surahs)} سورة · ${arNum(st.pct, 0)}٪ من القرآن`)}
      ${row('display', 'book', 'نمط العرض', `مصحف ${EDITIONS[S.settings.edition].name}`)}
      ${row('hifzset', 'brain', 'إعدادات الحفظ', `الجديد ${dayWord(S.settings.newDays)} · التسميع والاستماع`)}
    </div>
    <div class="card list">
      ${row('sync', 'up', 'المزامنة بين الأجهزة', syncSubtitle())}
    </div>
    <div class="card list">
      ${row('mistakes', 'alertC', 'أخطائي', ar(S.mistakes.length))}
      ${row('history', 'chart', 'السجل والإحصائيات')}
    </div>
    <div class="card list">
      <button class="srow" data-act="export"><span class="ricon">${icon('down')}</span><span class="grow"><b>تصدير نسخة احتياطية</b><small class="muted">ملف JSON بكل بياناتك</small></span></button>
      <label class="srow"><span class="ricon">${icon('up')}</span><span class="grow"><b>استيراد نسخة احتياطية</b></span><input type="file" accept="application/json,.json" hidden data-act-change="import"></label>
      <button class="srow danger" data-act="reset-all"><span class="ricon">${icon('trash')}</span><span class="grow"><b>مسح كل البيانات</b></span></button>
    </div>
    <p class="muted small center">${sync.user ? 'بياناتك محفوظة على جهازك ومزامَنة مع حسابك.' : 'البيانات محفوظة على جهازك فقط.'} طبعة ١٤٤١هـ: خط مجمع الملك فهد. طبعة ١٤٠٥هـ: أسطر quran-madina-html وخط DigitalKhatt. التلاوة من everyayah.com.</p>
  </div>${tabbar('settings')}`;
};
A.export = () => {
  const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `taahud-backup-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};
A.import = (el) => {
  const file = el.files[0]; if (!file) return;
  file.text().then((txt) => {
    const obj = JSON.parse(txt);
    if (!obj || typeof obj !== 'object' || !obj.settings) throw new Error('bad');
    replaceState(obj); toast('تم الاستيراد'); render();
  }).catch(() => toast('ملف غير صالح'));
};
A['reset-all'] = () => confirmSheet('سيُحذف كل شيء: محفوظك والدورات والأخطاء والسجل. لا يمكن التراجع.', 'مسح كل البيانات', () => { resetAll(); closeSheet(true); go('home'); });

// program
V.program = () => {
  const st = knownStats();
  const s = S.settings;
  const scopeRanges = knownRangesGid();
  const scopePages = scopeRanges.reduce((t, [a, b]) => t + weightOf2(a, b), 0);
  const perPeriod = scopePages / (s.cycleDays * 5);
  const hours = [];
  for (let h = 0; h < 24; h++) hours.push(`<option value="${h}" ${h === s.dayStartHour ? 'selected' : ''}>${ar(String(h).padStart(2, '0'))}:٠٠</option>`);
  return `<div class="page-pad">${topbar('برنامجي')}
    <h3 class="sub">معارفي</h3>
    <a class="card stats3" href="#/known"><div><b>${ar(st.surahs)}</b><small>سورة</small></div><div><b>${ar(Math.round(st.pages))}</b><small>صفحة</small></div><div><b>${arNum(st.pct, 0)}٪</b><small>من القرآن</small></div></a>
    <h3 class="sub">نطاق البرنامج</h3>
    <div class="card form">
      <button class="frow" data-act="scope"><span>النطاق</span><span class="muted">${s.scope ? `${ar(s.scope.length)} سورة` : 'الكل'} ${icon('chevL')}</span></button>
      <div class="frow"><span>ترتيب عشوائي للسور</span>${toggle('randomOrder', s.randomOrder)}</div>
    </div>
    <p class="muted small">اختر الجزء الذي تريد إدخاله في الدورة القادمة من محفوظاتك. الترتيب العشوائي يمزج كتل السور مع الحفاظ على تسلسل الآيات داخل كل فترة.</p>
    <h3 class="sub">مدة الدورة</h3>
    <div class="card slider-card">
      <div class="sv">${dayWord(s.cycleDays)}</div>
      <small class="muted">≈ ${arNum(perPeriod)} صفحة لكل فترة · ${arNum(perPeriod * 5)} صفحة يوميًا</small>
      <input type="range" min="1" max="60" value="${s.cycleDays}" data-act-input="cycleDays" style="--v:${((s.cycleDays - 1) / 59) * 100}%">
    </div>
    <h3 class="sub">الإيقاع اليومي</h3>
    <div class="card form">
      <div class="frow"><span>الوقت لكل صفحة</span>${stepper('mpp', s.minutesPerPage ? `${ar(s.minutesPerPage)} د` : 'معطّل', { min: !s.minutesPerPage, max: s.minutesPerPage >= 15 })}</div>
      <label class="frow"><span>تغيير اليوم</span><select data-act-change="dayStartHour">${hours.join('')}</select></label>
    </div>
    <p class="muted small">قدّر متوسط الوقت لمراجعة صفحة واحدة لعرض الوقت المقدّر لكل فترة. سيتم إعادة تعيين يوم المراجعة في هذه الساعة؛ مثلًا إذا اخترت ٠٤:٠٠ فما تراجعه بعد منتصف الليل يُحسب لليوم السابق.</p>
    <h3 class="sub">بدء دورة جديدة</h3>
    <div class="card form">
      <label class="frow"><span><b>البداية من صفحة</b><small class="muted">اتركها فارغة للبدء من أول محفوظك. إن كتبت صفحة يُحسب ما قبلها مُراجَعًا في الأيام السابقة من الدورة، ويبدأ فجر اليوم منها إلى آخر المحفوظ.</small></span>
        <input type="number" id="from-page" min="1" max="604" inputmode="numeric" placeholder="١" style="width:96px;text-align:center"></label>
      <button class="mrow" data-act="restart-cycle">${icon('undo')} بدء دورة جديدة من فجر اليوم</button>
    </div>
    <p class="muted small">تُطبَّق مدة الدورة والنطاق على الدورة القادمة تلقائيًا، أو فورًا عند بدء دورة جديدة.</p>
  </div>`;
};
const weightOf2 = (a, b) => META.prefixW[b] - META.prefixW[a - 1];
A['restart-cycle'] = () => {
  const raw = (document.getElementById('from-page')?.value || '').trim();
  const pg = raw ? +raw : 0;
  if (raw && !(pg >= 1 && pg <= 604)) { toast('رقم صفحة غير صحيح'); return; }
  const fromG = pg ? firstGidOfPage(pg) : null;
  const where = pg ? `، ويبدأ فجر اليوم من صفحة ${ar(pg)} (${surahName(fromGid(fromG)[0])} ${ar(fromGid(fromG)[1])}) ويُحسب ما قبلها مُراجَعًا من الدورة` : '';
  confirmSheet(`ستُلغى بقية الدورة الحالية وتبدأ دورة جديدة تشمل محفوظك الحالي${where}. يبقى سجل ما أنجزته.`, 'بدء دورة جديدة', () => { restartCycle(fromG); closeSheet(true); toast('بدأت دورة جديدة'); go('home'); }, false);
};
A.scope = () => {
  const sel = new Set(S.settings.scope || []);
  let h = `<button class="mrow" data-act="scope-all">${S.settings.scope ? '' : icon('check')} الكل</button>`;
  for (let s = 1; s <= 114; s++) {
    if (!S.known[s]) continue;
    h += `<label class="irow"><input type="checkbox" value="${s}" ${sel.has(s) ? 'checked' : ''} class="scope-cb"><span class="num">${ar(s)}</span><b class="grow">${surahName(s)}</b></label>`;
  }
  openSheet(h + '<button class="btn primary wide" data-act="scope-save">تطبيق</button>', { title: 'النطاق', cls: 'tall' });
};
A['scope-all'] = () => { S.settings.scope = null; save(); closeSheet(true); rerender(); };
A['scope-save'] = () => {
  const v = [...document.querySelectorAll('.scope-cb:checked')].map((x) => +x.value);
  S.settings.scope = v.length ? v : null; save(); closeSheet(true); rerender();
};

// known surahs editor
let knownDraft = null;
const openKnown = new Set();
const fmtRanges = (rs) => rs.map(([a, b]) => (a === b ? ar(a) : `${ar(a)}-${ar(b)}`)).join('، ');
function parseRanges(txt, max) {
  const t = txt.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[،,]/g, ' ');
  const out = [];
  for (const part of t.split(/\s+/).filter(Boolean)) {
    const m = part.match(/^(\d+)(?:[-–](\d+))?$/);
    if (!m) return null;
    let a = +m[1], b = m[2] ? +m[2] : a;
    if (a > b) [a, b] = [b, a];
    if (a < 1 || b > max) return null;
    out.push([a, b]);
  }
  return out;
}
V.known = () => {
  if (!knownDraft) knownDraft = JSON.parse(JSON.stringify(S.known));
  const n = Object.keys(knownDraft).length;
  let rows = '';
  for (let s = 1; s <= 114; s++) {
    const rs = knownDraft[s];
    const full = rs && rs.length === 1 && rs[0][0] === 1 && rs[0][1] === ayahCount(s);
    const part = rs && !full;
    const open = openKnown.has(s);
    rows += `<div class="krow ${open ? 'open' : ''}">
      <button class="kcb ${full ? 'on' : part ? 'part' : ''}" data-act="k-toggle" data-s="${s}" aria-label="تحديد">${full ? icon('check') : part ? icon('minus') : ''}</button>
      <span class="num">${ar(s)}</span><b class="grow">${surahName(s)}</b>
      <small class="muted">${part ? fmtRanges(rs) : ayahWord(ayahCount(s))}</small>
      <button class="cbtn sm" data-act="k-open" data-s="${s}" aria-label="تفاصيل">${icon(open ? 'chevD' : 'chevL')}</button>
    </div>
    ${open ? `<div class="kedit"><small class="muted">الآيات المحفوظة (مثال: ١-٨١ أو ١-١٠، ٢٠-٣٠)</small>
      <div class="two"><input type="text" inputmode="numeric" id="kin-${s}" value="${rs ? fmtRanges(rs).replace(/، /g, ', ') : ''}" placeholder="١-${ar(ayahCount(s))}"><button class="btn ghost" data-act="k-apply" data-s="${s}">تطبيق</button></div></div>` : ''}`;
  }
  return `<div class="page-pad">${topbar('معارفي', { right: `<div class="pill-group"><button class="cbtn" data-act="k-save" aria-label="حفظ">${icon('check')}</button><button class="cbtn" data-act="k-reset" aria-label="تراجع">${icon('undo')}</button></div>` })}
    <div class="two"><button class="btn ghost" data-act="k-all">تحديد الكل</button><button class="btn ghost" data-act="k-none">إلغاء الكل</button><button class="btn ghost" data-act="k-amma">جزء عمّ</button></div>
    <div class="card klist">${rows}</div>
    <div class="floating"><button class="btn primary big" data-act="k-save">حفظ (${ar(n)}/${ar(114)})</button></div>
  </div>`;
};
A['k-toggle'] = (el) => {
  const s = +el.dataset.s;
  const rs = knownDraft[s];
  const full = rs && rs.length === 1 && rs[0][0] === 1 && rs[0][1] === ayahCount(s);
  if (full) delete knownDraft[s]; else knownDraft[s] = [[1, ayahCount(s)]];
  rerender();
};
A['k-open'] = (el) => { const s = +el.dataset.s; openKnown.has(s) ? openKnown.delete(s) : openKnown.add(s); rerender(); };
A['k-apply'] = (el) => {
  const s = +el.dataset.s;
  const v = document.getElementById('kin-' + s).value.trim();
  if (!v) { delete knownDraft[s]; rerender(); return; }
  const rs = parseRanges(v, ayahCount(s));
  if (!rs) return toast('صيغة غير صحيحة');
  knownDraft[s] = rs; openKnown.delete(s); rerender();
};
A['k-all'] = () => { for (let s = 1; s <= 114; s++) knownDraft[s] = [[1, ayahCount(s)]]; rerender(); };
A['k-none'] = () => { knownDraft = {}; rerender(); };
A['k-amma'] = () => { for (let s = 78; s <= 114; s++) knownDraft[s] = [[1, ayahCount(s)]]; rerender(); };
A['k-reset'] = () => { knownDraft = null; rerender(); };
A['k-save'] = () => {
  // normalise via addKnown-equivalent
  const out = {};
  for (const [s, rs] of Object.entries(knownDraft)) {
    const sorted = rs.slice().sort((a, b) => a[0] - b[0]);
    const m = [];
    for (const r of sorted) { const l = m[m.length - 1]; if (l && r[0] <= l[1] + 1) l[1] = Math.max(l[1], r[1]); else m.push([...r]); }
    if (m.length) out[s] = m;
  }
  const hadCycle = S.cycles.length > 0;
  S.known = out;
  knownDraft = null;
  save();
  if (!hadCycle) { tick(); toast('حُفظ — بدأت دورتك الأولى'); go('home'); return; }
  confirmSheet('حُفظ محفوظك. هل تريد بدء دورة جديدة الآن لتشمل التغييرات؟ (وإلا تُطبّق من الدورة القادمة)', 'بدء دورة جديدة', () => { restartCycle(); closeSheet(true); go('home'); }, false);
  rerender();
};

// display
V.display = () => {
  const s = S.settings;
  return `<div class="page-pad">${topbar('نمط العرض')}
    <h3 class="sub">حفص</h3>
    <div class="mushaf-pick">${['1405', '1441'].map((e) => `<button class="mp ${s.edition === e ? 'on' : ''}" data-act="edition" data-e="${e}">${s.edition === e ? `<span class="okb">${icon('check')}</span>` : ''}<div class="mp-prev" data-prev="${e}"></div><b>${EDITIONS[e].name}</b><small>${EDITIONS[e].sub}</small></button>`).join('')}</div>
    <h3 class="sub">المراجعة</h3>
    <div class="card form">
      <div class="frow"><span><b>وضع التلاوة</b><small class="muted">إظهار أدوات التسجيل والمراجعة الذاتية في المصحف عند الضغط على الآية</small></span>${toggle('recitationMode', s.recitationMode)}</div>
      <div class="frow"><span><b>تمييز المراجعة</b><small class="muted">تمييز الآيات عند الفتح من فترة المراجعة</small></span>${toggle('highlightReview', s.highlightReview)}</div>
      <div class="frow"><span><b>الأخطاء</b><small class="muted">إضافة وعرض أخطائك محاطة باللون الأحمر</small></span>${toggle('showMistakes', s.showMistakes)}</div>
      <div class="frow"><span><b>قلب الصفحات</b><small class="muted">في المراجعة والتسميع تُعرض صفحة واحدة وتقلبها بالسحب يمينًا ويسارًا. أوقفه للتمرير العمودي.</small></span>${toggle('pageFlip', s.pageFlip)}</div>
    </div>
  </div>`;
};
V.display.after = async () => {
  for (const host of document.querySelectorAll('[data-prev]')) {
    try { const pg = await buildPage(1, new Map(), host.dataset.prev); if (!host.isConnected) return; host.appendChild(pg); fitPage(pg); } catch (e) { host.textContent = ''; }
  }
};
A.edition = async (el) => {
  const e = el.dataset.e;
  if (e === S.settings.edition) return;
  try { await setEdition(e); } catch (err) { toast('تعذّر تحميل الطبعة'); return; }
  S.settings.edition = e; save(); rerender();
  toast(`تم اختيار ${EDITIONS[e].name}`);
};

// hifz settings
const RECITERS = [
  ['Alafasy_128kbps', 'مشاري العفاسي'],
  ['Husary_128kbps', 'محمود خليل الحصري'],
  ['Husary_Muallim_128kbps', 'الحصري (المعلّم)'],
  ['Minshawy_Murattal_128kbps', 'محمد صديق المنشاوي'],
  ['Abdul_Basit_Murattal_192kbps', 'عبد الباسط عبد الصمد'],
  ['Ayman_Sowaid_64kbps', 'أيمن سويد'],
];
V.hifzset = () => {
  const s = S.settings;
  const times = (n) => (n === 1 ? 'مرة واحدة' : n === 2 ? 'مرتان' : `${ar(n)} مرات`);
  return `<div class="page-pad">${topbar('إعدادات الحفظ')}
    <h3 class="sub">المراجعة</h3>
    <div class="card form">
      <div class="frow"><span>الجديد · المراجعة اليومية</span>${stepper('newDays', dayWord(s.newDays), { min: s.newDays <= 1, max: s.newDays >= 60 })}</div>
    </div>
    <p class="muted small">مدة بقاء ما حفظته حديثًا في المراجعة اليومية قبل أن ينضم إلى برنامج المراجعة.</p>
    <h3 class="sub">التسميع في المصحف</h3>
    <div class="card form">
      <label class="frow"><span>القارئ</span><select data-act-change="reciter">${RECITERS.map(([id, n]) => `<option value="${id}" ${id === s.reciter ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <div class="frow"><span>كل آية</span>${stepper('ayahRepeat', times(s.ayahRepeat), { min: s.ayahRepeat <= 1, max: s.ayahRepeat >= 10 })}</div>
      <div class="frow"><span>المقطع كاملًا</span>${stepper('rangeRepeat', times(s.rangeRepeat), { min: s.rangeRepeat <= 1, max: s.rangeRepeat >= 10 })}</div>
    </div>
    <p class="muted small">عدد مرات تكرار الاستماع لكل آية وللمقطع كاملًا.</p>
    <h3 class="sub">جلسة الحفظ الموجّهة</h3>
    <div class="card form">
      <div class="frow"><span>استماع كل آية</span>${stepper('learnListen', times(s.learnListen), { min: s.learnListen <= 1, max: s.learnListen >= 10 })}</div>
      <div class="frow"><span>قراءتها نظرًا</span>${stepper('learnLook', times(s.learnLook), { min: s.learnLook <= 1, max: s.learnLook >= 20 })}</div>
      <div class="frow"><span>تسميعها غيبًا</span>${stepper('learnRecite', times(s.learnRecite), { min: s.learnRecite <= 1, max: s.learnRecite >= 10 })}</div>
      <div class="frow"><span>المقطع كاملًا غيبًا</span>${stepper('learnWhole', times(s.learnWhole), { min: s.learnWhole <= 1, max: s.learnWhole >= 10 })}</div>
    </div>
    <p class="muted small">التسميع غيبًا يُحتسب متتاليًا: أي خطأ يعيد العدّ من الصفر.</p>
    <h3 class="sub">ورد التقوية</h3>
    <div class="card form">
      <div class="frow"><span>صفحات ضعيفة يوميًا</span>${stepper('weakDaily', s.weakDaily ? `${ar(s.weakDaily)} ${s.weakDaily === 1 ? 'صفحة' : s.weakDaily === 2 ? 'صفحتان' : 'صفحات'}` : 'متوقف', { min: s.weakDaily <= 0, max: s.weakDaily >= 3 })}</div>
    </div>
    <p class="muted small">تُقترح كل يوم أكثر الصفحات أخطاءً لتسمّعها زيادة على وردك، ولا تتكرر الصفحة قبل أسبوع.</p>
  </div>`;
};

/* ================= sync ================= */
const timeFmt = new Intl.DateTimeFormat('ar-EG-u-nu-arab', { hour: 'numeric', minute: '2-digit' });
function syncSubtitle() {
  if (!sync.enabled) return 'غير مفعّلة';
  if (!sync.user) return 'سجّل الدخول لمزامنة خطتك';
  return { ok: 'متزامن', pending: 'بانتظار المزامنة…', syncing: 'جارٍ المزامنة…', error: 'خطأ في المزامنة', conflict: 'يلزم اختيارك', off: '' }[sync.status] + ' · ' + sync.user.email;
}
V.sync = () => {
  let body;
  if (!sync.enabled) {
    body = `<div class="card"><p>المزامنة غير مفعّلة بعد في هذه النسخة من التطبيق.</p><p class="muted small">يلزم إضافة إعدادات مشروع Firebase إلى الملف <code>js/firebase-config.js</code>.</p></div>`;
  } else if (!sync.ready) {
    body = `<div class="card"><p class="${sync.error ? 'red-t' : 'muted'}">${sync.error || 'جارٍ تحميل خدمة المزامنة…'}</p>${sync.error ? '<button class="btn ghost wide" data-act="reload-app">إعادة المحاولة</button>' : ''}</div>`;
  } else if (sync.user) {
    const st = { ok: ['teal', 'متزامن'], pending: ['gold', 'بانتظار المزامنة'], syncing: ['gold', 'جارٍ المزامنة'], error: ['red', 'خطأ'], conflict: ['red', 'يلزم اختيارك'], off: ['', ''] }[sync.status] || ['', ''];
    body = `<div class="card form">
        <div class="frow"><span><b>${esc(sync.user.email)}</b><small class="muted">${sync.last ? `آخر مزامنة ${timeFmt.format(new Date(sync.last))}` : ''}</small></span><span class="pill ${st[0]}">${st[1]}</span></div>
        ${sync.error ? `<p class="red-t small">${esc(sync.error)}</p>` : ''}
      </div>
      ${sync.conflict ? `<div class="card conflict"><b>يوجد في حسابك بيانات أخرى</b>
        <p class="muted small">هذا الجهاز فيه خطة، وحسابك فيه خطة آخر تعديل لها ${new Intl.DateTimeFormat('ar-EG-u-nu-arab', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(sync.conflict.remoteAt || 0))}. أيهما تريد الإبقاء عليه؟ الأخرى ستُستبدل.</p>
        <button class="btn primary wide" data-act="sync-choose" data-c="remote">استخدام بيانات الحساب</button>
        <button class="btn ghost wide" data-act="sync-choose" data-c="local">رفع بيانات هذا الجهاز إلى الحساب</button></div>` : ''}
      <div class="card list">
        <button class="srow" data-act="sync-now"><span class="ricon">${icon('up')}</span><span class="grow"><b>مزامنة الآن</b></span></button>
        <button class="srow danger" data-act="sync-out"><span class="ricon">${icon('x')}</span><span class="grow"><b>تسجيل الخروج</b><small class="muted">تبقى بياناتك على هذا الجهاز</small></span></button>
      </div>
      <p class="muted small">أي تعديل تعمله على جهاز يظهر تلقائيًا على أجهزتك الأخرى المسجّل فيها بنفس الحساب، وعند انقطاع الإنترنت تتم المزامنة عند عودته.</p>`;
  } else {
    body = `<p class="muted">سجّل الدخول بنفس الحساب على كل أجهزتك لتظهر عليها نفس الخطة والسجل والأخطاء.</p>
      <div class="card form">
        <label class="frow col"><span>البريد الإلكتروني</span><input class="inp" type="email" id="sy-email" autocomplete="email" autocapitalize="off" spellcheck="false" dir="ltr" inputmode="email" placeholder="name@example.com"></label>
        <div class="frow col"><label for="sy-pw">كلمة المرور</label>
          <div class="pw-wrap"><input class="inp" type="password" id="sy-pw" autocomplete="current-password" dir="ltr" placeholder="٦ أحرف على الأقل" enterkeyhint="go">
          <button type="button" class="pw-eye" data-act="pw-toggle" aria-label="إظهار كلمة المرور">${icon('eye')}</button></div></div>
      </div>
      <button class="btn primary wide" data-act="sync-in">تسجيل الدخول</button>
      <button class="btn ghost wide" data-act="sync-up">إنشاء حساب جديد</button>
      <button class="btn ghost wide sm-btn" data-act="sync-reset">نسيت كلمة المرور</button>
      <p class="muted small">عند أول تسجيل دخول: إذا كان الحساب جديدًا تُرفع بيانات هذا الجهاز إليه، وإذا كان فيه بيانات وهذا الجهاز فارغ تُنزَّل إليه.</p>`;
  }
  return `<div class="page-pad">${topbar('المزامنة')}${body}</div>`;
};
const syncCreds = () => [document.getElementById('sy-email')?.value.trim(), document.getElementById('sy-pw')?.value || ''];
async function busy(el, fn) {
  const btns = document.querySelectorAll('[data-act^="sync-"]');
  const label = el.innerHTML;
  btns.forEach((b) => { b.disabled = true; });
  el.innerHTML = '<span class="spin"></span> جارٍ…';
  try { return await fn(); } finally { if (el.isConnected) { el.innerHTML = label; btns.forEach((b) => { b.disabled = false; }); } }
}
A['sync-in'] = (el) => busy(el, async () => { const [e, p] = syncCreds(); if (!e || !p) return toast('اكتب البريد وكلمة المرور'); const err = await signIn(e, p); toast(err || 'تم تسجيل الدخول'); });
A['sync-up'] = (el) => busy(el, async () => { const [e, p] = syncCreds(); if (!e || !p) return toast('اكتب البريد وكلمة المرور'); const err = await signUp(e, p); toast(err || 'أُنشئ الحساب'); });
A['pw-toggle'] = (el) => {
  const inp = document.getElementById('sy-pw');
  const show = inp.type === 'password';
  inp.type = show ? 'text' : 'password';
  el.classList.toggle('on', show);
  el.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'sy-pw') { e.preventDefault(); document.querySelector('[data-act="sync-in"]')?.click(); }
  if (e.key === 'Enter' && e.target.id === 'sy-email') { e.preventDefault(); document.getElementById('sy-pw')?.focus(); }
});
A['sync-reset'] = async () => { const [e] = syncCreds(); if (!e) return toast('اكتب بريدك الإلكتروني أولًا'); const err = await resetPassword(e); toast(err || 'أُرسل رابط تعيين كلمة المرور إلى بريدك'); };
A['sync-out'] = () => confirmSheet('تسجيل الخروج من المزامنة؟ تبقى بياناتك على هذا الجهاز.', 'تسجيل الخروج', async () => { closeSheet(true); await signOutSync(); rerender(); });
A['sync-now'] = () => { syncNow(); };
A['sync-choose'] = (el) => { resolveConflict(el.dataset.c); rerender(); };
A['reload-app'] = () => location.reload();
onSync(() => {
  if (!current) return;
  const typing = document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName);
  if (['sync', 'settings'].includes(current.path) && !typing) rerender();
});

/* ================= generic actions ================= */
A.back = () => { closeSheet(true); if (navDepth > 0) { navDepth -= 2; history.back(); } else go('home'); };
A['close-sheet'] = () => closeSheet();
A['confirm-ok'] = () => { const f = window.__confirm; window.__confirm = null; f && f(); };
A.toggle = (el) => {
  const id = el.dataset.id;
  S.settings[id] = !S.settings[id];
  save(); rerender();
};
A.step = (el) => {
  const id = el.dataset.id, d = +el.dataset.d;
  const s = S.settings;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  switch (id) {
    case 'plan-next': planForm.next = clamp(planForm.next + d, 1, ayahCount(planForm.s)); break;
    case 'reg-a': regForm.a = clamp(regForm.a + d, 1, regForm.b); regForm.pre = false; break;
    case 'reg-b': regForm.b = clamp(regForm.b + d, regForm.a, ayahCount(regForm.s)); regForm.pre = false; break;
    case 'reg-q': regForm.q = clamp(regForm.q + d, 1, 240); regForm.g1 = qStart(regForm.q); regForm.n = Math.min(regForm.n, 241 - regForm.q); regForm.pre = false; break;
    case 'reg-n': regForm.n = clamp(regForm.n + d, 1, Math.min(8, 241 - regForm.q)); regForm.pre = false; break;
    case 'reg-off': regForm.off = clamp(regForm.off + d, -30, 0); break;
    case 'mpp': s.minutesPerPage = clamp(s.minutesPerPage + d, 0, 15); save(); break;
    case 'newDays': s.newDays = clamp(s.newDays + d, 1, 60); save(); break;
    case 'ayahRepeat': s.ayahRepeat = clamp(s.ayahRepeat + d, 1, 10); save(); break;
    case 'rangeRepeat': s.rangeRepeat = clamp(s.rangeRepeat + d, 1, 10); save(); break;
    case 'learnListen': case 'learnRecite': case 'learnWhole': s[id] = clamp(s[id] + d, 1, 10); save(); break;
    case 'weakDaily': s.weakDaily = clamp(s.weakDaily + d, 0, 3); save(); break;
    case 'learnLook': s.learnLook = clamp(s.learnLook + d, 1, 20); save(); break;
  }
  rerender();
};
const CH = {
  'plan-surah': (v) => { planForm.s = +v; planForm.next = 1; },
  'plan-dir': (v) => { planForm.dir = +v; },
  'reg-surah': (v) => { regForm.s = +v; regForm.a = 1; regForm.b = ayahCount(+v); regForm.pre = false; },
  dayStartHour: (v) => { S.settings.dayStartHour = +v; save(); },
  reciter: (v) => { S.settings.reciter = v; save(); },
};
const IN = {
  'plan-daily': (v) => { planForm.daily = +v; },
  cycleDays: (v) => { S.settings.cycleDays = +v; save(); },
};

// long press on an ayah in the Mushaf adds it to (or removes it from) the mistakes
let lp = null, lpFired = false;
document.addEventListener('pointerdown', (e) => {
  const w = e.target.closest('.reader .w');
  if (!w) return;
  lpFired = false;
  const x = e.clientX, y = e.clientY;
  clearTimeout(lp?.t);
  lp = { x, y, w, t: setTimeout(() => {
    const g = +w.dataset.g;
    lpFired = true;
    const added = toggleMistake(g);
    if (R && R.mode === 'test') R.sessionMistakes = Math.max(0, R.sessionMistakes + (added ? 1 : -1));
    try { navigator.vibrate && navigator.vibrate(25); } catch (err) { /* unsupported */ }
    closeSheet(true);
    refreshReader();
    const [s1, a1] = fromGid(g);
    toast(`${added ? 'أُضيفت إلى أخطائي' : 'أُزيلت من أخطائي'}: ${surahName(s1)} ${ar(a1)}`);
  }, 550) };
});
const cancelLp = (e) => {
  if (!lp) return;
  if (e.type === 'pointermove' && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) < 10) return;
  clearTimeout(lp.t); lp = null;
};
['pointerup', 'pointercancel', 'pointermove'].forEach((t) => document.addEventListener(t, cancelLp, { passive: true }));
document.addEventListener('contextmenu', (e) => { if (e.target.closest('.reader .w')) e.preventDefault(); });

document.addEventListener('click', (e) => {
  if (lpFired && e.target.closest('.reader .w')) { lpFired = false; e.preventDefault(); return; }
  const w = e.target.closest('.reader .w');
  if (w && !e.target.closest('[data-act]')) { onWordTap(w); return; }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const f = A[el.dataset.act];
  if (f) { e.preventDefault(); f(el, e); }
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-act-change]');
  if (!el) return;
  const k = el.dataset.actChange;
  if (k === 'import') return A.import(el);
  CH[k] && CH[k](el.value);
  rerender();
});
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-act-input]');
  if (!el) return;
  IN[el.dataset.actInput](el.value);
  // update labels without losing the drag: rerender on change instead
  el.style.setProperty('--v', ((el.value - el.min) / (el.max - el.min)) * 100 + '%');
  const card = el.closest('.slider-card');
  if (card) {
    const view = V[current.path];
    const tmp = document.createElement('div');
    tmp.innerHTML = view(current.q);
    const fresh = tmp.querySelectorAll('.slider-card')[[...document.querySelectorAll('.slider-card')].indexOf(card)];
    if (fresh) { card.querySelector('.sv').innerHTML = fresh.querySelector('.sv').innerHTML; card.querySelector('small').innerHTML = fresh.querySelector('small').innerHTML; }
  }
});

// re-check the date every minute (day rollover)
let lastDay = null;
setInterval(() => { const t = today(); if (lastDay && t !== lastDay && current?.path === 'home') render(); lastDay = t; }, 60000);
onChange(() => {});

loadMeta().then(() => setEdition(S.settings.edition)).then(() => {
  lastDay = today(); render();
  loadSimilar().catch(() => {});
  initSync(() => { setEdition(S.settings.edition).then(() => render()); });
}).catch(() => {
  app.innerHTML = '<div class="loading err">تعذّر تحميل البيانات.</div>';
});

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
