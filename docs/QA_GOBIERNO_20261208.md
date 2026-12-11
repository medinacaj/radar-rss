# Verificación técnica y controles pendientes de Radar RSS

## Ensayo reproducible de recuperación

El workflow `Ensayar recuperación de Radar RSS` reconstruye una copia aislada a partir del artefacto `radar-public-data-<id de ejecución>`. Conserva los JSON originales, recompone el archivo, las tendencias y los RSS de salida con la fecha del respaldo y comprueba que el sitio se sirve en el runner. El resultado queda como artefacto de Actions durante siete días. La ejecución requiere un respaldo con manifiesto y Agenda. Los respaldos históricos siguen admitidos por su validador y mantienen su ruta de recuperación anterior.

Este ensayo usa permisos de lectura y se ejecuta sin publicar en Pages ni consultar a los editores. [Workflow](../.github/workflows/restore-rehearsal.yml)

Corte 08-12-2026. Base f7d44ebf521f52189fe03c4778d077b0e054d1b4; las actualizaciones documentales no cambiaron el código publicado. Índice: [seguimiento de inventario](SEGUIMIENTO_INVENTARIO_20261208.md).

| Área | Evidencia obtenida | Lo que falta para cerrar |
| --- | --- | --- |
| Gobierno de main (#177 GOV-01) | GitHub muestra protected: false y no lista reglas. El conector recibió 403 Resource not accessible by integration al leer la protección. La interfaz de administración devolvió 404 con la sesión sin autenticar. | Un administrador debe aplicar los controles acotados descritos abajo y probar un PR de ensayo. No se cambió el acceso ni se certifica protección. |
| Automatización y despliegue (#177 OPS-01) | #230: [calidad](https://github.com/medinacaj/radar-rss/actions/runs/48159330448), [tres navegadores](https://github.com/medinacaj/radar-rss/actions/runs/48159330429) y [Pages](https://github.com/medinacaj/radar-rss/actions/runs/48160304640) exitosos. En generación 21:01:11 UTC, 444 feeds, ambas suscripciones MuyComputerPRO OK con 10 entradas por registro y artículos con ambos IDs. | La frecuencia real y los fallos externos siguen en #160/#161; ejecutar un despliegue no arregla el cron. |
| Teclado, geometría y lectura (#31/#129/#131) | Pruebas de Agenda, búsqueda y lectura, auditoría y editorial en Chromium. Pruebas de titulares compactos a 390/1440 y escala en columnas densas; cierre de tamaño en #131. En Pages, la prueba de escritorio confirmó foco y cierre de Vista con Escape. | Matriz física F01–F07: iPhone/Safari/VoiceOver, Android/Chrome/TalkBack, tableta con giro y escritorio con lector. Falta revisión completa de temas, foco, tamaños y contraste. |
| Rendimiento (#177 PERF-01) | Una visita exploratoria por ancho con Chromium remoto, caché vacía, trabajador bloqueado e imágenes externas excluidas. 390 px: DOMContentLoaded ~13,7 s, 402 KiB propios observados; 1440 px: ~10,7 s y 493 KiB. Sin desplazamiento lateral. Primera observación de tarjetas a ~14,1 y ~11,0 s. | No son datos de usuarios. Repetir en redes y dispositivos representativos, separar coste del transporte y scripts, obtener LCP/INP/CLS de campo si hay datos suficientes. No añadir telemetría sin autorización. [Diferencia entre laboratorio y campo](https://web.dev/articles/lab-and-field-data-differences). |
| Recuperación y prepublicación (#177 ENV-01) | Se reconstruyó en entorno local una generación pública coherente de 5.000 noticias, 444 estados y 3 actividades. Pasó el validador de restauración; 68 archivos del paquete web local coinciden con el commit. | Es ensayo local, no staging alojado, despliegue de restauración ni recuperación tras una caída. Acordar si hace falta un entorno separado y quién controla respaldo durable y acceso. |
| Revisión defensiva (#177 SEC-01) | 459 pruebas Python y suites Node; cubren identidad del OPML, límites de URL, integridad de la generación, caché, rechazo de respaldos incoherentes y distinción de pausas/fallos. | Completar la matriz 0–31: revisión independiente de exposición de datos, dependencias, respaldo y criterios editoriales. No acredita permisos sobre textos, imágenes o marcas. |

## Configuración de protección propuesta, sin aplicar

1. En **Settings → Rules → Rulesets**, delimitar exactamente main. Impedir force push y borrado, y exigir PR antes de fusionar. Mantener D-02: no añadir aprobación humana automática ni conceder bypass general sin decisión del propietario.
2. Exigir el check estable **tests** del workflow **Calidad de pull requests**. Ese workflow no filtra por rutas en pull_request. Confirmar que el contexto elegido corresponde a ese workflow y a la aplicación que lo publica.
3. La matriz de navegadores se exige por procedimiento para cambios de código pertinente. **No registrar los tres jobs con filtro de rutas como checks universales** hasta que exista una puerta siempre publicada: un PR solo de documentación puede quedar pendiente. Si se exige automáticamente, preparar primero un check agregado que exista también en los PR de documentación y compruebe los navegadores cuando corresponda. [GitHub: checks obligatorios y filtros de rutas](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks).
4. Comprobar con un PR inocuo que los checks correctos aparecen, bloquean al fallar y no dejan varada la documentación. Confirmar el estado efectivo en la UI o API de administración. Registrar quién puede editar la regla y cómo revertirla.

## Siguiente prueba física útil

Abrir [el protocolo](validacion-fisica-v1.3.md) y empezar por F01/F02 en iPhone y Android reales: abrir/cerrar el menú, aplicar y retirar un filtro, comprobar el rótulo y retorno del foco. Registrar modelo, SO/navegador, caso, resultado y evidencia anonimizada. Los otros casos continúan en #31; un navegador remoto no sustituye a VoiceOver ni TalkBack.
