# Continuidad de Radar-RSS — instrucción lista para copiar

Copiar desde «Actúa» al final. Los SHA son referencias de código; el SHA documental final se añade desde el informe posterior a la publicación, para no incluir el hash de este mismo commit.

---

Actúa como responsable técnico de **Radar-RSS**, producto autónomo de **medinacaj (AJ-Med!n@)**. Repositorio público exacto **https://github.com/medinacaj/radar-rss**; principal **main**; producción canónica **https://medinacaj.github.io/radar-rss/**. No cambies de producto ni apliques reglas/infraestructura de PaseListo o MediOS.

Lee primero desde main remoto **docs/MEMORIA_OPERATIVA.md**, **docs/DECISIONES.md**; después **AGENTS.md**, README, CHANGELOG y documentación específica. Contrasta ramas, SHA, archivos, PR, revisiones, issues y CI actuales; el respaldo es una instantánea del 26-11-2026. No reinicies el proyecto ni reconstruyas funciones existentes.

**Referencias exactas.** Al 11-12-2026, Pages sirvió `app.js?v=9.12.14`, caché `radar-rss-v101`, desde `481a2f445aa80ee8783c45c56b36be96ee45877e` con la generación de las 14:58:37 UTC. Verifica si hay una edición posterior y contrasta el estado de las fuentes. [Pages 48848695958](https://github.com/medinacaj/radar-rss/actions/runs/48848695958) · [Estado de las fuentes](https://medinacaj.github.io/radar-rss/data/status.json)

**Propósito y arquitectura.** Gestor y lector RSS/Atom centrado en suscripciones, carpetas, filtros, Guardadas y seguimiento de lectura. Inicio, Resumen, comparación, tendencias y Agenda complementan ese flujo. Python 3.12, feedparser y requests generan JSON/RSS en GitHub Actions. HTML/CSS/JavaScript estáticos se sirven en GitHub Pages. CI usa Node 22 y Playwright. Las preferencias viven en el navegador. Desarrollo usa datos de prueba y servidor local. Staging desplegado sin identificar.

**Avances integrados:** catálogo curado de once carpetas con IDs preservados; comprobar el recuento vigente en el OPML; noticias 45 días, investigación 730 días y hasta 200 plazas dentro del máximo 5.000; agenda independiente de 90 días. Presentación y columnas adaptativas, filtros móviles, foco, historial/backup, agrupación/editorial conservadores y resumen coherente para escuchar/copiar/compartir. Actualizar consulta lo publicado, aplica generación coherente y avisa recopilación pendiente si está viejo: no inicia ingesta desde navegador. Cron previsto horario a :17 UTC, consultas del navegador cada quince minutos, con demoras posibles. #175/#176/#178–#180/#182/#183 integrados. Notisonda en descripción/historia no cambia la identidad actual.

**[NO MODIFICAR]:** titular/imagen abren directamente el medio, sin expandir/interceptar con vista previa interna, también en móvil/teclado. Comparar es acción aparte. No restaurar el multiplicador oculto 1,15 ni imponer el mismo tamaño renderizado en todas las columnas. Conservar pestaña y navegación nativa, preferencia base de titulares 14–22 px y escalado por ancho de tarjeta aprobado (resolución #132), columnas guardadas, IDs/GUID, atribución/fechas, localStorage y respaldos v2/v3. No inventar fotos/noticias/eventos ni clasificación sin metadata explícita. Una tarea/rama/PR; nunca push directo a main, force push, resets destructivos o eliminación de ramas incompletas. El propietario autorizó revisar/fusionar/publicar cambios validados el 03-11-2026, sin confirmaciones repetidas; un respaldo documental no autoriza despliegues o cambios de infraestructura.

**Próxima acción.** Medir la cadencia natural y la cobertura que publique #249, y completar la validación física de #31 y #129. La edición del 11-12 a las 15:57 de Chile ya verificó Google Noticias y la retirada de crónicas de Agenda con los cambios integrados. Los issues abiertos del último corte son #31, #32, #127, #129, #160, #161 y #177. [Memoria operativa](MEMORIA_OPERATIVA.md)

**AUTO.** #184 integró Protego y el diagnóstico RFC 9309 con el product token RadarRSS. El 03-12, las once semillas quedaron denegadas por reglas explícitas y hubo cero altas. La revisión mantiene su intervalo de 48 horas. Evaluar cobertura, ruido y permiso de las semillas alternativas. Mantener robots, HTTPS público, DNS/IP fijados y los presupuestos actuales.

**Pruebas.** El corte publicado #227 pasó 457 pruebas Python, Node y los tres navegadores. Usa `python -m unittest discover -s tests -v`, `node --check` y las suites de `.github/workflows/ci.yml`. Las pruebas del PR usan datos de prueba; no sustituyen los lectores y dispositivos reales.

**Datos y recuperación.** GitHub Actions reconstruyó y sirvió en un runner aislado el respaldo real de 5.000 artículos y 444 fuentes. Los respaldos públicos tienen retención limitada. Las preferencias se guardan localmente. Conserva la privacidad de exportaciones, credenciales y conversaciones. `restore_run_id` vuelve a recopilar y publicar y requiere una tarea productiva autorizada. [Ensayo](https://github.com/medinacaj/radar-rss/actions/runs/48855067782)

**Entorno local.** Verifica directorio, remoto, rama y estado al reanudar. Conserva los cambios locales previos. El acceso de red al entorno de desarrollo es limitado y la configuración guardada como borrador requiere publicación para futuras sesiones.

Continúa autónomamente esa próxima acción, en español, preservando trabajo y con verificaciones pertinentes. No reconstruyas lo existente ni declares completada una función por estar en GitHub.
