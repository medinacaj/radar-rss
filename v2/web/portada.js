// Portada y Resumen del día.
import {$, DAY, S, action, ago, available, button, categoryIcon, el, fold, folders, followed, hooks, icon, iconButton, images, inCategories, interests, isNew,
  label, lastVisit, matches, media, meta, mostCovered, notify, number, on, others, outbound, photo, plural, read, REGIONS, short, store, summary, time, watch} from './base.js?v=3';
import {openStory} from './historia.js?v=3';

const within = (item, hours) => { const age = Date.now() - time(item); return item.published_at && age < hours * 3600000; };
const h = (level, text, ...extra) => el('header', {}, el(level, {}, text), ...extra);
const coverageButton = (item, list) => {
  const n = media(item).length, b = button({className: 'link', 'aria-label': `${plural(n, 'medio', 'medios')}: ver cómo lo cuentan`}, plural(n, 'medio', 'medios'));
  b.onclick = () => openStory(item, list);
  return b;
};

// ---- Radar -----------------------------------------------------------------
const NS = 'http://www.w3.org/2000/svg', R = 150;
const svg = (tag, attrs, ...children) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); n.append(...children); return n; };
const SHORT = {'01': 'IA', '02': 'Tec', '03': 'Mundo', '04': 'Chile', '05': 'Vzla', '06': 'Latam', '07': 'Conce', '08': 'Monagas', '09': 'Startups', '10': 'Economía', '11': 'Ciencia'};
function spread(id) { let n = 2166136261; for (const c of id) n = Math.imul(n ^ c.charCodeAt(0), 16777619); return (n >>> 0) % 1000 / 1000; }
/** Sector = categoría; distancia al centro = antigüedad; tamaño = medios que la cuentan. */
function radar(stories, ranked) {
  const categories = folders.categories(), slice = Math.PI * 2 / Math.max(1, categories.length), angle = n => -Math.PI / 2 + n * slice;
  const at = (a, d) => [Math.cos(a) * d, Math.sin(a) * d].map(v => v.toFixed(1));
  const root = svg('svg', {viewBox: '-196 -172 392 344', class: 'radar', role: 'img', 'aria-label': `Radar de las últimas 24 horas: ${plural(stories.length, 'historia', 'historias')}. La lista «Lo más cubierto» contiene las principales.`});
  for (const f of [1, .75, .5, .25]) root.append(svg('circle', {r: R * f, class: 'ring'}));
  categories.forEach((c, n) => {
    const [x, y] = at(angle(n), R), [tx, ty] = at(angle(n) + slice / 2, R + 11), name = svg('text', {x: tx, y: +ty + 3, 'text-anchor': 'middle'});
    name.textContent = SHORT[c.slice(0, 2)] || label(c).slice(0, 8);
    root.append(svg('line', {x1: 0, y1: 0, x2: x, y2: y, class: 'ring'}), name);
  });
  const tip = el('p', {className: 'hint'}, 'Más cerca del centro, más reciente. Más grande, más medios la cuentan.'), help = tip.textContent;
  for (const item of [...stories].reverse()) {
    const n = media(item).length, rank = ranked.indexOf(item) + 1;
    const a = angle(Math.max(0, categories.indexOf(item.category))) + (.12 + .76 * spread(item.id)) * slice;
    const [cx, cy] = at(a, 12 + Math.min(1, (Date.now() - time(item)) / DAY) * (R - 18));
    const dot = svg('g', {transform: `translate(${cx} ${cy})`, class: rank ? 'dot top' : 'dot'}, svg('circle', {r: rank ? 9 : Math.min(8, 2 + n * 1.2)}));
    if (rank) { const t = svg('text', {y: 3.5, 'text-anchor': 'middle'}); t.textContent = rank; dot.append(t); }
    dot.onpointerenter = () => { tip.textContent = `${item.publisher}: ${item.title}`; };
    dot.onpointerleave = () => { tip.textContent = help; };
    dot.onclick = () => openStory(item, stories);
    root.append(dot);
  }
  return [root, tip];
}

// ---- Portada ---------------------------------------------------------------
function sinceVisit(goNew) {
  const fresh = available().filter(i => isNew(i) && interests.match(i));
  if (fresh.length < 3 || Date.now() - lastVisit < 20 * 60000 || store.get('since-visit-dismissed') === String(lastVisit)) return null;
  const node = el('section', {className: 'since', 'aria-label': 'Mientras no estabas'},
    el('p', {}, el('b', {}, 'Mientras no estabas'), ` llegaron ${plural(fresh.length, 'noticia', 'noticias')} desde ${new Date(lastVisit).toLocaleString('es-CL', {weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false})}.`),
    action('Ver solo las nuevas', () => goNew(), null, true),
    iconButton('close', 'Ocultar este aviso', () => { store.set('since-visit-dismissed', String(lastVisit)); node.remove(); }));
  return node;
}
const lines = list => el('ul', {className: 'plain'}, list.map(i => watch(el('li', {}, meta(i), outbound(i, {}, i.title)), i)));

