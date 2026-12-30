// Galeri: daftar, pencarian, navigasi, dan tampilan penampil.
const $ = id => document.getElementById(id);
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const STAGES = ['#8fada8', '#e3bf72', '#b7a3b8', '#a9bd8b', '#dba08a', '#9fb4d1'];
const num = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
const size = b => b < 1e6 ? `${num.format(Math.round(b / 1e3))} KB` : `${num.format(b / 1e6)} MB`;
const path = (m, file) => `models/${m.id}/${file}`;

let all = [], shown = [], tag = '', item = null, want = null, viewer = null, job = 0, fromHome = false;

function stageOf(m) {
  if (m.stage) return m.stage;
  let h = 0;
  for (const c of m.id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return STAGES[h % STAGES.length];
}

/* Daftar dan pencarian */
function list() {
  const words = $('q').value.toLowerCase().split(/\s+/).filter(Boolean);
  shown = all.filter(m => {
    const text = [m.name, m.desc, m.author.name, ...m.tags].join(' ').toLowerCase();
    return (!tag || m.tags.includes(tag)) && words.every(w => text.includes(w));
  });
  $('status').textContent = shown.length ? `${shown.length} model` : 'Tidak ada model yang cocok. Coba kata lain atau lepas tagnya.';
  $('list').replaceChildren(...shown.map(m => {
    const a = document.createElement('a');
    a.className = 'tile';
    a.href = '#' + m.id;
    a.dataset.id = m.id;
    a.style.setProperty('--stage', stageOf(m));
    a.onclick = () => { fromHome = true; };
    const h = document.createElement('h2');
    h.textContent = m.name;
    const img = new Image();
    img.loading = 'lazy';
    img.alt = '';
    img.src = path(m, m.preview);
    a.append(h, img);
    return a;
  }));
}

function tags() {
  const count = new Map();
  for (const m of all) for (const t of m.tags) count.set(t, (count.get(t) ?? 0) + 1);
  const names = [...count].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
  $('tags').replaceChildren(...names.map(t => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = t;
    b.setAttribute('aria-pressed', 'false');
    b.onclick = () => {
      tag = tag === t ? '' : t;
      for (const x of $('tags').children) x.setAttribute('aria-pressed', x.textContent === tag);
      list();
    };
    return b;
  }));
}

/* Penampil */
function paint() {
  const p = viewer?.ready && viewer.part >= 0 ? item.parts[viewer.part] : null;
  const live = !!viewer?.ready;
  $('title').textContent = p ? p.name : item.name;
  $('text').textContent = p ? p.desc : item.desc;
  $('viewer').classList.toggle('focus', !!p);
  $('marks').classList.toggle('off', !live || !!p);
  $('prev').hidden = $('next').hidden = !!p || ring().length < 2;
  $('whole').hidden = !p;
  $('pprev').hidden = $('pnext').hidden = !p || item.parts.length < 2;
  $('credit').hidden = $('download').hidden = !!p;
  $('spin').hidden = !live || !!p;
  $('spin').setAttribute('aria-pressed', !!viewer?.spinning);
}

function part(i) {
  const before = viewer.part;
  viewer.focus(i);
  $('msg').hidden = $('reset').hidden = true;
  paint();
  if (i >= 0 && before < 0) $('whole').focus({ preventScroll: true });
  if (i < 0 && before >= 0) viewer.tags[before]?.button.focus({ preventScroll: true });
}
const stepPart = d => part((viewer.part + d + item.parts.length) % item.parts.length);

async function fetchModel(m, progress) {
  const res = await fetch(path(m, 'model.glb'));
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  if (!res.body) return res.arrayBuffer();
  const reader = res.body.getReader(), chunks = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    n += value.length;
    progress(Math.min(1, n / m.bytes));
  }
  return new Blob(chunks).arrayBuffer();
}

