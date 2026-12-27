// Radar RSS v2. Todo texto externo entra con textContent; nada se inserta como HTML.
// Las claves de localStorage son las de la v1: no se pierden guardadas, leídas ni ajustes.
const $ = id => document.getElementById(id);
const PAGE = 36;
const number = new Intl.NumberFormat('es-CL');
const store = {
  get(key, fallback = null) { try { return localStorage.getItem('radar-' + key) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('radar-' + key, value); } catch { /* navegación privada o sin espacio */ } },
  list(key) { try { const v = JSON.parse(this.get(key, '[]')); return Array.isArray(v) ? v : []; } catch { return []; } },
};
const DEFAULTS = {theme: 'system', columns: 'auto', 'card-title-size': '16', 'show-images': 'true', 'show-summaries': 'true', 'hide-read': 'false', 'new-tab': 'true'};
const pref = key => (key === 'theme' && store.get('theme-explicit') !== 'true') ? 'system' : store.get(key, DEFAULTS[key]);

let items = [], info = {sources: [], topics: [], totals: {}}, generated = '', complete = false, shown = PAGE, query = '';
const read = new Set(store.list('read')), saved = new Set(store.list('saved')), hidden = new Set(store.list('hidden-sources'));
const archive = new Map(store.list('saved-archive-v1').filter(x => x?.id).map(x => [x.id, x]));

const fold = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const label = category => String(category || '').replace(/^\d+ - /, '');
const web = url => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.href : null; } catch { return null; } };
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value == null) continue;
    if (key in node && typeof value !== 'string') node[key] = value; else node.setAttribute(key === 'className' ? 'class' : key, value);
  }
  node.append(...children.filter(c => c != null && c !== false));
  return node;
}
function ago(iso) {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!Number.isFinite(minutes)) return 'sin fecha';
  if (minutes < 60) return `hace ${Math.max(1, minutes)} min`;
  if (minutes < 1440) return `hace ${Math.round(minutes / 60)} h`;
  return new Date(iso).toLocaleDateString('es-CL', {day: 'numeric', month: 'short', year: 'numeric'});
}

// ---- Rutas y filtros -------------------------------------------------------
function route() {
  const [kind = '', value = ''] = location.hash.replace(/^#\/?/, '').split('/');
  let id = value;
  try { id = decodeURIComponent(value); } catch { /* se usa tal cual */ }
  return {kind, id};
}
const visible = item => !hidden.has(item.source_id) || (item.also_in || []).some(a => !hidden.has(a.source_id));
function selection({kind, id}) {
  // Una guardada sigue disponible aunque ya haya salido del archivo de 45 días.
  if (kind === 'guardadas') {
    const live = new Map(items.map(i => [i.id, i]));
    return [...saved].map(key => live.get(key) || archive.get(key)).filter(Boolean).reverse();
  }
  let list = items.filter(visible);
  if (kind === 'categoria') list = list.filter(i => i.category === id || (i.also_in || []).some(a => a.category === id));
  if (kind === 'tema') list = list.filter(i => i.topics?.includes(id));
  if (kind === 'fuente') list = items.filter(i => i.source_id === id || (i.also_in || []).some(a => a.source_id === id));
  if (kind === 'sin-leer' || pref('hide-read') === 'true') list = list.filter(i => !read.has(i.id));
  return list;
}
function search(list) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return words.length ? list.filter(i => { const text = fold(`${i.title} ${i.summary} ${i.publisher}`); return words.every(w => text.includes(w)); }) : list;
}

