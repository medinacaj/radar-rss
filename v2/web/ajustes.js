// Panel de ajustes: apariencia, lectura, fuentes, datos y estado.
import {$, PREFS, S, action, ago, archive, button, download, el, fold, folders, group, hidden, hooks, icon, inactive, interests, label, notify, number, on, persist,
  plainName, plural, pref, read, saved, select, setPref, store, visibleSource, web} from './base.js?v=3';

export const VIEWS = [['cards', 'Tarjetas', 'cards'], ['list', 'Lista', 'list'], ['lines', 'Solo titulares', 'lines']];
export const AGES = [['0', 'Todas las fechas'], ['1', 'Últimas 24 horas'], ['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días']];
export const SORTS = [['newest', 'Más nuevas primero'], ['oldest', 'Más antiguas primero'], ['source', 'Por medio']];
export const RESULT = {ok: 'Al día', sin_cambios: 'Al día', vacia: 'Sin entradas', error: 'Con fallo', pausa: 'En espera tras un fallo'};

export function segmented(key, options, name) {
  const box = el('div', {className: 'seg', role: 'group', 'aria-label': name}, options.map(([value, text, image]) => {
    const b = button({'aria-pressed': String(pref(key) === value), 'data-value': value, 'aria-label': image && text, title: image && text}, image ? icon(image) : text);
    b.onclick = () => {
      setPref(key, value);
      for (const x of box.children) x.setAttribute('aria-pressed', String(x === b));
      if (!b.isConnected) $('barra').querySelector(`[aria-label="${name}"] [data-value="${value}"]`)?.focus();
    };
    return b;
  }));
  return box;
}
const row = (title, help, control, stack) => el('div', {className: `row${stack ? ' stack' : ''}`}, el('div', {}, el('b', {}, title), help && el('small', {}, help)), control);
const toggle = (key, title, help) => {
  const input = el('input', {type: 'checkbox', role: 'switch', className: 'switch', checked: on(key), 'aria-label': title});
  input.onchange = () => setPref(key, input.checked);
  return row(title, help, input);
};
const choice = (key, options, name) => select(name, options, pref(key), v => setPref(key, v));
const range = (name, min, max, step, value, input, change) => {
  const node = el('input', {type: 'range', min: String(min), max: String(max), step: String(step), value: String(value), 'aria-label': name});
  node.oninput = () => input(node.value); node.onchange = () => change(node.value);
  return node;
};

