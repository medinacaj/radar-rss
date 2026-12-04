# Cambios de Radar-RSS

Registro consolidado, sin reconstruir releases no demostradas. Al 26-11-2026 GitHub no mostraba releases globales. Interfaz `app.js?v=9.12.5`, caché `radar-rss-v82`.

## 04-12-2026 — anuncios de Agenda y ajustes de lectura

- La agenda conserva anuncios sin fecha, aplazadas y canceladas en una lista separada, filtrable por estado. Se muestran primero los anuncios más recientes, por fecha del anuncio o primera observación; nunca se usa esa fecha como fecha del evento.
- La sección plegada no monta tarjetas. Al abrir muestra hasta 12 y permite seguir por grupos, devolviendo el foco al primer anuncio añadido. IDs, filtros, guardadas e histórico intactos; anuncios y cancelaciones siguen fuera del calendario y del archivo .ics.
- El atajo `/` abre la búsqueda en móvil y las tarjetas adaptan el tamaño de sus titulares a su ancho. Las listas conservan el valor elegido.
- El panel de fuentes y el monitor distinguen los errores de las consultas aplazadas. AUTO registra cuántas semillas quedan bloqueadas por robots y cuántas se consultan.
- Radar agrupa ediciones con una variante acreditada en común y conserva los enlaces de cada medio. La publicación conjunta usa `app.js?v=9.12.10` y caché `radar-rss-v88`.

## 04-12-2026 — pausa por proveedor tras HTTP 429

- Tras el [corte con 21 respuestas 429 de Google News y 29 fuentes afectadas en total](https://github.com/medinacaj/radar-rss/issues/161#issuecomment-7400290208), los RSS curados se consultan con un turno a la vez por host. Al primer 429 se detienen los siguientes intentos de ese host en la ejecución, respetando `Retry-After` (segundos/fecha HTTP, mínimo un minuto); si falta o es inválido, una hora. El estado cacheado conserva la pausa entre ciclos. Otros orígenes avanzan, priorizando los directos sobre Google News cuando compiten por turnos; sin cambiar el catálogo, los IDs o la retención.
- El diagnóstico diferencia un 429 recibido de una consulta que no se hizo, y ambos siguen visibles y contando en la alerta de cinco. Una pausa correlacionada acreditada no equivale a cientos de fallos independientes: el guardarraíl de publicación sigue comprobando el 40 % y requiere al menos tres hosts directos con datos recién obtenidos para publicar una muestra donde la incidencia correlacionada supera ese 40 %. Si no hay suficiente cobertura, se conserva el despliegue previo.
- La alerta separa salud de publicación y cobertura de fuentes. No hay nuevas semillas, sustituciones ni cambios a robots, al cron, ni a la política segura de ingesta AUTO.

## 04-12-2026 — triaje de fuentes y monitor RSS

- [#161](https://github.com/medinacaj/radar-rss/issues/161) / [#160](https://github.com/medinacaj/radar-rss/issues/160): el colector ya no reintenta 429 ni consulta una URL alternativa tras 401/402/403/429. Cualquier respaldo configurado que se use conserva ID, atribución y error del primario. Un XML o HTML no reconocido como RSS/Atom permanece en error, distinto de un feed RSS/Atom válido sin entradas.
- El estado ofrece diagnósticos opcionales por intento: acceso, pago, tasa, ausencia, red, espera, servidor o formato. El monitor conserva el límite original de cinco errores y el texto de cada fuente; también avisa si noticias y estado público no son de la misma generación.
- [Corte público 04-12 02:50 UTC](https://medinacaj.github.io/radar-rss/data/status.json): nueve errores. Siguen pendientes TyN, AMEXCAP y Emprendedores de #160; ITSitio no está en esa alerta. No se añadió, reemplazó ni retiró ninguna suscripción. Un endpoint público no acredita derecho de reutilización; los alternativos siguen pendientes de evidencia editorial y operativa.

## 26-11-2026 — código integrado

Base de código: `76c0d8a797cb0a51886a8e6646e717e8ddf9cff9`, no SHA del commit que contiene este archivo.

- [#176](https://github.com/medinacaj/radar-rss/pull/176): AUTO cada 48h, catálogo derivado persistente, procedencia, ingesta HTTPS/DNS fijado, robots y plazos. Corrige espera sin consulta previa (regresión reloj 0/119/120), artefacto Pages por intento y respaldo compatible con reintentos. **Primera revisión real: unavailable, 0/11 búsquedas y cero altas; no descubrimiento funcional demostrado.**
- [#182](https://github.com/medinacaj/radar-rss/pull/182): identidad pública corregida y ocho originales históricos conservados fuera de web. Squash `06caa3ae54debc1393fd9d582fc3068d1fd4e165`.
- [#183](https://github.com/medinacaj/radar-rss/pull/183): documentación de continuidad. Squash `c14db875a6d05244aabb66fac0becc33691dc018`.
- Respaldo documental: memoria operativa, decisiones, transferencia y referencias actualizadas. Sin cambios de ejecución, datos o infraestructura.

## Avances anteriores integrados de esta conversación

- [#175](https://github.com/medinacaj/radar-rss/pull/175): Actualizar informa generación real, novedades y recopilación pendiente tras cuatro horas; conserva preferencias. Squash `a475446fe9b318f00d63f56ba45caf54ef599bcf`.
- [#147](https://github.com/medinacaj/radar-rss/pull/147): investigación 730 días y hasta 200 plazas dentro de 5.000.
- [#148](https://github.com/medinacaj/radar-rss/pull/148): 34 altas; catálogo 443 fuentes/once carpetas, IDs conservados.
- [#178](https://github.com/medinacaj/radar-rss/pull/178) y [#180](https://github.com/medinacaj/radar-rss/pull/180): filtros de URL pública OPML/colector/auditoría, conservados.
- UX/editorial: [experiencia de lectura](docs/reading-experience-2026-11-10.md) y [comodidad visual/enlaces](docs/visual-comfort-2026-11-10.md). Sus cifras de pruebas son históricas; la memoria registra evidencia actual.

## 28–29-11-2026 — seguimiento de continuidad

- [#184](https://github.com/medinacaj/radar-rss/pull/184) se integró en `7a61a00`. El descubrimiento interpreta `robots.txt` según RFC 9309; la selección de fuentes sigue sujeta a las restricciones de cada proveedor.
- [#165](https://github.com/medinacaj/radar-rss/pull/165) se cerró conservando la rama histórica.
- `design/pulso-editorial`: diseño separado sin PR, preservado y no adoptado.

SHA final documental y resultado de su publicación se entregan fuera del archivo para evitar autorreferencia.