// ---- Vistas ----------------------------------------------------------------
function menu(current) {
  const counts = new Map(), topicCounts = new Map();
  let total = 0, unread = 0;
  for (const item of items) {
    if (!visible(item)) continue;
    total++;
    if (!read.has(item.id)) unread++;
    for (const c of new Set([item.category, ...(item.also_in || []).map(a => a.category)])) counts.set(c, (counts.get(c) || 0) + 1);
    for (const t of item.topics || []) topicCounts.set(t, (topicCounts.get(t) || 0) + 1);
  }
  const link = (kind, id, text, count) => el('a', {href: `#/${kind}${id ? '/' + encodeURIComponent(id) : ''}`, 'aria-current': current.kind === kind && current.id === id && 'page'},
    text, count == null ? null : el('span', {}, complete ? number.format(count) : '…'));
  const topics = Map.groupBy ? Map.groupBy(info.topics, t => t.category) : info.topics.reduce((m, t) => m.set(t.category, [...(m.get(t.category) || []), t]), new Map());
  const open = new Set([...$('menu').querySelectorAll('details[open]')].map(d => d.dataset.category));
  $('menu').replaceChildren(
    link('', '', 'Noticias', total), link('sin-leer', '', 'Sin leer', unread),
    el('a', {href: '#/guardadas', 'aria-current': current.kind === 'guardadas' && 'page'}, 'Guardadas', el('span', {}, number.format(saved.size))),
    el('h2', {}, 'Categorías'), ...[...new Set(info.sources.map(s => s.category))].map(c => link('categoria', c, label(c), counts.get(c) || 0)),
    el('h2', {}, 'Temas'), ...[...topics].map(([category, list]) => {
      const box = el('details', {open: open.has(category) || list.some(t => current.kind === 'tema' && current.id === t.id)},
        el('summary', {}, label(category)), ...list.map(t => link('tema', t.id, t.name, topicCounts.get(t.id) || 0)));
      box.dataset.category = category;
      return box;
    }),
    el('h2', {}, 'Radar'), link('fuentes', '', 'Estado de las fuentes'));
}

