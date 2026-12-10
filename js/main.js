(() => {
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const el = (tag, props = {}) => Object.assign(document.createElement(tag), props);
const YEARS = ['1776','1930','1950','1970','1990','2010','2026'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = { get(k){ try { return localStorage.getItem(k) } catch { return null } }, set(k,v){ try { localStorage.setItem(k,v) } catch {} } };
let mode = 'light'; // the entry page always opens in light; the choice is made there
let canvasReady = false;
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

/* clicking a year: the gallery moves to it first, then its entry opens in inspection */
let openT = 0;
function openSoon(y) {
  clearTimeout(openT);
  openT = setTimeout(() => {
    if (pinned !== y || !$('#modal').hidden) return;
    const l = openable().filter(i => String(i.year) === String(y));
    const t = l.find(i => !i.textOnly) || l[0];
    if (t) open(t);
  }, calm ? 0 : 750);
}
/* ---------- timeline ---------- */
const timeline = $('.timeline');
YEARS.forEach(y => {
  const b = el('button', { textContent: y }); b.dataset.year = y;
  b.addEventListener('mouseenter', () => { setYear(y); reveal(y); });
  b.addEventListener('focus', () => { setYear(y); reveal(y); });
  b.addEventListener('click', () => { pinned = y; setYear(pinned); b.classList.add('seen'); reveal(pinned, true); openSoon(y); });   // hover previews; click shows where the year is, then opens it
  timeline.append(b);
});
timeline.addEventListener('mouseleave', () => { clearTimeout(revealT); setYear(pinned); });

/* ---------- zoom the timeline with the trackpad: main years, then every 10, 5 and 1 year ---------- */
const ruler = el('div', { className: 'ruler', tabIndex: -1 });
const ENDS = { '1776': ['Congress adopts the Declaration of Independence.', 'A nation is founded on liberty while millions remain enslaved.'],
               '2026': ['The country turns 250.', 'Rent, debt and the cost of living push the dream further away.'] };
['1776', ...Array.from({ length: 126 }, (_, n) => String(1900 + n)), '2026'].forEach(y => {
  const r = el('div', { className: 'yr' }); r.dataset.y = y;
  if (+y % 10 === 0 || y === '1776' || y === '2026') r.dataset.t10 = '';
  if (+y % 5 === 0 || y === '1776' || y === '2026') r.dataset.t5 = '';
  r.append(el('b', { textContent: y }), el('span'));
  r.addEventListener('mouseenter', () => { setYear(y); reveal(y); });
  r.addEventListener('click', () => { pinned = y; setYear(pinned); reveal(pinned, true); openSoon(y); });
  ruler.append(r);
});
timeline.append(ruler);
const sdot = el('i', { className: 'sdot' });   // a purple circle stands in for the scrollbar on the every-year list
timeline.append(sdot);
const zbtn = (text, label, d) => { const b = el('button', { type: 'button', textContent: text }); b.setAttribute('aria-label', label); b.addEventListener('click', () => stepLevel(d)); return b; };
const zoomOut = zbtn('\u2212', 'Zoom the timeline out', -1), zoomIn = zbtn('+', 'Zoom the timeline in', 1);
const zoomBox = el('div', { className: 'zoom' }); zoomBox.append(zoomOut, zoomIn); $('#home').append(zoomBox);
function moveDot() {
  const range = ruler.scrollHeight - ruler.clientHeight, room = timeline.clientHeight - sdot.offsetHeight;
  sdot.style.top = (range > 0 ? ruler.scrollTop / range * room : 0) + 'px';
}
ruler.addEventListener('scroll', moveDot);
sdot.addEventListener('pointerdown', e => {
  e.preventDefault(); sdot.setPointerCapture(e.pointerId);
  const top = timeline.getBoundingClientRect().top, room = timeline.clientHeight - sdot.offsetHeight;
  const go = ev => { ruler.scrollTop = Math.min(1, Math.max(0, (ev.clientY - top - sdot.offsetHeight / 2) / room)) * (ruler.scrollHeight - ruler.clientHeight); };
  const up = () => { sdot.removeEventListener('pointermove', go); sdot.removeEventListener('pointerup', up); };
  sdot.addEventListener('pointermove', go); sdot.addEventListener('pointerup', up);
});
function fillRuler() {
  const k = mode === 'dark' ? 1 : 0;
  $$('.ruler .yr').forEach(r => r.lastChild.textContent = (ENDS[r.dataset.y] || YEAR_EVENTS[r.dataset.y])[k]);
}
let level = 0;   // 0 main years, 1 every 10, 2 every 5, 3 every year
const ENDPTS = ['1776', '2026'];
const listed = y => level === 0 ? YEARS.includes(y) : ENDPTS.includes(y) || (level === 1 ? +y % 10 === 0 : level === 2 ? +y % 5 === 0 : true);   // the years the timeline is showing
function applyLevel() {
  const eff = level, h = $('#home');
  h.classList.remove('lvl1', 'lvl2', 'lvl3'); if (eff) h.classList.add('lvl' + eff);
  h.classList.toggle('zoomed', eff > 0);
  zoomOut.disabled = eff === 0; zoomIn.disabled = eff === 3;
  if (eff) ruler.removeAttribute('inert'); else ruler.setAttribute('inert', '');
  requestAnimationFrame(moveDot);
  if (canvasReady) {   // the gallery follows the timeline: only the listed years stay
    if (pinned && !listed(pinned)) { pinned = null; year = null; }
    renderGallery(); setYear(year);
    if (mode === 'dark') { layCanvas(false); if (pinned) panTo(pinned); }
    else if (pinned) setTimeout(() => reveal(pinned, true), 30);
  }
  const row = pinned && ruler.querySelector(`.yr[data-y="${pinned}"]`);
  ruler.scrollTop = eff === 3 && row ? Math.max(0, row.offsetTop - ruler.clientHeight / 2) : 0;
}
function stepLevel(d) {
  const n = Math.max(0, Math.min(3, level + d)); if (n === level) return;
  level = n; applyLevel();
  ruler.classList.remove('fade'); void ruler.offsetWidth; ruler.classList.add('fade');
}
let acc = 0, lock = 0, gDone = false, revealT = 0;
timeline.addEventListener('wheel', e => {
  if (!(e.ctrlKey || e.metaKey)) return;      // a trackpad pinch arrives as Ctrl + wheel
  e.preventDefault();
  const now = performance.now(); if (now < lock) return;
  acc += -e.deltaY;                          // spreading your fingers gives a negative deltaY
  if (Math.abs(acc) > 28) { stepLevel(acc > 0 ? 1 : -1); acc = 0; lock = now + 320; }
}, { passive: false });
timeline.addEventListener('gesturestart', e => { e.preventDefault(); gDone = false; });  // Safari pinch
timeline.addEventListener('gesturechange', e => {
  e.preventDefault(); if (gDone) return;
  if (e.scale > 1.25) { stepLevel(1); gDone = true; } else if (e.scale < .8) { stepLevel(-1); gDone = true; }
});
function reveal(y, now) {   // scroll the gallery to this year's pictures
  clearTimeout(revealT);
  const go = () => {
    if (!matchMedia('(min-width:900px)').matches) return;
    if (mode === 'dark') return panTo(y);
    const t = $(`.tile[data-year="${y}"]`); if (t) $('.gallery').scrollTo({ top: t.offsetTop - 30, behavior: calm ? 'auto' : 'smooth' });
  };
  now ? go() : revealT = setTimeout(go, 220);
}
applyLevel(); fillRuler();

function setYear(y) {
  year = y;
  $$('.timeline button[data-year]').forEach(b => { b.classList.toggle('on', b.dataset.year === y); b.setAttribute('aria-pressed', b.dataset.year === pinned); });
  $('#home').classList.toggle('has-year', !!y);
  $$('.yr').forEach(r => r.classList.toggle('on', r.dataset.y === y));
  $$('.tile').forEach(t => t.classList.toggle('hl', t.dataset.year === y));
  const cap = mode === 'dark' && y && !list().some(i => i.year === y) && (ENDS[y] || YEAR_EVENTS[y]);
  $('.hint').textContent = cap ? `${y}: ${cap[1]}` : y ? `${y}: ${list().filter(i => i.year === y).map(i => i.title).join('  ·  ')}`
    : mode === 'light' ? 'Choose a year to see the dream' : 'Choose a year to see it break';
  moveSelector();
}
function moveSelector() {
  const s = $('.selector'), t = $$('.tile.hl');
  if (!t.length) return;
  const a = t[0], z = t[t.length - 1], p = 8;
  s.dataset.year = year;
  const top = a.offsetTop - p;
  if (mode === 'light' && matchMedia('(min-width:900px)').matches) return;   // light uses an outline on the tiles themselves
  Object.assign(s.style, { left: a.offsetLeft - p + 'px', top: top + 'px', width: a.offsetWidth + p*2 + 'px', height: z.offsetTop + z.offsetHeight + p - top + 'px' });
}
addEventListener('resize', moveSelector);

/* ---------- gallery ---------- */
const tag = $('.cursor-tag');
// years with their own artwork: the tile uses images/years/[dark/]YYYY.jpg, the opened view images/years/regular/[dark/]YYYY.jpg
const picSet = (years, k) => Object.entries(years).map(([y, [head, fit]]) => ({ year: y, id: 'y' + y, head, fit, title: YEAR_EVENTS[y][k], summary: YEAR_EVENTS[y][k], body: [], img: `images/years/${k ? 'dark/' : ''}${y}.jpg`, full: `images/years/regular/${k ? 'dark/' : ''}${y}.jpg`, yc: true, pic: true }));
const lightPics = picSet({ 1900: ['The 1900 Census', 'contain'], 1910: ['Glacier National Park', 'cover'], 1920: ['The Nineteenth Amendment', 'cover'], 1940: ['Arsenal of Democracy', 'cover'], 1950: ['Buy Now, Pay Later', 'contain'], 1960: ['Televised Debates', 'cover'], 1980: ['CNN Launches', 'cover'], 2000: ['The 2000 Census', 'contain'], 2020: ['Essential Workers', 'cover'] }, 0);
const darkPics = picSet({ 1900: ['Jim Crow Laws', 'cover'], 1910: ['Angel Island', 'cover'], 1920: ['Prohibition', 'cover'], 1940: ['Fingerprint Registration', 'cover'], 1960: ['Ruby Bridges', 'cover'], 1980: ['Inflation', 'cover'], 2000: ['The Dot-Com Bubble', 'cover'], 2020: ['Black Lives Matter', 'cover'] }, 1);
const pics = () => mode === 'dark' ? darkPics : lightPics;
const textCard = item => ({ ...item, summary: item.title, body: [], head: mode === 'dark' ? 'The dream breaking' : 'The dream', textOnly: true });
const openable = () => galleryList().map(i => i.yc && !i.pic ? textCard(i) : i).sort((a, b) => a.year - b.year);   // every card the gallery shows, text-only ones too
function galleryList() {   // every picture plus a card for each year of the 20th century, in order (dark uses the dark line + images/years/dark/)
  const k = mode === 'dark' ? 1 : 0;
  const cards = Array.from({ length: 126 }, (_, n) => { const y = String(1900 + n); return pics().find(c => c.year === y) || { year: y, id: 'y' + y, title: YEAR_EVENTS[y][k], img: k ? `images/years/dark/${y}.jpg` : `images/years/${y}.jpg`, fit: 'cover', yc: true }; });
  return [...list(), ...cards.filter(c => !(k ? ['1930', '1950', '1970', '1990', '2010'] : ['1930', '1970', '1990', '2010']).includes(c.year))].filter(i => listed(i.year)).sort((a, b) => a.year - b.year);   // the gallery only shows the years the timeline lists
}
function renderGallery() {
  $$('.tile').forEach(t => t.remove());
  galleryList().forEach((item, n) => {
    const t = el('button', { className: 'tile ' + item.fit });
    t.dataset.year = item.year; t.dataset.id = item.id;
    t.setAttribute('aria-label', `${item.title}, ${item.year}`);
    if (RING[n]) { t.style.setProperty('--fx', RING[n][0]); t.style.setProperty('--fy', RING[n][1]); }
    t.style.setProperty('--d', -(n % 7) + 's');
    if (item.yc) {   // a year card: a picture if images/years/YYYY.jpg exists, otherwise just the year and its line
      t.classList.add('ycard'); if (item.pic) t.classList.add('pic');
      const img = el('img', { src: item.img, alt: '', loading: 'lazy' });
      img.onerror = () => { t.classList.add('noimg'); img.remove(); };
      t.append(el('b', { textContent: item.year }), img, el('span', { textContent: item.title }));
      if (!item.pic) {
        t.addEventListener('click', () => { pinned = item.year; setYear(pinned); open(textCard(item)); });
        $('.gallery').append(t); return;
      }
    } else t.append(el('b', { textContent: item.year }), el('img', { src: encodeURI(item.img), alt: item.title }), el('span', { textContent: item.title }));   // photo tiles: just the picture and a year bubble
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

/* ---------- dark: an infinite canvas. Drag or swipe to roam; it wraps in every direction ---------- */
const stage = $('.gallery');
const cv = { z: 1, zmin: .3, x: 0, y: 0, W: 0, H: 0, tw: 0, th: 0, pos: [], tiles: [], raf: 0, drag: null, moved: false, vx: 0, vy: 0, anim: 0 };
const isCanvas = () => mode === 'dark' && matchMedia('(min-width:900px)').matches;
const wrap = (v, n) => ((v % n) + n) % n;
const rnd = i => ((Math.imul(i + 1, 2654435761) >>> 0) % 1000) / 1000;
function paint() {
  if (!cv.W) return;
  const z = cv.z, PW = cv.W * z, PH = cv.H * z, mx = cv.tw * z, my = cv.th * z;   // z: how far the pinch has zoomed the whole canvas
  cv.tiles.forEach((t, i) => {
    const p = cv.pos[i];
    const cx = wrap(z * (p[0] + cv.tw / 2) + cv.x + mx, PW) - mx, cy = wrap(z * (p[1] + cv.th / 2) + cv.y + my, PH) - my;   // where this tile's middle lands
    t.style.translate = `${Math.round(cx - cv.tw / 2)}px ${Math.round(cy - cv.th / 2)}px`;
    t.style.scale = z === 1 ? '' : z;
  });
}
function layCanvas(fresh) {
  cv.tiles = $$('.tile');
  if (!isCanvas() || !cv.tiles.length) { cv.W = 0; cv.tiles.forEach(t => { t.style.translate = ''; t.style.scale = ''; }); return; }
  const oldTw = cv.tw; cv.tw = cv.tiles[0].offsetWidth; cv.th = cv.tiles[0].offsetHeight;
  const n = cv.tiles.length, cw = cv.tw * 1.32, ch = cv.th * 1.45;
  const cols = Math.max(1, Math.round(Math.sqrt(n * (innerWidth / innerHeight) * (ch / cw)))), rows = Math.max(1, Math.round(n / cols));   // as many columns as suits this many tiles
  cv.W = Math.max(cols * cw, innerWidth + cv.tw * 3); cv.H = Math.max(rows * ch, innerHeight + cv.th * 3);
  const sh = cv.H / rows;   // rows share the whole height, and each row's tiles share the whole width, so there are no empty patches
  cv.pos = [];
  for (let rw = 0; rw < rows; rw++) {
    const from = Math.floor(rw * n / rows), k = Math.floor((rw + 1) * n / rows) - from, sw = cv.W / k;
    for (let c = 0; c < k; c++) { const i = from + c;
      cv.pos.push([(c + (rw % 2) * .5) * sw + rnd(i) * (sw - cv.tw) * .5, rw * sh + rnd(i + 500) * (sh - cv.th) * .6]); }
  }
  cv.zmin = Math.max(.3, innerWidth / (cv.W - 2 * cv.tw) * 1.03, innerHeight / (cv.H - 2 * cv.th) * 1.03);   // zoomed out any further, the canvas would run out of tiles
  if (fresh) { cv.z = 1; cv.x = 110 - cv.pos[0][0]; cv.y = 210 - cv.pos[0][1]; }
  else if (oldTw && oldTw !== cv.tw) { const s = cv.tw / oldTw, cx = innerWidth / 2, cy = innerHeight / 2 + 50; cv.x = cx - s * (cx - cv.x); cv.y = cy - s * (cy - cv.y); }   // zoom about the middle of the screen
  paint();
}
function panTo(y) {   // glide to the nearest copy of this year's first tile
  const i = cv.tiles.findIndex(t => t.dataset.year === y); if (i < 0 || !cv.W) return;
  const norm = (d, n) => { d = wrap(d, n); return d > n / 2 ? d - n : d; };
  cv.z = Math.max(cv.z, cv.zmin);
  const tx = cv.x + norm(innerWidth / 2 - (cv.z * (cv.pos[i][0] + cv.tw / 2) + cv.x), cv.W * cv.z);
  const ty = cv.y + norm(innerHeight / 2 + 50 - (cv.z * (cv.pos[i][1] + cv.th / 2) + cv.y), cv.H * cv.z);
  cancelAnimationFrame(cv.raf);
  if (calm) { cv.x = tx; cv.y = ty; paint(); return; }
  const x0 = cv.x, y0 = cv.y, t0 = performance.now();
  const tick = now => { const k = Math.min(1, (now - t0) / 800), e = 1 - Math.pow(1 - k, 3);
    cv.x = x0 + (tx - x0) * e; cv.y = y0 + (ty - y0) * e; paint(); if (k < 1) cv.raf = requestAnimationFrame(tick); };
  cv.raf = requestAnimationFrame(tick);
}
function glide() {   // let go of a drag and keep drifting
  const tick = () => { cv.x += cv.vx; cv.y += cv.vy; cv.vx *= .94; cv.vy *= .94; paint();
    if (Math.abs(cv.vx) + Math.abs(cv.vy) > .2) cv.raf = requestAnimationFrame(tick); };
  cv.raf = requestAnimationFrame(tick);
}
stage.addEventListener('pointerdown', e => {
  if (!isCanvas() || e.button) return;
  cancelAnimationFrame(cv.raf);
  cv.drag = { x: e.clientX, y: e.clientY, px: cv.x, py: cv.y, lx: e.clientX, ly: e.clientY }; cv.moved = false; cv.vx = cv.vy = 0;
});
addEventListener('pointermove', e => {
  const d = cv.drag; if (!d) return;
  if (!cv.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
  cv.moved = true; stage.classList.add('drag'); tag.classList.remove('show');
  cv.x = d.px + e.clientX - d.x; cv.y = d.py + e.clientY - d.y;
  cv.vx = e.clientX - d.lx; cv.vy = e.clientY - d.ly; d.lx = e.clientX; d.ly = e.clientY; paint();
});
addEventListener('pointerup', () => {
  if (!cv.drag) return;
  const moved = cv.moved; cv.drag = null; stage.classList.remove('drag');
  if (moved) { setTimeout(() => cv.moved = false, 0); if (!calm) glide(); }
});
stage.addEventListener('click', e => { if (cv.moved) { e.stopPropagation(); e.preventDefault(); } }, true);   // a drag is not a click
stage.addEventListener('dragstart', e => e.preventDefault());
function zoomAt(px, py, nz) {   // pinch: zoom the canvas about the fingers
  nz = Math.min(2.6, Math.max(cv.zmin, nz)); const k = nz / cv.z; if (k === 1) return;
  cv.x = px - (px - cv.x) * k; cv.y = py - (py - cv.y) * k; cv.z = nz; paint();
}
stage.addEventListener('wheel', e => {
  if (!isCanvas()) return;
  e.preventDefault(); cancelAnimationFrame(cv.raf);
  if (e.ctrlKey || e.metaKey) { zoomAt(e.clientX, e.clientY, cv.z * Math.exp(-e.deltaY * .012)); return; }   // a trackpad pinch arrives as Ctrl + wheel
  cv.x -= e.deltaX; cv.y -= e.deltaY; paint();
}, { passive: false });
let z0 = 1;
stage.addEventListener('gesturestart', e => { e.preventDefault(); z0 = cv.z; });   // Safari pinch
stage.addEventListener('gesturechange', e => { e.preventDefault(); if (isCanvas()) zoomAt(e.clientX, e.clientY, z0 * e.scale); });
canvasReady = true;
let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => layCanvas(!cv.W), 120); });

/* ---------- modal ---------- */
// opened views that run the photo edge to edge; the value is where to hold the crop
const BLEED = { 'images/regular/light/founders.jpg': '50% 45%', 'images/regular/light/creators.jpg': '50% 30%', 'images/years/regular/2020.jpg': '50% 35%', 'images/regular/dark/afford.jpg': '50% 35%', 'images/regular/dark/immigration.jpg': '50% 25%', 'images/regular/dark/opioid.jpg': '50% 50%', 'images/regular/light/ai.jpg': '50% 48%' };
const original = src => src.replace(/^images\/(light|dark)\//, 'images/regular/$1/');   // tiles are duotone; the opened view shows the original photo
const IMGRIGHT = ['images/years/regular/dark/1980.jpg'];   // small photo on the right, text on the left
const NOSCROLL = ['images/years/regular/1950.jpg'];   // fits the panel as is, so it does not scroll
const FULLIMG = ['images/years/regular/1900.jpg'];   // tall documents: the whole image at full width, scroll to see all of it
function open(item) {
  if ($('#modal').hidden) lastFocus = document.activeElement;
  const changed = current && current.year !== item.year;
  current = item; tag.classList.remove('show');
  $('#modal').hidden = false; document.body.style.overflow = 'hidden';
  $('#m-title').textContent = item.head || item.title;
  const y = $('.m-year'); y.innerHTML = String(item.year).replace(/7(?=7)/g,'<i class="k77">7</i>');
  if (changed) { y.classList.remove('roll'); void y.offsetWidth; y.classList.add('roll'); }
  const sc = $('.scroll'); sc.innerHTML = '';
  const lead = el('div', { className: 'lead' }), fig = el('figure'), img = el('img', { src: encodeURI(item.full || original(item.img)), alt: item.title });
  const hold = BLEED[item.full || original(item.img)];
  const words = [item.summary, ...item.body].join(' ').split(/\s+/).filter(Boolean).length;
  const little = words <= 70;   // not much to read: let the photo fill the panel with the line sitting on top of it
  const NOBLEED = ['images/regular/light/ecoa.jpg', 'images/years/regular/1900.jpg', 'images/regular/light/disney.jpg', 'images/regular/light/titleix.jpg', 'images/years/regular/1950.jpg', 'images/years/regular/dark/1910.jpg', 'images/years/regular/dark/1980.jpg'];   // seal artwork: show it whole, never cropped
  $('#modal .body').classList.toggle('imgright', IMGRIGHT.includes(item.full || original(item.img)));
  $('#modal .body').classList.toggle('noscroll', NOSCROLL.includes(item.full || original(item.img)));
  $('#modal .body').classList.toggle('fullimg', FULLIMG.includes(item.full || original(item.img)));
  $('#modal .body').classList.toggle('textonly', !!item.textOnly);
  $('#modal .body').classList.toggle('bleed', !item.textOnly && !NOBLEED.includes(item.full || original(item.img)) && (!!hold || little)); if (hold) img.style.objectPosition = hold;
  img.onerror = () => { img.onerror = null; img.src = encodeURI(item.img); };
  fig.append(img);
  if (item.extra) { // second photo cross-fades on hover
    const two = el('img', { src: original(item.extra), alt: '' }); two.style.opacity = 0; fig.append(two);
    fig.onmouseenter = () => { two.style.opacity = 1; img.style.opacity = 0; };
    fig.onmouseleave = () => { two.style.opacity = 0; img.style.opacity = 1; };
  }
  const txt = el('div'), more = el('button', { innerHTML: '<span>Read more</span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg>' }); more.setAttribute('aria-label', 'Read more');
  txt.append(el('p', { textContent: item.summary }));
  const mbody = $('#modal .body'), isBleed = mbody.classList.contains('bleed');
  $$('#modal .body > .bubble, #modal .body > .bubble-btn').forEach(n => n.remove());
  mbody.style.setProperty('--ph', sc.clientHeight + 'px');
  if (isBleed) {   // photo scrolls at its full size; the caption bubble and arrow ride along the bottom of the photo and leave with it
    txt.className = 'bubble'; lead.append(fig, txt);
    if (item.body.length) { more.classList.add('bubble-btn'); lead.append(more); }
    img.onload = progress;
  } else { lead.append(...(item.textOnly ? [el('b', { textContent: item.year }), txt] : [fig, txt])); if (item.body.length) txt.append(more); }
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
function step(d) {
  const l = openable(); let i = l.findIndex(x => x.id === current.id);
  if (i < 0) { const y = +current.year; i = d > 0 ? l.map(x => +x.year).filter(v => v <= y).length - 1 : l.map(x => +x.year).filter(v => v < y).length; }   // text-only year card: carry on from its place in the timeline
  open(l[(i + d + l.length) % l.length]);
}
function progress() {
  const s = $('.scroll'), max = s.scrollHeight - s.clientHeight;
  $('.track').style.visibility = max > 0 || !$('#modal .body').classList.contains('bleed') ? '' : 'hidden';
  $('.track i').style.top = `calc(${max > 0 ? s.scrollTop / max : 0} * (100% - var(--th)))`;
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
/* entry title: split into letters (both halves share one set of positions) that shy away from the cursor */
$$('.hin .st').forEach(p => { const txt = p.textContent; p.textContent = ''; [...txt].forEach(c => p.append(el('span', { textContent: c, className: c === ' ' ? 'sp' : '' }))); });
$('#intro').addEventListener('pointermove', e => {
  if (calm) return;
  $$('.hin .st span').forEach(s => {
    const r = s.getBoundingClientRect(), dx = r.x + r.width / 2 - e.clientX, dy = r.y + r.height / 2 - e.clientY, d = Math.hypot(dx, dy);
    const range = 130, f = d < range ? (range - d) / range : 0;
    s.style.transform = f ? `translate(${dx / d * f * 30}px,${dy / d * f * 30}px)` : '';
  });
});
$('#intro').addEventListener('pointerleave', () => $$('.hin .st span').forEach(s => s.style.transform = ''));
const intro = $('#intro');
let entering = false;
function enter(m) { // pick a mode, let the entry page show it, then step into the site
  if (entering) return; entering = true;
  intro.classList.add('picked', 'pick-' + m); // the chosen half sweeps across the screen
  setMode(m, false);
  setTimeout(() => intro.classList.add('gone'), calm ? 0 : 650);
}
$$('[data-pick]').forEach(b => b.onclick = e => { e.stopPropagation(); enter(b.dataset.pick); });

/* ---------- mode ---------- */
function setMode(m, animate) {
  const openYear = current && current.year;
  mode = m; store.set('mode', m);
  document.body.className = m;
  $$('.mode button').forEach(b => b.setAttribute('aria-pressed', m === 'dark'));
  $$('.timeline button[data-year]').forEach(b => { const p = SLOTS[SHUFFLE[b.dataset.year] - 1]; b.style.setProperty('--px', m === 'dark' ? p[0] + '%' : ''); b.style.setProperty('--py', m === 'dark' ? p[1] + '%' : ''); });
  renderGallery(); layCanvas(true); layIntro(); fillRuler(); applyLevel(); setYear(pinned);
  if (!$('#about').hidden) shatter();
  if (openYear) {   // the same year on the other side: that side's own event, or the nearest year it has one for
    current = null;
    const l = openable(), same = l.filter(i => i.year === openYear);
    const target = same.find(i => !i.textOnly) || same[0] || l.slice().sort((a, b) => Math.abs(a.year - openYear) - Math.abs(b.year - openYear))[0];
    target ? open(target) : close();
  }
  if (animate && !calm) {
    const f = $('.flash'); f.innerHTML = '<i></i>'.repeat(9);
    setTimeout(() => f.innerHTML = '', 700);
  }
}
$$('.mode button').forEach(b => b.onclick = () => setMode(mode === 'dark' ? 'light' : 'dark', true));

/* ---------- click out of a pinned year (light mode) ---------- */
document.addEventListener('click', e => {
  if (current || !pinned) return;
  if (e.target.closest('.timeline, .yr, .zoom, .tile, .mode, header, #modal, #intro')) return;
  pinned = null; setYear(null);
});

/* ---------- keyboard ---------- */
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (!intro.classList.contains('gone')) { const k = e.key.toLowerCase(); if (k === 'l' || k === 'd') enter(k === 'l' ? 'light' : 'dark'); else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter(mode); } return; }
  if (e.key.toLowerCase() === 'd') return setMode(mode === 'dark' ? 'light' : 'dark', true);
  if (!current && e.key === 'Escape' && level > 0) { level = 0; applyLevel(); return; }
  if (!current && (e.key === '+' || e.key === '=')) return stepLevel(1);
  if (!current && (e.key === '-' || e.key === '_')) return stepLevel(-1);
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
    pinned = YEARS[i < 0 ? 0 : (i + d + 7) % 7]; setYear(pinned); reveal(pinned, true);
  }
});

setMode(mode);
})();
