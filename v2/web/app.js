// Radar RSS v2: rutas, menú, listado y controles. Lo común está en base.js y cada vista en su archivo.
import {$, DAY, PREFS, S, TYPES, action, ago, archive, available, button, categoryIcon, el, fold, folders, followed, group, hidden, hooks, icon, iconButton, inCategories, isNew,
  label, markMany, matches, meta, notify, number, on, others, outbound, persist, photo, plainName, plural, pref, read, REGIONS, saved, searches, select, setPref, setRead, share, short,
  sourceById, sourcesOf, store, summary, tags, time, toggleSaved, typeOf, visibleSource} from './base.js?v=3';
import {openStory, story} from './historia.js?v=3';
import {briefing, front, silence} from './portada.js?v=3';
import {agenda} from './agenda.js?v=3';
import {AGES, RESULT, SORTS, VIEWS, openSettings, segmented} from './ajustes.js?v=3';

let shown = 0, query = '', current = {kind: '', id: ''}, pending = null, preview = null, visible = [];
// Filtros de la visita: se limpian al cambiar de sección, salvo que los traiga una búsqueda guardada.
const NONE = {source: '', type: '', tag: '', unread: false, fresh: false};
let filter = {...NONE}, filtersOpen = false, panelOn = false;
const pageSize = () => Number(pref('page-size'));

