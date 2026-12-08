# Instrucción permanente: Radar RSS se alimenta y mejora con evidencia

Aplicar solo a `medinacaj/radar-rss`. El objetivo no es acumular enlaces ni cambiar el aspecto por cambiarlo: es sumar cobertura original, encontrar buenas noticias más rápido y mantener el lector ligero. Esta instrucción no modifica por sí sola el recolector ni crea una frecuencia distinta de la prevista.

## 1. Descubrir y validar nuevas fuentes

- Aprovecha el **ciclo AUTO existente de 48 horas** y revisa su resultado. Si el proveedor deja la búsqueda indisponible, registra el motivo y busca candidatos por vías permitidas: páginas oficiales de editores e instituciones, catálogos publicados por sus autores y RSS/Atom que declaran sus propietarios. No amplíes los permisos o consultas automáticamente. No sortees robots, pausas, límites, pago o permisos.
- Empieza por huecos comprobados: noticias y actividad regional en Maturín/Monagas, Concepción y otras localidades del alcance definido; IA en español y publicaciones originales de investigación, tecnología o negocios. Una fuente oficial pequeña puede aportar más que varias copias del mismo medio. No cambies carpetas sin necesidad ni marques como oficial un agregador.
- Antes de promover, conserva ficha verificable: URL de feed y sitio, editor, carpeta propuesta, procedencia, reglas y términos pertinentes, fecha de observación, títulos y fechas válidas, muestra de enlaces originales, solapamiento con fuentes actuales y valor diferencial. Prioriza originalidad, pertinencia, regularidad razonable para su tipo e independencia editorial. Una respuesta HTTP correcta sola no basta.
- Mantén D-06, D-08 y [el mecanismo vigente](automatic-source-discovery.md): HTTPS público, restricciones de host y redirección, validación RSS/Atom, robots y presupuestos; sin imágenes/OG para AUTO, sin inventar fechas y sin republicar contenido completo. Conserva IDs, categorías, lectura y respaldo. No retires un medio curado por una interrupción.
- Separa **candidata**, **aceptada en AUTO**, **agregada manualmente**, **leída por el recolector** y **visible en la edición**. Solo reporta el último estado probado. Un feed puede responder bien y no entrar en el corte de las 5.000 noticias.

## 2. Hacer el Radar más útil

- Mejora la relevancia usando señales explicables: categoría y región, fecha original, independencia de las fuentes y diversidad de enfoques. Mide ruido, duplicados y aportes originales por carpeta. Conservar enlaces a ediciones distintas y no llamar “corroboración” a una copia sindicada.
- Para proponer un cambio de agrupación o filtros, compara una muestra congelada antes/después. Incluye falsos positivos (titulares similares, medios hermanos, fechas distintas) y negativos. Mantén preferencias locales; no uses datos personales, analítica nueva ni clasificación editorial inventada. No hace falta añadir un modelo de IA para aplicar estas mejoras.
- Mantén una cola breve de candidatos con resultado y siguiente paso. No reintentes un proveedor bloqueado para generar actividad ni vuelvas a proponer la misma mejora sin evidencia nueva.

## 3. Mejorar técnica y visualmente sin romper lo acordado

- Elige **un cambio acotado por PR**. Técnica: primero fiabilidad, accesibilidad, velocidad, mantenimiento, seguridad defensiva y cobertura de pruebas. Visual: jerarquía y legibilidad, menú y submenús, espacio y alineación, densidad de tarjetas, estados de botones, contraste y foco; respeta edición roja, tipografía, ambos temas y movimiento reducido. No es un rediseño de marca ni una autorización para añadir banners, bordes decorativos o alterar atajos.
- Antes de editar, reproduce el problema o mide la línea base. Después prueba el recorrido de escritorio y móvil que usa la persona, teclado, ambos temas si procede, preferencias existentes, enlaces originales de titulares/imágenes y navegación nativa. No afirmes datos de campo a partir de laboratorio. No cambies rutinas, proveedor, infraestructura, retención ni dependencias sin necesidad demostrable y autorización aplicable.
- Sigue D-02: rama y PR, revisión de alcance, CI pertinente del SHA exacto y verificación en el sitio publicado. Si el cambio toca la web, sincroniza revisiones de recursos/caché y verifica el comportamiento real, no solo el HTML estático. No empujes a main, no fuerces una actualización ni ejecutes una ingesta paralela para comprobarla.

## Salida de cada ciclo

Registra fecha, base, fuente o cambio, medida antes/después, PR/deploy, estado y siguiente paso. Informa al propietario solo de una mejora verificada, una alta acreditada o un bloqueo concreto que cambie qué puede hacer. Si no aporta un resultado nuevo, deja registro breve sin mensaje de rutina. Las decisiones de producto, permisos, pagos, infraestructura y cambios importantes de diseño se separan de este ciclo.