const TABS = {
  Apariencia() {
    const colors = {rojo: '#b1172b', azul: '#1d5fb4', verde: '#1f7350', violeta: '#66509f'};
    const swatches = el('div', {className: 'swatches', role: 'group', 'aria-label': 'Color'}, Object.entries(colors).map(([value, color]) => {
      const b = button({'aria-label': `Color ${value}`, 'aria-pressed': String(pref('accent') === value)}, el('i', {style: `--c:${color}`}));
      b.onclick = () => { setPref('accent', value); for (const x of swatches.children) x.setAttribute('aria-pressed', String(x === b)); };
      return b;
    }));
    const sample = el('p', {className: 'sample', style: `font-size:${pref('card-title-size')}px`}, 'Así se verán los titulares de tus noticias');
    const width = store.get('sidebar-width', '276');
    return [row('Tema', null, segmented('theme', [['system', 'Dispositivo'], ['light', 'Claro'], ['dark', 'Oscuro']], 'Tema'), true),
      row('Color', 'Enlaces, botones y selección', swatches),
      row('Texto de la página', null, segmented('font', [['normal', 'Normal'], ['large', 'Grande']], 'Texto de la página')),
      row('Tamaño del titular', null, el('div', {}, range('Tamaño del titular', 14, 22, 1, pref('card-title-size'), v => { sample.style.fontSize = v + 'px'; }, v => setPref('card-title-size', v)), sample), true),
      row('Columnas', 'En la vista de tarjetas. En pantallas pequeñas se reducen solas.', segmented('columns', PREFS.columns.ok.map(v => [v, v === 'auto' ? 'Auto' : v]), 'Columnas'), true),
      row('Espaciado', null, segmented('density', [['comfortable', 'Cómodo'], ['compact', 'Compacto']], 'Espaciado')),
      row('Ancho del menú', 'En pantallas grandes', range('Ancho del menú', 240, 480, 10, width, v => document.documentElement.style.setProperty('--menu', v + 'px'), v => store.set('sidebar-width', v))),
      toggle('show-images', 'Imágenes', 'Fotos que publica cada medio'), toggle('show-summaries', 'Extractos', 'El resumen que envía cada medio'),
      toggle('lite', 'Modo ligero', 'Sin fotos ni animaciones, para conexiones lentas o datos limitados')];
  },
  Lectura() {
    const words = el('textarea', {rows: 3, maxlength: '600', placeholder: 'fútbol, horóscopo, farándula', 'aria-label': 'Palabras silenciadas'});
    words.value = store.get('keywords', '');
    words.onchange = () => { store.set('keywords', words.value.trim()); hooks.render(); };
    const mine = el('input', {type: 'checkbox', role: 'switch', className: 'switch', checked: interests.get().mine, 'aria-label': 'Portada a mi medida'});
    const chips = el('div', {className: 'chips'}, folders.categories().map(c => {
      const b = button({className: 'chip', 'aria-pressed': String(interests.get().categories.includes(c))}, label(c));
      b.onclick = () => {
        const now = interests.get().categories, next = now.includes(c) ? now.filter(x => x !== c) : [...now, c];
        interests.set({categories: next, mine: next.length > 0}); mine.checked = next.length > 0;
        b.setAttribute('aria-pressed', String(next.includes(c))); hooks.render();
      };
      return b;
    }));
    mine.onchange = () => { interests.set({mine: mine.checked}); hooks.render(); };
    return [row('Vista', null, segmented('layout', VIEWS.map(([v, t]) => [v, t]), 'Vista'), true),
      row('Orden', null, choice('sort', SORTS, 'Orden')), row('Periodo', 'El archivo guarda 45 días; Investigación, dos años', choice('max-age', AGES, 'Periodo')),
      row('Noticias por carga', null, segmented('page-size', PREFS['page-size'].ok.map(v => [v, v]), 'Noticias por carga')),
      row('Al abrir', null, choice('start-mode', [['all', 'Portada'], ['unread', 'Sin leer'], ['saved', 'Guardadas']], 'Al abrir')),
      toggle('hide-read', 'Ocultar las leídas', 'Salen de las listas al abrirlas'), toggle('new-tab', 'Abrir en otra pestaña', 'La noticia se abre siempre en el sitio del medio'),
      row('Portada a mi medida', 'Solo tus secciones en la portada, el resumen y la agenda. Elige abajo.', mine), chips,
      row('Palabras silenciadas', 'Oculta las noticias que las contengan. Sepáralas con comas.', words, true),
      row('Atajos de teclado', 'Moverse, guardar y marcar sin ratón', action('Ver atajos', () => { $('ajustes').close(); $('atajos').showModal(); }))];
  },
  Fuentes() {
    const box = el('div'), F = {text: '', show: '', state: ''};
    const apply = () => { persist.hidden(); hooks.render(); };
    const find = el('input', {type: 'search', placeholder: 'Nombre, sitio o dirección del feed', 'aria-label': 'Buscar una fuente'});
    const pass = s => (!F.text || fold(`${s.name} ${s.site} ${s.url} ${label(s.category)}`).includes(F.text)) && (!F.show || (F.show === 'on') === !hidden.has(s.id))
      && (!F.state || ({fail: s.failures > 0, ok: !s.failures, old: inactive(s), auto: s.auto, none: !s.articles})[F.state]);
    const detail = (s, all) => el('div', {className: 'detail'},
      el('p', {className: s.failures ? 'bad' : 'hint'}, `${RESULT[s.result] || 'Sin comprobar'}${s.failures && s.error ? `: ${s.error}` : ''} · ${plural(s.articles, 'noticia', 'noticias')} · última ${s.latest ? ago(s.latest) : 'sin fecha'}`),
      s.url && el('p', {className: 'hint url'}, s.url),
      el('div', {className: 'tools'}, el('a', {className: 'btn', href: `#/fuente/${s.id}`}, 'Ver noticias'),
        s.url && action('Copiar feed', async () => { try { await navigator.clipboard.writeText(s.url); notify('Dirección copiada'); } catch { notify('Este navegador no permitió copiar.'); } }, 'copy')),
      el('fieldset', {}, el('legend', {}, 'Carpetas'), all.map(f => {
        const input = el('input', {type: 'checkbox', checked: f.ids.includes(s.id)});
        input.onchange = () => { const now = folders.find(f.own, f.id); folders.setSources(now, input.checked ? [...now.ids, s.id] : now.ids.filter(x => x !== s.id)); hooks.render(); };
        return el('label', {}, input, f.name);
      })));
    const draw = () => {
      const open = new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.key)), all = folders.all();
      const assigned = new Set(all.flatMap(f => f.ids)), loose = S.info.sources.filter(s => !assigned.has(s.id)).map(s => s.id);
      const list = loose.length ? [...all, {key: 'sin', name: 'Sin carpeta', ids: loose}] : all;
      box.replaceChildren(...list.map(f => {
        const items = f.ids.map(id => S.info.sources.find(s => s.id === id)).filter(s => s && pass(s)).sort((a, b) => plainName(a.name).localeCompare(plainName(b.name), 'es'));
        if (!items.length) return null;
        const count = el('small'), whole = el('input', {type: 'checkbox', role: 'switch', className: 'switch', 'aria-label': `Mostrar ${f.name}`});
        const inputs = items.map(s => {
          const input = el('input', {type: 'checkbox', role: 'switch', className: 'switch', checked: !hidden.has(s.id), 'aria-label': `Mostrar ${plainName(s.name)}`});
          input.onchange = () => { if (input.checked) hidden.delete(s.id); else hidden.add(s.id); sum(); apply(); };
          return input;
        });
        const sum = () => { const n = items.filter(s => !hidden.has(s.id)).length; count.textContent = `${n} de ${items.length}`; whole.checked = n > 0; };
        whole.onclick = e => e.stopPropagation();
        whole.onchange = () => { items.forEach((s, n) => { if (whole.checked) hidden.delete(s.id); else hidden.add(s.id); inputs[n].checked = whole.checked; }); sum(); apply(); };
        sum();
        const node = el('details', {className: 'cat', open: !!F.text || open.has(f.key)}, el('summary', {}, icon('chevron'), f.name, count, whole), items.map((s, n) => {
          const more = button({className: 'name', 'aria-expanded': 'false'}, el('span', {}, plainName(s.name)), s.failures > 0 && el('small', {className: 'bad'}, 'Con fallo'), s.auto && el('small', {}, 'Encontrada automáticamente'));
          const line = el('div', {className: 'source'}, more, inputs[n]);
          more.onclick = () => { const was = line.nextElementSibling?.classList.contains('detail'); if (was) line.nextElementSibling.remove(); else line.after(detail(s, all)); more.setAttribute('aria-expanded', String(!was)); };
          return line;
        }));
        node.dataset.key = f.key;
        return node;
      }).filter(Boolean));
      if (!box.children.length) box.append(el('p', {className: 'empty'}, 'Ninguna fuente coincide.'));
    };
    find.oninput = () => { F.text = fold(find.value.trim()); draw(); };
    draw();
    const auto = S.info.discovery, found = auto?.sources?.length || 0;
    const file = el('input', {type: 'file', accept: '.opml,.xml,text/xml', hidden: true}), report = el('div');
    file.onchange = async () => { const f = file.files[0]; file.value = ''; if (f) previewOPML(f, report, draw); };
    return [el('div', {className: 'tools'}, find, select('Visibilidad', [['', 'Todas'], ['on', 'Visibles'], ['off', 'Ocultas']], '', v => { F.show = v; draw(); }),
      select('Estado', [['', 'Cualquier estado'], ['ok', 'Al día'], ['fail', 'Con fallo'], ['old', 'Más de 30 días sin publicar'], ['none', 'Sin noticias'], ['auto', 'Encontradas solas']], '', v => { F.state = v; draw(); }),
      action('Mostrar todas', () => { hidden.clear(); apply(); draw(); })), box,
    toggle('pause-inactive-sources', 'Pausar las inactivas', 'Oculta las que llevan 30 días sin publicar; vuelven solas cuando publiquen'),
    row('Búsqueda automática de fuentes', auto?.checked_at ? `Cada 48 horas. Última revisión ${ago(auto.checked_at)}: ${plural(auto.last?.checked || 0, 'medio revisado', 'medios revisados')}, ${plural(auto.last?.added || 0, 'fuente añadida', 'fuentes añadidas')}. En total, ${plural(found, 'encontrada', 'encontradas')}.` : 'Cada 48 horas busca el feed oficial de medios que aún no lo tienen. Primera revisión pendiente.', null),
    row('Llevar o traer fuentes', 'OPML sirve para Feedly y otros lectores; CSV, para una hoja de cálculo.', el('div', {}, el('div', {className: 'tools'}, action('Exportar OPML', () => download('radar-rss-fuentes.opml', opml(), 'text/x-opml')), action('Importar OPML', () => file.click()), action('Exportar CSV', () => download('radar-rss-catalogo.csv', csv(S.info.sources.map(s => ({nombre: plainName(s.name), carpeta: label(s.category), sitio: s.site, feed: s.url, visible: visibleSource(s.id) ? 'sí' : 'no', estado: RESULT[s.result] || '', noticias: s.articles, ultima: s.latest || ''}))), 'text/csv;charset=utf-8')), file), report), true)];
  },
  Datos() {
    const file = el('input', {type: 'file', accept: 'application/json,.json', hidden: true});
    file.onchange = async () => { const f = file.files[0]; file.value = ''; if (f) await restore(f); };
    const wipe = (question, run) => () => { if (confirm(question)) { run(); hooks.render(); panel(); notify('Listo'); } };
    const agenda = store.object('agenda-preferences-v1');
    return [row('Respaldo', 'Guarda en un archivo ajustes, guardadas, leídas, carpetas, etiquetas, temas, búsquedas y agenda. Sirve para pasarlos a otro navegador y acepta respaldos de la versión anterior.',
      el('div', {className: 'tools'}, action('Descargar respaldo', () => { download('radar-rss-respaldo.json', JSON.stringify(backup(), null, 1), 'application/json'); notify('Respaldo descargado'); }, null, true), action('Restaurar respaldo', () => file.click()), file), true),
    row('Noticias guardadas', `${number.format(saved.size)} en este navegador`, action('Vaciar', wipe('¿Quitar todas las noticias guardadas?', () => { saved.clear(); archive.clear(); persist.saved(); }))),
    row('Historial de lectura', `${number.format(read.size)} noticias leídas`, action('Borrar', wipe('¿Borrar el historial de lectura?', () => { read.clear(); persist.read(); }))),
    row('Actividades guardadas', `${number.format(agenda.saved?.length || 0)} de la agenda`, action('Vaciar', wipe('¿Quitar todas las actividades guardadas?', () => store.save('agenda-preferences-v1', {version: 1, saved: [], view: agenda.view || 'list'})))),
    row('Carpetas de fábrica', 'Recupera nombres, fuentes y carpetas ocultas. Las tuyas no cambian.', action('Recuperar', wipe('¿Volver a las carpetas de fábrica?', () => store.save('default-folders-v1', {})))),
    row('Ajustes iniciales', 'No toca guardadas, leídas, fuentes ni carpetas', action('Restablecer', wipe('¿Volver a los ajustes iniciales?', () => { for (const key in PREFS) store.set(key, PREFS[key].def); store.set('keywords', ''); store.set('sidebar-width', '276'); hooks.look(); }))),
    row('Privacidad', 'Todo queda en este navegador. Radar RSS no tiene cuentas ni registra lo que lees. Las fotos se cargan desde el sitio de cada medio.', null)];
  },
  Estado() {
    const {sources, totals, discovery} = S.info, failing = sources.filter(s => s.failures), old = sources.filter(inactive);
    const fact = (value, text) => el('div', {}, el('b', {}, number.format(value)), el('span', {}, text));
    return [el('div', {className: 'facts'}, fact(sources.length - failing.length, 'fuentes al día'), fact(failing.length, 'con fallo'), fact(old.length, '30 días sin publicar'), fact(S.items.length, 'noticias')),
      row('Última edición', S.generated ? `${new Date(S.generated).toLocaleString('es-CL', {dateStyle: 'long', timeStyle: 'short'})} (${ago(S.generated)}). Se programa cada hora, pero GitHub puede retrasarla.` : 'Cargando…', null),
      failing.length ? el('ul', {className: 'plain fails'}, failing.sort((a, b) => b.failures - a.failures).map(s => el('li', {}, el('b', {}, plainName(s.name)), el('small', {}, `${s.error || RESULT[s.result]}${s.ok_at ? ` · funcionó ${ago(s.ok_at)}` : ''}`)))) : null,
      el('p', {className: 'hint'}, 'Un fallo no significa que el medio haya cerrado: se reintenta solo, con esperas cada vez más largas.'),
      el('div', {className: 'tools'}, el('a', {className: 'btn', href: '#/fuentes'}, 'Ver todas las fuentes'))].filter(Boolean);
  },
};
let tab = 'Apariencia';
export function panel(name = tab) {
  tab = name;
  $('ajustes').querySelector('.tabs').replaceChildren(...Object.keys(TABS).map(n => {
    const b = button({role: 'tab', id: `tab-${n}`, 'aria-selected': String(n === tab), 'aria-controls': 'panel', tabindex: n === tab ? '0' : '-1'}, n);
    b.onclick = () => { panel(n); $('panel').scrollTop = 0; $(`tab-${n}`).focus(); };
    return b;
  }));
  $('panel').setAttribute('aria-labelledby', `tab-${tab}`);
  $('panel').replaceChildren(...TABS[tab]());
}
export function openSettings(name) { panel(name); if (!$('ajustes').open) $('ajustes').showModal(); $(`tab-${tab}`).focus(); }
$('ajustes').querySelector('.tabs').addEventListener('keydown', e => {
  const names = Object.keys(TABS), step = {ArrowRight: 1, ArrowLeft: -1}[e.key];
  if (step) { e.preventDefault(); $(`tab-${names[(names.indexOf(tab) + step + names.length) % names.length]}`).click(); }
});

