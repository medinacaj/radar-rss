// Lo que comparten todas las vistas: almacenamiento local, preferencias, carpetas y utilidades.
// Todo texto externo entra con textContent; nada se inserta como HTML.
// Las claves de localStorage son las de la v1: no se pierde nada de lo guardado.
export const $ = id => document.getElementById(id);
export const DAY = 86400000;
export const number = new Intl.NumberFormat('es-CL');
export const store = {
  get(key, fallback = null) { try { return localStorage.getItem('radar-' + key) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem('radar-' + key, value); return true; } catch { return false; } },
  json(key, fallback) { try { return JSON.parse(this.get(key, 'null')) ?? fallback; } catch { return fallback; } },
  list(key) { const v = this.json(key, []); return Array.isArray(v) ? v : []; },
  object(key) { const v = this.json(key, {}); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; },
  save(key, value) { const ok = this.set(key, JSON.stringify(value)); if (!ok) notify('Este navegador no tiene espacio para guardar el cambio.'); return ok; },
};

// Preferencias: valor inicial, valores admitidos y nombre en los respaldos.
const bool = v => v === 'true';
export const PREFS = {
  theme: {def: 'system', ok: ['system', 'light', 'dark'], name: 'theme'},
  accent: {def: 'rojo', ok: ['rojo', 'azul', 'verde', 'violeta'], name: 'accent'},
  font: {def: 'normal', ok: ['normal', 'large'], name: 'fontSize'},
  layout: {def: 'cards', ok: ['cards', 'list', 'lines'], name: 'layout'},
  columns: {def: 'auto', ok: ['auto', '2', '3', '4', '5', '6'], name: 'columns'},
  density: {def: 'comfortable', ok: ['comfortable', 'compact'], name: 'density'},
  'card-title-size': {def: '16', ok: ['14', '15', '16', '17', '18', '19', '20', '21', '22'], name: 'cardTitleSize', type: Number},
  'page-size': {def: '36', ok: ['12', '24', '36', '60'], name: 'pageSize', type: Number},
  'show-images': {def: 'true', ok: ['true', 'false'], name: 'showImages', type: bool},
  'show-summaries': {def: 'true', ok: ['true', 'false'], name: 'showSummaries', type: bool},
  lite: {def: 'false', ok: ['true', 'false'], name: 'lite', type: bool},
  'hide-read': {def: 'false', ok: ['true', 'false'], name: 'hideRead', type: bool},
  'new-tab': {def: 'true', ok: ['true', 'false'], name: 'newTab', type: bool},
  'pause-inactive-sources': {def: 'false', ok: ['true', 'false'], name: 'pauseInactiveSources', type: bool},
  sort: {def: 'newest', ok: ['newest', 'oldest', 'source'], name: 'sort'},
  'start-mode': {def: 'all', ok: ['all', 'unread', 'saved'], name: 'startMode'},
  'max-age': {def: '0', ok: ['0', '1', '7', '30', '90'], name: 'maxAge', type: Number},
};
export const pref = key => {
  if (key === 'theme' && store.get('theme-explicit') !== 'true') return 'system';
  const value = store.get(key);
  return PREFS[key].ok.includes(value) ? value : PREFS[key].def;
};
export const on = key => pref(key) === 'true';
export const images = () => on('show-images') && !on('lite');
export function setPref(key, value) {
  if (!store.set(key, String(value))) notify('Este navegador no permite guardar el ajuste.');
  if (key === 'theme') store.set('theme-explicit', 'true');
  hooks.look(); hooks.render();
}

// Estado de la página. `hooks` evita que las vistas dependan unas de otras.
export const hooks = {render() {}, look() {}, menu() {}};
export const S = {items: [], info: {sources: [], topics: [], totals: {}}, trends: [], agenda: null, generated: '', complete: false};
export const read = new Set(store.list('read')), saved = new Set(store.list('saved')), hidden = new Set(store.list('hidden-sources'));
export const archive = new Map(store.list('saved-archive-v1').filter(x => x?.id).map(x => [x.id, x]));
export const persist = {
  read: () => store.save('read', [...read].slice(-20000)),
  saved: () => store.save('saved', [...saved]) && store.save('saved-archive-v1', [...archive.values()].slice(-350)),
  hidden: () => store.save('hidden-sources', [...hidden]),
};

