# Editorial (versión 5)
PWA para crear, ilustrar y preparar libros para colorear para Amazon KDP.

## Archivos
index.html, estilo.css, app.js (configuración y sesión), libros.js (editor, nube y PDF), panel.js (pantallas),
extras.js (bienvenida, código de conexión, contraseña, copia de seguridad), funcion-ia.ts (Edge Function editorial-ia),
esquema.sql (base de datos), sw.js, manifest.webmanifest e iconos.

## Actualizar desde la versión 4 (iPhone)
1. Descomprime el ZIP en Archivos.
2. https://github.com/leixerpt-ux/editorial/upload/main -> sube TODOS los archivos -> Commit changes.
3. Espera 10 minutos, cierra la app y ábrela. No borres el icono.
La base de datos y la función de IA no cambiaron respecto a la versión 4.

## Instalar desde cero
1. Repositorio público en GitHub, subir archivos, Settings -> Pages -> main / root.
2. Abrir en Safari, Compartir -> Añadir a pantalla de inicio, y seguir el asistente (Configuración de servicios).
3. Supabase: ejecutar esquema.sql; crear la función editorial-ia con funcion-ia.ts (Verify JWT apagado);
   secretos OPENAI_API_KEY y OWNER_EMAIL.

## Recuperar contraseña (una sola vez)
Supabase -> Authentication -> URL Configuration -> Redirect URLs: añadir https://TU-USUARIO.github.io/editorial/**
El correo gratuito de Supabase tiene límites y puede entregar solo a correos del equipo del proyecto.

## Copia y recuperación
Perfil -> Crear copia -> Guardar archivo (en Archivos o iCloud). Restaurar: Perfil -> elegir ese archivo.
Nunca sustituye un libro más nuevo. Los PDF no se incluyen: se vuelven a crear. No incluye claves.
Volver a la versión anterior: subir de nuevo los archivos de la versión 4. Los datos no cambian.

## Base de datos
No hay migraciones nuevas. esquema.sql se puede ejecutar varias veces sin borrar datos.

## Probado (navegador simulado, Supabase y OpenAI falsos)
Crear, editar, dibujar, aprobar, ordenar, PDF 6x9 y 8.5x11, descargar, buscar, duplicar, borrar (incluidos dibujos
antiguos), recuperar, copia y restauración, personajes, autor invalida PDF, renovación de sesión, petición de
contraseña y cambio, código de conexión, sin internet, sin errores de consola.
Base de datos (versión 3, sin cambios): permisos entre usuarios y créditos en PostgreSQL local.

## NO probado
OpenAI real, Supabase real, correo de recuperación, iPhone real, memoria del iPhone, visor de KDP.
Modelos gpt-6-luna y gpt-image-2.6-flare: confirmados en la documentación de OpenAI, no llamados.

## Pendiente
- Un solo usuario (OWNER_EMAIL): sin registro de clientes ni pagos.
- El personaje puede variar entre páginas (sin imagen de referencia).
- Un libro borrado en un teléfono sigue en otro que ya lo tenía.
- Si la IA tarda más de 150 s, puede cobrarse sin guardar el resultado.
- Traducir un idioma nuevo, texto en el lomo, interior a color, programación nocturna.

Créditos: 100 iniciales; historia 2, dibujo 5. Recargar (SQL): update public.credit_balances set saldo = 100;
OpenAI cobra aparte por uso.