async function open(m) {
  const mine = ++job;
  item = m;
  viewer?.clear();
  document.title = `${m.name}, 3D Model Gallery`;
  $('viewer').classList.remove('live');
  $('viewer').style.setProperty('--stage', stageOf(m));
  $('poster').src = path(m, m.preview);
  $('poster').alt = m.name;
  $('author').textContent = `Oleh ${m.author.name}`;
  if (m.author.url) $('author').href = m.author.url; else $('author').removeAttribute('href');
  $('facts').textContent = `CC0, ${num.format(m.triangles)} segitiga, ${size(m.bytes)}`;
  $('download').href = path(m, 'model.glb');
  $('download').download = `${m.id}.glb`;
  $('retry').hidden = $('reset').hidden = true;
  $('msg').hidden = false;
  $('msg').textContent = 'Memuat model 3D';
  $('load').hidden = false;
  $('load').style.transform = 'scaleX(0)';
  paint();
  try {
    const [{ Viewer }, buffer] = await Promise.all([
      import('./viewer.js'),
      fetchModel(m, p => { if (mine === job) $('load').style.transform = `scaleX(${p})`; }),
    ]);
    if (mine !== job) return;
    viewer ??= new Viewer($('stage'), $('marks'), {
      onTouch: () => { $('msg').hidden = true; $('reset').hidden = viewer.part >= 0; },
      onPart: part,
    });
    const object = await viewer.parse(buffer);
    if (mine !== job) return;
    viewer.show(object, m);
    $('load').hidden = true;
    $('viewer').classList.add('live');
    $('msg').textContent = matchMedia('(pointer: coarse)').matches ? 'Geser buat muter, cubit buat zoom' : 'Tarik buat muter, scroll buat zoom';
    paint();
  } catch (err) {
    if (mine !== job) return;
    console.error(err);
    $('load').hidden = true;
    $('msg').textContent = 'Model 3D gagal dimuat. Cek koneksi, lalu coba lagi.';
    $('retry').hidden = false;
  }
}

function close() {
  job++;
  item = null;
  fromHome = false;
  viewer?.clear();
  document.title = '3D Model Gallery';
}

$('whole').onclick = () => part(-1);
$('pprev').onclick = () => stepPart(-1);
$('pnext').onclick = () => stepPart(1);
$('retry').onclick = () => open(item);
$('reset').onclick = () => { viewer.spin(false); viewer.go(); $('reset').hidden = true; paint(); };
$('spin').onclick = () => {
  viewer.spin(!viewer.spinning);
  $('msg').hidden = true;
  $('reset').hidden = false;
  paint();
};

/* Navigasi */
const ring = () => shown.includes(item) ? shown : all;
const clean = () => history.replaceState(null, '', location.pathname + location.search);
function leave() {
  if (fromHome) history.back();
  else { clean(); route(); }
}
function jump(d) {
  const r = ring();
  history.replaceState(null, '', '#' + r[(r.indexOf(item) + d + r.length) % r.length].id);
  route();
}
$('back').onclick = leave;
$('prev').onclick = () => jump(-1);
$('next').onclick = () => jump(1);
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !item) return;
  if (viewer?.ready && viewer.part >= 0) part(-1); else leave();
});

function route() {
  const id = location.hash.slice(1);
  const to = all.find(m => m.id === id) ?? null;
  if (to === want) return;
  const from = want;
  want = to;
  const image = m => m && document.querySelector(`.tile[data-id="${m.id}"] img`);
  const a = !from && to ? image(to) : null, b = from && !to ? image(from) : null;
  const swap = () => {
    $('viewer').hidden = !to;
    $('home').inert = !!to;
    document.body.style.overflow = to ? 'hidden' : '';
    if (to) open(to); else close();
  };
  if (document.startViewTransition && !CALM && (a || b)) {
    if (a) a.style.viewTransitionName = 'model';
    else { $('viewer').classList.remove('live'); $('poster').style.viewTransitionName = 'model'; }
    const vt = document.startViewTransition(() => {
      if (a) { a.style.viewTransitionName = ''; $('poster').style.viewTransitionName = 'model'; }
      swap();
      if (b) { $('poster').style.viewTransitionName = ''; b.style.viewTransitionName = 'model'; }
    });
    vt.ready.catch(() => {});
    vt.finished.catch(() => {}).then(() => {
      $('poster').style.viewTransitionName = '';
      if (b) b.style.viewTransitionName = '';
    });
  } else swap();
  if (to) $('back').focus({ preventScroll: true });
  else document.querySelector(`.tile[data-id="${from.id}"]`)?.focus({ preventScroll: true });
}
addEventListener('hashchange', route);
addEventListener('popstate', route);
$('q').addEventListener('input', list);
$('find').addEventListener('submit', e => { e.preventDefault(); $('q').blur(); });

try {
  const res = await fetch('catalog.json');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  all = await res.json();
  tags();
  list();
  route();
} catch (err) {
  console.error(err);
  $('status').textContent = 'Daftar model gagal dimuat. Muat ulang halaman.';
}
