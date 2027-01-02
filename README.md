# Radar-RSS · Lector de RSS y agregador de noticias en la nube

Radar-RSS reúne en un solo lugar artículos de sitios web, blogs, boletines, podcasts y algunas redes sociales para leerlos sin depender de algoritmos. **No es un portal de noticias:** no redacta ni publica contenido propio; cada titular abre la publicación original.

Esa es la definición del producto. Lo que ya funciona y lo que falta, comprobado en el código de `v2/` el 02-01-2027:

| Función | Estado |
|---|---|
| Fuentes RSS/Atom de medios, blogs y organismos oficiales | Disponible, sobre un catálogo común |
| Canales de YouTube | Parcial: dos canales en el catálogo, leídos por su feed |
| Boletines | Falta: no hay ninguno en el catálogo ni recepción por correo |
| Podcasts | Falta: sin fuentes de pódcast ni reproductor de audio |
| Telegram y Mastodon | Falta |
| Añadir una fuente propia desde la web | Falta: importar un OPML solo activa fuentes que ya están en el catálogo |
| Sincronización entre dispositivos | Falta: todo se guarda en el navegador; se traslada con un respaldo manual |
| Carpetas y etiquetas | Disponible |
| Leer después | Parcial: guarda noticias del catálogo, no páginas de cualquier dirección |
| Resaltar textos, tomar notas y exportar a PDF | Falta |
| Filtros y búsquedas guardadas | Disponible |
| Reglas para filtrar lo que entra | Parcial: palabras silenciadas y fuentes ocultas |
| Seguimiento de palabras clave | Parcial: temas seguidos dentro de las noticias recogidas, sin avisos |
| Seguimiento de cambios en páginas | Falta |

> **Desde el 27-12-2026 el sitio se publica desde [`v2/`](v2/README.md).** El resto de este documento describe la versión anterior, conservada como vuelta atrás.

