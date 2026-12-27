// Agenda: actividades con fecha confirmada, calendario, avisos por confirmar y exportación.
import {DAY, S, action, button, download, el, fold, hidden, icon, interests, label, muted, notify, number, plural, select, share, store, web} from './base.js?v=3';

const KEY = 'agenda-preferences-v1';
const prefs = () => { const v = store.object(KEY); return {version: 1, saved: (Array.isArray(v.saved) ? v.saved : []).filter(x => typeof x === 'string').slice(0, 1000), view: v.view === 'calendar' ? 'calendar' : 'list'}; };
const F = {days: '90', query: '', category: '', locality: '', type: '', price: '', saved: false, month: null, day: null, state: '', limit: 12, open: false};
const zones = new Map();
/** El día de hoy en el lugar de la actividad: las fechas son días locales, no instantes. */
function today(zone = 'America/Santiago') {
  if (!zones.has(zone)) { try { zones.set(zone, new Intl.DateTimeFormat('en-CA', {timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'})); } catch { return new Date().toISOString().slice(0, 10); } }
  return zones.get(zone).format(new Date());
}
const plus = (day, n) => new Date(Date.parse(day + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
const say = (day, options = {weekday: 'long', day: 'numeric', month: 'long'}) => new Date(day + 'T00:00:00Z').toLocaleDateString('es-CL', {timeZone: 'UTC', ...options});
const last = e => e.end_date || e.start_date;
const price = e => e.is_free === true ? 'free' : e.is_free === false ? 'paid' : 'unknown';
const PRICES = {free: 'Gratis', paid: 'De pago', unknown: 'Precio por confirmar'};
const text = e => fold([e.title, e.source_name, e.location, e.locality, e.event_type, e.price_text].join(' '));

function allowed(e) {
  return web(e.url) && !hidden.has(e.source_id) && !hidden.has(e.preference_source_id) && interests.match({category: e.category})
    && !muted().some(w => text(e).includes(w));
}
const filtered = e => (!F.query || fold(F.query).split(/\s+/).every(w => text(e).includes(w))) && (!F.category || e.category === F.category)
  && (!F.locality || e.locality === F.locality) && (!F.type || e.event_type === F.type) && (!F.price || price(e) === F.price) && (!F.saved || prefs().saved.includes(e.id));

const escape = v => String(v).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([;,])/g, '\\$1').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '');
function foldLine(line) { // iCalendar admite 75 octetos por línea.
  const bytes = c => new TextEncoder().encode(c).length, out = [];
  let part = '', size = 0;
  for (const c of line) { if (size + bytes(c) > 74) { out.push(part); part = ' '; size = 1; } part += c; size += bytes(c); }
  return [...out, part].join('\r\n');
}
export function calendarFile(events, generated) {
  const compact = d => d.replace(/-/g, '');
  const stamp = new Date(generated).toISOString().replace(/[-:]|\.\d+/g, '');
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Radar-RSS//Agenda//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    ...events.flatMap(e => ['BEGIN:VEVENT', `UID:${encodeURIComponent(e.id)}@agenda.radar-rss`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${compact(e.start_date)}`, `DTEND;VALUE=DATE:${compact(plus(last(e), 1))}`,
      `SUMMARY:${escape(e.title)}`, ...(e.location || e.locality ? [`LOCATION:${escape([e.location, e.locality].filter(Boolean).join(', '))}`] : []), `DESCRIPTION:${escape('Fuente: ' + e.source_name)}`, `URL:${web(e.url)}`, 'END:VEVENT']),
    'END:VCALENDAR'].map(foldLine).join('\r\n') + '\r\n';
}
const exportEvents = list => { download('radar-rss-agenda.ics', calendarFile(list, S.agenda.generated_at), 'text/calendar;charset=utf-8'); notify(`${plural(list.length, 'actividad exportada', 'actividades exportadas')}. Confirma los cambios con el organizador.`); };

function row(e, redraw, pending) {
  const isSaved = prefs().saved.includes(e.id);
  const save = button({className: 'btn', 'aria-pressed': String(isSaved), 'aria-label': `${isSaved ? 'Quitar de guardadas' : 'Guardar'}: ${e.title}`}, icon('bookmark'), isSaved ? 'Guardada' : 'Guardar');
  save.onclick = () => { const p = prefs(); store.save(KEY, {...p, saved: isSaved ? p.saved.filter(x => x !== e.id) : [...p.saved, e.id]}); redraw(); };
  const state = e.status === 'cancelled' ? 'Cancelada' : e.status === 'postponed' || e.reason === 'postponed' ? 'Aplazada' : 'Fecha por confirmar';
  const until = !pending && last(e) !== e.start_date && el('small', {}, `hasta ${say(last(e), {day: 'numeric', month: 'short'})}`);
  return el('li', {className: 'event'},
    pending ? el('div', {className: 'date text'}, state) : el('time', {className: 'date', datetime: e.start_date}, el('span', {}, say(e.start_date, {month: 'short'})), el('b', {}, String(+e.start_date.slice(8))), el('span', {}, say(e.start_date, {weekday: 'short'}))),
    el('div', {}, el('h3', {}, el('a', {href: web(e.url), target: '_blank', rel: 'noopener noreferrer'}, e.title)),
      el('p', {className: 'meta'}, el('b', {}, e.source_name), el('span', {}, [e.location, e.locality].filter(Boolean).join(', ') || 'Lugar por confirmar'), e.event_type && el('span', {}, e.event_type), el('span', {}, e.price_text || PRICES[price(e)]), until),
      e.date_evidence?.year_inferred && el('p', {className: 'hint'}, 'El anuncio no indica el año: se dedujo de su fecha de publicación.'),
      el('div', {className: 'tools'}, save, action('Compartir', () => share(e.title, web(e.url)), 'share'), !pending && action('A mi calendario', () => exportEvents([e]), 'calendar'))));
}

function month(events, redraw, from, to) {
  F.month = F.month && F.month >= from.slice(0, 7) && F.month <= to.slice(0, 7) ? F.month : from.slice(0, 7);
  if (!F.day?.startsWith(F.month) || F.day < from) F.day = F.month === from.slice(0, 7) ? from : F.month + '-01';
  const first = F.month + '-01', shift = n => { const d = new Date(first + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + n); F.month = d.toISOString().slice(0, 7); F.day = null; redraw(); };
  const cells = Array.from({length: (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7}, () => el('td'));
  for (let d = first; d.startsWith(F.month); d = plus(d, 1)) {
    const n = d < from || d > to ? 0 : events.filter(e => e.start_date <= d && last(e) >= d).length;
    const b = button({'aria-pressed': String(d === F.day), 'aria-label': `${say(d)}: ${plural(n, 'actividad', 'actividades')}`, className: n ? 'has' : null, 'data-day': d}, String(+d.slice(8)), n ? el('small', {}, String(n)) : null);
    b.onclick = () => { F.day = d; redraw(`[data-day="${d}"]`); };
    cells.push(el('td', {}, b));
  }
  while (cells.length % 7) cells.push(el('td'));
  const nav = (name, image, n, off) => { const b = button({className: 'icon-btn', 'aria-label': name, disabled: off}, icon(image)); b.onclick = () => shift(n); return b; };
  return el('div', {className: 'calendar'}, el('div', {className: 'cal-head'}, nav('Mes anterior', 'prev', -1, F.month <= from.slice(0, 7)), el('h2', {}, say(first, {month: 'long', year: 'numeric'})), nav('Mes siguiente', 'chevron', 1, F.month >= to.slice(0, 7))),
    el('table', {}, el('thead', {}, el('tr', {}, ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => el('th', {scope: 'col'}, d)))),
      el('tbody', {}, Array.from({length: cells.length / 7}, (_, n) => el('tr', {}, cells.slice(n * 7, n * 7 + 7))))));
}

export function agenda(redraw) {
  if (!S.agenda) return {status: S.complete ? 'La agenda no está disponible en esta edición. Volverá a intentarse en la próxima.' : 'Cargando actividades…', nodes: []};
  const limit = e => plus(today(e.timezone), Number(F.days));
  const current = S.agenda.items.filter(e => allowed(e) && e.status === 'scheduled' && last(e) >= today(e.timezone));
  const changes = [...S.agenda.pending.filter(e => Date.now() - Date.parse(e.last_seen_at) < 90 * DAY), ...S.agenda.items.filter(e => e.status === 'cancelled' && last(e) >= today(e.timezone))].filter(allowed);
  const events = current.filter(e => e.start_date <= limit(e) && filtered(e)).sort((a, b) => a.start_date.localeCompare(b.start_date) || a.title.localeCompare(b.title, 'es'));
  const {view} = prefs(), values = key => [...new Set(current.map(e => e[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  const pick = (name, key, options) => { const s = select(name, options, F[key], v => { F[key] = v; redraw(`select[aria-label="${name}"]`); }); return s; };
  const seg = (name, options, value, run) => el('div', {className: 'seg', role: 'group', 'aria-label': name}, options.map(([v, t], n) => { const b = button({'aria-pressed': String(v === value)}, t); b.onclick = () => { run(v); redraw(`[aria-label="${name}"] button:nth-child(${n + 1})`); }; return b; }));
  const find = el('input', {type: 'search', placeholder: 'Título, lugar o fuente', 'aria-label': 'Buscar en la agenda', value: F.query});
  let timer;
  find.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { F.query = find.value.trim(); redraw('input[type=search]'); }, 250); };
  const from = today(), day = view === 'calendar' && month(events, redraw, from, plus(from, Number(F.days)));
  const shown = view === 'calendar' ? events.filter(e => e.start_date <= F.day && last(e) >= F.day) : events;
  const kind = e => e.status === 'cancelled' ? 'cancelled' : e.status === 'postponed' || e.reason === 'postponed' ? 'postponed' : 'open';
  const news = changes.filter(e => filtered(e) && (!F.state || kind(e) === F.state)).sort((a, b) => (b.announced_at || b.first_seen_at).localeCompare(a.announced_at || a.first_seen_at));
  const savedCount = [...current, ...changes].filter(e => prefs().saved.includes(e.id)).length;
  const savedOnly = button({className: 'btn', 'aria-pressed': String(F.saved)}, icon('bookmark'), `Guardadas (${savedCount})`);
  savedOnly.onclick = () => { F.saved = !F.saved; redraw(); };
  const box = el('details', {className: 'pending', open: F.open}, el('summary', {}, icon('chevron'), `Fechas por confirmar y cambios (${number.format(news.length)})`),
    el('div', {className: 'tools'}, pick('Estado del anuncio', 'state', [['', 'Todos los estados'], ['open', 'Fecha por confirmar'], ['postponed', 'Aplazadas'], ['cancelled', 'Canceladas']])),
    el('ul', {className: 'events'}, news.slice(0, F.limit).map(e => row(e, redraw, true))),
    news.length > F.limit ? action('Mostrar más', () => { F.limit += 12; redraw(); }) : null);
  box.ontoggle = () => { F.open = box.open; };
  const active = F.query || F.category || F.locality || F.type || F.price || F.saved;
  return {
    status: `${plural(events.length, 'actividad', 'actividades')} de Concepción, Biobío y Monagas con fecha confirmada`,
    nodes: [el('div', {className: 'tools'}, seg('Periodo de la agenda', [['0', 'Hoy'], ['7', '7 días'], ['30', '30 días'], ['90', '90 días']], F.days, v => { F.days = v; }),
      seg('Vista de la agenda', [['list', 'Lista'], ['calendar', 'Calendario']], view, v => store.save(KEY, {...prefs(), view: v})), savedOnly,
      events.length ? action('Exportar todas', () => exportEvents(events), 'calendar') : null),
    el('div', {className: 'tools'}, find, pick('Zona', 'category', [['', 'Todas las zonas'], ...values('category').map(c => [c, label(c)])]), pick('Comuna o ciudad', 'locality', [['', 'Todas las comunas'], ...values('locality').map(v => [v, v])]),
      pick('Tipo de actividad', 'type', [['', 'Todos los tipos'], ...values('event_type').map(v => [v, v])]), pick('Precio', 'price', [['', 'Cualquier precio'], ...Object.entries(PRICES)]),
      active ? action('Limpiar', () => { Object.assign(F, {query: '', category: '', locality: '', type: '', price: '', saved: false}); redraw(); }) : null),
    day, day && el('h2', {className: 'day'}, say(F.day)),
    shown.length ? el('ol', {className: 'events'}, shown.map(e => row(e, redraw))) : el('p', {className: 'empty'}, active ? 'Ninguna actividad coincide con estos filtros.' : 'No hay actividades con fecha confirmada para estos días.'),
    changes.length ? box : null,
    el('p', {className: 'hint'}, 'Fechas anunciadas por las fuentes consultadas, según la hora local de cada lugar. La cobertura puede ser parcial: confirma con el organizador.')].filter(Boolean),
  };
}