// ---- OPML y CSV ------------------------------------------------------------
const xml = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'})[c]);
export function csv(rows) {
  // El apóstrofo evita que una hoja de cálculo ejecute un texto como fórmula.
  const cell = v => { const t = String(v ?? ''); return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
  return '\ufeff' + [Object.keys(rows[0] || {}), ...rows.map(Object.values)].map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
function opml() {
  const byId = new Map(S.info.sources.map(s => [s.id, s]));
  const line = s => `<outline type="rss" text="${xml(plainName(s.name))}" title="${xml(plainName(s.name))}" xmlUrl="${xml(s.url)}" htmlUrl="${xml(web(s.site) || `https://${s.site}`)}"/>`;
  const rows = folders.all().map(f => [f.name, f.ids.map(id => byId.get(id)).filter(s => s?.url && visibleSource(s.id))]).filter(([, list]) => list.length);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0"><head><title>Mis fuentes de Radar RSS</title></head><body>\n${rows.map(([name, list]) => `<outline text="${xml(name)}" title="${xml(name)}">\n${list.map(line).join('\n')}\n</outline>`).join('\n')}\n</body></opml>\n`;
}
const feedKey = url => { const u = web(url); return u ? u.replace(/^https?:\/\/(www\.)?/, '').replace(/#.*$/, '').replace(/\/$/, '') : null; };
async function previewOPML(file, report, done) {
  try {
    if (file.size > 1e6) throw Error('grande');
    const text = await file.text(), doc = new DOMParser().parseFromString(text, 'application/xml');
    if (/<!\s*(DOCTYPE|ENTITY)/i.test(text) || doc.querySelector('parsererror') || doc.documentElement.tagName.toLowerCase() !== 'opml') throw Error('formato');
    const known = new Map(S.info.sources.map(s => [feedKey(s.url), s])), wanted = new Map(), missing = [];
    for (const node of [...doc.querySelectorAll('outline[xmlUrl]')].slice(0, 2000)) {
      const parent = node.parentElement.closest('outline:not([xmlUrl])'), folder = (parent?.getAttribute('title') || parent?.getAttribute('text') || '').trim().slice(0, 45);
      const source = known.get(feedKey(node.getAttribute('xmlUrl')));
      if (!source) missing.push({nombre: node.getAttribute('title') || node.getAttribute('text') || '', carpeta: folder, feed: node.getAttribute('xmlUrl')});
      else wanted.set(folder, [...(wanted.get(folder) || []), source.id]);
    }
    const found = new Set([...wanted.values()].flat());
    report.replaceChildren(el('p', {}, `${plural(found.size, 'fuente reconocida', 'fuentes reconocidas')} y ${missing.length} que no están en el catálogo.`), el('div', {className: 'tools'},
      found.size ? action('Activar y ordenar en carpetas', () => {
        found.forEach(id => hidden.delete(id)); persist.hidden();
        for (const [name, ids] of wanted) {
          if (!name || name === '__proto__') continue;
          let f = folders.all().find(x => fold(x.name) === fold(name));
          if (!f && Object.keys(folders.mine()).length < 25) { folders.create(name); f = folders.find(true, name); }
          if (f) folders.setSources(f, [...new Set([...f.ids, ...ids])]);
        }
        report.replaceChildren(); hooks.render(); done(); notify('Fuentes importadas');
      }, null, true) : null,
      missing.length ? action('Descargar las que faltan', () => download('radar-rss-fuentes-que-faltan.csv', csv(missing), 'text/csv;charset=utf-8')) : null, action('Cancelar', () => report.replaceChildren())));
  } catch (error) { console.warn(error); notify('El archivo no es un OPML válido de menos de 1 MB.'); }
}

// ---- Respaldo --------------------------------------------------------------
const MODULES = {followedTopics: 'followed-topics', v12Preferences: 'v12-preferences', savedSearches: 'v12-saved-searches', agendaPreferences: 'agenda-preferences-v1', experiencePreferences: 'experience-v1'};
export function backup() {
  const preferences = Object.fromEntries(Object.entries(PREFS).map(([key, p]) => [p.name, (p.type || String)(pref(key))]));
  return {format: 'radar-rss-settings-v3', exported_at: new Date().toISOString(),
    preferences: {...preferences, mutedKeywords: store.get('keywords', ''), sidebarWidth: Number(store.get('sidebar-width', '276'))},
    saved: [...saved], read: [...read], hiddenSources: [...hidden], savedArchive: [...archive.values()],
    sourceFolders: folders.mine(), folderDefaults: folders.defaults(), articleTags: store.object('article-tags-v1'),
    modules: Object.fromEntries(Object.entries(MODULES).map(([name, key]) => [name, store.json(key, null)]).filter(([, v]) => v))};
}
/** Traduce un respaldo v2/v3 a las claves del navegador, o falla sin haber tocado nada. */
export function readBackup(data) {
  const ids = value => (Array.isArray(value) ? value : []).filter(x => typeof x === 'string' && x && x.length < 150);
  const plain = value => value && typeof value === 'object' && !Array.isArray(value);
  if (!plain(data) || !/^radar-rss-settings-v[23]$/.test(data.format) || !plain(data.preferences)) throw Error('No es un respaldo');
  const out = {}, p = data.preferences;
  for (const [key, spec] of Object.entries(PREFS)) if (spec.ok.includes(String(p[spec.name]))) out[key] = String(p[spec.name]);
  if (out.theme) out['theme-explicit'] = 'true';
  if (typeof p.mutedKeywords === 'string') out.keywords = p.mutedKeywords.slice(0, 600);
  if (p.sidebarWidth >= 240 && p.sidebarWidth <= 480) out['sidebar-width'] = String(p.sidebarWidth);
  const keep = ids(data.saved), json = (key, value) => { out[key] = JSON.stringify(value); };
  json('saved', keep); json('read', ids(data.read).slice(-20000)); json('hidden-sources', ids(data.hiddenSources));
  if (Array.isArray(data.savedArchive)) json('saved-archive-v1', data.savedArchive.filter(x => plain(x) && keep.includes(x.id) && typeof x.title === 'string' && web(x.url)).slice(-350));
  const map = (value, max, clean) => Object.fromEntries(Object.entries(value).filter(([k]) => k && k !== '__proto__' && k.length <= 150).slice(0, max).map(([k, v]) => [k, clean(v)]));
  if (plain(data.sourceFolders)) json('source-folders-v1', map(data.sourceFolders, 25, ids));
  if (plain(data.folderDefaults)) json('default-folders-v1', map(data.folderDefaults, 40, v => plain(v) ? {name: typeof v.name === 'string' ? v.name.slice(0, 45) : '', hidden: v.hidden === true, ...(Array.isArray(v.sources) && {sources: ids(v.sources)}), ...(Array.isArray(v.excluded) && {excluded: ids(v.excluded)})} : {}));
  if (plain(data.articleTags)) json('article-tags-v1', map(data.articleTags, 3000, v => ids(v).filter(t => t.length <= 30).slice(0, 8)));
  if (plain(data.modules)) for (const [name, key] of Object.entries(MODULES)) if (data.modules[name] && typeof data.modules[name] === 'object') json(key, data.modules[name]);
  return out;
}
async function restore(file) {
  let next;
  try { if (file.size > 5e6) throw Error('grande'); next = readBackup(JSON.parse(await file.text())); }
  catch (error) { console.warn(error); return notify('El archivo no es un respaldo de Radar RSS. No se cambió nada.'); }
  const before = Object.fromEntries(Object.keys(next).map(key => [key, store.get(key)]));
  if (!Object.entries(next).every(([key, value]) => store.set(key, value))) {
    for (const [key, value] of Object.entries(before)) if (value === null) localStorage.removeItem('radar-' + key); else store.set(key, value);
    return notify('No cabe en este navegador. No se cambió nada.');
  }
  // Los respaldos v1 nombran búsquedas ya reemplazadas: al recargar se trasladan a sus feeds.
  store.set('restaurado', 'true');
  location.reload();
}