// ---- Rutas -----------------------------------------------------------------
const KINDS = ['todas', 'sin-leer', 'guardadas', 'fuentes', 'categoria', 'tema', 'fuente', 'carpeta', 'region', 'etiqueta', 'buscar', 'agenda', 'resumen'];
const OLD = {inicio: '', noticias: 'todas'}; // Direcciones de la v1 que cambiaron de nombre.
function route() {
  const [first = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/'), kind = OLD[first] ?? first;
  let id = rest.join('/');
  try { id = decodeURIComponent(id); } catch { /* se usa tal cual */ }
  return {kind: KINDS.includes(kind) ? kind : '', id};
}
const go = hash => { if (location.hash === hash) arrive(); else location.hash = hash; };
const isList = () => !['', 'agenda', 'resumen', 'fuentes'].includes(current.kind) || (current.kind === '' && !!query);

function selection() {
  const {kind, id} = current;
  // Una guardada sigue disponible aunque ya haya salido del archivo.
  const live = new Map(kind === 'guardadas' || kind === 'etiqueta' ? S.items.map(i => [i.id, i]) : []), stored = ids => ids.map(key => live.get(key) || archive.get(key)).filter(Boolean);
  if (kind === 'guardadas') return stored([...saved]).reverse();
  if (kind === 'etiqueta') return stored(Object.entries(tags.all()).filter(([, list]) => list.includes(id)).map(([key]) => key)).sort((a, b) => time(b) - time(a));
  let list = kind === 'fuente' ? S.items.filter(i => sourcesOf(i).includes(id)) : available();
  if (kind === 'categoria' || kind === 'carpeta') { const f = folders.find(kind === 'carpeta', id), ids = new Set(f?.ids); list = list.filter(i => sourcesOf(i).some(s => ids.has(s))); }
  if (kind === 'region') { const re = (REGIONS[id] || REGIONS.latinoamerica)[1]; list = list.filter(i => inCategories(i, c => re.test(c))); }
  if (kind === 'tema') list = list.filter(i => i.topics?.includes(id));
  if (kind === 'sin-leer' || filter.unread || on('hide-read')) list = list.filter(i => !read.has(i.id));
  const days = Number(pref('max-age'));
  if (days) list = list.filter(i => Date.now() - Date.parse(i.published_at) < days * DAY);
  if (pref('sort') === 'oldest') list = [...list].sort((a, b) => (a.published_at || '9').localeCompare(b.published_at || '9'));
  if (pref('sort') === 'source') list = [...list].sort((a, b) => a.publisher.localeCompare(b.publisher, 'es'));
  return list;
}
const narrow = list => list.filter(i => (!query || matches(i, query)) && (!filter.source || sourcesOf(i).includes(filter.source)) && (!filter.fresh || isNew(i))
  && (!filter.type || (typeOf(i) || 'none') === filter.type) && (!filter.tag || tags.of(i.id).includes(filter.tag)));

// ---- Menú ------------------------------------------------------------------
let menuSearch = '';
function folderMenu(f, anchor) {
  const box = $('opciones'), run = (text, work, image) => { const b = button({role: 'menuitem'}, icon(image), text); b.onclick = () => { box.hidePopover(); work(); }; return b; };
  const ids = new Set(f.ids);
  box.replaceChildren(
    run(f.pinned ? 'Quitar prioridad' : 'Poner primero', () => { folders.pin(f); render(); }, 'star'),
    run('Marcar como leídas', () => markMany(available().filter(i => !read.has(i.id) && sourcesOf(i).some(s => ids.has(s)))), 'doublecheck'),
    run('Elegir fuentes', () => editFolder(f, 'sources'), 'sliders'), run('Cambiar nombre', () => editFolder(f, 'name'), 'folder'),
    run(f.own ? 'Eliminar carpeta' : 'Ocultar carpeta', () => {
      const pins = folders.pins(), before = store.get(f.own ? 'source-folders-v1' : 'default-folders-v1', '{}');
      folders.remove(f); if (current.id === f.id && current.kind === (f.own ? 'carpeta' : 'categoria')) go('#/todas'); render();
      notify(`«${f.name}» ${f.own ? 'eliminada. Sus fuentes siguen en el catálogo' : 'oculta'}`, () => { store.set(f.own ? 'source-folders-v1' : 'default-folders-v1', before); folders.setPins(pins); render(); });
    }, 'mute'));
  box.showPopover();
  const r = anchor.getBoundingClientRect();
  box.style.left = `${Math.max(8, Math.min(r.right - box.offsetWidth, innerWidth - box.offsetWidth - 8))}px`;
  box.style.top = `${Math.max(8, Math.min(r.bottom + 4, innerHeight - box.offsetHeight - 8))}px`;
  box.querySelector('button').focus();
}
$('opciones').addEventListener('keydown', e => {
  const items = [...$('opciones').children], step = {ArrowDown: 1, ArrowUp: -1}[e.key];
  if (step) { e.preventDefault(); items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus(); }
});
function editFolder(f, mode) {
  const dialog = $('carpeta'), create = !f, chosen = new Set(f?.ids);
  const name = el('input', {type: 'text', maxlength: '45', required: true, 'aria-label': 'Nombre de la carpeta', placeholder: 'Nombre de la carpeta', value: f?.name || ''});
  const find = el('input', {type: 'search', 'aria-label': 'Buscar una fuente', placeholder: 'Buscar una fuente'}), list = el('div', {className: 'pick'}), count = el('p', {className: 'hint'});
  const sum = () => { count.textContent = plural(chosen.size, 'fuente elegida', 'fuentes elegidas'); };
  const draw = () => {
    list.replaceChildren(...S.info.sources.filter(s => fold(`${s.name} ${label(s.category)}`).includes(fold(find.value.trim())))
      .sort((a, b) => chosen.has(b.id) - chosen.has(a.id) || plainName(a.name).localeCompare(plainName(b.name), 'es')).map(s => {
        const input = el('input', {type: 'checkbox', checked: chosen.has(s.id)});
        input.onchange = () => { if (input.checked) chosen.add(s.id); else chosen.delete(s.id); sum(); };
        return el('label', {}, input, el('span', {}, plainName(s.name), el('small', {}, label(s.category))));
      }));
  };
  const pick = create || mode === 'sources', form = el('form', {}, el('h2', {}, create ? 'Carpeta nueva' : pick ? `Fuentes de ${f.name}` : 'Cambiar nombre'),
    create || mode === 'name' ? name : null, pick ? [find, count, list] : null,
    el('div', {className: 'tools end'}, action('Cancelar', () => dialog.close()), button({type: 'submit', className: 'btn main'}, create ? 'Crear carpeta' : 'Guardar')));
  form.onsubmit = event => {
    event.preventDefault();
    const text = name.value.trim().replace(/\s+/g, ' ');
    if (create || mode === 'name') {
      if (!text || text === '__proto__' || folders.taken(text, f?.key)) return notify('Ya hay una carpeta con ese nombre.');
      if (create && Object.keys(folders.mine()).length >= 25) return notify('Puedes crear hasta 25 carpetas.');
      if (create) { if (!folders.create(text)) return; folders.setSources({own: true, id: text}, [...chosen]); } else folders.rename(f, text);
    } else folders.setSources(f, [...chosen]);
    dialog.close();
    if (create || (f.own && mode === 'name' && current.kind === 'carpeta' && current.id === f.id)) go(`#/carpeta/${encodeURIComponent(text)}`); else render();
  };
  find.oninput = draw; if (pick) { draw(); sum(); }
  dialog.replaceChildren(form); dialog.showModal();
}

function menu() {
  const list = available(), byFolder = new Map(), topicCounts = new Map(), all = folders.all(), inside = new Map(), unreadOnly = i => !read.has(i.id);
  for (const f of all) for (const id of f.ids) if (inside.has(id)) inside.get(id).push(f.key); else inside.set(id, [f.key]);
  let unread = 0;
  for (const item of list) {
    if (unreadOnly(item)) unread++; else continue;
    for (const key of new Set(sourcesOf(item).flatMap(id => inside.get(id) || []))) byFolder.set(key, (byFolder.get(key) || 0) + 1);
    for (const t of item.topics || []) topicCounts.set(t, (topicCounts.get(t) || 0) + 1);
  }
  const here = `${current.kind}/${current.id}`;
  const link = (kind, id, text, count, image) => el('a', {href: `#/${kind}${id ? '/' + encodeURIComponent(id) : ''}`, 'aria-current': here === `${kind}/${id}` && 'page'},
    image && icon(image), el('span', {className: 'text'}, text), count == null ? null : el('span', {}, S.complete || kind === 'guardadas' ? number.format(count) : '…'));
  const box = $('menu'), open = new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.key)), needle = fold(menuSearch);
  const line = (node, extra) => el('div', {className: 'line'}, node, extra);
  const small = (image, text, run) => iconButton(image, text, run, {className: 'icon-btn small'});
  const folder = f => line(link(f.own ? 'carpeta' : 'categoria', f.id, f.name, byFolder.get(f.key) || 0, f.own ? 'folder' : categoryIcon(f.id)), (() => { const b = small(f.pinned ? 'star' : 'more', `Opciones de ${f.name}`, () => folderMenu(f, b)); return b; })());
  const off = all.filter(f => f.off), mine = followed.list(), names = tags.names(), kept = searches.list();
  const focused = box.contains(document.activeElement) && (document.activeElement.getAttribute('href') || document.activeElement.getAttribute('aria-label'));
  const results = needle ? S.info.sources.filter(s => visibleSource(s.id) && fold(s.name).includes(needle)).slice(0, 20) : [];
  $('secciones').replaceChildren(...[
    link('', '', 'Portada', null, 'home'), link('resumen', '', 'Resumen del día', null, 'digest'), link('agenda', '', 'Agenda', S.agenda ? null : null, 'calendar'),
    link('todas', '', 'Todas', list.length, 'news'), link('sin-leer', '', 'Sin leer', unread, 'unread'), link('guardadas', '', 'Guardadas', saved.size, 'bookmark'),
    ...(mine.length ? [el('h2', {}, 'Temas que sigo'), ...mine.map(t => line(link('buscar', t, t, list.filter(i => unreadOnly(i) && matches(i, t)).length, 'bell'), small('close', `Dejar de seguir ${t}`, () => followed.toggle(t))))] : []),
    ...(kept.length ? [el('h2', {}, 'Búsquedas guardadas'), ...kept.map((s, n) => {
      const b = button({className: 'as-link'}, icon('search'), el('span', {className: 'text'}, s.label)); b.onclick = () => runSearch(s);
      return line(b, small('close', `Eliminar la búsqueda ${s.label}`, () => { searches.save(kept.filter((_, m) => m !== n)); render(); }));
    })] : []),
    el('div', {className: 'nav-head'}, el('h2', {}, 'Carpetas'), small('plus', 'Crear una carpeta', () => editFolder(null)))].filter(Boolean));
  const names2 = all.filter(f => !f.off && fold(f.name).includes(needle));
  $('carpetas').replaceChildren(...[
    ...names2.map(folder), !needle && link('region', 'latinoamerica', 'Toda Latinoamérica', null, 'globe'),
    ...results.map(s => link('fuente', s.id, plainName(s.name), null, 'news')), needle && !names2.length && !results.length && el('p', {className: 'hint'}, 'Sin carpetas ni fuentes con ese nombre.'),
    !needle && off.length > 0 && (() => { const b = button({className: 'as-link'}, icon('eye'), `Mostrar ${plural(off.length, 'carpeta oculta', 'carpetas ocultas')}`); b.onclick = () => { off.forEach(f => folders.setOff(f.id, false)); render(); }; return b; })(),
    ...(names.length ? [el('h2', {}, 'Etiquetas'), ...names.map(t => link('etiqueta', t, t, Object.values(tags.all()).filter(l => l.includes(t)).length, 'tag'))] : []),
    el('h2', {}, 'Temas'), ...[...group(S.info.topics, t => t.category)].map(([category, topics]) => {
      const node = el('details', {open: open.has(category) || topics.some(t => here === `tema/${t.id}`)}, el('summary', {}, icon('chevron'), label(category)), ...topics.map(t => link('tema', t.id, short(t.name), topicCounts.get(t.id) || 0)));
      node.dataset.key = category;
      return node;
    }),
    el('h2', {}, 'Actualización'), link('fuentes', '', 'Estado de las fuentes', null, 'pulse'),
    (() => { const b = button({className: 'as-link'}, icon('refresh'), el('span', {className: 'text'}, 'Buscar una edición nueva')); b.onclick = () => check(true); return b; })(),
    el('p', {className: 'hint'}, S.generated ? `Edición de ${ago(S.generated)}` : 'Cargando…')].filter(Boolean));
  if (focused && document.activeElement === document.body) [...box.querySelectorAll('a,button')].find(n => n.getAttribute('href') === focused || n.getAttribute('aria-label') === focused)?.focus({preventScroll: true});
}

