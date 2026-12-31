# Editorial (versión 6)
PWA para crear, ilustrar y preparar libros para colorear para Amazon KDP.

## Archivos
index.html, estilo.css, app.js, libros.js, estudio.js (libro abierto), marca.js (portadas y bienvenida), panel.js,
extras.js (acceso y copia), i18n.js (inglés), funcion-ia.ts, esquema.sql, sw.js, manifest.webmanifest e iconos.

## Actualizar (iPhone)
1. Descomprime el ZIP. 2. Sube TODOS los archivos en .../upload/main y Commit changes.
3. Espera 10 minutos, cierra y abre la app. No borres el icono.
4. Para personajes con referencia y edición de dibujos: Perfil -> Configuración de servicios -> Actualizar Supabase ->
   Copiar función -> Abrir mi función -> pegar y desplegar. El SQL no cambió.
La subida de GoZE Supply del 30-dic reemplazó index.html, app.js, sw.js, manifest y README: este ZIP los restaura.
styles.css de GoZE puede borrarse; no se usa.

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

## Probado (navegador simulado; Supabase y OpenAI falsos)
Todo lo de la versión 5, más: libro abierto y edición desde él, 9 etapas, referencia de personajes aprobada y enviada,
editar con instrucciones, volver al anterior, rechazar, aviso si la función es vieja (sin cobro), inglés en todas las
pantallas recorridas, bienvenida normal y reducida, pantalla de 375 px sin desbordes, sin internet.
La función de IA se probó aislada (referencia -> images/edits, cobro). Base de datos sin cambios desde la versión 3.

## NO probado
OpenAI real (incluido images/edits y el parecido de los personajes), Supabase real, iPhone real, Android, visor de KDP.

## Pendiente
- Un solo usuario: sin registro de clientes ni pagos.
- Traducción: algún mensaje raro de un servicio externo puede salir en su idioma.
- Libros 3D simulados con CSS, no modelos 3D.
- Sin ilustraciones decorativas dibujadas a medida (estanterías, estrellas y portadas son CSS/SVG sencillos).
- Un libro borrado en un teléfono sigue en otro que ya lo tenía.
- Si la IA tarda más de 150 s puede cobrarse sin guardar el resultado.
- Lomo sin texto, interior a color, programación nocturna.

Créditos: 100 iniciales; historia 2, dibujo 5. Recargar (SQL): update public.credit_balances set saldo = 100;
OpenAI cobra aparte por uso.
