# Memoria operativa — Radar-RSS

## Actualización 12-12-2026 — revisión pública sin Actions (candidato)

- Base contrastada: `878b71c8d5230a155fbb6fbc3927085caac2d552` (#253). [Calidad](https://github.com/medinacaj/radar-rss/actions/runs/48899825613), [navegadores](https://github.com/medinacaj/radar-rss/actions/runs/48899825727) y [Pages](https://github.com/medinacaj/radar-rss/actions/runs/48899825833) exitosos. Log del job 150387877018, 11-12 23:41:27 UTC: 444 fuentes, 5.000 artículos, 4 actividades, 130 pendientes, generación 18:57:28 UTC conservada; las etapas de ingesta quedaron omitidas. No se acredita un ciclo programado nuevo.
- Rama `fix/public-revision-check-20261212`, código y pruebas en `69d1bdde17b4ebcf769081d971d4b8389d7288ed`. Nuevo `scripts/check_public_revision.py`: coteja los bytes del HTML, JS/CSS de raíz, manifiesto y service worker servidos por Pages con el commit elegido, sin consultar medios, sin redirecciones y con límite por archivo. Separa versión del frontend de frescura de los datos. Ejecutar desde un clon: `python scripts/check_public_revision.py --revision <SHA publicado>`; continuar con `python scripts/check_pages.py https://medinacaj.github.io/radar-rss/ --attempts 1`.
- Cuatro pruebas nuevas ejecutadas localmente sobre repositorios Git sintéticos, 4/4 OK; blobs remotos coinciden con los archivos probados (`8e5a06f2b9ac767bc8343684d0565311b87f5061`, `84e69b56542f287f66c7ba283923ae337e68bdf4`). No se pudo clonar el repositorio ni leer Pages por DNS desde el entorno; la batería completa y la verificación directa de producción no se han ejecutado. El propietario informa agotamiento de créditos Actions; no se han lanzado ejecuciones manuales. Mantener el candidato sin fusionar hasta validar la batería pertinente sobre su base vigente.
- Pendientes reales: varios ciclos schedule y monitor #161 (seis errores directos), derechos/alternativas oficiales #160, cobertura ElevenLabs #127, curación #32, dispositivos/lectores reales #31 y controles de administración/staging/medición de campo #177. El ensayo aislado #250 ya existe; no repetir restauración productiva sin necesidad. Siguiente acción: desde un entorno con acceso al clon y Pages, ejecutar toda la batería y el verificador contra #253; revisar el candidato, integrar si cumple D-02 y comprobar despliegue cuando sea viable. No cambiar catálogo, arquitectura, cron ni reglas de seguridad.

Para la ejecución del inventario completo, consultar [el registro de verificación y cierre](SEGUIMIENTO_INVENTARIO_20261208.md). Las notas más antiguas conservan el estado y limitaciones de cada corte.

## Comprobación en producción del 11-12-2026 a las 15:57 de Chile

- Tras vencer la pausa de Google Noticias y comprobar el respaldo vigente, se ejecutó una sola ingesta de verificación con #236 y #237 en `main`. Producción publicó 5.000 artículos, 444 suscripciones y la generación `2026-12-11T18:57:28Z`. De 251 consultas de Google, 248 quedaron OK y tres vacías. Respondieron con entradas 131 consultas antes aplazadas. El monitor sigue alertando por seis errores directos frente al umbral de cinco. La regularidad de los ciclos programados todavía requiere evidencia de esos ciclos. [Publicación](https://github.com/medinacaj/radar-rss/actions/runs/48852895636) · [Monitor](https://github.com/medinacaj/radar-rss/actions/runs/48853836357)
- Agenda conservó sus cuatro actividades con fecha, retiró tres crónicas ya almacenadas y recibió un anuncio. El total de pendientes pasó de 132 a 130. [#237](https://github.com/medinacaj/radar-rss/pull/237) · [Agenda](https://medinacaj.github.io/radar-rss/data/events.json)
- El ensayo de recuperación descargó el respaldo de esa edición, reconstruyó el sitio con su generación original y verificó los archivos por HTTP en un runner aislado. Quedó un artefacto de ensayo comprobado. [#250](https://github.com/medinacaj/radar-rss/pull/250) · [Ensayo](https://github.com/medinacaj/radar-rss/actions/runs/48855067782)
- #249 conserva las entradas más recientes de cada consulta temática antes de aplicar el cupo y registra cuántas fichas quedan disponibles por suscripción. Está en `main` desde después de la edición de las 15:57. La prueba de producción anterior siguió mostrando doce entradas procesadas y cero visibles para ElevenLabs. La cobertura de vídeo sigue en #127. [#249](https://github.com/medinacaj/radar-rss/pull/249) · [#127](https://github.com/medinacaj/radar-rss/issues/127)

## Actualización 11-12-2026 — correcciones y comprobaciones vigentes

- Los cambios de interfaz reutilizan el artefacto de datos servido por Pages. El workflow confirmó que el frontend se publicó con el manifiesto del 11-12 a las 14:58:37 UTC, y que se omitieron las tres etapas de recopilación. El cron y la alarma de frescura mantienen sus umbrales. [#235](https://github.com/medinacaj/radar-rss/pull/235) · [Publicación](https://github.com/medinacaj/radar-rss/actions/runs/48848439262)
- El contraste del pie y los nombres accesibles se corrigieron con regresiones de navegador. Pages sirvió `app.js?v=9.12.14` y `radar-rss-v101` sobre la misma edición. La prueba física de lectores y gestos queda en #31. [#234](https://github.com/medinacaj/radar-rss/pull/234) · [Publicación](https://github.com/medinacaj/radar-rss/actions/runs/48848695958)
- El colector conserva qué consulta de Google quedó limitada y cede el primer turno elegible a la siguiente. Se mantiene el primer 429 como señal de pausa y el catálogo conserva sus IDs. Comprobar el próximo ciclo natural con el cambio y la evolución de los resultados en varios ciclos. El último corte anterior al cambio tuvo 7 intentos fallidos y 134 consultas diferidas. [#236](https://github.com/medinacaj/radar-rss/pull/236) · [#161](https://github.com/medinacaj/radar-rss/issues/161)
- Issues abiertos en el corte: #31, #32, #127, #129, #160, #161 y #177. #131, #124 y #181 están cerrados. AUTO sigue sin altas y el registro informa once reglas denegadas en semillas. Las dos operaciones administrativas de protección de `main` y alertas de vulnerabilidad devolvieron HTTP 403. Faltan también derechos por editor, métricas de campo, ensayo alojado y las verificaciones físicas del protocolo.
- Se configuró la revisión semanal de versiones de Python y GitHub Actions mediante Dependabot. La activación de alertas de vulnerabilidad sigue pendiente de acceso administrativo al repositorio. [#238](https://github.com/medinacaj/radar-rss/pull/238)

## Actualización 08-12-2026 — aviso estable del Resumen

Después de publicar #220 ([Pages 48155076551](https://github.com/medinacaj/radar-rss/actions/runs/48155076551)), Estado de RSS y la puerta CI se verificaron. En el Resumen la mejora solo estaba en el HTML inicial: el render sobrescribía ese párrafo. Se conserva un solo texto editorial en el HTML y se comprueba en navegador que la cadencia sigue visible tras renderizar y volver a dibujar el Resumen. Sin cambios al criterio editorial, cron, catálogo ni ingesta. Editorial 1.1.3, features 1.4.18 y caché v100.

## Actualización 08-12-2026 — pruebas de fuentes y cadencia en pantalla, bloque 3

[#220](https://github.com/medinacaj/radar-rss/pull/220) conecta la sintaxis de `source-tools.js` y sus pruebas de estado/filtrado RSS a CI. Resumen y Estado de RSS ya distinguen la programación horaria, sus demoras y la consulta de lo publicado. No se cambia cron, lógica de ingesta, fuentes ni umbral. Features 1.4.17 y caché v99. Verificar CI y ambas superficies de Pages antes de cerrar.

## Actualización 08-12-2026 — METR, bloque 2

[#223](https://github.com/medinacaj/radar-rss/pull/223) parte del lector ya publicado ([Pages 48150879791](https://github.com/medinacaj/radar-rss/actions/runs/48150879791)). El RSS oficial respondió 200; 111 entradas en el XML y 49 artículos normalizados por el colector local con límite 50; la fecha más reciente fue 5 de diciembre. No se inició un flujo de ingesta. Una sola alta manual (ID `d83e3c6ff8a85e7b`), catálogo 444/11, 443 registros anteriores idénticos y en el mismo orden. Publicado tras CI de calidad y tres navegadores. [Primer ciclo de Pages 48153142982](https://github.com/medinacaj/radar-rss/actions/runs/48153142982): estado OK con 12 entradas de METR.

## Actualización 08-12-2026 — lector opcional (#222), bloque 1

Las cuatro referencias aportadas por el propietario se trasladan sobre main `af42f4efe21544dc7b93e26e46395bff0d85d522`. Se conserva edición roja, botonera, contadores separados y enlaces nativos. Panel temporal independiente: miniaturas si existen, extracto real, compare/compartir/lectura/guardados, apilado en móvil. Abrirlo no sobrescribe el perfil ni la preferencia de lista/tarjetas, y cerrar restaura foco y vista. No se añade audio, contenido inventado, dependencia ni backend. Experiencia 1.2.0, features 1.4.16 y caché v98. Integrado después de pasar los tres motores. [Pages 48150879791](https://github.com/medinacaj/radar-rss/actions/runs/48150879791) y panel verificado en 1440/390 px.

## Actualización 08-12-2026 — contador estable al volver a Noticias

Tras publicar #225 (`4fb2704583281b4b829a2d0e2f70dfb007ebfdf1`), la prueba en Pages confirmó que al marcar una noticia solo baja Sin leer. Al volver a Noticias el menú se reconstruía por segunda vez y borraba el total ya pintado, aunque el archivo siguiera completo. Se elimina esa reconstrucción redundante y se comprueba el total tras volver desde Sin leer. Caché v97 publicada y navegación verificada en [Pages 48145597115](https://github.com/medinacaj/radar-rss/actions/runs/48145597115) sin tocar filtros.

## Actualización 08-12-2026 — contadores de Noticias y Sin leer

Candidato sobre `6acf67233d73e58cfa07c1d654dc6f499d309025` (#224). Noticias muestra el total de Todas con los filtros activos; Sin leer muestra el subconjunto pendiente. Si el usuario filtra para ocultar las leídas, ambos pueden coincidir. No se modifican historial de lectura, filtros, carpetas ni catálogo. Mientras se completa el archivo se muestra «…»; si no está disponible se muestra «—». La regresión de navegador cubre lectura, búsqueda, fuente activa, fuentes ocultas y recuperación del archivo. App 9.12.13, features 1.4.14 y caché v96. Verificar CI del SHA y Pages antes de cerrar.

## Actualización 08-12-2026 — botonera editorial (candidato)

En respuesta a la observación posterior al PR #221: Filtros, Vista, Configuración y Tema dejan de parecer cuatro tarjetas grises. Se consolida en la edición roja una geometría de controles de 5 px, iconos cuadrados de 18 px en cabecera, fondo neutro sin relieve en reposo, acento solo para estados y foco visible. La misma familia cubre acciones de artículos, navegación, Agenda, Resumen, ajustes y diálogos. En móvil la barra conserva objetivos de 44 px. No se cambian fuentes, datos, preferencias, enlaces originales ni interacción.

Base `fd9ff5bb5ebd523f370e987b3080906fde86385f` (#221). CSS edición roja v4, trabajador v95 y features 1.4.13 coordinados. Prueba de la barra en ambos temas, 7 anchos y los motores del CI. Revisar el head exacto y verificar la publicación de Pages antes de cerrar.

## Actualización 07-12-2026 — renovación visual y aceptación

Solicitud expresa: mejoras perceptibles, no solo QA interno; corregir Solo titulares según captura del propietario. Base integrada #219, SHA `868b6c7f310ffab2b52aa90cc440866961e758b5`; publicación [47958139920](https://github.com/medinacaj/radar-rss/actions/runs/47958139920) aprobada y verificador público reportó 443 fuentes, 5.000 noticias y generación 08-12 00:56:05 UTC. Monitor #161 registró 7 incidencias, ninguna consulta aplazada en ese ciclo.

Candidato [#221](https://github.com/medinacaj/radar-rss/pull/221), rama `fix/compact-headlines-layout-20261207`: se conserva Solo titulares como lista, columnas guardadas y enlaces originales; se compactan filas, categoría, acciones y metadatos. Se consolidan geometría de tarjetas, cabecera, paneles Inicio/Agenda/Resumen y estados seleccionados en `visual-refresh.css`; paleta confirmada y escala 14–22 px conservadas. Caché v93, versiones coordinadas. Regresiones de altura, solapamiento, tamaños, contraste/estados y capturas reales de fixture en ambos temas y anchos 390/1440. No se ha fusionado ni publicado este candidato; revisar CI del SHA definitivo y evidencia de navegador antes de integrar. No se declara auditoría visual exhaustiva ni inspección directa de Pages desde el chat. PR #220 (refuerzo QA) se mantiene separado para evitar mezclar tareas. Seguimiento #129/#177. Próxima acción: resolver cualquier prueba fallida, fusionar candidato validado y verificar la edición publicada.


## Actualización 07-12-2026 — correcciones de auditoría (candidato)

Base de producción contrastada: `b3792cc70ce0e9692786c8b43fa250848cdea5d7` (#218), con [CI](https://github.com/medinacaj/radar-rss/actions/runs/47946761297) (439 Python y suites Node), [navegadores](https://github.com/medinacaj/radar-rss/actions/runs/47946761385) y [Pages](https://github.com/medinacaj/radar-rss/actions/runs/47946761232) satisfactorios. Generación 23:41:39Z: 443 fuentes, 5.000 noticias, 2 actividades próximas, 123 pendientes. Monitor #161: 144 RSS afectados, 135 consultas diferidas por pausa del proveedor; no equivale a caída de Pages.

**Candidato de implementación**, rama `fix/auditoria-integral-20261207`, seguimiento [#177](https://github.com/medinacaj/radar-rss/issues/177). Se trasladan los cambios de #199/#201–#206/#208–#213 sobre la base actual sin sustituir los archivos de los PR #214–#218: Agenda, avisos de proveedor, diagnóstico AUTO, búsqueda móvil, agrupación conservadora, restauración de foco, escalado aprobado de titulares, optimización de filtros y validación de copia de Pages y de respaldos. Se añaden nombre accesible de Acerca, cadencia realista, pestañas ARIA con teclado y búsqueda acotada de opciones de fuente con selector nativo; el gestor diferencia pausas de errores. Versiones coordinadas con caché v92. No se cambian catálogo, permisos, cron, cuotas, umbral, datos privados, arquitectura ni retención.

**Puerta de integración:** comprobar el diff y el CI del SHA de este candidato; no fusionar si fallan pruebas o si la base avanzó sin revisar. Código candidato no equivale a producción. El flujo de publicación recopila en cada push de código a main; no disparar recopilación manual adicional. La ejecución programada natural volvió a tener éxito, pero su intervalo observado (4,7–11,75 h) no acredita cadencia horaria: el origen del retraso sigue sin verificarse. No falsear el monitor ni sortear 429/robots.

**Pendientes no cerrados:** #31 (dispositivos físicos/lectores reales), #161/#160 (cobertura y alternativas oficiales), #177 (protección de main, permisos de imágenes/extractos, rendimiento de campo, staging), cero altas AUTO acreditadas. Revisar cada PR preexistente y su cobertura en el candidato antes de cerrarlo; no borrar ramas. No se han ejecutado restauración productiva ni pruebas de carga contra producción. Próximo paso: inspeccionar CI del nuevo PR y verificar publicación efectiva si procede.


## Actualización 04-12-2026 — integración y pendientes

**Producto.** Radar-RSS es un gestor y lector RSS/Atom. Suscripciones, carpetas y seguimiento de lectura son el flujo principal. Inicio, Resumen y Agenda son vistas complementarias.

| Área | Estado verificado al mediodía en Santiago |
|---|---|
| Publicación | GitHub Pages sirve `app.js?v=9.12.7` y caché `radar-rss-v86`. El [último ciclo programado](https://github.com/medinacaj/radar-rss/actions/runs/47292686386) generó la edición a las 04:52 del 04-12 (07:52:26 UTC). Son 443 fuentes y 5.000 artículos. |
| Cobertura RSS | El informe de esa edición muestra 1 respuesta 429 de Google Noticias, 206 consultas aplazadas por la pausa del mismo proveedor y 7 errores directos. La pausa mínima venció a las 05:53. El workflow sigue activo, sin una nueva ejecución programada registrada en este corte. [#161](https://github.com/medinacaj/radar-rss/issues/161) · [Estado público](https://medinacaj.github.io/radar-rss/data/status.json) |
| Próxima integración | [#205](https://github.com/medinacaj/radar-rss/pull/205) reúne Agenda, diagnóstico de RSS y AUTO, búsqueda móvil con `/`, agrupación que conserva las fuentes acreditadas y ajuste del titular por ancho. 444 pruebas Python, suites Node y regresiones locales de navegador aprobadas. Verificar el CI del SHA final y observar el ciclo programado de #161 antes de fusionar. El despliegue por `push` genera otra recopilación. |
| Interfaz | En producción, Chromium a 1440 y 390 px confirmó vuelta al inicio al abrir Chile e IA. Las primeras doce tarjetas medidas comparten dimensiones en varias columnas. En una columna comparten ancho y la altura se adapta al contenido. [#129](https://github.com/medinacaj/radar-rss/issues/129) · [#131](https://github.com/medinacaj/radar-rss/issues/131) |
| AUTO | [#184](https://github.com/medinacaj/radar-rss/pull/184) está integrado. Las once semillas se rechazaron por reglas explícitas de robots en la revisión del 03-12. Cero altas verificadas. Cualquier nueva semilla requiere medir acceso, cobertura y ruido. [Registro público](https://medinacaj.github.io/radar-rss/data/discovered-sources.json) |
| Accesibilidad y administración | [#200](https://github.com/medinacaj/radar-rss/pull/200) incorporó el protocolo físico. [#191](https://github.com/medinacaj/radar-rss/pull/191) se cerró como duplicado del formulario de #190. Siguen pendientes la validación en dispositivos/lectores reales de #31 y la evidencia de derechos, protección de `main` y métricas de campo de #177. No se identificó staging desplegado. |
| Curación | En la edición anterior al despliegue de #205 hay 120 coincidencias heurísticas de titulares. La revisión de 15 ejemplos encontró destinos intermediados que impiden confirmar equivalencia a partir de esos datos. Se detectaron dos entradas de MuyComputerPRO que solo difieren por `/` al final del RSS y conservan IDs distintos. Verificar equivalencia y preferencias antes de cambiar el catálogo. [#32](https://github.com/medinacaj/radar-rss/issues/32) |
| Fuentes y recuperación | [#160](https://github.com/medinacaj/radar-rss/issues/160) requiere alternativas oficiales verificadas. En [#127](https://github.com/medinacaj/radar-rss/issues/127) el radar de ElevenLabs ya está en IA, con dos artículos y ninguno sobre vídeo en esta edición. Se restauraron 5.000 artículos y 443 fuentes en local desde un artefacto real. [Evidencia de recuperación](https://github.com/medinacaj/radar-rss/issues/177#issuecomment-7408422704) |

En la siguiente sesión, revalidar GitHub y Pages antes de dar por cerrado un pendiente. Las secciones siguientes conservan el historial de cortes anteriores.

## Actualización 29-11-2026 — resolución de #165

PR #165 cerrado sin fusionar, rama `test/sidebar-browser-contracts-20261113` y SHA `100afc385fec8c8dcdafcd1da0b46a9128504907` preservados. #170 (`e07229e3c3326a5da36c14b69139607c4e3ec406`) y #171 (`99e1baead79f0510c558ef0f63081b08325890a2`) ya están integrados. Lectura de main confirma pruebas que exigen `#topbarTools` y ausencia de `#sidebarReadingToggle` y `#sidebarReadingContent`. Los cambios de #165 introducirían contratos obsoletos; no se aplican. Sin nuevas pruebas ni despliegue. CI histórica de #171 no fue toda verde; esta decisión se basa en contrato posterior vigente, no en atribuir pruebas nuevas. Siguiente: continuar agenda, fuentes y alertas de los issues abiertos y CI vigente. #190 registra además el formulario de actualizaciones para Codex.


Corte: **28-11-2026, America/Santiago** (contraste remoto alrededor de 09:45–10:10 locales). Revalidar GitHub al retomar; esta memoria no promete salud permanente. La sección «Actualización 28-11» manda sobre las tablas anteriores cuando difieran; estas se conservan como historia del corte del 26-11.

## Actualización 28-11 (estado real contrastado)

| Hecho | Evidencia |
|---|---|
| `main` = `f07a9fbe9a6e9f6819a491f2549449dee4c03da8` (#186, D-11) | git local/remoto coinciden; CI [46145224151](https://github.com/medinacaj/radar-rss/actions/runs/46145224151) success. |
| **#184 integrado** (`7a61a00`): Protego en `requirements.txt` (`>=0.6.2,<0.7`), diagnóstico `robots_http/rule/delay` y marca `last_scan.robots_policy="rfc9309-v1"` | CI [46144614768](https://github.com/medinacaj/radar-rss/actions/runs/46144614768) success; despliegue [46144614771](https://github.com/medinacaj/radar-rss/actions/runs/46144614771) success. |
| **AUTO tras #184** (log del job 140977788821, 12:26:04Z): la migración revisó una sola vez; `robots_denials: 11`, **`robots_rule: 11`**, `robots_http: 0`, `robots_delay: 0`, `added: 0`, `outcome: unavailable` | Las once semillas fueron rechazadas por **regla explícita** del robots.txt real, no por HTTP ni crawl-delay. El defecto del parser deja de ser causa probable. Por D-08 se respeta la denegación; no se suplantan crawlers ni se desactiva robots. Altas AUTO reales siguen en **cero**. |
| **Agenda con D-11** (despliegue #335 [46145224099](https://github.com/medinacaj/radar-rss/actions/runs/46145224099), job 140979695940) | `Agenda validated: 0 events 108 pending` (antes 101 pendientes): **D-11 está integrado y desplegado pero aún no demuestra efecto**. Causa no determinada: el log no distingue por qué quedan pendientes. |
| Despliegues programados | Cron :17 cada hora UTC con éxito hasta #335 (12:33Z). #165 sigue abierto sin cambios (único PR abierto). |
| No verificable desde este entorno | Pages, blobs de artefactos y logs completos bloqueados por el proxy del entorno; sin lectura directa de `events.json`/`discovered-sources.json` publicados. |

### Diagnóstico de agenda (integrado en #187, `f68e29e`)

Diagnóstico **solo de log** para la agenda: `extract_event(..., diagnostics=dict)` y `_text_date(..., trace=list)` clasifican cada anuncio de actividad sin fecha estructurada (`confirmada_texto`, `confirmada_ano_deducido`, `sin_fecha_en_texto`, `fecha_sin_clausula`, `fecha_no_inmediata`, `contexto_inscripcion`, `sin_ano_sin_ancla`, `sin_ano_fuera_de_margen`, `alternativa`, `negacion`, `fechas_contradictorias`); `collect_events.py` imprime el recuento en stderr (`Agenda, fechas en texto: ...`). No cambia reglas de confirmación, JSON publicado ni esquema (comprobado: resultado idéntico con y sin diagnóstico). Pruebas: 422 Python (Python 3.13 local, CI usa 3.12), `node --check` de siete archivos y las dos suites Node citadas en AGENTS.md. **Implementado, probado (422 Python + Node), integrado (CI de calidad y navegadores en verde sobre `ef4daaf`; CI de `main` en verde) y desplegado** en la construcción [46147697648](https://github.com/medinacaj/radar-rss/actions/runs/46147697648) (13:03Z).

**Primera medición real** (log de construcción 46147697648): `Agenda, fechas en texto: fecha_sin_clausula=1, sin_fecha_en_texto=5` y `Agenda validated: 0 events 108 pending`. Solo **6** anuncios del ciclo dependían de la fecha en texto; las ~102 pendientes restantes no pasan por esa ruta (fechas estructuradas JSON-LD/RSS incompletas, calendarios directos o pendientes arrastradas de ciclos anteriores). **Ampliar D-11 o el plural «se realizarán» (`REALIZATION`) no resolvería el 0 confirmadas**; no tocar D-05/D-11 por esta causa. Una medición de un solo ciclo, sin mirar el contenido publicado.

**Siguiente acción concreta:** diagnosticar la ruta mayoritaria: contar pendientes por origen (RSS con `ev_startdate`/JSON-LD sin fecha, calendarios directos, arrastradas por `merge_events`) con otro contador de solo log, o leer `events.json` publicado cuando haya acceso a Pages/artefactos. AUTO: sin cambios (próxima revisión ≥ 14:26Z del 30-11 por el ciclo de 48 h); buscar una vía legítima en lugar de reintentar sobre robots que prohíben.

## Identidad e infraestructura

| Dato | Evidencia confirmada |
|---|---|
| Producto/propósito | Radar-RSS: agregador y lector RSS/Atom, monitoreo, tendencias, resumen, fuentes y agenda. |
| Propietario/repositorio | `medinacaj` (cuenta indicada por AJ-Med!n@); https://github.com/medinacaj/radar-rss, público, no archivado. |
| Principal/código | `main`, base `76c0d8a797cb0a51886a8e6646e717e8ddf9cff9`. |
| Continuidad de código | `fix/discovery-robots-rfc9309-20261126`, [#184](https://github.com/medinacaj/radar-rss/pull/184), head `88a653e0f12fbfcab9d8d30b22b224a557617132`. |
| Respaldo documental | Rama `docs/respaldo-continuidad-20261126`, basada en main. SHA final comunicado tras publicación, no dentro de su propio commit. |
| Versiones | `app.js?v=9.12.5`, `radar-rss-v82`; sin releases globales publicadas en GitHub. |
| Producción | https://medinacaj.github.io/radar-rss/; coincide en site_config, canonical y logs de Pages. |
| Stack | Python 3.12, feedparser/requests; HTML/CSS/JavaScript sin framework; Node 22 y Playwright para CI. |
| Infraestructura | GitHub Actions → JSON/RSS estáticos → GitHub Pages. Sin backend, cuentas, BD, pagos, Vercel ni sincronización actual. |
| Entornos | Desarrollo con fixtures/servidor local; no se identificó staging desplegado independiente. |

La descripción de GitHub aún dice Notisonda; documentación antigua usa /notisonda/ y radar-rss-publico. Son residuos/historia. Código, propietario, URL canónica y despliegue confirman este destino. No se cambiaron ajustes del repositorio.

## Estado implementado, integrado y verificado

| Capa | Estado |
|---|---|
| Código integrado | #175/#176/#178–#180/#182/#183, lectura/UX, catálogo 443/11, investigación y automatización. |
| Calidad main | [45802350978](https://github.com/medinacaj/radar-rss/actions/runs/45802350978) success: 407 Python, sintaxis y suites Node. |
| Navegadores de integración | Head `eab9619d0e84235c3330cbb4690f9b4b3e807679`: [calidad](https://github.com/medinacaj/radar-rss/actions/runs/45799365110) y [Chromium/Firefox/WebKit](https://github.com/medinacaj/radar-rss/actions/runs/45799365137) success antes del squash #176. |
| Última producción demostrada | [45846110685](https://github.com/medinacaj/radar-rss/actions/runs/45846110685), deploy job 140001714747: generación `2026-11-26T15:09:06Z`, comprobada a 15:11:49Z (12:11:49 Santiago). |
| Datos en ese instante | 443 fuentes, 300 noticias iniciales, 5.000 totales y 122 trabajos de investigación; agenda 0 confirmadas/101 pendientes, 11/22 orígenes disponibles. No inventar actividad para llenar la agenda. |
| Monitor | [45846651508](https://github.com/medinacaj/radar-rss/actions/runs/45846651508) failure: siete RSS en error, umbral cinco. No prueba caída completa de Pages. |
| Frescura actual | A las 21:03 UTC la última generación demostrada tenía casi seis horas. La herramienta web no pudo leer meta/registro directamente. Revalidar frescura y cron; no declarar producción actualmente fresca por aquel log. |
| AUTO | **No funcionalmente verificado**: revisión 10:33:14Z, 0/11 búsquedas, once comprobaciones robots rechazadas, cero altas, outcome unavailable. El ciclo de 15:09 reutilizó caché y respetó 48h. |
| #184 | **Incompleto**: solo siete regresiones RED; Protego y migración aún no implementados. Navegadores verdes no corrigen las pruebas de calidad fallidas. |
| Staging/carga/dispositivos | No verificados. Playwright no acredita usuarios concurrentes, dispositivos físicos ni VoiceOver/TalkBack. |
| Local | El entorno falló al consultar capacidades del ejecutor. No se inspeccionaron git status, remotos locales, archivos nuevos/eliminados/sin seguimiento ni commits locales sin publicar. No afirmar árbol limpio ni recuperación total del disco. El trabajo realizado mediante conector está en remoto. |

## Avances disponibles

- **UX:** Visual/Compacto/Solo titulares, columnas ajustadas al contenedor sin sobrescribir preferencias, títulos con preferencia base 14–22 px y escalado por ancho aprobado (resolución #132), tarjetas compactas, filtros móviles con Escape/foco, navegación original y comparación aparte. [Comodidad visual](visual-comfort-2026-11-10.md).
- **Editorial:** hasta siete historias por resumen y misma selección al escuchar/copiar/compartir, atribución/diversidad, agrupación conservadora, tipo solo con metadata explícita, Guardadas/lectura/Deshacer preservados. [Experiencia](reading-experience-2026-11-10.md).
- **Fuentes:** [catálogo](../sources/feeds.opml) 443/11, #148 añadió 34 conservando IDs. Investigación y Gestión retiene 730 días y protege hasta 200 entradas dentro de 5.000; noticias 45 días, agenda independiente de 90. [Retención](research-retention-2026-11-10.md).
- **Actualizar:** comprueba y aplica lo publicado con generación coherente, recuento y preferencias. No inicia ingesta desde el navegador. Publicación mayor de cuatro horas informa recopilación pendiente. Cron previsto :17 cada hora UTC; comprobación del navegador cada quince minutos, con posibles retrasos de GitHub. [Diagnóstico](refresh-delay-2026-11-14.md).
- **AUTO integrado:** ciclo 48h, once carpetas, cinco altas/ciclo/cien AUTO máximo, 22 candidatos, 100 solicitudes y 180s; procedencia/estado público, OPML temporal, caché, respaldo y transporte seguro. **Cero altas reales comprobadas.** [Detalle](automatic-source-discovery.md).
- **Identidad:** #182 archivó ocho originales byte por byte fuera de web y corrigió aliases públicos; #183 documentó continuidad. Históricos no equivalen a la marca actual.
- **Seguridad:** #178/#180 y transporte AUTO conservan URL/host público, IP fijada, robots, presupuesto y saneamiento; AUTO sin imágenes/OG.

## Historia 26-11 — plan de #184 (ya ejecutado; ver actualización 28-11)

Python 3.12 robotparser usa primer prefijo y no interpreta correctamente precedencia, comodines ni end anchors RFC 9309. El código consulta RadarRSS y el AGENT completo (interpretado como Mozilla por stdlib). Los fixtures demuestran falsos bloqueos y falsos permisos.

**Falta evidencia para atribuir los once rechazos reales a ese defecto:** reason=robots también engloba HTTP no permitido y crawl-delay. No se obtuvo status/cuerpo/digest/regla decisiva del robots real; no presumir permiso de Google.

Plan propuesto, no implementado:
1. Evaluar `protego>=0.6.2,<0.7` (release oficial 0.6.2 corrige ReDoS), licencia y versión vigentes; justificar dependencia conforme a AGENTS. API Protego.parse(str), can_fetch(url, "RadarRSS"), crawl_delay/request_rate.
2. Mantener UA honesto, HTTPS/DNS/IP fijados, límites, denegaciones HTTP y delay. No ordenar todos los Allow primero, desactivar robots, suplantar crawlers ni eludir restricciones/proxies.
3. Diagnóstico acotado HTTP/regla/delay; marca `last_scan.robots_policy="rfc9309-v1"` persistida también por sanitize_state, caché y recuperación.
4. Un estado antiguo unavailable sin marca puede revisarse una sola vez tras corregir; estados nuevos respetan 48h. Añadir round trip JSON para que el saneamiento no pierda la marca y dispare búsquedas horarias.
5. GREEN y revisión/CI antes de integrar. Verificar luego investigación real, estado público, altas si proceden y atribución en una tarea productiva autorizada, con recuperación comprobada; no como parte del respaldo. Si la política real deniega, respetarla y evaluar una fuente de investigación legítima.

Módulos: scripts/safe_publisher.py, scripts/source_discovery.py, requirements.txt, tests/test_source_discovery.py, docs/automatic-source-discovery.md. Leer la documentación nueva desde main antes de retomar su rama existente; no reconstruir la funcionalidad.

## Ramas, PR e issues

Inventario de entrada: 144 ramas antes de la rama documental (143 auditadas inicialmente + #184); no se borró ninguna. Main code `76c0d8a...` corresponde al squash #176; #182 squash `06caa3ae54debc1393fd9d582fc3068d1fd4e165`; #183 `c14db875a6d05244aabb66fac0becc33691dc018`.

- #184: **integrado** (`7a61a00`); el estado «RED» y la sección «Siguiente acción P1: #184» de abajo son historia del 26-11.
- [#165](https://github.com/medinacaj/radar-rss/pull/165) abierto: test/sidebar-browser-contracts-20261113, head `100afc385fec8c8dcdafcd1da0b46a9128504907`, selectores obsoletos y tres navegadores fallidos; superposición #170/#171. No fusionar sin resolver.
- design/pulso-editorial: sin PR; head observado abreviado 3e2f9fb9, conservado, no adoptado.
- Quince ramas cerradas sin merge: #120/#121/#123/#125/#126/#128/#132 consolidadas en #138; #76/#77/#78/#88/#92 incorporadas/sustituidas posteriormente; #36 por #39, #163 por #170, #48 obsoleta. Exclusividad de commits tras squash no justifica importar ramas enteras. [Consolidación](integracion-pendientes-2026-11-03.md) y [historia](project-status.md). Crónica Uno/candidatas deshabilitadas siguen como investigación.

Prioridades, conservando las previamente registradas:
- **P0:** ningún incidente crítico nuevo confirmado en el respaldo. Si aparece exposición real, contener y preservar evidencia.
- **P1:** #184; frescura/cron y alerta [#161](https://github.com/medinacaj/radar-rss/issues/161), sin duplicarla. [#177](https://github.com/medinacaj/radar-rss/issues/177): auditoría v3.0 parcial y main.protected=false observado; no se cambiaron permisos.
- **P1 ya abiertos:** dispositivos [#31](https://github.com/medinacaj/radar-rss/issues/31), canonical/monitor [#124](https://github.com/medinacaj/radar-rss/issues/124), IA/ElevenLabs [#127](https://github.com/medinacaj/radar-rss/issues/127), UI/títulos [#129](https://github.com/medinacaj/radar-rss/issues/129)/[#131](https://github.com/medinacaj/radar-rss/issues/131), identidad [#181](https://github.com/medinacaj/radar-rss/issues/181). Varios son históricos/parcialmente resueltos: contrastar antes de rehacer o cerrar.
- **P2:** fuentes [#160](https://github.com/medinacaj/radar-rss/issues/160), curación [#32](https://github.com/medinacaj/radar-rss/issues/32), #165, carga/CWV/SEO/accesibilidad según alcance aprobado. No retirar medios por fallos transitorios.
- **P3 propuestas:** conservación durable externa, cuentas, sincronización y backend V2, no implementados ni autorizados por el respaldo. Pulso no sustituye la UI.

## Pruebas y evidencia

| Verificación | Resultado real |
|---|---|
| python -m unittest discover -s tests -v, main | 407 correctas en CI. |
| node --check y diez archivos de pruebas Node de ci.yml | Success; lectura, respaldo, editorial, experiencia, render y visitas. |
| responsive.yml sobre head de integración #176 | Chromium/Firefox/WebKit success. Primer intento Firefox/WebKit agotó instalación; reintento pasó sin cambios. |
| python scripts/audit_feeds.py --opml ... | 443 fuentes/11 carpetas/cero problemas en primer build #176. |
| python scripts/validate_data.py web/data | 5.000 artículos/16 particiones; siete errores RSS último build. |
| python scripts/check_pages.py ... --expected-generation ... | Log público exacto de 15:11:49Z, no garantía de frescura actual. |
| #184 calidad | [45803425970](https://github.com/medinacaj/radar-rss/actions/runs/45803425970): 414 pruebas, **3 fallos y 4 errores** reproducidos. [Navegadores](https://github.com/medinacaj/radar-rss/actions/runs/45803425888) success. |
| Documentación | Revisar diff, rutas/enlaces relativos y patrones de secretos; verificar CI del PR documental antes de integrar. SHA final se informa tras publicación. |
| No ejecutado | Pruebas locales por entorno fallido, carga real concurrente, dispositivos/lectores físicos, staging, restauración, auditoría v3.0 completa y nuevas altas AUTO. |

## Protección, operación y recuperación

Dependencias actuales: feedparser>=6.0.11,<7 y requests>=2.32,<3; no Protego todavía. Sin clave RSS/LLM. Variables de Actions por nombre, sin valores: GITHUB_TOKEN/GH_TOKEN, GITHUB_REPOSITORY, RUNNER_TEMP; verificador RADAR_EXPECTED_GENERATION/RADAR_PAGE_URL; monitor DEPLOY_CONCLUSION/CHECK_RESULT/GH_REPO; recuperación restore_run_id/RESTORE_RUN. HTTP_PROXY/HTTPS_PROXY/ALL_PROXY hacen fallar seguro a AUTO; no neutralizarlas para eludir la red.

Último artefacto observado: radar-public-data-45846110685, [15131962728](https://github.com/medinacaj/radar-rss/actions/runs/45846110685/artifacts/15131962728), subido 26-11-2026, retención prevista 90 días sujeta a política. Contiene JSON públicos y registro AUTO, no preferencias privadas. No se descargó ni ensayó restauración durante este respaldo.

La recuperación manual con restore_run_id valida y vuelve a recopilar/publicar: necesita una tarea autorizada. No ejecutar resets, semillas, migraciones ni cambios de infraestructura como comprobación documental. Mantener IDs/GUID, fechas, atribución y respaldo v2/v3. No publicar conversaciones, credenciales, datos personales ni exportaciones privadas del navegador. No se certifican licencias o cumplimiento legal por este respaldo.

**Continuidad vigente:** consultar la actualización más reciente al comienzo de esta memoria y verificar `origin/main`, Pages, Actions y los issues abiertos antes de retomar trabajo. Conservar los cambios locales previos.