// ---- Tarjetas --------------------------------------------------------------
function card(item) {
  const act = (name, run) => { const b = button({className: 'icon-btn'}, icon(name)); b.onclick = run; return b; };
  const name = (b, text, pressed) => { b.title = text; b.setAttribute('aria-label', `${text}: ${item.title}`); if (pressed != null) b.setAttribute('aria-pressed', String(pressed)); };
  const save = act('bookmark', () => { toggleSaved(item); paint(); }), mark = act('check', () => { setRead([item], !read.has(item.id)); paint(); });
  const send = act('share', () => share(item.title, item.url)), look = act('eye', () => showPreview(item));
  name(send, 'Compartir'); name(look, 'Vista previa'); look.classList.add('look'); save.classList.add('save'); mark.classList.add('mark');
  const paint = () => {
    node.classList.toggle('read', read.has(item.id));
    name(save, saved.has(item.id) ? 'Quitar de guardadas' : 'Guardar', saved.has(item.id));
    name(mark, read.has(item.id) ? 'Marcar como no leída' : 'Marcar como leída', read.has(item.id));
  };
  const n = others(item).length, category = item.category || item.categories?.[0];
  const compare = n ? button({className: 'link also'}, `También en ${plural(n, 'medio', 'medios')}`) : null;
  if (compare) compare.onclick = () => openStory(item, visible, '#comparar');
  const node = el('article', {}, photo(item), el('div', {className: 'body'}, meta(item), el('h2', {}, outbound(item, {}, item.title)), summary(item), compare,
    tags.of(item.id).length ? el('p', {className: 'mytags'}, tags.of(item.id).map(t => el('a', {href: `#/etiqueta/${encodeURIComponent(t)}`}, icon('tag'), t))) : null),
  el('div', {className: 'acts'}, save, mark, look, send, category && current.kind !== 'categoria' ? el('a', {className: 'tag', href: `#/categoria/${encodeURIComponent(category)}`}, label(category)) : null));
  node.dataset.id = item.id;
  node.addEventListener('leida', paint);
  paint();
  return node;
}