export function front(goNew) {
  const pool = available().filter(i => !read.has(i.id) && interests.match(i)), recent = pool.filter(i => within(i, 24)), used = new Set();
  const base = recent.length >= 5 ? recent : pool.slice(0, 200), ranked = mostCovered(base);
  // Destacadas: primero lo que cuentan más medios, sin repetir medio ni categoría.
  const picked = [], names = new Set(), categories = new Set();
  for (const strict of [true, false]) for (const i of ranked) {
    if (picked.length === 5) break;
    if (picked.includes(i) || names.has(i.publisher) || (strict && categories.has(i.category)) || (!i.image && images())) continue;
    picked.push(i); names.add(i.publisher); categories.add(i.category);
  }
  picked.forEach(i => used.add(i.id));
  const [main, ...side] = picked, nodes = [sinceVisit(goNew)];
  if (main) nodes.push(el('section', {className: 'leads', 'aria-label': 'Destacadas'},
    watch(el('div', {className: 'lead'}, photo(main, true), el('div', {className: 'body'}, meta(main), el('h2', {}, outbound(main, {}, main.title)), summary(main))), main),
    el('div', {className: 'side'}, side.map(i => watch(el('div', {className: 'mini'}, el('div', {}, meta(i), el('h2', {}, outbound(i, {}, i.title))), photo(i, true)), i)))));

  const chips = (list) => el('div', {className: 'chips'}, list);
  const rising = S.trends.map(t => el('a', {className: 'chip', href: `#/buscar/${encodeURIComponent(t.label)}`, title: `${t.stories} historias de ${t.sources} medios en 24 h; antes, unas ${t.previous_daily} al día`}, t.label, el('span', {}, t.stories), t.is_new && el('em', {}, 'nuevo')));
  const mine = followed.list().map(t => el('a', {className: 'chip', href: `#/buscar/${encodeURIComponent(t)}`}, t, el('span', {}, number.format(pool.filter(i => matches(i, t)).length))));
  const counts = new Map();
  for (const i of recent) for (const t of i.topics || []) counts.set(t, (counts.get(t) || 0) + 1);
  const daily = S.info.topics.filter(t => counts.get(t.id) > 1).sort((a, b) => counts.get(b.id) - counts.get(a.id)).slice(0, 8)
    .map(t => el('a', {className: 'chip', href: `#/tema/${t.id}`}, short(t.name), el('span', {}, number.format(counts.get(t.id)))));
  for (const [title, list] of [['Temas que sigo', mine], ['Temas en alza', rising], ['Temas del día', daily]]) if (list.length) nodes.push(el('section', {className: 'strip'}, el('h2', {}, title), chips(list)));

  if (recent.length) {
    const top = ranked.filter(i => media(i).length > 1).slice(0, 6), latest = [], seen = new Set();
    for (const i of recent) if (latest.length < 6 && !seen.has(i.publisher)) { latest.push(i); seen.add(i.publisher); }
    nodes.push(el('div', {className: 'blocks trio'},
      el('section', {className: 'block'}, h('h2', 'Radar de noticias', el('span', {className: 'hint'}, 'Últimas 24 horas')), radar(ranked.slice(0, 90), top)),
      top.length ? el('section', {className: 'block'}, h('h2', 'Lo más cubierto'), el('ol', {className: 'plain ranked'}, top.map(i => watch(el('li', {}, outbound(i, {}, i.title),
        el('p', {className: 'meta'}, el('b', {}, i.publisher), coverageButton(i, top), el('time', {}, ago(i.published_at)))), i)))) : null,
      el('section', {className: 'block'}, h('h2', 'Lo último', el('a', {href: '#/todas'}, 'Ver todo')), lines(latest))));
  }
  const near = [/^04/, /^07/, /^08/].map(re => pool.find(i => re.test(i.category) && !used.has(i.id) && Date.now() - time(i) < 3 * DAY)).filter(Boolean);
  if (near.length > 1) { near.forEach(i => used.add(i.id)); nodes.push(el('section', {className: 'block wide'}, h('h2', 'Cerca de ti', el('a', {href: '#/agenda'}, 'Ver la agenda')),
    el('div', {className: 'near'}, near.map(i => watch(el('div', {className: 'mini'}, el('div', {}, el('p', {className: 'meta'}, el('b', {}, label(i.category)), el('span', {}, i.publisher), el('time', {}, ago(i.published_at))), el('h2', {}, outbound(i, {}, i.title))), photo(i)), i))))); }

  const blocks = folders.all().filter(f => !f.off).map(f => {
    const ids = new Set(f.ids), list = pool.filter(i => !used.has(i.id) && (ids.has(i.source_id))), chosen = [], seen = new Set();
    for (const i of list) if (chosen.length < 5 && !seen.has(i.publisher)) { chosen.push(i); seen.add(i.publisher); }
    for (const i of list) { if (chosen.length >= 5) break; if (!chosen.includes(i)) chosen.push(i); }
    if (!chosen.length) return null;
    const first = chosen.find(i => i.image) || chosen[0];
    return el('section', {className: 'block'}, h('h2', f.name, el('a', {href: folders.href(f), 'aria-label': `Ver todo en ${f.name}`}, 'Ver todo')),
      watch(el('div', {}, photo(first), meta(first), el('h3', {}, outbound(first, {}, first.title))), first), lines(chosen.filter(i => i !== first)));
  }).filter(Boolean);
  if (blocks.length) nodes.push(el('div', {className: 'blocks'}, blocks));
  return nodes.filter(Boolean);
}

