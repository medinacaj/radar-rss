// Vista previa de una noticia: extracto, etiquetas, cómo la cuenta cada medio y su seguimiento.
// Solo se abre con su botón; el titular y la imagen siguen llevando directamente al medio.
import {$, action, ago, button, el, hidden, hooks, icon, iconButton, label, media, meta, notify, others, outbound, persist, photo, read, related,
  saved, select, setRead, share, sourceById, tags, time, toggleSaved, web} from './base.js?v=3';

const when = iso => Number.isNaN(Date.parse(iso)) ? 'sin fecha' : new Date(iso).toLocaleString('es-CL', {weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'});
const row = (entry, current) => el('li', {'aria-current': current && 'true'}, el('p', {className: 'meta'}, el('b', {}, entry.publisher || ''), el('time', {}, when(entry.published_at))),
  current ? el('span', {}, entry.title) : outbound(entry, {}, entry.title));

export function story(item, {close, step} = {}) {
  const box = el('div', {className: 'story'});
  const paint = () => {
    const isSaved = saved.has(item.id), isRead = read.has(item.id);
    const input = el('input', {type: 'text', maxlength: '30', placeholder: 'Añadir etiqueta', 'aria-label': 'Añadir etiqueta', list: 'etiquetas'});
    const add = event => {
      event.preventDefault();
      const name = input.value.trim(), list = tags.of(item.id);
      if (!name || list.some(t => t.toLowerCase() === name.toLowerCase())) return;
      if (list.length >= 8) return notify('Puedes poner hasta 8 etiquetas por noticia.');
      // Etiquetar también guarda: así la noticia no se pierde al salir del archivo.
      if (tags.set(item.id, [...list, name]) && !saved.has(item.id)) toggleSaved(item);
      paint(); hooks.menu(); box.querySelector('input').focus();
    };
    const form = el('form', {className: 'tools'}, el('datalist', {id: 'etiquetas'}, tags.names().map(value => el('option', {value}))), input, button({type: 'submit', className: 'btn'}, 'Añadir'));
    form.onsubmit = add;
    const same = [item, ...others(item)], follow = related(item);
    const compare = el('ul', {className: 'entries'});
    const order = by => compare.replaceChildren(...[...same].sort((a, b) => by === 'time' ? time(a) - time(b) : a.publisher.localeCompare(b.publisher, 'es')).map(e => row(e)));
    order('publisher');
    const source = sourceById(item.source_id);
    box.replaceChildren(...[
      el('div', {className: 'story-bar'}, step && iconButton('prev', 'Noticia anterior', () => step(-1)), step && iconButton('chevron', 'Noticia siguiente', () => step(1)),
        el('span', {}, label(item.category || item.categories?.[0])), close && iconButton('close', 'Cerrar vista previa', close)),
      photo(item, true), meta(item), el('h2', {tabindex: '-1'}, outbound(item, {}, item.title)),
      el('p', {}, item.summary || 'Este medio no envía un extracto.'),
      el('div', {className: 'tools'}, web(item.url) && outbound(item, {className: 'btn main'}, icon('open'), 'Leer en el medio'),
        action(isSaved ? 'Guardada' : 'Guardar', () => { toggleSaved(item); paint(); refresh(item); }, 'bookmark'),
        action(isRead ? 'Marcar no leída' : 'Marcar leída', () => { setRead([item], !isRead); paint(); refresh(item); }, 'check'),
        action('Compartir', () => share(item.title, item.url), 'share')),
      el('section', {}, el('h3', {}, 'Etiquetas'), tags.of(item.id).length ? el('div', {className: 'chips'}, tags.of(item.id).map(t => {
        const b = button({className: 'chip', 'aria-label': `Quitar etiqueta ${t}`}, t, icon('close'));
        b.onclick = () => { tags.set(item.id, tags.of(item.id).filter(x => x !== t)); paint(); hooks.menu(); };
        return b;
      })) : null, form),
      same.length > 1 && el('section', {id: 'comparar'}, el('h3', {}, 'Cómo lo cuenta cada medio'),
        select('Orden de la comparación', [['publisher', 'Por medio'], ['time', 'Por hora de publicación']], 'publisher', order), compare),
      follow.length > 0 && el('section', {}, el('h3', {}, 'Seguimiento de esta historia'), el('p', {className: 'hint'}, 'Notas con un titular muy parecido, de la más antigua a la más nueva.'),
        el('ol', {className: 'entries line'}, [...follow, item].sort((a, b) => time(a) - time(b)).slice(-12).map(e => row(e, e === item)))),
      source && el('section', {}, el('h3', {}, item.publisher), el('p', {className: 'hint'}, `Última noticia ${ago(source.latest)} · ${label(source.category)}`),
        el('div', {className: 'tools'}, el('a', {className: 'btn', href: `#/fuente/${source.id}`}, 'Ver sus noticias'),
          action('Ocultar este medio', () => { hidden.add(source.id); persist.hidden(); close?.(); hooks.render(); notify(`${item.publisher} oculto`, () => { hidden.delete(source.id); persist.hidden(); hooks.render(); }); }, 'mute'))),
    ].filter(Boolean));
  };
  paint();
  return box;
}
const refresh = item => document.querySelectorAll(`main [data-id="${CSS.escape(item.id)}"]`).forEach(n => n.dispatchEvent(new Event('leida')));

/** Abre la vista previa en su panel lateral; `list` permite pasar a la siguiente. */
export function openStory(item, list = [item], section) {
  let at = list.indexOf(item);
  const dialog = $('historia'), close = () => dialog.close();
  const show = () => {
    const step = list.length > 1 && (n => { at = (at + n + list.length) % list.length; show(); });
    dialog.replaceChildren(story(list[at], {close, step}));
    dialog.scrollTop = 0;
    dialog.querySelector('h2').focus({preventScroll: true});
  };
  show();
  if (!dialog.open) dialog.showModal();
  if (section) dialog.querySelector(section)?.scrollIntoView();
}
export const coverage = item => media(item).length;