// La cuadrícula conserva el orden de lectura y cada tarjeta ocupa solo su altura real.
const ROW = 2, GAP = 16;
const encajar = new ResizeObserver(entries => {
  for (const {target} of entries) target.style.gridRowEnd = `span ${Math.ceil((target.getBoundingClientRect().height + GAP) / ROW)}`;
});
function stream(list) {
  const layout = panelOn ? 'list' : pref('layout');
  const box = el('div', {className: `${{cards: 'grid', list: 'list', lines: 'lines'}[layout]} ${pref('density')}`, 'data-columns': layout === 'cards' && pref('columns') !== 'auto' && pref('columns')}, list.slice(0, shown).map(card));
  if (layout === 'cards') for (const node of box.children) encajar.observe(node);
  return box;
}

// ---- Panel de lectura ------------------------------------------------------
function showPreview(item) {
  if (!panelOn || innerWidth < 1100) return openStory(item, visible.includes(item) ? visible : [item]);
  preview = item;
  const step = n => { const at = visible.indexOf(preview); if (at + n >= 0 && at + n < Math.min(shown, visible.length)) showPreview(visible[at + n]); };
  $('lectura').replaceChildren(story(item, {step}));
  document.querySelectorAll('main article').forEach(a => a.classList.toggle('chosen', a.dataset.id === item.id));
  $('lectura').querySelector('h2').focus({preventScroll: true});
}

