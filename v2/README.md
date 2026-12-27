# Radar RSS v2

Reconstrucción desde cero, en paralelo a la versión publicada. Nada de esta carpeta se publica todavía.

## Qué cambia

| Antes | v2 |
|---|---|
| 251 de 444 suscripciones eran búsquedas en Google Noticias; un solo 429 pausaba todas las que faltaban | Ninguna consulta a Google. Los medios se leen en su feed oficial y las búsquedas por tema se resuelven sobre las noticias propias |
| Una pausa afectaba a todo el proveedor | Cada fuente tiene su propia espera (1, 2, 4… 24 h) y nunca arrastra a otras |
| Se descargaba todo en cada ciclo | `ETag` y `Last-Modified`: lo que no cambió no se vuelve a descargar |
| 18 hojas de estilo y 16 scripts superpuestos | Un HTML, un CSS y un JS |
| Agenda, altas automáticas, mapa de radar e imágenes rastreadas | Fuera de la base: se añaden solo si hacen falta |

## Qué se conserva

- El titular y la imagen abren la noticia original, con navegación nativa.
- IDs de fuentes y noticias, y claves del navegador: guardadas, leídas, fuentes ocultas, columnas y tamaño de titular (14–22 px).
- Retención de 45 días, 730 para investigación con 200 plazas reservadas, y máximo de 5.000 noticias.
- Agrupación solo por titular idéntico en 24 h, sin inventar ni reescribir contenido.
- Privacidad: sin cuentas, analítica ni servidor propio.

Las carpetas propias, las etiquetas y los temas seguidos de la v1 no se muestran todavía; sus datos no se tocan.

## Estructura

- `sources/catalogo.json`: fuentes, temas, medios pendientes de feed y entradas retiradas. Lo genera `tools/migrar.py` desde `../sources/feeds.opml` y `sources/verificadas.json`; no se edita a mano.
- `radar/`: `net` (descarga), `parse` (RSS/Atom), `topics` (búsquedas por tema), `collect` (edición completa).
- `tools/descubrir.py`: busca feeds oficiales respetando `robots.txt`. Su resultado se revisa antes de entrar en `verificadas.json`.
- `web/`: sitio estático. Funciona en cualquier carpeta y hosting.

## Uso

```sh
cd v2
pip install -r ../requirements.txt
python -m unittest discover -s tests -v
python -m radar.collect            # escribe web/data/
python -m http.server -d web 8000
```

## Antes de sustituir la versión publicada

1. Revisar los medios que siguen en `pending`.
2. Crear el flujo de publicación, con el estado (`.estado.json`) conservado entre ciclos.
3. Resolver la puntualidad: el cron de GitHub se retrasa varias horas.
4. Aprobación expresa del propietario.