// ---- Utilidades ------------------------------------------------------------
const ICONS = {
  home: 'm3.5 11 8.5-7 8.5 7M6 10v10h12V10M10 20v-5h4v5', news: 'M4 5h16v14H4zM8 9h8M8 12.5h8M8 16h5', unread: 'M4 6h16v12H4zM4 7l8 6 8-6',
  bookmark: 'M7 4h10v16l-5-3.5L7 20z', pulse: 'M3 12h4l3-7 4 14 3-7h4', chevron: 'm9 6 6 6-6 6', menu: 'M4 7h16M4 12h16M4 17h16', close: 'm6 6 12 12M18 6 6 18',
  sliders: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5', check: 'm5 12.5 4.5 4.5L19 7.5', share: 'M12 15V4M8 7.5 12 4l4 3.5M6 12v8h12v-8',
  mute: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM4 20 20 4', cards: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z', list: 'M4 5h10M4 9h8M4 15h10M4 19h8M17 5h3v4h-3zM17 15h3v4h-3z',
  lines: 'M4 6h16M4 10h16M4 14h16M4 18h16', sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z', brain: 'M9 4a3 3 0 0 0-3 3 3.5 3.5 0 0 0-1 6.5A3.5 3.5 0 0 0 9 19a2.5 2.5 0 0 0 3-2V6a2.5 2.5 0 0 0-3-2zM15 4a3 3 0 0 1 3 3 3.5 3.5 0 0 1 1 6.5A3.5 3.5 0 0 1 15 19a2.5 2.5 0 0 1-3-2',
  cpu: 'M7 7h10v10H7zM10 3.5V7M14 3.5V7M10 17v3.5M14 17v3.5M3.5 10H7M3.5 14H7M17 10h3.5M17 14h3.5', globe: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM3.5 12h17M12 3.5c4.5 4.5 4.5 12.5 0 17M12 3.5c-4.5 4.5-4.5 12.5 0 17',
  flag: 'M6 21V4.5c4-2.5 7 2.5 12 0v9c-5 2.5-8-2.5-12 0', pin: 'M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11zM12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', rocket: 'M5 19l3-1M12 15l-3-3c1-5 4-8 10-8 0 6-3 9-8 10zM9 12H5l2-3h3M12 15v4l3-2v-3', chart: 'M4 20h16M7 16v-4M12 16V6M17 16V9', book: 'M4 5h6a2 2 0 0 1 2 2v12a2 2 0 0 0-2-2H4zM20 5h-6a2 2 0 0 0-2 2v12a2 2 0 0 1 2-2h6z',
  calendar: 'M4 6h16v14H4zM4 10.5h16M8 3.5v4M16 3.5v4', digest: 'M5 4h14v16H5zM8.5 8h7M8.5 11.5h7M8.5 15h4', tag: 'M4 4h8l8 8-8 8-8-8zM8 8h.01', folder: 'M3.5 6h6l2 2.5h9V19h-17z', bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5h4',
  search: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.5 15.5 20 20', more: 'M6 12h.01M12 12h.01M18 12h.01', plus: 'M12 5v14M5 12h14', star: 'm12 4 2.4 5 5.6.8-4 3.9.9 5.5-4.9-2.6-4.9 2.6.9-5.5-4-3.9 5.6-.8z',
  refresh: 'M19 6v4.5h-4.5M19 10.5a7.5 7.5 0 1 0 .4 4', panel: 'M4 5h16v14H4zM13 5v14', filter: 'M4 6h16M7 12h10M10 18h4', prev: 'm15 6-6 6 6 6', open: 'M14 5h5v5M19 5l-8 8M17 14v5H5V7h5', eye: 'M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  volume: 'M4 9.5h3.5L12 6v12l-4.5-3.5H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', stop: 'M7 7h10v10H7z', copy: 'M9 9h10v11H9zM15 9V4H5v11h4', doublecheck: 'm3 12.5 4 4L15 8M11.5 15l1.5 1.5L21 8',
};
const CATEGORY_ICONS = {'01': 'brain', '02': 'cpu', '03': 'globe', '04': 'flag', '05': 'flag', '06': 'globe', '07': 'pin', '08': 'pin', '09': 'rocket', '10': 'chart', '11': 'book'};
export const categoryIcon = category => CATEGORY_ICONS[String(category).slice(0, 2)] || 'news';
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS(svg.namespaceURI, 'path');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); path.setAttribute('d', ICONS[name]); svg.append(path);
  return svg;
}
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === false || value == null) continue;
    if (key in node && typeof value !== 'string') node[key] = value; else node.setAttribute(key === 'className' ? 'class' : key, value);
  }
  node.append(...children.flat().filter(c => c != null && c !== false));
  return node;
}
export const button = (props, ...children) => el('button', {type: 'button', ...props}, ...children);
export function action(text, run, image, main) {
  const b = button({className: `btn${main ? ' main' : ''}`}, image && icon(image), text);
  b.onclick = run;
  return b;
}
export function iconButton(image, text, run, props = {}) {
  const b = button({className: 'icon-btn', title: text, 'aria-label': text, ...props}, icon(image));
  b.onclick = run;
  return b;
}
export function select(name, options, value, change) {
  const node = el('select', {'aria-label': name}, options.map(([v, text]) => el('option', {value: v, selected: v === value}, text)));
  node.onchange = () => change(node.value);
  return node;
}
export const fold = text => String(text || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export const label = category => String(category || '').replace(/^\d+ - /, '');
export const short = name => String(name || '').split(' | ')[0];
export const plainName = name => String(name || '').replace(/^[A-ZÁÉÍÓÚÑ]+ — /, '');
export const web = url => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) && !u.username ? u.href : null; } catch { return null; } };
export const plural = (n, one, many) => `${number.format(n)} ${n === 1 ? one : many}`;
export const group = (list, key) => list.reduce((map, x) => { const k = key(x); if (map.has(k)) map.get(k).push(x); else map.set(k, [x]); return map; }, new Map());
export const time = item => Date.parse(item.published_at || item.first_seen_at) || 0;
export function ago(iso) {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (!Number.isFinite(minutes)) return 'sin fecha';
  if (minutes < 60) return `hace ${Math.max(1, minutes)} min`;
  if (minutes < 1440) return `hace ${Math.round(minutes / 60)} h`;
  const date = new Date(iso);
  return date.toLocaleDateString('es-CL', {day: 'numeric', month: 'short', ...(date.getFullYear() !== new Date().getFullYear() && {year: 'numeric'})});
}
let noticeTimer;
export function notify(text, undo) {
  clearTimeout(noticeTimer);
  const b = undo && button({}, 'Deshacer');
  if (b) b.onclick = () => { $('aviso').replaceChildren(); undo(); };
  // Dentro de un diálogo modal el aviso debe estar en él para verse.
  (document.querySelector('dialog[open]') || document.body).append($('aviso'));
  $('aviso').replaceChildren(text, ...(b ? [b] : []));
  noticeTimer = setTimeout(() => $('aviso').replaceChildren(), undo ? 8000 : 3500);
}
export async function share(title, url) {
  try {
    if (navigator.share) await navigator.share({title, url});
    else { await navigator.clipboard.writeText(url); notify('Enlace copiado'); }
  } catch (error) { if (error.name !== 'AbortError') notify('No se pudo compartir el enlace.'); }
}
export function download(name, text, type) {
  const link = el('a', {href: URL.createObjectURL(new Blob([text], {type})), download: name});
  link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

// ---- Fuentes y carpetas ----------------------------------------------------
export const others = item => item.also_in || [];
export const sourcesOf = item => item.source_id ? [item.source_id, ...others(item).map(a => a.source_id)] : item.source_ids || [];
export const sourceById = id => S.info.sources.find(s => s.id === id);
export const inactive = s => !!s.latest && !s.failures && Date.now() - Date.parse(s.latest) > 30 * DAY;
export const visibleSource = id => !hidden.has(id) && !(on('pause-inactive-sources') && paused().has(id));
let pausedCache = {};
function paused() {
  if (pausedCache.of !== S.info) pausedCache = {of: S.info, ids: new Set(S.info.sources.filter(inactive).map(s => s.id))};
  return pausedCache.ids;
}
// Un feed oficial que reemplazó búsquedas de la v1 hereda la carpeta en que estaban.
const renewed = ids => {
  const wanted = new Set(ids);
  return [...ids.filter(id => sourceById(id)), ...S.info.sources.filter(s => s.replaces?.some(id => wanted.has(id))).map(s => s.id)];
};
const strings = value => (Array.isArray(value) ? value : []).filter(x => typeof x === 'string' && x.length < 150);

export const folders = {
  mine: () => store.object('source-folders-v1'),
  defaults: () => store.object('default-folders-v1'),
  pins: () => strings(store.object('experience-v1').pinnedDestinations),
  categories: () => [...new Set(S.info.sources.map(s => s.category))],
  /** Todas las carpetas, las priorizadas primero: {key, id, own, name, ids, off, pinned}. */
  all() {
    const defaults = this.defaults(), pins = new Set(this.pins());
    const list = this.categories().map(id => {
      const d = defaults[id] || {}, original = S.info.sources.filter(s => s.category === id).map(s => s.id);
      let ids = original;
      if (Array.isArray(d.sources)) {
        const chosen = new Set(renewed(strings(d.sources))), out = new Set(renewed(strings(d.excluded)));
        ids = [...new Set([...chosen, ...original.filter(x => Array.isArray(d.excluded) && !out.has(x))])];
      }
      return {key: id, id, own: false, name: d.name || label(id), ids, off: d.hidden === true};
    });
    for (const [name, ids] of Object.entries(this.mine())) list.push({key: 'carpeta/' + name, id: name, own: true, name, ids: [...new Set(renewed(strings(ids)))], off: false});
    for (const f of list) f.pinned = pins.has(f.key);
    return list.sort((a, b) => b.pinned - a.pinned);
  },
  find(own, id) { return this.all().find(f => f.own === own && f.id === id); },
  href: f => f.own ? `#/carpeta/${encodeURIComponent(f.id)}` : `#/categoria/${encodeURIComponent(f.id)}`,
  taken(name, except) { return this.all().some(f => f.key !== except && fold(f.name) === fold(name)); },
  create(name) { return store.save('source-folders-v1', {...this.mine(), [name]: []}); },
  rename(f, name) {
    if (!f.own) return store.save('default-folders-v1', {...this.defaults(), [f.id]: {...this.defaults()[f.id], name}});
    const next = Object.fromEntries(Object.entries(this.mine()).map(([k, v]) => [k === f.id ? name : k, v]));
    return store.save('source-folders-v1', next) && this.setPins(this.pins().map(p => p === f.key ? 'carpeta/' + name : p));
  },
  setSources(f, ids) {
    if (f.own) return store.save('source-folders-v1', {...this.mine(), [f.id]: ids});
    const excluded = S.info.sources.filter(s => s.category === f.id && !ids.includes(s.id)).map(s => s.id);
    return store.save('default-folders-v1', {...this.defaults(), [f.id]: {...this.defaults()[f.id], sources: ids, excluded}});
  },
  remove(f) {
    if (!f.own) return this.setOff(f.id, true);
    const next = this.mine(); delete next[f.id];
    return store.save('source-folders-v1', next);
  },
  setOff(id, value) { return store.save('default-folders-v1', {...this.defaults(), [id]: {...this.defaults()[id], hidden: value}}); },
  setPins: pins => store.save('experience-v1', {pinnedDestinations: pins.slice(0, 25)}),
  pin(f) { return this.setPins(f.pinned ? this.pins().filter(p => p !== f.key) : [...this.pins(), f.key]); },
};
export const REGIONS = {latinoamerica: ['Toda Latinoamérica', /^0[45678]/], chile: ['Chile y Concepción', /^0[47]/], venezuela: ['Venezuela y Monagas', /^0[58]/], region: ['Latinoamérica', /^06/]};
export const inCategories = (item, test) => test(item.category || '') || others(item).some(a => test(a.category || ''))
  || (!item.category && (item.categories || []).some(test));

// ---- Etiquetas, temas seguidos, búsquedas e intereses ----------------------
export const tags = {
  all: () => store.object('article-tags-v1'),
  of(id) { return strings(this.all()[id]); },
  names() { return [...new Set(Object.values(this.all()).flatMap(strings))].sort((a, b) => a.localeCompare(b, 'es')); },
  set(id, list) { const next = this.all(); if (list.length) next[id] = list; else delete next[id]; return store.save('article-tags-v1', next); },
};
export const followed = {
  list: () => strings(store.list('followed-topics')).slice(0, 12),
  has(term) { return this.list().some(t => fold(t) === fold(term.trim())); },
  toggle(term) {
    const clean = term.trim().slice(0, 40), list = this.list();
    if (!this.has(clean) && list.length >= 12) return notify('Puedes seguir hasta 12 temas.');
    store.save('followed-topics', this.has(clean) ? list.filter(t => fold(t) !== fold(clean)) : [...list, clean]);
    hooks.render();
  },
};
export const searches = {
  list: () => store.list('v12-saved-searches').filter(x => typeof x?.label === 'string' && typeof x.query === 'string').slice(0, 12),
  save: list => store.save('v12-saved-searches', list),
};
export const interests = {
  get() { const v = store.object('v12-preferences'); return {mine: v.mine === true, categories: strings(v.categories), briefing: typeof v.briefing === 'string' ? v.briefing : 'all'}; },
  set(change) { return store.save('v12-preferences', {...this.get(), ...change}); },
  match(item) { const {mine, categories} = this.get(); return !mine || !categories.length || inCategories(item, c => categories.includes(c)); },
};

// ---- Selección de noticias -------------------------------------------------
export const muted = () => store.get('keywords', '').split(',').map(w => fold(w.trim())).filter(w => w.length > 1).slice(0, 30);
let cache = {};
/** Lo que queda tras fuentes ocultas y palabras silenciadas; se recalcula solo si algo cambia. */
export function available() {
  const key = [S.generated, S.items.length, S.info.sources.length, [...hidden].join(), store.get('keywords', ''), pref('pause-inactive-sources')].join('|');
  if (cache.key !== key) {
    const words = muted();
    cache = {key, list: S.items.filter(i => sourcesOf(i).some(visibleSource) && !(words.length && words.some(w => fold(`${i.title} ${i.summary}`).includes(w))))};
  }
  return cache.list;
}
export function matches(item, query) {
  const text = fold(`${item.title} ${item.summary} ${item.publisher}`);
  return fold(query).split(/\s+/).filter(Boolean).every(w => text.includes(w));
}
export const lastVisit = Number(store.get('last-visit')) || 0;
export const isNew = item => lastVisit > 0 && Date.parse(item.first_seen_at) > lastVisit;

export function setRead(list, value) {
  // Marcar una noticia agrupada incluye las de los demás medios que la forman.
  const ids = list.flatMap(i => [i.id, ...others(i).map(a => a.id)]).filter(id => id && read.has(id) !== value);
  for (const id of ids) if (value) read.add(id); else read.delete(id);
  persist.read(); hooks.menu();
  return ids;
}
export function markMany(list) {
  const ids = setRead(list, true);
  hooks.render();
  if (!ids.length) return notify('Ya estaban todas leídas.');
  notify(`${plural(list.length, 'noticia marcada', 'noticias marcadas')} como leídas`, () => { ids.forEach(id => read.delete(id)); persist.read(); hooks.render(); });
}
export function toggleSaved(item) {
  if (saved.delete(item.id)) archive.delete(item.id);
  else { saved.add(item.id); archive.set(item.id, {...item, source: item.publisher, source_ids: sourcesOf(item), categories: item.categories || [item.category]}); }
  persist.saved(); hooks.menu();
}

// ---- Piezas comunes de una noticia -----------------------------------------
/** Enlace normal al medio: teclado, clic central y modificadores funcionan solos. */
export function outbound(item, props, ...children) {
  const href = web(item.url);
  if (!href) return el('span', props, ...children);
  const a = el('a', {...props, href, rel: 'noopener noreferrer', target: on('new-tab') ? '_blank' : '_self'}, ...children);
  const opened = () => { setRead([item], true); a.closest('[data-id]')?.dispatchEvent(new Event('leida')); };
  a.addEventListener('click', opened);
  a.addEventListener('auxclick', e => { if (e.button === 1) opened(); });
  return a;
}
export function photo(item, eager) {
  if (!images() || !web(item.image)) return null;
  const img = el('img', {alt: '', loading: eager ? 'eager' : 'lazy', decoding: 'async', referrerpolicy: 'no-referrer'});
  const box = outbound(item, {className: 'photo', tabindex: '-1', 'aria-hidden': 'true'}, img);
  img.onerror = () => box.remove();
  img.src = web(item.image);
  return box;
}
export const TYPES = {news: 'Noticia', opinion: 'Opinión', analysis: 'Análisis', press_release: 'Comunicado'};
export const typeOf = item => item.type || item.content_type;
export const meta = item => el('p', {className: 'meta'}, el('b', {}, item.publisher || ''), el('time', {datetime: item.published_at}, ago(item.published_at)),
  TYPES[typeOf(item)] && typeOf(item) !== 'news' ? el('span', {}, TYPES[typeOf(item)]) : null);
export const summary = item => on('show-summaries') && item.summary ? el('p', {className: 'sum'}, item.summary) : null;
export function watch(node, item) {
  node.dataset.id = item.id;
  const paint = () => node.classList.toggle('read', read.has(item.id));
  node.addEventListener('leida', paint); paint();
  return node;
}

// ---- Cobertura y seguimiento -----------------------------------------------
const STOP = new Set('sobre tras ante como para entre desde hasta este esta estos estas pero porque cuando donde quien with from that this para'.split(' '));
const tokens = title => new Set(fold(title).split(/[^a-z0-9]+/).filter(w => w.length > 3 && !STOP.has(w)));
let index = {};
function indexed() {
  if (index.of !== S.items) {
    const words = new Map(), sets = new Map();
    for (const i of S.items) { const t = tokens(i.title); sets.set(i, t); for (const w of t) if (words.has(w)) words.get(w).push(i); else words.set(w, [i]); }
    index = {of: S.items, words, sets, near: new Map()};
  }
  return index;
}
/** Noticias con titular muy parecido (4 palabras y 35 % en común) en los 10 días cercanos. */
export function related(item) {
  const {words, sets, near} = indexed();
  if (near.has(item.id)) return near.get(item.id);
  const base = sets.get(item) || tokens(item.title), shared = new Map();
  for (const w of base) for (const o of words.get(w) || []) if (o.id !== item.id) shared.set(o, (shared.get(o) || 0) + 1);
  const found = [...shared].filter(([o, n]) => n >= 4 && n / (base.size + sets.get(o).size - n) >= .35 && Math.abs(time(o) - time(item)) < 10 * DAY).map(([o]) => o);
  near.set(item.id, found);
  return found;
}
export const media = item => [...new Set([item.publisher, ...others(item).map(a => a.publisher), ...related(item).filter(o => Math.abs(time(o) - time(item)) < DAY).flatMap(o => [o.publisher, ...others(o).map(a => a.publisher)])])];
/** Las historias con más medios primero, sin repetir la misma historia. */
export function mostCovered(pool) {
  const used = new Set(), list = [];
  for (const i of pool.map(i => [i, media(i).length]).sort((a, b) => b[1] - a[1] || time(b[0]) - time(a[0])).map(p => p[0])) {
    if (used.has(i.id)) continue;
    used.add(i.id); related(i).forEach(o => used.add(o.id)); list.push(i);
  }
  return list;
}