// ---- Barra del listado -----------------------------------------------------
function toolbar(base, list) {
  const saves = ['guardadas', 'etiqueta'].includes(current.kind);
  const set = change => { filter = {...filter, ...change}; shown = pageSize(); render(); };
  const chips = [];
  const chip = (text, clear) => { const b = button({className: 'chip', 'aria-label': `Quitar filtro: ${text}`}, text, icon('close')); b.onclick = clear; chips.push(b); };
  if (query) chip(`«${query}»`, () => { if (current.kind === 'buscar') go('#/todas'); else { query = ''; $('buscar').value = ''; render(); } });
  if (!saves && pref('max-age') !== '0') chip(AGES.find(a => a[0] === pref('max-age'))[1], () => setPref('max-age', '0'));
  if (filter.source) chip(plainName(sourceById(filter.source)?.name), () => set({source: ''}));
  if (filter.type) chip(TYPES[filter.type] || 'Sin clasificar', () => set({type: ''}));
  if (filter.tag) chip(filter.tag, () => set({tag: ''}));
  if (filter.unread) chip('Sin leer', () => set({unread: false}));
  if (filter.fresh) chip('Nuevas desde tu visita', () => set({fresh: false}));
  if (!saves && on('hide-read') && current.kind !== 'sin-leer') chip('Leídas ocultas', () => setPref('hide-read', 'false'));
  if (query.length > 2 && !filtersOpen || query.length > 2) { const b = button({className: 'chip', 'aria-pressed': String(followed.has(query))}, icon('bell'), followed.has(query) ? 'Siguiendo' : 'Seguir este tema'); b.onclick = () => followed.toggle(query); chips.push(b); }

  const counts = new Map(), types = new Map();
  if (filtersOpen) for (const i of base) { for (const s of new Set(sourcesOf(i))) counts.set(s, (counts.get(s) || 0) + 1); types.set(typeOf(i) || 'none', (types.get(typeOf(i) || 'none') || 0) + 1); }
  const back = name => () => $('filtros').querySelector(`[aria-label="${name}"]`)?.focus();
  const pick = (name, options, value, change) => el('label', {}, el('span', {}, name), select(name, options, value, v => { change(v); back(name)(); }));
  const toggle = button({className: 'btn', 'aria-expanded': String(filtersOpen), 'aria-controls': 'filtros'}, icon('filter'), 'Filtros');
  toggle.onclick = () => { filtersOpen = !filtersOpen; render(); $('barra').querySelector('[aria-controls=filtros]').focus(); };
  const aside = button({className: 'icon-btn wide-only', title: 'Panel de lectura', 'aria-label': 'Panel de lectura', 'aria-pressed': String(panelOn)}, icon('panel'));
  aside.onclick = () => { panelOn = !panelOn; preview = null; render(); $('barra').querySelector('[aria-label="Panel de lectura"]').focus(); };
  $('barra').replaceChildren(toggle, panelOn ? '' : segmented('layout', VIEWS, 'Vista'), aside);
  $('filtros').hidden = !filtersOpen && !chips.length;
  $('filtros').replaceChildren(...(filtersOpen ? [el('div', {className: 'fields'},
    saves ? null : [pick('Periodo', AGES, pref('max-age'), v => setPref('max-age', v)), pick('Orden', SORTS, pref('sort'), v => setPref('sort', v)),
      pick('Lectura', [['', 'Todas'], ['si', 'Sin leer']], filter.unread ? 'si' : '', v => set({unread: !!v}))],
    pick('Fuente', [['', 'Todas las fuentes'], ...[...counts].map(([id, n]) => [id, `${plainName(sourceById(id)?.name) || 'Otra'} (${n})`]).sort((a, b) => a[1].localeCompare(b[1], 'es'))], filter.source, v => set({source: v})),
    pick('Tipo', [['', 'Todos los tipos'], ...Object.entries({...TYPES, none: 'Sin clasificar'}).filter(([k]) => types.has(k)).map(([k, t]) => [k, `${t} (${types.get(k)})`])], filter.type, v => set({type: v})),
    tags.names().length ? pick('Etiqueta', [['', 'Todas'], ...tags.names().map(t => [t, t])], filter.tag, v => set({tag: v})) : null,
    pref('layout') === 'cards' && !panelOn ? pick('Columnas', PREFS.columns.ok.map(v => [v, v === 'auto' ? 'Automáticas' : v]), pref('columns'), v => setPref('columns', v)) : null),
  el('div', {className: 'tools'}, list.some(i => !read.has(i.id)) ? action('Marcar estas como leídas', () => markMany(list.slice(0, shown).filter(i => !read.has(i.id))), 'doublecheck') : null,
    action('Guardar esta búsqueda', keepSearch, 'bookmark'))] : []), ...(chips.length ? [el('div', {className: 'chips'}, chips)] : []));
}
const GEO = {latinoamerica: 'latam', chile: 'chile', venezuela: 'venezuela', region: 'region'};
function keepSearch() {
  const list = searches.list();
  if (list.length >= 12) return notify('Puedes guardar hasta 12 búsquedas.');
  const entry = {label: [query || $('titulo').textContent, filter.source && plainName(sourceById(filter.source)?.name), pref('max-age') !== '0' && `${pref('max-age')} d`].filter(Boolean).join(' · ').slice(0, 65), query,
    geo: current.kind === 'region' ? GEO[current.id] || 'latam' : 'all', age: Number(pref('max-age')), category: current.kind === 'categoria' ? current.id : 'all', feed: filter.source || (current.kind === 'fuente' ? current.id : ''),
    ...(['carpeta', 'tema', 'etiqueta', 'sin-leer'].includes(current.kind) && {hash: `#/${current.kind}${current.id ? '/' + encodeURIComponent(current.id) : ''}`}), type: filter.type, tag: filter.tag, unread: filter.unread};
  if (list.some(x => JSON.stringify(x) === JSON.stringify(entry))) return notify('Esta búsqueda ya está guardada.');
  if (searches.save([...list, entry])) { menu(); notify('Búsqueda guardada en el menú'); }
}
function runSearch(s) {
  const region = Object.keys(GEO).find(k => GEO[k] === s.geo);
  pending = {query: s.query, filter: {...NONE, source: sourceById(s.feed) ? s.feed : '', type: s.type || '', tag: s.tag || '', unread: !!s.unread}};
  store.set('max-age', PREFS['max-age'].ok.includes(String(s.age)) ? String(s.age) : '0');
  go(s.hash?.startsWith('#/') ? s.hash : s.category && s.category !== 'all' ? `#/categoria/${encodeURIComponent(s.category)}` : region ? `#/region/${region}` : '#/todas');
}

