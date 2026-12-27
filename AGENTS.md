# Reglas compartidas para agentes — Radar RSS

Este archivo recoge reglas compartidas para trabajar desde ChatGPT Chat y Claude Chat a través de GitHub. **Los chats no lo cargan automáticamente:** pedir expresamente leerlo o seleccionarlo mediante la integración GitHub. Para continuar el producto, leer primero `docs/MEMORIA_OPERATIVA.md` y `docs/DECISIONES.md`, después este archivo, README y las referencias específicas. Ampliar contexto bajo demanda.

## Principios
- GitHub Issues, commits y Pull Requests son la fuente de verdad. No asumir memoria de otras conversaciones.
- Una tarea = una rama = un PR. Nunca escribir directo en `main`.
- Autorización expresa del usuario (2026-11-03): los agentes pueden revisar, fusionar y publicar los PR de Radar RSS sin solicitar aprobación humana en cada ocasión. Verificar el diff, resolver conflictos y ejecutar las pruebas pertinentes antes de fusionar; informar de bloqueos reales. Esta autorización sustituye el requisito anterior de revisión humana previa.
- Antes de editar, delimitar criterios de aceptación y archivos afectados. Leer diffs antes que archivos enteros.
- Preferir cambios pequeños y reversibles; no reformatear archivos ajenos al alcance ni hacer refactors oportunistas.
- No añadir secretos, datos privados, dependencias o servicios externos sin justificación/aprobación.
- No ejecutar acciones destructivas, despliegues ni modificaciones de producción fuera de una tarea aprobada.
- No afirmar que algo se probó, se revisó o se publicó si no hay evidencia real.

## Proyecto
Python 3.12 para ingesta y pruebas; frontend JavaScript estático; GitHub Pages.
- **`v2/` es el producto publicado desde el 27-12-2026** (leer `v2/README.md`): `v2/radar/` recolecta, `v2/sources/` define fuentes y temas, `v2/web/` es la interfaz. No consulta Google Noticias. Reutiliza de `scripts/` la agenda, los temas en alza, las imágenes y la validación de fuentes. No retirar herramientas existentes sin petición expresa (D-13).
- `web/`, `scripts/`, `sources/feeds.opml`, `tests/` y `browser_tests/` son la v1, conservada como vuelta atrás y como origen del catálogo. No añadirle funciones.
- Preferencia expresa del usuario (2026-11-10): pulsar un titular o imagen de noticia abre directamente la URL original del medio. No expandir titulares ni interceptarlos con una vista previa interna; comparar medios es una acción explícita independiente. Conservar la preferencia de pestaña y la navegación nativa con teclado/modificadores/clic central.
- `.github/workflows/publicar.yml`: ingestión periódica y publicación; no modificar sin tarea explícita. `deploy.yml` republica la v1 y solo se lanza a mano.

## Pruebas locales pertinentes
```sh
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
(cd v2 && python -m unittest discover -s tests -v && for f in web/*.js; do node --check $f || exit 1; done)
node --check web/app.js
node --check web/library.js
node --check web/sidebar-layout.js
node --check web/news-effects.js
node --check web/features.js
node --check web/sw.js
node tests/test_sidebar_behavior.cjs
node tests/test_news_effects.cjs
```
Ejecutar solo las pruebas relevantes, o toda la batería antes de cerrar si el cambio es transversal. Nunca depender de respuestas reales de terceros durante tests.

## Transferencia implementador → revisor
Dejar en el PR (preferiblemente menos de 200 palabras): referencia al issue, archivos, resumen del diff, pruebas ejecutadas y resultados, riesgos y preguntas abiertas. Identificar SHA del commit. No pegar conversaciones completas.

## Revisión independiente
El agente revisor inspecciona primero el diff y los tests; luego abre dependencias concretas si hace falta. Reporta solo hallazgos accionables con severidad, `archivo:línea`, causa y corrección sugerida. No modificar código durante una auditoría; devolver observaciones al implementador. Si no hay hallazgos, decirlo sin prometer ausencia de errores.

## Información ampliada
- `docs/architecture.md`: mapa técnico.
- `docs/agent-workflow.md`: flujo entre ChatGPT y Claude en interfaces de chat, prompts y economía de tokens.
- `CHATGPT.md` y `CLAUDE.md`: cómo cargar el contexto en cada conversación.
- `docs/MEMORIA_OPERATIVA.md`: estado, pruebas, ramas, bloqueos y próxima acción.
- `docs/MEJORA_CONTINUA.md`: instrucción del proyecto para descubrir y validar nuevas fuentes, mejorar relevancia y publicar mejoras técnicas/visuales comprobadas.
- `docs/DECISIONES.md`: decisiones confirmadas y restricciones vigentes.
- `docs/CONTINUIDAD_NUEVA_SESION.md`: instrucción para otro chat del mismo producto.
- `docs/project-status.md` y `docs/decisions.md`: índices y registros históricos identificados.

## Criterios jurídico-tecnológicos transversales
Al diseñar, corregir, auditar o publicar, leer `docs/ASESOR_LEGAL_TECNOLOGICO.md`. Aplicar sus siete capas cuando sean relevantes (legal, técnica, seguridad, datos, evidencia, responsabilidad y negocio), documentar jurisdicción, licencias y datos, y separar hechos de hipótesis. No afirmar cumplimiento legal ni autorizaciones sin evidencia. Estas pautas complementan, sin sustituir, las pruebas técnicas y el criterio profesional habilitado.

## Identidad y respaldo

- [CONFIRMADO] Radar-RSS, propietario `medinacaj`, repositorio https://github.com/medinacaj/radar-rss, rama `main`, sitio https://medinacaj.github.io/radar-rss/. Notisonda y radar-rss-publico son referencias históricas, no otro destino de respaldo.
- Verificar remoto, rama, SHA y diff antes de publicar. No force push, resets destructivos ni eliminación de ramas con trabajo sin integrar. Conservar avances incompletos y sus pruebas fallidas explicadas.
- Un respaldo documental no autoriza despliegues, migraciones, semillas ni cambios de infraestructura. Separar código, CI, integración, staging y producción; no asumir salud permanente por CI verde.
- No publicar conversaciones, credenciales, secretos, datos de visitantes ni exportaciones privadas del navegador. Enumerar variables sin valores secretos.
- Si el entorno no inicia, registrar que cambios locales, archivos sin seguimiento y commits sin publicar no se pudieron inspeccionar; no declarar árbol limpio.
- [NO MODIFICAR] Enlaces originales, navegación nativa y elección de pestaña, IDs/GUID y compatibilidad de respaldos. Conservar la preferencia base del titular (14–22 px), el escalado por ancho de tarjeta aprobado posteriormente y las columnas guardadas. No reintroducir el multiplicador oculto 1,15 ni fijar el mismo tamaño renderizado para todas las columnas; adaptar al espacio sin sobrescribir preferencias.
