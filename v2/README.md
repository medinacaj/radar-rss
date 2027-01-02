# Radar RSS v2

Lector de RSS y agregador de noticias en la nube. [Qué está disponible y qué falta](../README.md).

Versión publicada en https://medinacaj.github.io/radar-rss/ desde el 27-12-2026. La anterior sigue en `../web` y `../scripts`.

## Qué cambia

| Antes | v2 |
|---|---|
| 251 de 444 suscripciones eran búsquedas en Google Noticias; un solo 429 pausaba todas las que faltaban | Ninguna consulta a Google. Los medios se leen en su feed oficial y las búsquedas por tema se resuelven sobre las noticias propias |
| Una pausa afectaba a todo el proveedor | Cada fuente tiene su propia espera (1, 2, 4… 24 h) y nunca arrastra a otras |
| Se descargaba todo en cada ciclo | `ETag` y `Last-Modified`: lo que no cambió no se vuelve a descargar |
| 18 hojas de estilo y 16 scripts superpuestos | Un HTML, un CSS y seis módulos JS |
| Altas automáticas de fuentes a partir de Google Noticias | Búsqueda cada 48 h entre los medios pendientes y los que enlazan dos o más fuentes propias |

## Qué se conserva

- El titular y la imagen abren la noticia original, con navegación nativa.
- IDs de fuentes y noticias, y claves del navegador: guardadas, leídas, fuentes ocultas, columnas y tamaño de titular (14–22 px).
- Retención de 45 días, 730 para investigación con 200 plazas reservadas, y máximo de 5.000 noticias.
- Agrupación solo por titular idéntico en 24 h, sin inventar ni reescribir contenido.
- Los RSS de salida mantienen su dirección: `feeds/<categoría>.xml` y `feeds/mas-cubierto.xml`.
- Privacidad: sin cuentas, analítica ni servidor propio.

## Herramientas

Las de la v1 vuelven a estar disponibles y leen los mismos datos del navegador: Agenda (lista, calendario, guardadas, `.ics`), Resumen del día (escuchar, copiar, WhatsApp), radar gráfico, lo más cubierto, comparación entre medios, temas en alza y seguidos, carpetas, etiquetas, búsquedas guardadas, filtros, vista previa y panel de lectura, atajos, OPML, CSV, respaldo v2/v3 y lectura sin conexión.

Una petición de mejora no autoriza a retirar ninguna (D-13).

## Estructura

- `sources/catalogo.json`: fuentes, temas, medios pendientes de feed y entradas retiradas. Lo genera `tools/migrar.py` desde `../sources/feeds.opml` y `sources/verificadas.json`; no se edita a mano.
- `radar/`: `net` (descarga), `parse` (RSS/Atom), `topics` (búsquedas por tema), `descubrir` (fuentes nuevas), `v1` (lo que se reutiliza de `../scripts`: temas en alza, imágenes del medio y validación), `collect` (edición completa).
- La agenda la recoge `../scripts/collect_events.py` con `../sources/events*.json`, y se guarda aparte del estado de las noticias.
- `tools/descubrir.py`: busca feeds oficiales respetando `robots.txt`. Su resultado se revisa antes de entrar en `verificadas.json`.
- `web/`: sitio estático. Funciona en cualquier carpeta y hosting. `base.js` (datos y utilidades), `app.js` (rutas, menú y listado), `portada.js` (portada y resumen), `agenda.js`, `historia.js` (vista previa) y `ajustes.js`. Al cambiar un módulo, subir `?v=` en todos a la vez.

## Comprobado con fuentes reales (27-12-2026)

- 73 medios que antes dependían de Google tienen ya feed oficial comprobado; 86 siguen en `pending`, varios porque su `robots.txt` o su servidor no permiten la lectura automática, y eso se respeta.
- Dos ejecuciones con minutos de diferencia dieron 7 y 30 errores. Buena parte de la diferencia son respuestas 415, 403 y 202 de medios que habían respondido bien poco antes desde otro servidor de GitHub. Indicio, no prueba, de que esos medios bloquean según la dirección de origen. Las noticias ya recogidas se conservan mientras tanto.
- Los IDs de las 2.245 noticias directas publicadas ese día coinciden con los que calcula la v2.
- Coste conocido: se pierde la cola larga de medios que solo aparecían a través de Google.

## Uso

```sh
cd v2
pip install -r ../requirements.txt
python -m unittest discover -s tests -v
python -m radar.collect            # escribe web/data/
python -m http.server -d web 8000
```

## Publicación

`publicar.yml` recolecta cada hora y publica. El estado entre ciclos vive en la caché de Actions; si falta, se parte de las noticias ya publicadas. Si ninguna fuente responde, no se publica. `monitor.yml` avisa en un issue si la edición supera 12 h o falla más del 20 % de las fuentes.

**Volver a la v1:** en Actions, desactivar «Publicar Radar RSS» y ejecutar «Volver a la v1 (solo manual)». Para recuperar sus noticias, indicar la ejecución 52135040858, cuya copia caduca hacia el 27-03-2027.

## Pendiente

- Medios en `pending`.
- Puntualidad: el cron de GitHub se retrasa varias horas.