// ---- Estado de las fuentes -------------------------------------------------
function sources() {
  const rows = S.info.sources.filter(s => fold(s.name + label(s.category)).includes(fold(query))).sort((a, b) => (b.failures || 0) - (a.failures || 0) || a.name.localeCompare(b.name, 'es'));
  $('estado').textContent = `${S.info.sources.filter(s => !s.failures).length} de ${S.info.sources.length} fuentes al día`;
  return [el('div', {className: 'tools'}, action('Administrar fuentes', () => openSettings('Fuentes'), 'sliders'), action('Ver diagnóstico', () => openSettings('Estado'), 'pulse')),
    el('div', {className: 'scroll'}, el('table', {className: 'data'},
      el('thead', {}, el('tr', {}, ['Fuente', 'Estado', 'Noticias', 'Última noticia'].map(t => el('th', {scope: 'col'}, t)))),
      el('tbody', {}, rows.map(s => el('tr', {}, el('td', {}, el('a', {href: `#/fuente/${s.id}`}, s.name)),
        el('td', {className: s.failures ? 'bad' : 'good'}, (RESULT[s.result] || 'Sin comprobar') + (s.failures && s.error ? `: ${s.error}` : '')),
        el('td', {}, number.format(s.articles)), el('td', {}, s.latest ? ago(s.latest) : 'sin fecha'))))))];
}

// ---- Página ----------------------------------------------------------------
function title() {
  const {kind, id} = current;
  return {todas: 'Todas las noticias', 'sin-leer': 'Sin leer', guardadas: 'Guardadas', fuentes: 'Estado de las fuentes', agenda: 'Agenda', resumen: 'Resumen del día', buscar: `Noticias sobre «${id}»`,
    categoria: () => folders.find(false, id)?.name || label(id), carpeta: id, etiqueta: `Etiqueta: ${id}`, region: (REGIONS[id] || REGIONS.latinoamerica)[0],
    tema: short(S.info.topics.find(t => t.id === id)?.name), fuente: plainName(sourceById(id)?.name)}[kind] || (query ? 'Resultados de la búsqueda' : 'Portada');
}
const redraw = focus => { render(); if (focus) $('contenido').querySelector(focus)?.focus({preventScroll: true}); };
function render() {
  const listing = isList(), name = title();
  menu(); encajar.disconnect();
  $('titulo').textContent = typeof name === 'function' ? name() : name;
  document.title = `${$('titulo').textContent} — Radar RSS`;
  $('barra').hidden = !listing; $('mas').hidden = true;
  $('lectura').hidden = !(listing && panelOn); $('cuerpo').classList.toggle('split', listing && panelOn);
  if (!listing) {
    $('filtros').hidden = true;
    let nodes;
    if (current.kind === 'fuentes') nodes = sources();
    else if (current.kind) {
      const view = current.kind === 'agenda' ? agenda(redraw) : S.complete ? briefing(redraw) : {status: 'Cargando…', nodes: []};
      $('estado').textContent = view.status; nodes = view.nodes;
    } else {
      $('estado').textContent = S.items.length ? `${new Date().toLocaleDateString('es-CL', {weekday: 'long', day: 'numeric', month: 'long'})} · edición de ${ago(S.generated)}` : 'Cargando…';
      nodes = S.complete ? front(() => { pending = {query: '', filter: {...NONE, fresh: true}}; go('#/todas'); }) : [];
      if (S.complete && !nodes.length) nodes = [el('p', {className: 'empty'}, 'No queda nada sin leer en la portada. En «Todas» tienes el archivo completo.')];
    }
    return $('contenido').replaceChildren(...nodes.filter(Boolean));
  }
  const base = selection(), list = visible = narrow(base), saves = ['guardadas', 'etiqueta'].includes(current.kind);
  toolbar(base, list);
  $('estado').textContent = `${S.complete || saves ? plural(list.length, 'noticia', 'noticias') : 'Cargando el archivo…'}${S.generated ? ` · edición de ${ago(S.generated)}` : ''}`;
  const empty = query ? 'Ninguna noticia coincide con la búsqueda. Prueba con menos palabras.' : list.length < base.length ? 'Ninguna noticia cumple estos filtros. Quita alguno arriba.'
    : current.kind === 'guardadas' ? 'Aún no guardas noticias. Usa el marcador de cualquier tarjeta.' : pref('max-age') !== '0' ? 'No hay noticias en este periodo. Elige uno más amplio.'
    : current.kind === 'carpeta' ? 'Esta carpeta aún no tiene noticias. En sus opciones del menú puedes elegir las fuentes.'
    : current.kind === 'tema' ? 'Ninguna noticia de los últimos 45 días menciona este tema en las fuentes del catálogo.' : 'No hay noticias para mostrar con estos ajustes.';
  $('contenido').replaceChildren(list.length ? stream(list) : S.complete || saves ? el('p', {className: 'empty'}, empty) : '');
  $('mas').hidden = list.length <= shown;
  if (panelOn) {
    if (preview && list.includes(preview)) document.querySelector(`main article[data-id="${CSS.escape(preview.id)}"]`)?.classList.add('chosen');
    else { preview = null; $('lectura').replaceChildren(el('p', {className: 'empty'}, 'Elige «Vista previa» en una noticia para leer aquí su extracto. El titular abre el medio.')); }
  }
}
hooks.render = render; hooks.menu = menu;

