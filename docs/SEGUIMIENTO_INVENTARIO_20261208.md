# Radar RSS: ejecución del inventario del 8 de diciembre de 2026

Este registro separa código, operación y comprobaciones que no se pueden sustituir con CI. Las pruebas y la publicación se anotan por versión; no cerrar las incidencias que todavía tienen criterios sin acreditar.

## Bloque 1: publicaciones y conciliación de ramas

- [#225](https://github.com/medinacaj/radar-rss/pull/225) y [#226](https://github.com/medinacaj/radar-rss/pull/226): Noticias conserva el total filtrado al volver desde Sin leer. Se comprobó el marcado en [Pages 48145597115](https://github.com/medinacaj/radar-rss/actions/runs/48145597115).
- [#222](https://github.com/medinacaj/radar-rss/pull/222): Panel de lectura opcional sin sobrescribir la vista guardada. Enlace original y foco probados en móvil y escritorio; [Pages 48150879791](https://github.com/medinacaj/radar-rss/actions/runs/48150879791).
- [#223](https://github.com/medinacaj/radar-rss/pull/223): METR incorporado como fuente oficial de IA, sin eliminar ni reordenar las 443 fuentes anteriores. [Primer ciclo 48153142982](https://github.com/medinacaj/radar-rss/actions/runs/48153142982): 12 entradas leídas y estado OK. La última del 5 de diciembre precedía el corte de las 5.000 entradas generales de esa edición (6 de diciembre); el alta no altera el límite.
- [#220](https://github.com/medinacaj/radar-rss/pull/220) y [#227](https://github.com/medinacaj/radar-rss/pull/227): análisis sintáctico y seis casos de gestión de fuentes en CI; aviso estable en Resumen y Estado de RSS, sin modificar cron ni ingesta. [Pages 48156887190](https://github.com/medinacaj/radar-rss/actions/runs/48156887190), caché v100.
- [#219](https://github.com/medinacaj/radar-rss/pull/219) sustituyó las ramas históricas siguientes. Su [CI de calidad](https://github.com/medinacaj/radar-rss/actions/runs/47954527782), [matriz de navegador](https://github.com/medinacaj/radar-rss/actions/runs/47954527229) y [publicación](https://github.com/medinacaj/radar-rss/actions/runs/47958139920) aprobaron. Cerrar esos PR sin fusionarlos ni eliminar sus ramas; los criterios de dispositivo/editorial tienen incidencias separadas.

| PR sustituidos | Contrato vigente y evidencia |
| --- | --- |
| #199 | Agenda: apertura, paginación, estados y salida ICS. `browser_tests/agenda_tools_regressions.py`: `test_pending_announcements_render_on_open_paginate_and_filter_without_export`. |
| #201 | Fallos intentados, diferidos y desconocidos, con umbral conservado. `tests/test_public_monitor.py`. |
| #202 | Causas de robots de la etapa semilla separadas sin imputar los fallos de editor a la semilla. `tests/test_source_discovery.py`, casos de contadores y caché. Esto no es un alta de AUTO. |
| #203 | Configuración distingue aplazamiento, límite y fallo directo. `browser_tests/audit_regressions.py` y `tests/test_source_tools.cjs`. |
| #204 | El atajo abre y enfoca la búsqueda plegada sin alterar la navegación de escritorio. `browser_tests/reading_experience.py`. |
| #205 | Combinación sustituida por #219: Agenda, monitor, búsqueda, lectura y variantes editoriales; no recuperar versiones antiguas de caché. |
| #206 | Variantes con la misma URL acreditada y titular/fecha compatibles. `tests/test_editorial_model.cjs`. Curación manual sigue en #32. |
| #208 | Rechazo de recuperaciones mezcladas y compatibilidad de respaldos antiguos. `tests/test_restore_snapshot.py`. |
| #209 | Regreso a Comparar al cerrar el lector; flujo de teclado comprobado en `browser_tests/editorial_experience.py`. |
| #210 | Foco al alcanzar ambos límites mensuales de Agenda. `browser_tests/agenda_tools_regressions.py`. |
| #211 | Segundo paquete sustituido por #219; revisar comportamiento publicado, no recuperar dependencias de caché o versiones anteriores. |
| #212 | Evitar preparar texto cuando no hay búsqueda; regresión con 5.000 noticias en `tests/test_render_performance.cjs`. |
| #213 | Verificador del artefacto y rechazo de mezcla de archivos antes de publicar. `tests/test_verify_pages_artifact.py` y despliegue vigente. |

Las ramas `design/pulso-editorial`, `feat/visual-refresh-integral-20261114` y las notas experimentales se conservan. No son una nueva autorización de diseño, ni se aplica su CSS antiguo. La segunda medición archivada de Agenda (102 anuncios arrastrados y 6 observados, todos procedentes de RSS) se conserva como evidencia histórica de #189; no justifica reducir la ventana de 90 días ni extraer conclusiones sobre la edición actual.

## Bloque 2: fuentes, operación y contenido

| Seguimiento | Tarea | Criterio de cierre |
| --- | --- | --- |
| #32 | Curación y coincidencias, MuyComputerPRO, atribución y enlaces intermediados | Muestra de 15 noticias con destino, fecha, editor e independencia contrastados; conservar IDs y enlaces. No reajustar el deduplicador sin un caso reproducible. |
| #127 | Cobertura de vídeo de ElevenLabs | Revisar entradas asociadas frente al editor; validar cualquier RSS adicional por origen, fecha, permiso y cobertura. La consulta actual existe. |
| #160 | Alternativas para fuentes persistentes | Evidencia legítima de la fuente original o de un sustituto equivalente; estado verificado en la ingesta normal, sin eludir 402/403/429 ni quitar fuentes por una comprobación puntual. |
| #161 | Cron, salud y pausas | Separar entorno, evento y resultado; medir varios ciclos `schedule` y las pausas reales de proveedor. No confundir `push`, estado de Pages o tasa de intentos con regularidad del cron. |
| Agenda | Pendientes, cobertura regional y enlaces de seguimiento | Separar crónicas/anuncios y contrastar fecha, cambios y cancelaciones con fuentes acreditadas. No fingir actividades ni cambiar las reglas D-05/D-06/D-11. |
| AUTO | Sin primera alta verificada | Revisar semillas públicas permitidas, evidencia por editor y revalidación. Si robots no permite una fuente, se conserva la denegación. |

### Avance verificable: dos suscripciones de un mismo RSS

El 08-12 ambas variantes oficiales de MuyComputerPRO respondieron 200 con el mismo documento RSS, finalizaron en `https://www.muycomputerpro.com/feed` y declararon ese destino en `atom:link rel="self"`. Se comparte únicamente el RSS ya validado durante la misma recopilación, sin cambiar sus dos registros/IDs. Una respuesta inválida o un fallo de red no se reutiliza; siguen vigentes las protecciones y pausas de cada consulta. Las pruebas simulan ambos casos y comprueban una única cobertura con las dos suscripciones disponibles. No da por cerrada la revisión manual de los demás grupos en #32.

## Bloque 3: validación y gobierno
[Verificación técnica y controles pendientes](QA_GOBIERNO_20261208.md): pruebas, laboratorio, respaldo y propuesta de protección.

| Seguimiento | Evidencia o decisión todavía necesaria |
| --- | --- |
| #31, #129, #131 | Pruebas reales del protocolo F01–F07; revisión de navegación, estados visuales, zoom, contraste, foco y tamaños de letra en ambos temas. No sustituir iOS, Android ni lectores reales por la matriz WebKit/Chromium/Firefox. |
| #177, GOV-01 | Verificar protección efectiva de `main`, checks y posibilidad de integración normal tras el cambio. No confundir disponer de CI con exigirlo. |
| #177, ENV-01/PERF-01 | Entorno de ensayo y reversión independiente; medir Core Web Vitals de campo si hay datos suficientes; laboratorio y campo se reportan por separado. |
| #177, SEC-01/EDITORIAL | Revisión defensiva de origen, URL, RSS/OPML/CSV, datos locales, caché y dependencias; procedencia y derechos de titulares, imágenes y extractos; no certificar cumplimiento sin evidencia. |
| #177, continuidad | Prueba aislada de respaldo/reversión y matriz de resultados 0–31 con evidencia, responsable y riesgo. Artefacto de Actions no equivale a archivo durable. |

Funciones opcionales de V2, cambios de nombre y políticas de retención o cobertura nuevas no se registran como defectos resueltos. Se conservan como decisiones separadas.
