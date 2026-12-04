# Validación física y accesibilidad de RadarRSS

Este protocolo convierte el [pendiente #31](https://github.com/medinacaj/radar-rss/issues/31) en una revisión reproducible. **Estado inicial: sin ejecución física registrada.** La [matriz automatizada de navegadores](https://github.com/medinacaj/radar-rss/actions/runs/47264074025) complementa la revisión: no representa iOS/Safari, Android/TalkBack ni equipos, lectores de pantalla o gestos reales.

## Preparación

1. Abrir [RadarRSS](https://medinacaj.github.io/radar-rss/) con un perfil de prueba sin cuentas ni preferencias personales. Anotar fecha ISO, zona horaria, URL, versión visible si existe y generación de [datos](https://medinacaj.github.io/radar-rss/data/meta.json). No registrar cookies, IDs de cuenta ni historial personal.
2. Cubrir iPhone + Safari + VoiceOver y Android + Chrome + TalkBack en equipos reales; tableta táctil con giro y escritorio con teclado y lector habilitado (por ejemplo, NVDA/Firefox). Anotar SO, navegador y versión del lector de pantalla cuando se pueda consultar; no suponer equivalencia entre plataformas.
3. Elegir un artículo de prueba y anotar el título al inicio. Completar los casos en orden; repetir los fallos con el contexto exacto antes de abrir una incidencia. No resetear las preferencias en un perfil personal.

## Guion y criterio de aceptación

| Caso | Acción | Resultado esperado |
| --- | --- | --- |
| F01 · Menú y Mi lectura | Abrir con toque o teclado; contraer «Mi lectura», recargar, volver a abrir el menú y expandir. | Estado conservado tras la recarga; nombre/estado del control comprensibles y orden de foco lógico. Al cerrar, el foco regresa al disparador cuando se usó teclado o lector. |
| F02 · Búsqueda y filtros | Buscar el título elegido, aplicar un filtro, probar una consulta sin resultados y restablecer. | El resultado y el estado vacío se entienden sin depender del color; no hay franja duplicada, recorte, solapamiento ni foco perdido. |
| F03 · Guardadas y Sin leer | Guardar el artículo desde el listado y volver al mismo control al cerrar su lector; activar «Guardadas» y después «Sin leer». | El cambio de guardado es perceptible; se conserva al recargar; cada modo aplica lo indicado y mantiene una navegación coherente. |
| F04 · Guía y lectura | Abrir guía, ficha, comparación, resumen y síntesis de voz cuando estén disponibles; probar salida y pausa/detención. | Controles identificables sin imágenes; no se reproduce audio inesperado; se puede salir sin quedar atrapado. Si una capacidad no está disponible, anotar cuál y por qué. |
| F05 · Táctil y tamaño | Recorrer menú, tarjetas y filtros con gestos de VoiceOver o TalkBack; comprobar controles principales y repetidos. | Recorre sin activar vecinos; la meta de la incidencia para controles principales es **44 × 44 CSS px** de área interactiva, no solo del icono. Anotar método de medición o dejar tamaño sin verificar. |
| F06 · Giro, zoom y teclado | Girar tableta; en escritorio usar Tab, Shift+Tab, Enter y Escape según el control, con zoom 200 %. Probar columnas y reordenación de tarjetas. | Foco visible, contenido sin scroll lateral de toda la página, sin recortes de controles y con suficientes columnas solo cuando el ancho lo permite. Guardar ajustes y recargar. |
| F07 · Conexión y datos | Visitar antes de desconectar; recargar con la red desactivada, reactivarla y volver a actualizar. Repetir con ahorro de datos si el dispositivo dispone de él. | Distinguir contenido guardado de contenido actual; no presentar datos antiguos como nuevos. Preferencias y guardados se conservan. Si no hubo actualización del trabajador de servicio, ese paso queda pendiente. |

## Registro copiable por dispositivo

```text
Fecha / zona:
URL y generación de datos:
Dispositivo / SO / orientación:
Navegador / versión / lector:
Zoom / estado de red:
F01: Pendiente | F02: Pendiente | F03: Pendiente | F04: Pendiente
F05: Pendiente | F06: Pendiente | F07: Pendiente
Pasos exactos y resultado observado:
Evidencia anonimizada:
Incidencia vinculada:
```

Usar **Pasa**, **Falla**, **No aplica** (con motivo) o **Bloqueado** (con siguiente paso); dejar **Pendiente** cuando no se ejecutó. En una evidencia, conservar el foco, rótulos y resultado, pero recortar notificaciones y borrar datos personales de capturas/audio. Un caso fallido debe enlazar pasos de reproducción, resultado esperado, resultado observado y dispositivo. Registrar la repetición después de corregirlo. No cerrar #31 hasta completar y revisar la matriz física; CI verde no cambia esos estados.