// ---- Datos -----------------------------------------------------------------
async function json(name, version) {
  const reply = await fetch(`data/${name}.json${version ? '?v=' + encodeURIComponent(version) : ''}`, {cache: version ? 'default' : 'no-cache', signal: AbortSignal.timeout(30000)});
  if (!reply.ok) throw Error(`${name}: ${reply.status}`);
  return reply.json();
}
function moveHidden() {
  // Quien ocultó una búsqueda de un medio en la v1 conserva oculto su feed oficial.
  // Se traslada una sola vez, para que volver a mostrarlo también se recuerde.
  let moved = false;
  for (const s of S.info.sources) if (s.replaces?.length && s.replaces.every(id => hidden.has(id))) { s.replaces.forEach(id => hidden.delete(id)); hidden.add(s.id); moved = true; }
  if (moved) persist.hidden();
}
async function load() {
  const first = await json('noticias'), version = first.generated_at;
  if (!S.items.length) { S.items = first.articles; S.generated = version; render(); }
  const [all, state] = await Promise.all([json('archivo', version), json('fuentes', version)]);
  if (all.generated_at !== version || state.generated_at !== version) throw Error('edición incompleta');
  // Agenda y temas en alza son complementos: si faltan, las noticias se muestran igual.
  const [events, trends] = await Promise.all(['agenda', 'tendencias'].map(name => json(name, version).catch(() => null)));
  S.agenda = events?.version === 1 && Array.isArray(events.items) && Array.isArray(events.pending) ? events : null;
  S.trends = Array.isArray(trends?.topics) ? trends.topics : [];
  S.items = all.articles; S.info = state; S.generated = version; S.complete = true;
  moveHidden();
  $('nuevas').hidden = true;
  render();
}
async function check(asked) {
  if (!S.complete || (document.hidden && !asked)) return;
  try {
    const same = (await json('noticias')).generated_at === S.generated;
    if (asked) { if (same) notify(`Ya tienes la última edición, de ${ago(S.generated)}`); else { await load(); notify('Edición nueva cargada'); } } else $('nuevas').hidden = same;
  } catch { if (asked) notify('No se pudo comprobar. Revisa tu conexión.'); }
}
const start = () => load().catch(error => {
  console.warn(error);
  $('estado').textContent = S.items.length ? 'Solo se muestran las noticias más recientes: el resto no se pudo cargar.' : 'No se pudieron cargar las noticias.';
  if (S.complete) return;
  $('contenido').replaceChildren(action('Reintentar', start, 'refresh', true), ...(S.items.length ? [stream(S.items)] : []));
});