function outbound(item, props, ...children) {
  const href = web(item.url);
  if (!href) return el('span', props, ...children);
  const a = el('a', {...props, href, rel: 'noopener noreferrer', target: pref('new-tab') === 'true' ? '_blank' : '_self'}, ...children);
  return a;
}
function card(item) {
  const node = el('article', {className: read.has(item.id) ? 'read' : ''});
  const refresh = () => {
    const isRead = read.has(item.id), isSaved = saved.has(item.id);
    node.classList.toggle('read', isRead);
    readBtn.textContent = isRead ? 'Marcar no leída' : 'Marcar leída';
    saveBtn.textContent = isSaved ? 'Guardada' : 'Guardar';
    saveBtn.setAttribute('aria-pressed', String(isSaved));
    readBtn.setAttribute('aria-label', `${readBtn.textContent}: ${item.title}`);
    saveBtn.setAttribute('aria-label', `${isSaved ? 'Quitar de guardadas' : 'Guardar'}: ${item.title}`);
  };
  const mark = value => { value ? read.add(item.id) : read.delete(item.id); store.set('read', JSON.stringify([...read].slice(-20000))); refresh(); menu(route()); };
  const readBtn = el('button', {type: 'button'}), saveBtn = el('button', {type: 'button'});
  readBtn.onclick = () => mark(!read.has(item.id));
  saveBtn.onclick = () => {
    if (saved.delete(item.id)) archive.delete(item.id);
    else { saved.add(item.id); archive.set(item.id, {...item, source: item.publisher, source_ids: item.source_ids || [item.source_id], categories: item.categories || [item.category]}); }
    store.set('saved', JSON.stringify([...saved])); store.set('saved-archive-v1', JSON.stringify([...archive.values()].slice(-350)));
    refresh(); menu(route());
  };
  // Titular e imagen son enlaces normales al medio: teclado, clic central y modificadores funcionan solos.
  const opened = {click: () => mark(true), auxclick: e => e.button === 1 && mark(true)};
  const title = outbound(item, {}, item.title);
  let photo = null;
  if (pref('show-images') === 'true' && web(item.image)) {
    const img = el('img', {src: web(item.image), alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer'});
    photo = outbound(item, {className: 'photo', tabindex: '-1', 'aria-hidden': 'true'}, img);
    img.onerror = () => photo.remove();
  }
  for (const a of [title, photo]) if (a) for (const [name, fn] of Object.entries(opened)) a.addEventListener(name, fn);
  const others = item.also_in || [];
  node.append(...[photo,
    el('div', {className: 'body'},
      el('p', {className: 'meta'}, el('b', {}, item.publisher || ''), ` · ${ago(item.published_at)}`),
      el('h2', {}, title),
      pref('show-summaries') === 'true' && item.summary ? el('p', {className: 'sum'}, item.summary) : null),
    el('div', {className: 'acts'}, saveBtn, readBtn,
      others.length ? el('details', {}, el('summary', {}, `También en ${others.length} ${others.length === 1 ? 'medio' : 'medios'}`),
        el('ul', {}, ...others.map(o => el('li', {}, outbound(o, {}, `${o.publisher}: ${o.title}`))))) : null)].filter(Boolean));
  refresh();
  return node;
}

const RESULT = {ok: 'Al día', sin_cambios: 'Al día', vacia: 'Sin entradas', error: 'Con fallo', pausa: 'En espera tras un fallo'};
function sources() {
  const rows = info.sources.filter(s => fold(s.name + label(s.category)).includes(fold(query)))
    .sort((a, b) => (b.failures || 0) - (a.failures || 0) || a.name.localeCompare(b.name, 'es'));
  const good = info.sources.filter(s => !s.failures).length;
  $('estado').textContent = `${good} de ${info.sources.length} fuentes al día. Quita la marca para ocultar una fuente.`;
  $('contenido').replaceChildren(el('div', {className: 'scroll'}, el('table', {},
    el('thead', {}, el('tr', {}, ...['Fuente', 'Estado', 'Noticias', 'Última noticia'].map(t => el('th', {scope: 'col'}, t)))),
    el('tbody', {}, ...rows.map(s => {
      const box = el('input', {type: 'checkbox', checked: !hidden.has(s.id), 'aria-label': `Mostrar ${s.name}`});
      box.onchange = () => { box.checked ? hidden.delete(s.id) : hidden.add(s.id); store.set('hidden-sources', JSON.stringify([...hidden])); menu(route()); };
      return el('tr', {}, el('td', {}, box, ' ', el('a', {href: `#/fuente/${s.id}`}, s.name)),
        el('td', {className: s.failures ? 'bad' : 'good'}, (RESULT[s.result] || 'Sin comprobar') + (s.failures && s.error ? `: ${s.error}` : '')),
        el('td', {}, number.format(s.articles)), el('td', {}, s.latest ? ago(s.latest) : 'sin fecha'));
    })))));
  $('mas').hidden = true;
}

function render() {
  const current = route();
  menu(current);
  const names = {'': 'Noticias', 'sin-leer': 'Sin leer', guardadas: 'Guardadas', fuentes: 'Estado de las fuentes', categoria: label(current.id),
    tema: info.topics.find(t => t.id === current.id)?.name, fuente: info.sources.find(s => s.id === current.id)?.name};
  $('titulo').textContent = names[current.kind] || 'Noticias';
  document.title = `${$('titulo').textContent} — Radar RSS`;
  if (current.kind === 'fuentes') return sources();
  const list = search(selection(current));
  $('estado').textContent = `${complete || current.kind === 'guardadas' ? number.format(list.length) + (list.length === 1 ? ' noticia' : ' noticias') : 'Cargando el archivo…'}${generated ? ` · edición de ${ago(generated)}` : ''}`;
  const grid = el('div', {className: 'grid', style: `--title:${pref('card-title-size')}px;--columns:${pref('columns')}`, 'data-columns': pref('columns') !== 'auto' && pref('columns')},
    ...list.slice(0, shown).map(card));
  const empty = query ? 'Ninguna noticia coincide con la búsqueda. Prueba con menos palabras.'
    : current.kind === 'guardadas' ? 'Aún no guardas noticias. Usa «Guardar» en cualquier tarjeta.'
    : current.kind === 'tema' ? 'Ninguna noticia de los últimos 45 días menciona este tema en las fuentes del catálogo.'
    : 'No hay noticias para mostrar con estos ajustes.';
  $('contenido').replaceChildren(list.length ? grid : complete ? el('p', {className: 'empty'}, empty) : '');
  $('mas').hidden = list.length <= shown;
}

// ---- Datos -----------------------------------------------------------------
async function json(name, version) {
  const reply = await fetch(`data/${name}.json${version ? '?v=' + encodeURIComponent(version) : ''}`, {cache: version ? 'default' : 'no-cache', signal: AbortSignal.timeout(30000)});
  if (!reply.ok) throw Error(`${name}: ${reply.status}`);
  return reply.json();
}
async function load() {
  const first = await json('noticias');
  if (!items.length) { items = first.articles; generated = first.generated_at; render(); }
  const [all, state] = await Promise.all([json('archivo', first.generated_at), json('fuentes', first.generated_at)]);
  if (all.generated_at !== first.generated_at || state.generated_at !== first.generated_at) throw Error('edición incompleta');
  items = all.articles; info = state; generated = first.generated_at; complete = true;
  // Quien ocultó una búsqueda de un medio en la v1 conserva oculto su feed oficial.
  // Se traslada una sola vez, para que volver a mostrarlo también se recuerde.
  let moved = false;
  for (const s of info.sources) if (s.replaces?.length && s.replaces.every(id => hidden.has(id))) {
    s.replaces.forEach(id => hidden.delete(id)); hidden.add(s.id); moved = true;
  }
  if (moved) store.set('hidden-sources', JSON.stringify([...hidden]));
  $('nuevas').hidden = true;
  render();
}
async function check() {
  if (document.hidden || !complete) return;
  try { $('nuevas').hidden = (await json('noticias')).generated_at === generated; } catch { /* se reintenta en el próximo ciclo */ }
}
const start = () => load().catch(error => {
  console.warn(error);
  $('estado').textContent = items.length ? 'Solo se muestran las noticias más recientes: el resto no se pudo cargar.' : 'No se pudieron cargar las noticias.';
  if (!items.length) { const b = el('button', {className: 'btn main', type: 'button'}, 'Reintentar'); b.onclick = start; $('contenido').replaceChildren(b); }
});

// ---- Controles -------------------------------------------------------------
const dark = matchMedia('(prefers-color-scheme: dark)');
function theme() { const t = pref('theme'); document.documentElement.dataset.theme = t === 'system' ? (dark.matches ? 'dark' : 'light') : t; }
dark.addEventListener('change', theme);
function toggleMenu(open) { $('menu').classList.toggle('open', open); $('menuBtn').setAttribute('aria-expanded', String(open)); }
$('menuBtn').onclick = () => toggleMenu(!$('menu').classList.contains('open'));
$('ajustesBtn').onclick = () => {
  for (const input of document.querySelectorAll('[data-pref]')) {
    if (input.type === 'checkbox') input.checked = pref(input.dataset.pref) === 'true'; else input.value = pref(input.dataset.pref);
  }
  $('ajustes').showModal();
};
$('ajustes').addEventListener('input', ({target}) => {
  if (!target.dataset.pref) return;
  store.set(target.dataset.pref, target.type === 'checkbox' ? String(target.checked) : target.value);
  if (target.dataset.pref === 'theme') store.set('theme-explicit', 'true');
  theme(); render();
});
let timer;
$('buscar').oninput = e => { clearTimeout(timer); timer = setTimeout(() => { query = e.target.value.trim(); shown = PAGE; render(); }, 180); };
$('mas').onclick = () => { const at = shown; shown += PAGE; render(); $('contenido').querySelectorAll('article h2 a')[at]?.focus(); };
$('nuevas').firstElementChild.onclick = start;
addEventListener('hashchange', () => { shown = PAGE; toggleMenu(false); render(); scrollTo(0, 0); $('lista').focus({preventScroll: true}); });
theme(); start(); setInterval(check, 15 * 60000);
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(list => list.forEach(r => r.update())).catch(() => {});