// ---- Resumen del día -------------------------------------------------------
let speaking = false;
export function silence() { speaking = false; try { speechSynthesis.cancel(); } catch { /* sin síntesis de voz */ } }
const SCOPES = {latam: 'latinoamerica', chile: 'chile', venezuela: 'venezuela', region: 'region'};
function digest() {
  const {briefing: scope, categories} = interests.get();
  const test = scope === 'mine' && categories.length ? c => categories.includes(c) : SCOPES[scope] ? c => REGIONS[SCOPES[scope]][1].test(c) : scope.startsWith('cat:') ? c => c === scope.slice(4) : () => true;
  const pool = available().filter(i => (scope !== 'all' || interests.match(i)) && inCategories(i, test) && within(i, 48));
  const today = pool.filter(i => within(i, 24)), wide = today.length < 7, ranked = mostCovered(wide ? pool : today);
  const chosen = [], used = new Set(), names = new Set();
  for (const i of ranked) if (chosen.length < 7 && !used.has(i.category) && !names.has(i.publisher)) { chosen.push(i); used.add(i.category); names.add(i.publisher); }
  for (const i of ranked) if (chosen.length < 7 && !chosen.includes(i) && !names.has(i.publisher)) { chosen.push(i); names.add(i.publisher); }
  for (const i of ranked) if (chosen.length < 7 && !chosen.includes(i)) chosen.push(i);
  return {list: chosen, wide};
}
export function briefing(redraw) {
  const {list, wide} = digest(), today = new Date().toLocaleDateString('es-CL', {day: 'numeric', month: 'long'});
  const text = [`Radar RSS · Resumen del ${today}`, '', ...list.flatMap((i, n) => { const m = media(i).length; return [`${n + 1}. ${i.title} — ${i.publisher}${m > 1 ? ` (${m} medios)` : ''}`, i.url, '']; }), `${location.origin}${location.pathname}#/resumen`].join('\n');
  const speak = () => {
    const voices = speechSynthesis.getVoices(), voice = voices.find(v => /^es[-_](CL|419|US|MX)/i.test(v.lang)) || voices.find(v => /^es/i.test(v.lang));
    silence(); speaking = true;
    [`Resumen del ${today}.`, ...list.map((i, n) => `${n + 1}. ${i.title}. ${i.publisher}.`)].forEach((part, n) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = voice?.lang || 'es-CL'; if (voice) u.voice = voice;
      if (n === list.length) u.onend = () => { if (speaking) { speaking = false; redraw(); } };
      speechSynthesis.speak(u);
    });
    redraw();
  };
  const scope = el('select', {'aria-label': 'Qué incluye el resumen'}, [['all', 'Todas las secciones'], ['mine', 'Mis intereses'], ['latam', 'Toda Latinoamérica'], ['chile', 'Chile y Concepción'], ['venezuela', 'Venezuela y Monagas'], ['region', 'Medios regionales'],
    ...folders.categories().map(c => ['cat:' + c, label(c)])].map(([value, name]) => el('option', {value, selected: interests.get().briefing === value}, name)));
  scope.onchange = () => { silence(); interests.set({briefing: scope.value}); redraw(); };
  return {
    status: `Las ${list.length} historias con más medios de las últimas ${wide ? '48' : '24'} horas, variando de sección`,
    nodes: [el('div', {className: 'tools'}, scope,
      'speechSynthesis' in window && list.length ? speaking ? action('Detener', () => { silence(); redraw(); }, 'stop', true) : action('Escuchar', speak, 'volume', true) : null,
      el('a', {className: 'btn', href: 'https://wa.me/?text=' + encodeURIComponent(text), target: '_blank', rel: 'noopener noreferrer'}, icon('share'), 'WhatsApp'),
      action('Copiar', async () => { try { await navigator.clipboard.writeText(text); notify('Resumen copiado'); } catch { notify('Este navegador no permitió copiar.'); } }, 'copy')),
    list.length ? el('ol', {className: 'digest'}, list.map(i => watch(el('li', {}, el('div', {}, el('p', {className: 'meta'}, el('b', {}, label(i.category)), el('span', {}, i.publisher), el('time', {}, ago(i.published_at)), coverageButton(i, list)),
      el('h2', {}, outbound(i, {}, i.title)), summary(i)), photo(i)), i))) : el('p', {className: 'empty'}, 'No hay historias recientes en esta selección. Elige otra sección arriba.')],
  };
}