// ---- Controles -------------------------------------------------------------
const dark = matchMedia('(prefers-color-scheme: dark)');
function look() {
  const root = document.documentElement, theme = pref('theme') === 'system' ? (dark.matches ? 'dark' : 'light') : pref('theme'), width = Number(store.get('sidebar-width'));
  Object.assign(root.dataset, {theme, accent: pref('accent'), font: pref('font'), lite: pref('lite')});
  root.style.setProperty('--title', `${pref('card-title-size')}px`);
  root.style.setProperty('--columns', pref('columns') === 'auto' ? '3' : pref('columns'));
  root.style.setProperty('--menu', `${width >= 240 && width <= 480 ? width : 276}px`);
  const text = theme === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
  $('temaBtn').replaceChildren(icon(theme === 'dark' ? 'sun' : 'moon')); $('temaBtn').title = text; $('temaBtn').setAttribute('aria-label', text);
}
hooks.look = look;
dark.addEventListener('change', look);
$('temaBtn').onclick = () => setPref('theme', document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
for (const [id, name] of [['menuBtn', 'menu'], ['ajustesBtn', 'sliders'], ['cerrarAjustes', 'close'], ['cerrarAtajos', 'close'], ['cerrarAcerca', 'close']]) $(id).append(icon(name));
function toggleMenu(open) { $('menu').classList.toggle('open', open); $('menuBtn').setAttribute('aria-expanded', String(open)); }
$('menuBtn').onclick = () => toggleMenu(!$('menu').classList.contains('open'));
$('ajustesBtn').onclick = () => openSettings();
$('cerrarAjustes').onclick = () => $('ajustes').close();
$('cerrarAtajos').onclick = () => $('atajos').close(); $('cerrarAcerca').onclick = () => $('acerca').close();
$('acercaBtn').onclick = () => $('acerca').showModal();
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('mousedown', e => {
    const r = dialog.getBoundingClientRect();
    if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) dialog.close();
  });
  // El aviso vive en el diálogo abierto; al cerrarlo vuelve a la página para seguir viéndose.
  dialog.addEventListener('close', () => { if (dialog.contains($('aviso'))) document.body.append($('aviso')); });
  dialog.addEventListener('click', e => { if (e.target.closest('a[href^="#/"]')) dialog.close(); });
}
$('buscarMenu').oninput = e => { menuSearch = e.target.value.trim(); menu(); };
let timer;
$('buscar').oninput = e => { clearTimeout(timer); timer = setTimeout(() => { query = e.target.value.trim(); shown = pageSize(); render(); }, 180); };
$('buscar').onkeydown = e => { if (e.key === 'Enter' && $('buscar').value.trim()) { clearTimeout(timer); go(`#/buscar/${encodeURIComponent($('buscar').value.trim())}`); } };
$('mas').onclick = () => { const at = shown; shown += pageSize(); render(); $('contenido').querySelectorAll('article h2 a')[at]?.focus(); };
$('nuevas').firstElementChild.onclick = start;

// Atajos: los mismos de la v1.
let combo = 0;
const rows = () => [...$('contenido').querySelectorAll('[data-id]')];
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select,dialog,[popover]')) return;
  const {key} = e;
  if (Date.now() - combo < 1200) {
    combo = 0;
    const to = {i: '#/', r: '#/resumen', a: '#/agenda', t: '#/todas'}[key];
    if (to) { e.preventDefault(); go(to); }
    return;
  }
  if (key === 'g') combo = Date.now();
  else if (key === '/') { e.preventDefault(); $('buscar').focus(); }
  else if (key === '?') $('atajos').showModal();
  else if ('jkosmv'.includes(key)) {
    const list = rows(), now = document.activeElement.closest?.('[data-id]'), at = list.indexOf(now);
    if (key === 'j' || key === 'k') {
      const next = list[Math.max(0, Math.min(list.length - 1, at + (key === 'j' ? 1 : -1)))], a = next?.querySelector('h2 a,h3 a,li > a') || next?.querySelector('a:not(.photo)');
      a?.focus(); next?.scrollIntoView({block: 'nearest'});
      return;
    }
    if (!now) return;
    const item = S.items.find(i => i.id === now.dataset.id) || archive.get(now.dataset.id);
    if (!item) return;
    if (key === 'o') now.querySelector('a:not(.photo)')?.click();
    if (key === 'v') showPreview(item);
    if (key === 's') { toggleSaved(item); notify(saved.has(item.id) ? 'Guardada' : 'Quitada de guardadas'); }
    if (key === 'm') setRead([item], !read.has(item.id));
    now.dispatchEvent(new Event('leida'));
  }
});

function arrive() {
  silence();
  current = route();
  // Al cambiar de sección se cierra la búsqueda: el título y la lista deben coincidir.
  query = pending?.query ?? (current.kind === 'buscar' ? current.id : ''); filter = pending?.filter ?? {...NONE}; pending = null;
  $('buscar').value = query; shown = pageSize(); preview = null; toggleMenu(false); render();
}
addEventListener('hashchange', () => {
  if (location.hash === '#lista') return;
  arrive(); scrollTo(0, 0); $('lista').focus({preventScroll: true});
});
addEventListener('pagehide', () => store.set('last-visit', String(Date.now())));
document.addEventListener('visibilitychange', () => { if (document.hidden) store.set('last-visit', String(Date.now())); });
addEventListener('offline', () => notify('Sin conexión: puedes seguir leyendo lo ya cargado'));

if (!location.hash && pref('start-mode') !== 'all') history.replaceState(null, '', pref('start-mode') === 'unread' ? '#/sin-leer' : '#/guardadas');
look(); arrive(); start(); setInterval(check, 15 * 60000);
if (store.get('restaurado')) { localStorage.removeItem('radar-restaurado'); notify('Respaldo restaurado'); }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js', {updateViaCache: 'none'}).catch(error => console.warn('Lectura sin conexión no disponible:', error));