**Interfaz verificada el 11-12-2026** con `app.js?v=9.12.14` y caché `radar-rss-v101`. Consulta la hora de la última recopilación en el [manifiesto publicado](https://medinacaj.github.io/radar-rss/data/meta.json).

Para retomar: [Memoria operativa](docs/MEMORIA_OPERATIVA.md), [Decisiones](docs/DECISIONES.md), [Continuidad de nueva sesión](docs/CONTINUIDAD_NUEVA_SESION.md) y [Changelog](CHANGELOG.md).

Proyecto público sin backend ni cuentas. El catálogo curado contiene 444 suscripciones RSS en once carpetas OPML. El descubrimiento AUTO cada 48 horas está integrado, con procedencia pública, pero su primera revisión quedó indisponible al comprobar robots y no incorporó fuentes. [Estado y corrección pendiente](docs/automatic-source-discovery.md). La cantidad de carpetas se obtiene del catálogo, sin un máximo fijo. Las carpetas personales se configuran localmente sin modificar el catálogo público. El listado ofrece una vista conjunta de Latinoamérica sin ocultar ni modificar las carpetas de fuentes.

**Gestor de fuentes:** Configuración muestra RSS/web, permite buscar por dominio o URL, filtrar visibilidad/estado/tipo, mover fuentes y exportar el catálogo completo como CSV. El OPML conserva carpetas personales y se puede importar con vista previa desde Feedly u otro lector: activa/reorganiza las fuentes reconocidas y detalla las que todavía no están en el catálogo. [Uso, correcciones y límites](docs/gestion-fuentes-2026-10-28.md).

## Arquitectura

```mermaid
flowchart LR
  A[OPML: 444 fuentes curadas] --> B[GitHub Actions: cada hora]
  H[Descubrimiento AUTO: cada 48 h] --> I[Validación y catálogo derivado]
  I --> B
  B --> C[Python: RSS/Atom y deduplicación]
  C --> D[JSON estáticos]
  D --> E[GitHub Pages]
  E --> F[Visitantes: tarjetas, búsqueda, filtros]
  F --> G[LocalStorage: favoritos y leídos]
```

- **Fuentes:** `sources/feeds.opml`. Suscripciones agrupadas en inteligencia artificial, tecnología, internacionales, Chile, Venezuela, Latinoamérica, Concepción/Biobío, Maturín/Monagas, Startups y Capital, Empresas y Economía e Investigación y Gestión.
- **Colector:** `scripts/collect.py`, Python + feedparser + requests. Obtiene los feeds con concurrencia limitada, normaliza titulares, extractos, imágenes y fechas, deduplica por URL y retiene noticias hasta 45 días y publicaciones de Investigación y Gestión hasta 730 días (sujeto al límite de 5.000 artículos y a la disponibilidad del historial). Si un feed falla, mantiene datos antiguos dentro del período de retención gracias a la caché de GitHub Actions.

- **Integridad de fuentes:** `scripts/audit_feeds.py` valida el OPML sin consultar internet y se ejecuta antes de recopilar noticias. Los errores temporales admiten un reintento con espera aleatoria; un feed permanentemente bloqueado no se reintenta.
- **Contadores de medios:** el selector de fuentes puede mostrar noticias disponibles dentro de los filtros vigentes; no expresa la cantidad total histórica publicada por cada periódico.
- **Vigilancia:** `web/data/status.json`. Registra errores, feeds vacíos y feeds con última publicación fechada hace al menos 365 días. Una fuente no se elimina automáticamente: un feed roto no implica un medio inactivo.
- **Publicación:** `.github/workflows/deploy.yml`, GitHub Actions -> GitHub Pages. El navegador consume JSON generado, sin solicitar RSS externos directamente (evita CORS).
- **UI:** `web/index.html`, `web/app.js` y los módulos `library.js`, `features.js`, `v12.js`. Interfaz sin frameworks con filtros combinables, Mi Radar, búsqueda guardada, vista de lectura, resumen personalizado y modos claro/oscuro.

## Carpeta Concepción

**Concepción (Chile) y Gran Concepción** dispone de carpeta propia, con **33 suscripciones comprobadas el 24-10-2026: 21 RSS/Atom directos y 12 consultas de Google Noticias**. Incluye prensa, radio/TV, noticias universitarias, municipios, cultura y deporte local. Las consultas intermediadas se identifican como RADAR o indican «Google Noticias»; no equivalen a un RSS directo del editor. Las fuentes institucionales llevan el prefijo OFICIAL.

La carpeta se incluye también en las vistas agregadas de Chile y Latinoamérica, conserva su selección individual en Mi Radar y en el resumen, y genera el feed de salida `feeds/concepcion.xml` durante la recopilación. Las 178 suscripciones anteriores conservan URL, identificador y carpeta. El número de carpetas es dinámico: once es el catálogo curado actual, no un límite.

El inventario y las fechas observadas están en [Fuentes de Concepción](docs/fuentes-concepcion.md) y [el registro de verificación](sources/concepcion-verification.json). Algunos RSS publican poco y pueden no aportar noticias dentro de los 45 días de retención. Una consulta vacía o un RSS inaccesible se registra como pendiente; no se presenta como medio inactivo. La investigación es amplia y ampliable, sin prometer que abarque todos los medios existentes.

## Funciones para lectores

- **Lo más cubierto y el radar.** Las historias publicadas por más medios distintos en 24 h, en una lista numerada y en un radar (sector = tema, distancia = antigüedad, tamaño = cobertura). Es una señal de importancia que no depende de clics.
- **Cómo lo cuenta cada medio.** Al abrir una historia agrupada, los titulares de cada medio, separados por región y fuentes oficiales, sin valoraciones.
- **Seguimiento de una historia.** Línea de tiempo con las notas relacionadas de los últimos días.
- **Temas en alza** (`data/trends.json`). Palabras cuyo uso en titulares crece frente a los 7 días anteriores, con mínimos de historias y de fuentes.
- **Temas que sigo, «Mientras no estabas», Resumen del día** (escuchar, copiar o compartir por WhatsApp) y **atajos de teclado** (`?`). Todo se guarda solo en el navegador.
- **Modo ligero y lectura sin conexión** (`sw.js`): red primero; sin conexión, la última copia del propio sitio.
- **Feeds de salida** en `feeds/`: `mas-cubierto.xml` y uno por carpeta.

## Interacción y personalización V1.2

- **Latinoamérica:** 110 suscripciones distribuidas entre Chile (35), Venezuela (26), medios latinoamericanos de alcance regional (16) y Concepción (33). Los filtros no repiten estas categorías: el lector navega por **Todas las noticias** o por las carpetas del catálogo de la barra lateral. La vista agregada de Latinoamérica sigue disponible mediante su acceso de noticias y los enlaces antiguos; no modifica las carpetas ni sus menús.
- **Portada limpia:** las categorías ya están disponibles en las carpetas del lateral; no se repiten como botones grandes en Inicio. La selección opcional de intereses se encuentra en **Configuración → Lectura y filtros → Personalizar portada** (plegada), conservando las preferencias locales y el resumen por intereses. Desactivarla devuelve la portada general. Las tarjetas usan solo un icono para marcar lectura, con descripción accesible y estado visual.
- **Barra de noticias compacta:** los controles de fuente, etiqueta, antigüedad y presentación comparten una única barra. «Guardar búsqueda» y «Marcar visibles como leídas» se muestran como iconos con nombre accesible y ayuda al pasar el cursor; no hay segunda franja ni contador repetido bajo los filtros. Marcar visibles afecta solo las tarjetas cargadas que coinciden con los filtros, mientras que el menú contextual «Todas las noticias» puede abarcar también el historial tras confirmación.
- **Filtros combinables:** se pueden cruzar la carpeta seleccionada en la barra lateral, antigüedad, medio RSS, búsqueda textual y estado de lectura, sin un selector geográfico duplicado. Se conservan hasta 12 combinaciones locales y las búsquedas anteriores con criterios «Chile», «Venezuela», «Región» y «Latinoamérica» siguen funcionando; no se realiza una búsqueda web externa.
- **Comparación:** para las historias agrupadas de dos o más enlaces editoriales, se puede alternar entre medios/regiones y cronología usando las fechas publicadas; el sistema no asigna intenciones ni sesgos a los medios.
- **Resumen personalizado:** escoger todas las secciones, intereses de Mi Radar, Latinoamérica o fuentes de un país; la selección se utiliza también al copiar, compartir o escuchar el resumen.
- **Menú contextual de Todas las noticias:** clic derecho, Shift+F10 o pulsación larga para marcar todas las noticias publicadas de fuentes activas como leídas (cargando antes el historial y solicitando confirmación), ver pendientes, abrir el listado o gestionar fuentes. Las carpetas específicas mantienen por separado sus opciones de renombrar, administrar y eliminar; el botón general no es una carpeta editable.
- **Privacidad:** las preferencias y búsquedas permanecen en el dispositivo mediante localStorage. No hay sincronización entre navegadores.

## Tarjetas editoriales y estados de lectura

- **Sin fotografía:** cuando la fuente RSS no publica foto, la URL es inválida o la fotografía original no carga, la cuadrícula usa una cubierta **tipográfica identificada como «Sin fotografía disponible»**, sin imagen inventada ni copia de fotografías ajenas. El modo ligero, la opción «Ocultar imágenes» y la vista Lista omiten la cubierta adicional.
- **Sin descripción:** el colector busca primero el resumen RSS y, si no contiene texto, intenta el campo `description`, el subtítulo y el cuerpo Atom ya entregado por el mismo feed. El texto se limpia y acorta; si la fuente no proporciona contenido útil, no se inventa una descripción. La tarjeta conserva el título, medio y acciones.
- **Sombras por lectura:** las noticias sin leer tienen una elevación suave más visible; las leídas, una sombra más discreta. La distinción se complementa con el contraste del título y el estado del botón. Las transiciones respetan la preferencia de movimiento reducido.
- **Diseño compacto:** las tarjetas mantienen igual altura **dentro de cada fila**, pero una noticia extensa ya no agranda todas las filas del listado. Las imágenes originales son más bajas, las cubiertas tipográficas ocupan menos espacio y los titulares/extractos tienen límites de líneas; el enlace abre la publicación original del medio. El modo Compacto, la vista Lista y la noticia principal de portada conservan sus estilos.

## Imágenes originales en noticias

El colector prioriza los campos multimedia de RSS/Atom, incluidos `media:thumbnail`, adjuntos de tipo `image/*` y fotografías incrustadas en el contenido RSS. Si un artículo reciente aún no dispone de foto, el proceso de publicación puede obtener su imagen de previsualización mediante `og:image` o `twitter:image` **en la página original del medio**.

El enriquecimiento se habilita únicamente en el proceso programado mediante `--image-fallback`; los tests y las ejecuciones locales normales permanecen desconectados. Límite: **36 artículos recientes por ejecución**, **2 por dominio**, **4 consultas simultáneas**, con tiempo de espera, tamaño de respuesta y redirecciones restringidos. Antes de cada consulta se comprueba que el dominio esté registrado en el catálogo RSS, sea público y lo permita `robots.txt`. Las comprobaciones fallidas se registran para evitar reintentos durante 36 horas.

Las imágenes se **enlazan al editor original** (no se descargan, republican ni guardan fotografías de terceros en GitHub). Algunos editores no ofrecen fotografía, no permiten la consulta, bloquean enlaces externos o devuelven una imagen no disponible: esas tarjetas permanecen deliberadamente sin foto, con la misma altura que el resto. No se inventan imágenes por IA ni se utilizan fotografías de archivo sin relación con la noticia. El titular y enlace siguen atribuidos al medio de origen.

## Calidad y experiencia V1.3

- **Guía de primer uso:** ayuda contextual en la portada para configurar Mi Radar, combinar filtros y comparar titulares. Se puede cerrar y volver a abrir; no aparece como ventana emergente ni recopila eventos.
- **Estadísticas personales:** solo muestra cuántas noticias se guardaron o marcaron como leídas en este navegador. **No** son estadísticas agregadas de visitantes ni implican telemetría.
- **Rendimiento:** no se construyen las tarjetas del listado cuando se está en la portada o el resumen. El historial se descarga con un máximo de tres fragmentos simultáneos, bajo demanda. Las imágenes de tarjetas siguen usando carga diferida.
- **Accesibilidad:** al guardar una noticia, el foco vuelve al botón correspondiente tras actualizar el listado; los botones de la guía tienen foco visible y el módulo se adapta a pantallas de 320 px. Esto no sustituye la comprobación con lectores de pantalla y dispositivos físicos.
- **Auditoría editorial:** `scripts/audit_editorial.py` examina los JSON publicados y deja en el resumen de GitHub Actions posibles titulares duplicados, URLs RSS idénticas, estados anómalos y atribución ausente. La auditoría no modifica noticias ni certifica su veracidad: requiere revisión humana.
- **Respaldo de datos:** tras una publicación válida, Actions conserva `articles.json`, `status.json`, `sources.json` y `meta.json` en un artefacto llamado `radar-public-data-<ID>` durante **hasta 90 días** (sujeto a la política del repositorio). Esto no es un historial permanente.

### Recuperar un respaldo anterior

1. En **GitHub → Actions → Actualizar noticias y publicar**, identificar la ejecución anterior cuyo respaldo se desea recuperar y copiar su número de ejecución.
2. Comprobar que esa ejecución conserve un artefacto `radar-public-data-<ID>`. El artefacto es una copia de los **datos públicos**, no de preferencias de visitantes.
3. En el mismo workflow, abrir **Run workflow**, indicar `restore_run_id` con ese número e iniciar la ejecución manual.
4. El flujo descarga la copia usando `GITHUB_TOKEN`, comprueba la integridad de identificadores y del estado de feeds y utiliza el respaldo como punto de partida de la siguiente recopilación. Un respaldo corrupto provoca un fallo seguro, sin publicar datos inválidos.

**Limitación:** noticias hasta 45 días, Investigación y Gestión hasta 730 días, máximo compartido de 5.000 artículos; los artefactos caducan. Para conservación permanente sigue siendo necesario un almacenamiento durable independiente.

## Cómo publicar un fork en GitHub (una sola vez)

1. Crear un **repositorio público** en GitHub llamado, por ejemplo, `radar-rss`. No añadir archivos iniciales al crearlo si subirás esta carpeta completa.
2. Subir **todos los archivos y carpetas**, incluidos `.github/workflows/deploy.yml`, `scripts`, `sources` y `web`. Es importante conservar rutas y estructura.
3. Asegurarse de que la rama principal sea `main`.
4. En el repositorio, abrir **Settings → Pages → Build and deployment → Source → GitHub Actions**.
5. Abrir **Actions → Actualizar noticias y publicar → Run workflow** (si no se ha ejecutado automáticamente por el primer commit). La acción descargará los RSS, generará los JSON y publicará el sitio.
6. Cuando el flujo termine correctamente, el sitio estará normalmente en `https://TU-USUARIO.github.io/radar-rss/`. GitHub muestra la URL real en Settings → Pages.
7. Si se distribuye un fork, revisar enlaces de identidad, `SITE_URL` y el origen de recuperación para evitar mezclar datos con la instancia pública original.

**Opción mediante Git local (después de descomprimir):**

```bash
git init
git branch -M main
git add .
git commit -m "Versión inicial de Radar-RSS"
git remote add origin https://github.com/TU-USUARIO/radar-rss.git
git push -u origin main
```

Requiere tener Git instalado y autenticado. No pegues contraseñas ni tokens en el repositorio.

## Estado de calidad y mantenimiento

- **Sitio:** https://medinacaj.github.io/radar-rss/
- **PR y estado vivo:** https://github.com/medinacaj/radar-rss/pulls y `/issues`.
- **CI Python/Node:** `.github/workflows/ci.yml`; se ejecuta en PR y `main`.
- **Navegadores:** `.github/workflows/responsive.yml` ejecuta siete tamaños en Chromium, Firefox y WebKit usando fixtures RSS y HTTPS local, con capturas descargables en los artifacts de CI. WebKit no equivale a un iPhone físico.
- **Accesibilidad:** incluye controles automáticos de estructura, idioma, encabezados y nombres accesibles; falta contrastar la experiencia completa con VoiceOver/TalkBack y dispositivos reales.
- **Supervisión del sitio:** `.github/workflows/monitor.yml` revisa la web tras cada publicación y periódicamente. Una recopilación con más de 4 horas de atraso, 5 o más RSS con error o una publicación fallida abre una única incidencia. La publicación y el estado de las fuentes se informan por separado. Al recuperarse, la cierra. Cancelar una publicación reemplazada por otra no se considera incidencia.
- **Historial:** `latest.json` contiene 300 registros y `archive-XX.json` se descarga bajo demanda. El límite total es 5.000 artículos y 45 días como máximo, no un compromiso de conservación permanente.

### Pruebas adicionales de navegador

GitHub Actions ejecuta automáticamente `python browser_tests/responsive_smoke.py chromium`, `firefox` y `webkit`. El script usa certificados HTTPS temporales para reproducir la política de seguridad (CSP) del sitio público y datos locales, sin consultar medios de terceros.
## Prueba local

Requiere Python 3.11+ y acceso a Internet para recopilar noticias:

```bash
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
python scripts/collect.py --opml sources/feeds.opml --out web/data --days 45
python -m http.server 8000 --directory web
```

Abrir `http://localhost:8000` (no abrir el archivo HTML haciendo doble clic: `fetch` puede estar bloqueado por el navegador).

## Actualización y edición

- **Automática:** aproximadamente cada hora mediante cron UTC `17 * * * *`. GitHub puede retrasar u omitir alguna ejecución; en repos públicos, la programación puede desactivarse por inactividad prolongada. El flujo también puede iniciarse manualmente.
- **Descubrimiento AUTO:** cada 48 horas se investigan las once carpetas y se admiten hasta cinco fuentes técnicamente válidas por revisión (máximo cien AUTO). No equivale a verificación editorial. Se guarda procedencia y se revalidan las descargas. [Funcionamiento y límites](docs/automatic-source-discovery.md).
- **Modificar fuentes:** editar `sources/feeds.opml`, confirmar y esperar el siguiente flujo. No existe límite fijo de fuentes en la aplicación, pero más fuentes incrementan consumo de Actions y tiempo de recopilación.
- **Número de artículos:** 12 por feed por ciclo, hasta 5.000 noticias en caché y un máximo de 45 días por defecto. Ajustable en `deploy.yml` / `collect.py`.
- **Sitio sin noticias después de publicar:** revisar los detalles de `Actions` y `data/status.json`. La aplicación no inventa noticias ni reemplaza automáticamente feeds problemáticos.
- **URL del proyecto:** cambiar el enlace de GitHub en `web/index.html` después de crear el repositorio.

## Límites conocidos de la arquitectura estática

- Favoritos y leídos solo en `localStorage` del navegador; no se sincronizan entre dispositivos ni entre visitantes.
- Sin panel para modificar fuentes desde el sitio público. El OPML se administra en el repositorio para prevenir abusos y SSRF.
- La caché entre ejecuciones de GitHub Actions no constituye almacenamiento permanente y puede caducar o ser desalojada. GitHub Pages tampoco es base de datos. Para histórico duradero y actualización casi en tiempo real, implementar backend y base de datos en versión 2.
- Algunos RSS bloquean servidores automatizados, carecen de fechas, publican sin imágenes, están detrás de muros de pago o tienen licencias que restringen su uso. Solo se muestran extractos breves y enlaces a la fuente original.
- La presentación de una publicación como reciente depende de la fecha proporcionada por el editor. No atribuir fechas inexistentes; se conserva la fecha de primera detección como dato distinto.
- La lista OPML puede contener radares de Google Noticias no indexados de forma completa. Son búsquedas temáticas, no feeds directos del periódico.
- Enlace a imagen externa puede mostrar contenido de terceros o no cargar; las imágenes se presentan sin retransmitirse ni descargarse a un servidor propio.

## Seguridad y privacidad

- No se aceptan nuevos RSS enviados por usuarios anónimos. Las fuentes curadas están controladas por el mantenedor en Git; las AUTO proceden del proceso acotado de descubrimiento, con validación y registro público de procedencia.
- Se descartan enlaces de artículos e imágenes que no sean HTTP/HTTPS; la UI representa texto RSS con `textContent`, sin insertar HTML no confiable.
- El colector valida destinos públicos antes de consultar una fuente o seguir redirecciones. Esto es una precaución básica, no una garantía absoluta contra SSRF si se habilitara entrada de URLs no confiables.
- No hay analíticas integradas, cuentas, cookies de la aplicación ni secretos expuestos. GitHub Pages y los medios externos pueden recibir datos normales de conexión del navegador.
- Las marcas y publicaciones son de sus respectivos titulares. El proyecto no reproduce textos completos de los medios.

## Estructura

```text
radar-rss/
├── .github/workflows/deploy.yml
├── sources/feeds.opml
├── scripts/collect.py
├── tests/test_collector.py
├── requirements.txt
├── web/
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   ├── favicon.svg
│   ├── manifest.webmanifest
│   ├── .nojekyll
│   └── data/
│       ├── sources.json
│       ├── articles.json
│       └── status.json
└── README.md
```

## Hoja de ruta

**V1 — implementada:** lector público estático, OPML, búsqueda y filtros, radar de cobertura, tendencias con cuatro medios independientes, feeds públicos, lector, guardadas y preferencias locales, PWA, diseño responsive y despliegue automatizado.

**V1.1 — implementada parcialmente:** diagnóstico de feeds, vigilancia que abre una incidencia automática si el sitio envejece o acumula fallos, pruebas con Chromium, Firefox y WebKit, historial de hasta 5.000 noticias. Pendientes opcionales: revisión editorial de enlaces inactivos y auditoría asistida con lectores de pantalla reales.

**V1.2 — implementada:** portada Mi Radar, Latinoamérica como navegación agrupada, filtros combinables y búsquedas guardadas, comparador cronológico, resumen segmentado, y pruebas de navegador en móvil y escritorio.

**V1.3 — implementada:** optimización del render del listado y descarga histórica, guía contextual, continuidad de foco y controles táctiles, auditoría editorial orientativa y respaldo recuperable desde Actions. Pendientes de validación física: Safari/iPhone, Android/TalkBack, VoiceOver y pruebas de uso con lectores reales. Consulta el [protocolo físico y registro de evidencia](docs/validacion-fisica-v1.3.md).

**V2 (opcional, sin implementar):** cuentas, sincronización de favoritos entre dispositivos, histórico duradero con base de datos, RSS personalizado, avisos individuales y administración desde un backend. La PWA y la caché sin conexión básica ya existen en V1.

## Licencia

Código creado para este proyecto. Puedes publicarlo y modificarlo bajo licencia MIT (`LICENSE`); no se transfieren derechos sobre los contenidos de terceros.

## Lectura y fuentes ampliadas

La barra lateral se muestra por defecto en escritorio y se puede ocultar; en móvil se abre a demanda. La cabecera compacta conserva búsqueda, configuración y tema. Las últimas noticias se presentan en un carrusel manual; cobertura y tendencias aparecen directamente debajo en Inicio, con mapa opcional desplegable.

La ampliación PR111 dejó **276 suscripciones**: conserva las 248 publicadas y añade **23 canales generales (1 RSS directo y 22 RADAR)** y **5 canales de IA en español**. Incluye RTVE, RFI, AFP Factual, Maldita.es, Newtral, Chequeado, ciencia, prensa latinoamericana y Billboard/Rolling Stone en español. Maturín/Monagas dispone de **ocho canales**; cultura y música siguen dentro de Internacionales, sin carpeta aparte. Las fuentes previas y Concepción se conservan. La [selección y evidencia actual](docs/fuentes-verificadas-2026-10-28.md) registra disponibilidad puntual y revalida los diez canales de la ampliación anterior, cuyo [registro histórico](docs/fuentes-ampliadas.md) permanece intacto. Un canal observado no equivale a garantía de exactitud ni a un ranking de audiencia. No se han inventado fotografías para fuentes sin imagen.

El tema sigue la configuración del sistema por defecto; una selección manual prevalece. La firma enlaza a LinkedIn en una nueva pestaña.

## Noticias y próximas actividades

La portada muestra un destacado y un carrusel de titulares distintos. La agenda tiene su propia vista en el lateral (`#agenda`). Sus filtros permiten consultar hoy o los próximos 7, 30 y 90 días. Una actividad permanece visible hasta el final de su último día en la zona horaria del lugar; sin fecha de término explícita se conserva sólo el día de inicio. La fecha del anuncio se muestra por separado.

La recopilación revisa hasta 50 entradas por cada una de las diez fuentes RSS locales configuradas en [sources/events.json](sources/events.json), en Concepción/Biobío y Monagas, con hasta 12 consultas adicionales a páginas de los mismos medios por ejecución. Sigue la recopilación programada de noticias aproximadamente cada hora (GitHub Actions puede retrasar ejecuciones). El horizonte de 90 días limita lo que se muestra, no la antigüedad del anuncio ni la conservación de futuras actividades ya detectadas. No es una búsqueda exhaustiva de todos los eventos de esas regiones.

La agenda ofrece lista y calendario mensual, filtros por ciudad, carpeta, tipo y precio cuando la fuente los informa, actividades guardadas en este navegador, compartir y exportación `.ics` de las confirmadas visibles. Los eventos sin precio explícito muestran «Por confirmar»; los pendientes y cancelados no se exportan al calendario. El respaldo JSON incluye los IDs de actividades guardadas y la vista elegida; restablecer preferencias conserva los guardados y existe una acción separada para vaciarlos.

Además se consultan las doce fuentes oficiales activas de [sources/events-direct.json](sources/events-direct.json), adaptadas de la propuesta PR88, mediante HTML/JSON-LD, ICS y calendarios Tribe. Las otras 32 candidatas permanecen deshabilitadas con un motivo de revisión: el catálogo no equivale a cobertura confirmada. El recolector limita cada fuente a cuatro documentos y la ejecución directa a 60 consultas, 500 KB por documento, HTTPS público y hosts registrados, sin redirecciones y respetando robots. Errores de origen conservan la caché validada de actividades vigentes. No se importan fotografías, semillas antiguas ni fechas inferidas del año actual.

Se confirman fechas explícitas de actividad: campos RSS, datos estructurados `Event` relacionados con el anuncio o texto inequívoco con día, mes y año. Si el texto da sólo día y mes («se realizará el próximo 6 de diciembre»), el año se toma de la fecha de publicación del anuncio, únicamente para la siguiente ocurrencia dentro de 90 días; la ficha lo indica como «año deducido del anuncio» (ver D-11 en `docs/DECISIONES.md`). Sin fecha de publicación o fuera de ese margen, sigue pendiente. Los anuncios ambiguos y los aplazamientos sin nueva fecha se muestran aparte, como pendientes; las cancelaciones salen de los próximos eventos.

`web/data/events.json` conserva la agenda independientemente de los 45 días y el límite de noticias. Actions la recupera de caché o de la publicación validada, incorpora el archivo al respaldo y exige que agenda y noticias pertenezcan a la misma generación antes de publicar. Una fuente temporalmente ausente no elimina las actividades vigentes ya registradas. Los límites de almacenamiento de GitHub indicados arriba también se aplican a la agenda. Las actualizaciones publicadas en una URL diferente pueden necesitar revisión editorial para vincularlas con el anuncio original.

Los contadores completan el historial en segundo plano y muestran las cifras reales del archivo, respetando fuentes, filtros y lectura. La lista sigue presentándose por páginas. Mientras se completa el cálculo se indica la carga; si falla, el total queda sin verificar y se permite reintentar, en lugar de presentar el bloque inicial de 300 como total.

### Continuidad de lectura

Los filtros activos se muestran como chips removibles; en móvil, «Filtros» reúne fuente y acciones sin duplicar selectores. El lector permite anterior/siguiente, marcar sin leer y volver al artículo o posición cercanos. Las marcas masivas ofrecen «Deshacer» y conservan modificaciones posteriores. Las nuevas publicaciones se anuncian sin reemplazar el listado ni moverlo: «Actualizar» aplica la generación completa cuando el lector lo decide. No inicia una recopilación RSS adicional: comprueba lo que GitHub Pages ya publicó. El colector se programa aproximadamente cada hora, y se mantienen los límites de 45 días/5000 entradas.

### Interfaz Dimension y organización

La referencia Dimension aportada por el propietario guía una interfaz con violeta, azul, ámbar y ocho acentos de categoría. El claro usa papel cálido y el oscuro pizarra con texto suavizado; las superficies de lectura son uniformes. Los bordes de color y sombras conservan relieve con transiciones breves, sin desplazar tarjetas, girar iconos ni animar continuamente el mapa. Se respetan «Reducir movimiento» y colores forzados. La marca RSS reconocible de24px aparece únicamente en la barra superior; la portada comienza directamente con las noticias. Ocho símbolos distinguen las categorías. Se conserva el tema del sistema y la elección manual, sin tipografías remotas ni dependencias nuevas. Las siete hojas de temas anteriores permanecen como archivo histórico y dejan de cargarse y precachearse.

Las columnas son automáticas por defecto y responden al espacio disponible, incluido el ancho del lateral. Las selecciones guardadas de2–6 columnas se conservan. Los textos y espacios favorecen la lectura; «Tamaño del texto → Grande» amplía Inicio, Noticias, Agenda, Resumen y el lector. Las acciones de las tarjetas tienen44px y los campos móviles usan16px. Son mejoras de legibilidad, sin garantía médica de evitar fatiga ocular.

Inicio ofrece una selección breve, con un destacado y un carrusel sin repetir artículos. Noticias permite consultar el archivo completo y sus filtros. Agenda reúne en una vista propia calendario, actividades guardadas, pendientes y descargaICS. Inicio añade «Lo más cubierto» y «Temas en alza», además de los temas seguidos y las novedades desde tu última visita cuando corresponden. El mapa de cobertura queda plegado a elección del lector. Resumen contiene los resúmenes por carpeta. El estado/actualización de RSS queda en el lateral; la cabecera flotante reúne búsqueda, configuración y tema. Guardadas sigue disponible en Noticias, sin otra lista duplicada en Inicio.

La ampliación de [IA en español y revisión de estructura](docs/fuentes-ia-espanol-2026-10-28.md) conserva las 27 altas anteriores y suma cinco canales temáticos observados, sin duplicar los RSS ya configurados. Ese registro dejó 276 suscripciones; los intermediarios y las comprobaciones pendientes están identificados.

La [ampliación de cobertura mundial](docs/fuentes-cobertura-mundial-2026-10-28.md) añade 35 canales observados en español y conserva todos los anteriores: **311 suscripciones en ocho carpetas**. Refuerza diez ámbitos regionales y doce temáticos, incorpora medios/agencias y MIT en español nativo, revalida siete RSS y prioriza cobertura editorial reciente en portada. El conteo de medios normaliza secciones y variantes de una misma cabecera. No garantiza cobertura exhaustiva ni alertas en tiempo real.

## Continuidad operativa

**Propósito:** Lector de RSS y agregador de noticias en la nube, no un portal de noticias. Sitio estático con catálogo de fuentes y actualización por Actions.

**Límite:** Los feeds externos pueden fallar o quedar desactualizados.

- **Código:** revisar commits y PR recientes del propio repositorio, sin trasladar supuestos de otro producto.
- **Pruebas/CI:** verificar los workflows y resultados asociados al SHA exacto. Esta actualización del README no constituye prueba funcional.
- **Despliegue:** confirmar por separado la versión servida y el funcionamiento real del entorno; demo o CI verde no acreditan producción.
- **Operación:** continuar el último bloqueo real, documentando rama, SHA, PR, evidencia de pruebas, entorno verificado y siguiente acción.
- **Protección:** preservar fixtures sintéticos, separar entornos y no divulgar credenciales ni datos reales.

**Fuente oficial:** [memoria vigente](docs/MEMORIA_OPERATIVA.md), [decisiones](docs/DECISIONES.md), [instrucción de transferencia](docs/CONTINUIDAD_NUEVA_SESION.md) y evidencia de GitHub de este producto.  
