# Editorial
PWA para crear, ilustrar y preparar libros infantiles para Amazon KDP.

Archivos: index.html, estilo.css (diseño), app.js (configuración), libros.js (editor y PDF), panel.js (navegación, inicio, biblioteca,
producción, publicación, créditos, perfil), funcion-ia.ts (Edge Function editorial-ia),
esquema.sql (tablas, permisos, créditos; se puede ejecutar varias veces), sw.js, manifest e iconos.

Al actualizar: 1) subir archivos, 2) ejecutar esquema.sql en Supabase, 3) pegar funcion-ia.ts en la función y desplegar.

Créditos: 100 iniciales; historia 2, dibujo 5. Recargar (editor SQL): update public.credit_balances set saldo = 100;
Costes externos: OpenAI por uso; Supabase según su plan.
Pendiente: pagos, tablas separadas por página, traducir un idioma nuevo a un libro existente, imagen de referencia para
mantener el personaje, interior a color, texto en el lomo, programación nocturna.
