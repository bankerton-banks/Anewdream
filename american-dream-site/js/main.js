(() => {
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const YEARS = ['1776','1930','1950','1970','1990','2010','2026'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get(k){ try { return localStorage.getItem(k) } catch { return null } }, set(k,v){ try { localStorage.setItem(k,v) } catch {} } };
let mode = 'light'; // the entry page always opens in light; the choice is made there
let year = null, pinned = null, current = null, lastFocus = null;
const list = () => ITEMS.filter(i => i.mode === mode);

// scattered positions for dark mode: [x%, y%], three per year, clear of the timeline
// where each tile sits, as a fraction of the free space: a loose ring around the years in the middle
const SLOTS = [[10,22],[36,38],[63,18],[88,34],[22,72],[52,80],[80,68]]; // dark mode: where the years float inside the ring (% of the open space)
const SHUFFLE = { '1776': 4, '1930': 1, '1950': 6, '1970': 2, '1990': 7, '2010': 3, '2026': 5 }; // dark mode: the years out of order
const RING = [[0,0],[.14,.06],[.29,0],[.43,.06],[.57,0],[.71,.06],[.86,0],[1,.06],      // top
              [0,.36],[.06,.52],[0,.68],                                                  // left
              [1,.36],[.94,.52],[1,.68],                                                  // right
              [.04,1],[.21,.94],[.38,1],[.55,.94],[.72,1],[.88,.94],[1,1]];             // bottom

/* ---------- timeline ---------- */
const timeline = $('.timeline');
YEARS.forEach(y => {
  const b = el('button', { textContent: y }); b.dataset.year = y;
  b.addEventListener('mouseenter', () => setYear(y));
  b.addEventListener('focus', () => setYear(y));
  b.addEventListener('click', () => { pinned = pinned === y ? null : y; setYear(pinned); b.classList.add('seen'); });
  timeline.append(b);
});
timeline.addEventListener('mouseleave', () => setYear(pinned));

function setYear(y) {
  year = y;
  $$('.timeline button').forEach(b => { b.classList.toggle('on', b.dataset.year === y); b.setAttribute('aria-pressed', b.dataset.year === pinned); });
  $('#home').classList.toggle('has-year', !!y);
  $$('.tile').forEach(t => t.classList.toggle('hl', t.dataset.year === y));
  $('.hint').textContent = y ? `${y}: ${list().filter(i => i.year === y).map(i => i.title).join('  ·  ')}`
    : mode === 'light' ? 'Choose a year to see the dream' : 'Choose a year to see it break';
  moveSelector();
}
function moveSelector() {
  const s = $('.selector'), t = $$('.tile.hl');
  if (!t.length) return;
  const a = t[0], z = t[t.length - 1], p = 8;
  s.dataset.year = year;
  let top = a.offsetTop - p;
  if (mode === 'light' && matchMedia('(min-width:900px)').matches) { // wrap the year and its column in one outline
    const tl = $('.timeline').getBoundingClientRect(), g = $('.gallery').getBoundingClientRect();
    top = tl.top - g.top - 4;
  }
  Object.assign(s.style, { left: a.offsetLeft - p + 'px', top: top + 'px', width: a.offsetWidth + p*2 + 'px', height: z.offsetTop + z.offsetHeight + p - top + 'px' });
}
addEventListener('resize', moveSelector);

/* ---------- gallery ---------- */
const tag = $('.cursor-tag');
function renderGallery() {
  $$('.tile').forEach(t => t.remove());
  list().forEach((item, n) => {
    const t = el('button', { className: 'tile ' + item.fit });
    t.dataset.year = item.year; t.dataset.id = item.id;
    t.setAttribute('aria-label', `${item.title}, ${item.year}`);
    t.style.setProperty('--fx', RING[n][0]); t.style.setProperty('--fy', RING[n][1]); t.style.setProperty('--d', -(n % 7) + 's');
    t.append(el('img', { src: encodeURI(item.img), alt: item.title }), el('span', { textContent: item.title }));
    t.addEventListener('click', () => open(item));
    t.addEventListener('mousemove', e => {
      const r = t.getBoundingClientRect();
      if (!calm) { t.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 14 + 'deg'); t.style.setProperty('--rx', -((e.clientY - r.top) / r.height - .5) * 14 + 'deg'); }
      tag.textContent = item.year + ' · open'; tag.style.translate = `${e.clientX + 14}px ${e.clientY + 14}px`; tag.classList.add('show');
    });
    t.addEventListener('mouseleave', () => tag.classList.remove('show'));
    $('.gallery').append(t);
  });
}

/* ---------- modal ---------- */
function open(item) {
  if ($('#modal').hidden) lastFocus = document.activeElement;
  const changed = current && current.year !== item.year;
  current = item; tag.classList.remove('show');
  $('#modal').hidden = false; document.body.style.overflow = 'hidden';
  $('#m-title').textContent = item.title;
  const y = $('.m-year'); y.textContent = item.year;
  if (changed) { y.classList.remove('roll'); void y.offsetWidth; y.classList.add('roll'); }
  const sc = $('.scroll'); sc.innerHTML = '';
  const lead = el('div', { className: 'lead' }), fig = el('figure'), img = el('img', { src: encodeURI(item.img), alt: item.title });
  fig.append(img);
  if (item.extra) { // second photo cross-fades on hover
    const two = el('img', { src: item.extra, alt: '' }); two.style.opacity = 0; fig.append(two);
    fig.onmouseenter = () => { two.style.opacity = 1; img.style.opacity = 0; };
    fig.onmouseleave = () => { two.style.opacity = 0; img.style.opacity = 1; };
  }
  const txt = el('div'), more = el('button', { textContent: 'Read more' });
  txt.append(el('p', { textContent: item.summary }), more); lead.append(fig, txt);
  const full = el('div', { className: 'full' });
  item.body.forEach(p => full.append(el('p', { textContent: p })));
  more.onclick = () => sc.scrollTo({ top: full.offsetTop - sc.offsetTop, behavior: calm ? 'auto' : 'smooth' });
  sc.append(lead, full); sc.scrollTop = 0;
  sc.style.animation = 'none'; void sc.offsetWidth; sc.style.animation = '';
  $$('.timeline button').forEach(b => b.dataset.year === item.year && b.classList.add('seen'));
  progress(); $('.close').focus();
}
function close() {
  $('#modal').hidden = true; document.body.style.overflow = ''; current = null;
  lastFocus && lastFocus.isConnected && lastFocus.focus({ preventScroll: true });
  setYear(pinned);
}
function step(d) { const l = list(), i = l.indexOf(current); open(l[(i + d + l.length) % l.length]); }
function progress() {
  const s = $('.scroll'), max = s.scrollHeight - s.clientHeight;
  $('.track i').style.top = `calc(${max > 0 ? s.scrollTop / max : 0} * (100% - 40px))`;
}
$('.scroll').addEventListener('scroll', progress);
$('.close').onclick = close; $('.scrim').onclick = close;
$('.prev').onclick = () => step(-1); $('.next').onclick = () => step(1);

/* ---------- about: text that breaks in dark mode ---------- */
const ABOUT = 'The American Dream promises that anyone who works hard can build a better life. This site traces that promise from 1776 to today. In light mode you see the moments that held it up. In dark mode you see the moments that broke it. Both happened at once. Choose a year and decide what the dream was, and who it was for.';
const about = $('.about-text');
about.setAttribute('aria-label', ABOUT);
ABOUT.split(' ').forEach(word => {
  const w = el('span', { className: 'w' }); w.setAttribute('aria-hidden', 'true');
  [...word].forEach(ch => w.append(el('span', { className: 'c', textContent: ch })));
  about.append(w, ' ');
});
function shatter() {
  $$('.about-text .c').forEach(c => {
    const hard = mode === 'dark' && !calm && Math.random() < .42;
    const x = (Math.random() - .5) * 60, y = (Math.random() - .3) * 90, r = Math.random() < .12 ? (Math.random() - .5) * 120 : 0;
    c.dataset.t = hard ? `translate(${x}px,${y}px) rotate(${r}deg)` : '';
    c.style.transform = c.dataset.t;
  });
}
// letters pull back together near the cursor
$('#about').addEventListener('pointermove', e => {
  if (mode !== 'dark') return;
  $$('.about-text .c').forEach(c => {
    const p = c.parentElement, x = p.offsetLeft + c.offsetLeft, y = p.offsetTop + c.offsetTop, o = about.getBoundingClientRect();
    const near = Math.hypot(e.clientX - o.left - x, e.clientY - o.top - y) < 130;
    c.style.transform = near ? '' : c.dataset.t;
  });
});

/* ---------- views ---------- */
function view(name) {
  $('#home').hidden = name !== 'home'; $('#about').hidden = name !== 'about';
  $('.about-btn').classList.toggle('on', name === 'about');
  scrollTo(0, 0);
  if (name === 'about') { $$('.about-text .c').forEach(c => c.style.transform = ''); setTimeout(shatter, 350); } else moveSelector();
}
$$('[data-view]').forEach(b => b.onclick = () => view(b.dataset.view));

/* ---------- intro ---------- */
const title = $('.intro-title');
const HOMES = [[4,5],[32,17],[13,33],[23,58],[55,24],[38,57],[73,2],[86,18],[65,70],[6,60],[86,80],[52,52],[56,74],[91,56],[75,76],[77,37]];
[...'The American Dream'].forEach(ch => title.append(el('span', { textContent: ch })));
[[19,11,29,42],[20,42,29,31],[49,33,29,42],[0,41,10,42]].forEach(([x,y,w,h]) => {
  const i = el('i'); Object.assign(i.style, { left: x+'%', top: y+'%', width: w+'%', height: h+'%' }); $('.intro-blocks').append(i);
});
function layIntro() {
  title.setAttribute('aria-label', 'The American Dream');
  let n = 0;
  [...title.children].forEach((s, i) => {
    const dark = mode === 'dark';
    if (s.textContent !== ' ') { const [x,y] = HOMES[n++]; s.style.left = dark ? x + '%' : ''; s.style.top = dark ? y + '%' : ''; }
  });
}
$('#intro').addEventListener('pointermove', e => { // letters shy away from the cursor
  if (calm) return;
  [...title.children].forEach(s => {
    const r = s.getBoundingClientRect(), dx = r.x + r.width/2 - e.clientX, dy = r.y + r.height/2 - e.clientY, d = Math.hypot(dx, dy);
    const range = mode === 'dark' ? 180 : 90, f = d < range ? (range - d) / range : 0, k = mode === 'dark' ? 90 : 18;
    s.style.transform = f ? `translate(${dx/d*f*k}px,${dy/d*f*k}px)` : '';
  });
});
const intro = $('#intro');
let entering = false;
function enter(m) { // pick a mode, let the entry page show it, then step into the site
  if (entering) return; entering = true;
  intro.classList.add('picked'); if (m === 'dark') intro.classList.add('to-dark'); // skip the dark intro scene
  setMode(m, false);
  setTimeout(() => intro.classList.add('gone'), calm ? 0 : m === 'dark' ? 250 : 600);
}
$$('.opt').forEach(b => b.onclick = e => { e.stopPropagation(); enter(b.dataset.pick); });

/* ---------- mode ---------- */
function setMode(m, animate) {
  const openYear = current && current.year;
  mode = m; store.set('mode', m);
  document.body.className = m;
  $$('.mode button').forEach(b => b.setAttribute('aria-pressed', m === 'dark'));
  $$('.timeline button').forEach(b => { const p = SLOTS[SHUFFLE[b.dataset.year] - 1]; b.style.setProperty('--px', m === 'dark' ? p[0] + '%' : ''); b.style.setProperty('--py', m === 'dark' ? p[1] + '%' : ''); });
  renderGallery(); layIntro(); setYear(pinned);
  if (!$('#about').hidden) shatter();
  if (openYear) { current = null; open(list().find(i => i.year === openYear)); } // same year, other side
  if (animate && !calm) {
    const f = $('.flash'); f.innerHTML = '<i></i>'.repeat(9);
    setTimeout(() => f.innerHTML = '', 700);
  }
}
$$('.mode button').forEach(b => b.onclick = () => setMode(mode === 'dark' ? 'light' : 'dark', true));

/* ---------- click out of a pinned year (light mode) ---------- */
document.addEventListener('click', e => {
  if (mode !== 'light' || current || !pinned) return;
  if (e.target.closest('.timeline button, .tile, .mode, header, #modal, #intro')) return;
  pinned = null; setYear(null);
});

/* ---------- keyboard ---------- */
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (!intro.classList.contains('gone')) { const k = e.key.toLowerCase(); if (k === 'l' || k === 'd') enter(k === 'l' ? 'light' : 'dark'); else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(mode); } return; }
  if (e.key.toLowerCase() === 'd') return setMode(mode === 'dark' ? 'light' : 'dark', true);
  if (!current && e.key === 'Escape' && pinned) { pinned = null; setYear(null); return; }
  if (current) {
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
    if (e.key === 'Tab') { // keep focus inside the dialog
      const f = $$('#modal button, #modal .scroll, .mode button'), i = f.indexOf(document.activeElement);
      e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    }
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
    const i = YEARS.indexOf(pinned), d = e.key === 'ArrowRight' ? 1 : -1;
    pinned = YEARS[i < 0 ? 0 : (i + d + 7) % 7]; setYear(pinned);
  }
});

setMode(mode);
})();
