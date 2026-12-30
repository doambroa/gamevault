# GameVault — Informe de pruebas y errores corregidos

## Versión 2.8.0 (30-12-2026)

IGDB, miniaturas y precios 13/13 (nueva; con un IGDB simulado, porque aún no hay claves) · unitarias 53/53 · escritorio 46/46 · Android 16/16 · iPhone 9/9 · Telegram 24/24 · votación 17/17 · temas usados 6/6 · contraseñas 9/9 · borrar 6/6 · accesorios 8/8 · retos 27/28 y comunidad 31/43: los mismos fallos que da la 2.7.2 con los mismos datos de prueba.

Los precios se comprobaron además contra las tiendas reales (Mario Tennis Fever, Fortune's Weave, Breath of the Wild, Hollow Knight, Hades II…).

Errores encontrados y corregidos:
1. La ficha de Nintendo de Fortune's Weave trae 34,99 € y la de Breath of the Wild 89,98 € (ampliación y lote): ahora se pide el precio del juego base (69,99 € los dos).
2. Las sugerencias podían llegar desordenadas al escribir rápido y quedar las de un texto anterior: solo vale la última búsqueda.
3. Al abrir la lista de consolas se desplazaba toda la ventana; las consolas negras no se veían con el tema oscuro.
4. Las carátulas verticales de IGDB salían cortadas en las tarjetas: ahora se ven enteras.
5. La app ponía 499,99 € de salida a la Switch 2.

## Versión 2.7.2 (23-12-2026)

Listado de temas usados 6/6 (nueva, con datos reales y con inventados; el Ctrl+F, con el buscador real de Chromium) · retos 28/28 · votación 17/17 · Telegram 22/22 · unitarias 50/50.

## Versión 2.7.1 (22-12-2026)

Restablecer contraseña 9/9 (nueva, con la Créditos Finales de verdad al lado) · unitarias 50/50 · escritorio 46/46 · Android 16/16 · iPhone 9/9 · votación 17/17 · comunidad 31/43 (los mismos 12 fallos de datos que la 2.7.0).

Probado: pedirlo desde la entrada con un usuario que no existe (lo dice) y con uno bueno y un mensaje; aviso al administrador con el mensaje, sin repetirlo si lo vuelve a pedir enseguida; solo el administrador ve las peticiones y crea, anula o descarta; el enlace no se guarda en claro; la página del enlace (cuenta correcta, contraseña corta, que no coinciden, guardar y entrar ya); la vieja ya no vale y la nueva sí; se cierran la sesión web, la de la app y la de Créditos Finales de antes; las cuentas de los demás no cambian; el enlace no vale dos veces, ni caducado, ni anulado, ni inventado; Créditos Finales enseña «¿Has olvidado la contraseña?» y lleva directo al formulario de GameVault.

Errores encontrados y corregidos:
1. En el aviso al administrador se perdía el mensaje de la persona (PHP tomaba «» como parte del nombre de la variable).
2. Al crear el enlace, la petición seguía como pendiente, y «descartar» no hacía nada (se cambiaba una copia de la lista).
3. Tras poner la contraseña nueva, el «¡hecho!» salía antes de terminar de entrar.
4. El botón «Ir a GameVault» salía también al equivocarse al repetir la contraseña.

## Versión 2.7.0 (20-12-2026)

Unitarias 50/50 (nuevas: elegir la nota del juego correcto —nombre igual, romanos/arábigos, sin acentos ni «™», coletillas, título original, remakes por año, nunca otra entrega de la saga, ficha duplicada sin fecha—; alta con búsqueda sola; la que llega de RAWG no se vuelve a buscar; relleno de los antiguos una vez; nota a mano que no se pisa; cambiar el nombre vuelve a buscar; la nota viaja con la colección) · escritorio 46/46 (nueva: la nota se busca sola, verde, columna, ordenar de mayor a menor con los sin nota al final, filtro ≥ 90 y «Sin nota», detalle con la nota grande) · votación 17/17 · Telegram 22/22 · Android 16/16 · iPhone 9/9 · comunidad 31/43, los mismos 12 fallos que la versión anterior con los mismos datos (la copia de datos de prueba se rehízo con los de ahora, que han cambiado: préstamo de Mario Party borrado, perfil de Andrés Vieira quitado…).

Repaso de las colecciones del servidor: 927 juegos, 491 con nota de Metacritic (el resto no la tiene en RAWG o no se pudo identificar con seguridad).

Errores encontrados y corregidos (revisando a mano los 160 casos con nombre distinto):
1. «Baldur's Gate 3» se quedaba con la nota del primer «Baldur's Gate» (91): ahora otra entrega de la saga no vale (y sale su 97).
2. «Monaco» → «Monaco 2», «Bayonetta» → «8-Bit Bayonetta»: igual.
3. «Ocarina of Time» cogía una ficha duplicada de RAWG sin nota en vez de «Ocarina of Time (1998)» (99).
4. La sección nueva bajaba la gráfica de ventas del detalle y la prueba de la gráfica pasaba el ratón por donde ya no estaba (y dejaba la ficha abierta, haciendo fallar las demás).

## Switcherino Telegram 1.1.0 (20-12-2026)

Telegram 22/22 (nuevas: aviso por mismo vídeo en un evento anterior, por mismo título con otro vídeo, dentro del mismo evento; sin aviso para un tema nuevo ni al reenviar el suyo; el programa responde en el grupo al mensaje y no repite el aviso al editarlo) · unitarias 46/46. Probado también con los datos reales: 6 temas del invierno ya salieron en otoño o verano.

Error encontrado y corregido: al comparar títulos se ignoraba todo lo que iba entre paréntesis, y «Winter (Ancient)» y «Winter (Nocturne of Ice)» de Stardew Valley salían como el mismo tema. Ahora solo se ignoran coletillas como «(Official)», «(HQ)» u «[OST]».

## Versión 2.6.2 (15-12-2026)

Unitarias 46/46 · retos 28/28 · Telegram 20/20 · votación y recap 17/17.

Probado: campeón con sus días y votos, sus temas ordenados y el que suena marcado; sus miniaturas se mueven; suena solo su tema más votado; con dos temas empatados a 3 votos suenan trozos alternos de cada uno (también en la clasificación general); la clasificación general con las 9 canciones, la más votada primero y totales; al pasar del campeón a la general la música no se corta; en móvil (390 px) todo cabe.

Error encontrado y corregido: la página se recarga sola cada minuto y, con el recap abierto, podía volver a cargar la canción (cortándola o empezándola de nuevo). Ahora el recap congela sus datos al abrirse.

## Versión 2.6.1 (15-12-2026)

Unitarias 46/46 · escritorio 45/45 · retos 28/28 · Telegram 20/20 · votación y recap 16/16 (3 veces seguidas).

Probado (con un YouTube simulado que apunta lo que se le pide): en la portada no suena nada; al abrir un día, ruleta de suspense con el ganador cargándose sin sonar; al pararse, destello y suena el ganador con el volumen subiendo de 0 a 70; al pasar de día, la anterior se apaga suavemente; pulsar la ruleta revela ya; empate (suena el primero); pausa y seguir; M silencia y se recuerda; día sin votos: silencio; pase automático contando desde que se revela; cerrar quita el reproductor. Con el reproductor real de YouTube en Electron abierto desde archivo: sin el arreglo, «Error 153»; con él, arranca igual que en un navegador.

Errores encontrados y corregidos:
1. App de escritorio: YouTube daba «Error 153» (no dejaba reproducir) — también afectaba al vídeo del recap de la 2.6.0.
2. Al cambiar de día, la canción anterior se cortaba de golpe en vez de bajar el volumen.
3. El pase automático contaba el tiempo de un día desde el suspense, y podía saltarse la canción.
4. El reproductor pequeño tapaba «El resto del día»; ahora va en la barra de abajo.

## Versión 2.6.0 (14-12-2026)

Unitarias 46/46 · escritorio 45/45 · comunidad 43/43 · retos 28/28 · Telegram 20/20 · votación y recap 14/14 (nueva) · Android 16/16 · iPhone 9/9.

Probado (votación): votar el tema de otro, no el propio ni un día que no ha llegado ni un tema que no existe; votar a alguien sin cuenta; cambiar y quitar el voto; que nadie vea los votos de los demás hasta el cierre; que un voto se caiga si cambian el tema; la marca «Tu voto» al instante, guardada al recargar; cerrar (solo el administrador) y volver a abrir sin perder votos; el recap: portada, ganador con votos y votantes, empate, día sin votos, reproductor dentro, final con quién ha ganado más días, teclado, pase automático, y en móvil (cabe y se pasa deslizando).

Errores encontrados y corregidos:
1. Con el ratón encima del botón «Tu voto» el texto se volvía dorado sobre fondo dorado y no se leía.
2. Pruebas de la porra: usaban el cierre real de la gala (11-12-2026), que ya pasó, y no se podía votar; la prueba lo mueve a dentro de un mes.

## Versión 2.5.7 (10-12-2026)

Playlist: los días van en su orden (1, 2, 3…), los que ya pasaron se quedan en su sitio y la página baja hasta el día de hoy. Telegram 20/20 (nueva: orden de los días) · retos 28/28.

## Versión 2.5.6 (10-12-2026)

Telegram 20/20 (nuevas: «Día X» lleva a ese día, tres mensajes seguidos a tres días, la etiqueta «Telegram» no se sale de la tarjeta a 1440, 1100, 860 y 390 px) · retos 28/28 · unitarias 46/46.

Errores corregidos: el enlace y su vista previa contaban como dos vídeos y el segundo iba al día anterior; la etiqueta «Telegram» se salía de la tarjeta con nombres largos; se guardaba el comentario de la gente.

## Versión 2.5.4 (09-12-2026)

Unitarias 46/46 · escritorio 45/45 · comunidad 43/43 · borrar 6/6 · retos 28/28 · Telegram 17/17 (nueva) · Android 16/16 · iPhone 9/9 · accesorios 8/8.

Probado (Telegram): clave obligatoria; día por fecha, «día N», varios enlaces, el último gana, mensajes editados, uno viejo no pisa uno nuevo, sin duplicados; tráileres fuera; apodos unidos; reconocer a alguien sin @ por el tema que el administrador le puso a mano; el programa del PC con un Telegram simulado (solo desde las 00:00 del primer día, enlaces escondidos, sin bots, solo lo nuevo en cada vuelta, sin perder nada si la web no responde); pantalla del administrador, unir personas e importar el historial dos veces sin duplicar.

Errores encontrados y corregidos:
1. Si dos personas elegían el mismo tema el mismo día, la segunda podía tomarse por la primera. Ahora solo se reconoce a alguien por su tema cuando ese tema lo puso el administrador a mano.
2. El programa del PC trae pocos idiomas dentro y las fechas salían en formato americano: el «desde hoy a las 00:00» habría fallado. Ahora calcula la fecha de Madrid sin depender del idioma.
3. Pruebas: unas imágenes inventadas de la prueba de escritorio daban un 404 en la consola; se ignoran.

## Versión 2.5.2 (05-12-2026)

Unitarias 46/46 · escritorio 45/45 (1 nueva) · comunidad 43/43 · borrar 6/6 · retos 28/28 · Android 16/16 · iPhone 9/9 · accesorios 8/8.

Probado: quitar el reto (solo este mes / no quiero retos), que siga quitado al volver a la pila y «Volver a enseñarlos».

Errores encontrados y corregidos:
1. Tras aceptar un perfil de la tabla en la bienvenida, seguía saliendo «¿Eres David…? Sí, son míos» (la app no volvía a preguntar al servidor). Ahora la prueba comprueba que desaparece.

Pruebas: el servidor PHP de pruebas atendía las peticiones de una en una y una lenta (datos de juegos completados en segundo plano) dejaba a las demás en cola; ahora atiende varias a la vez, como Apache. Las esperas de subida al servidor llegan a 60 s (la app espera como mucho 45 s a que paren los cambios).

## Versión 2.4.4 (01-12-2026)

Unitarias 46/46 · escritorio 44/44 · comunidad 43/43 · borrar 6/6 · retos 28/28 · Android 16/16 · iPhone 9/9 · accesorios 8/8.

Probado: en «Nuevo juego deseado», con Dreamcast elegida, al escribir «Jet Set» se pide a RAWG solo de Dreamcast, sale la sugerencia y al elegirla se rellenan nombre, desarrolladora y el resto.

Prueba de borrar: esperaba 16 s a que se subiera; la app espera a que paren los cambios (al crear un juego sigue completando sus datos en segundo plano), como mucho 45 s. La prueba ahora espera ese máximo (no era un fallo de la app).

## Versión 2.4.3 (22-11-2026)

Unitarias 46/46 · escritorio 44/44 · comunidad 43/43 · **borrar 6/6 (prueba nueva, web con cuenta)** · retos 28/28 · Android 16/16 · iPhone 9/9 · accesorios 8/8.

Prueba nueva (borrar): añadir una consola y borrarla desde su ficha; juego nuevo marcado como Digital con el selector de formato; borrar desde la tabla sin desplazarse (el botón tiene que estar dentro de la pantalla); borrar desde la ficha del juego; borrar una consola con juegos desde su tarjeta; todo se sube al servidor y al recargar no vuelve.

Problemas encontrados: borrar funcionaba, pero los botones no se veían: en la tabla quedaban fuera de la pantalla por la derecha, en las tarjetas solo salían al pasar el ratón (en móvil, nunca) y en la ficha del juego no había. «Digital» solo se podía elegir dentro de «Estado».

## Versión 2.4.2 (21-11-2026)

Escritorio 44/44 · comunidad 43/43 · Android 16/16 · iPhone 9/9.

Corregido: en la ventana «Añadir consolas», al pasar el ratón por una tarjeta todas las filas se aplastaban (la rejilla encogía las filas para caber en la caja en vez de desplazarse). La prueba de esa ventana ahora mide el alto de las tarjetas antes y después de pasar el ratón: sin el arreglo falla (44 px) y con él pasa.

## Versión 2.4.1 (21-11-2026)

Unitarias 46/46 · escritorio 44/44 (1 nueva) · comunidad 43/43 · Android 16/16 · iPhone 9/9 · accesorios 8/8 · retos 28/28.

Probado: «Nueva plataforma» abre la rejilla; las que ya tienes salen marcadas y no se pueden volver a elegir; se añaden dos de golpe con su imagen; «Añádela a mano» abre el formulario; cabecera de la playlist con el vídeo.

Corregido: la etiqueta «Ya la tienes» de la rejilla quedaba medio tapada por la foto de la consola.

Datos: quitado del servidor el Mario Party Superstars repetido de David que figuraba como prestado a soiber (errata de la tabla); se guardó una copia antes.

## Versión 2.4 (21-11-2026)

Unitarias 46/46 · escritorio 43/43 (2 nuevas) · comunidad 43/43 (dos pasadas; 3 nuevas) · Android 16/16 · iPhone 9/9 · accesorios 8/8 · retos 28/28.

Probado: bienvenida con perfil de la tabla y Créditos Finales (aviso, consolas de la tabla marcadas y fijas, paso de Créditos Finales con «No lo tengo», sin repetir los de la tabla, todo subido a su cuenta), enlace de reclamar con cuenta nueva sin colección → bienvenida → 52 juegos; «Switch 2» en las sugerencias de nueva consola; búsqueda de RAWG filtrada por consola y vuelta a «todas»; vídeo destacado de la playlist.

Errores encontrados y corregidos:
1. Un préstamo apuntado el mismo día no mostraba el tiempo que lleva fuera si se miraba antes de las 12:00 (se calculaba con horas en vez de días).
2. «Buscar portada» en el editor de la porra no encontraba nada (leía mal la respuesta de RAWG). Las portadas que venían ya puestas no estaban afectadas.
3. En la bienvenida, el botón «Ahora no» tapaba el botón principal: ahora va abajo.

## Versión 2.3.2 (20-11-2026)

Unitarias 46/46 · escritorio 41/41 · comunidad 41/41 (dos pasadas; 5 pruebas nuevas) · Android 16/16 · iPhone 9/9 · accesorios 8/8 · retos 28/28.

Errores encontrados y corregidos:
1. **Otra cuenta en el mismo aparato**: si alguien sin colección entraba en un aparato donde estaba la colección de otra persona, esa colección se subía a su cuenta. Ahora empieza vacía (o con la suya) y la otra no se toca. Probado: entra otra cuenta → vacía; vuelve soiber → su colección; cambios sin subir de la otra → pregunta y no sube nada ajeno.
2. **Enlace de reclamar abierto por el administrador**: podía aceptarse y la colección de esa persona se habría sumado a la del administrador. Ahora el servidor lo rechaza y la página solo deja copiar el enlace. Para el resto, el texto dice para quién es el enlace y con qué cuenta has entrado, y pide confirmación.

## Versión 2.3.1 (20-11-2026)

Unitarias 46/46 · escritorio 41/41 · comunidad 37/37 · Android 16/16 · iPhone 9/9 · accesorios 8/8 · retos 28/28.

Probado: con el sistema en claro la app sale en oscuro; aviso del tema la primera vez (ordenador y móvil), no vuelve tras «Entendido», se quita al cambiar el tema; claro/oscuro/Auto se recuerdan y «Auto» sigue los cambios del sistema.

Errores encontrados y corregidos:
1. En el móvil, la entrada «Avisos» del menú «Más» heredaba el estilo de los menús desplegables y se salía del menú, tapando la barra de abajo (venía de la 2.2).
2. Con las entradas nuevas de Retos, el menú «Más» ya no cabía en pantallas de móvil: ahora se desplaza.
3. La primera versión del aviso de tema tapaba lo que tenía debajo en el móvil y no dejaba pulsarlo: ahora solo se pueden pulsar sus botones.

## Versión 2.3 (20-11-2026) · Retos Switcherino

Unitarias 46/46 · escritorio 41/41 · comunidad 36/36 · Android 16/16 · iPhone 9/9 · accesorios 8/8 · **retos 28/28 (prueba nueva, tres pasadas)**. Probado además en el servidor real: las playlists cargadas, el título de YouTube se obtiene desde el servidor, crear y borrar un reto.

Probado en retos: playlists importadas (31 días y 186 temas en otoño), escuchar todo en trozos de 50, copiar como documento, crear y arrancar una playlist, día de hoy resaltado, enlace no válido, añadir/cambiar/quitar tu tema, tema de un día pasado, temas de otros por el administrador (también sin cuenta), quién es quién, aviso diario y su número en el menú, no ver la frase de mañana hasta poner el tuyo, el servidor rechaza días futuros y añadir por otros sin ser administrador, los borradores no los ve nadie más; porra: plantilla 2026, votar con avance automático, volver y cambiar, teclado, resumen, guardado al recargar, nadie ve votos ajenos antes del cierre, votar por alguien sin cuenta, cierre, ganadores y clasificación, reclamar un perfil pasa sus temas y votos, móvil sin desplazamiento lateral.

Errores encontrados y corregidos durante las pruebas:
1. El servidor perdía de quién era cada tema al mandarlo a la app (tu tema no salía como tuyo).
2. Al pasar de «Playlist» a «Porra» no se recargaban los datos (no se veía una porra recién abierta). Ahora se recarga al cambiar de pestaña, al volver a la ventana y cada minuto.
3. Quien entraba sin colección (por ejemplo, solo para la porra) se quedaba en la bienvenida: «Ahora no» le lleva a los retos si venía de un enlace a ellos.
4. En Windows, los identificadores de los retos con tildes salían raros; ahora se limpian bien.

## Versión 2.2.1 (19-11-2026)

Unitarias 46/46 · escritorio 41/41 · comunidad 36/36 · Android 16/16 · iPhone 9/9 · accesorios 8/8.

1. **Las ventanas se cerraban al seleccionar texto** si empezabas a arrastrar dentro (por ejemplo en la ficha de un juego) y soltabas fuera. Ahora el fondo solo cierra la ventana si pulsas y sueltas sobre el propio fondo. Vale para todas las ventanas (fichas, editar, pedir, recordar, panel lateral del juego, menús del móvil). Prueba nueva: arrastrar desde un campo y soltar fuera no cierra; un clic normal fuera sí cierra (sin el arreglo la prueba falla).

## Versión 2.2 (19-11-2026)

Unitarias 46/46 · escritorio 41/41 · comunidad 36/36 (dos pasadas) · Android 16/16 · iPhone 9/9 · accesorios 8/8. Todas las pruebas de versiones anteriores siguen pasando. Probado además en el servidor real: la copia semanal se crea, contiene las colecciones y no se puede descargar desde fuera (403).

Probado: pila (reto mensual, más olvidados, «No tiene final»), recordatorio con límite de 3 días, recordatorio a alguien sin cuenta, deseos cruzados, juegos en común, historial al prestar/devolver/cambiar de persona, avisos al pedir/aceptar/rechazar y al reclamar un perfil, copia del servidor (crear, listar, descargar y abrir el .gz), copia semanal de Windows.

1. **Error encontrado y corregido**: en la web, si recargabas la página justo después de guardar, podía abrirse la copia local anterior (los datos ya estaban en el servidor, pero no en el navegador). Ahora se guarda en el navegador antes de dar la subida por terminada; hay una prueba para que no vuelva.
2. Texto «fuera desde hace hoy» → «desde hoy».
3. El instalador de Windows se genera ahora sin wine (que dejó de funcionar en el equipo de compilación): icono y versión se ponen con `resedit` y el desinstalador se extrae sin ejecutar nada (`npm run pack-win-sinwine`). Comprobado que el .exe lleva icono, versión 2.2.0 y la app nueva.

## Versión 2.1.2 (17-11-2026)

Unitarias 45/45 · escritorio 38/38 · comunidad 26/26 · Android 16/16 · iPhone 9/9 · accesorios 8/8. Probado además contra el servidor real (proxy de ventas y HowLongToBeat).

1. **Carátulas rotas (404) en Préstamos y en el Inicio**: RAWG solo sirve miniaturas de 200, 420, 640 y 1280 px; la 2.1.1 pedía 320 y 800. Ahora se ajusta siempre a un ancho válido, y las pruebas comprueban que no hay ninguna imagen rota.
2. **Ventas y HowLongToBeat no iban en la web** («Unexpected token '<'»): el PHP de XAMPP no tiene activada la extensión curl y `proxy.php` fallaba. Ahora, sin curl, usa `file_get_contents` con los certificados de XAMPP (como Créditos Finales).
3. **Foto de perfil** aplastada y fuera del recuadro en «Mi cuenta».
4. **Línea temporal**: vuelve la ficha ampliada al pasar el ratón (carátula grande, consola, fecha, género, duración, nota, si está terminado o prestado); las columnas ocupan todo el ancho; arranca en «Todas las consolas».
5. En el Inicio, los juegos de Créditos Finales que no están en la colección usan la carátula de Créditos Finales.

## Versión 2.1.1 (17-11-2026)

Unitarias 45/45 · escritorio 38/38 · comunidad 26/26 · Android 16/16 · iPhone 9/9 · accesorios 8/8.

1. **Línea temporal lenta**: cargaba las carátulas originales de RAWG (1–2 MB cada una) y volvía a pintar todas al pasar el ratón. Ahora usa miniaturas (≈7 KB), 3 carátulas por año como mucho (el resto en «+N»), junta los años vacíos y el ratón no provoca repintados. Las carátulas de toda la app (Juegos, Préstamos, fichas) también usan versiones reducidas: unas 25 veces menos datos.
2. **«Pedir» no salía**: solo aparecía para personas con cuenta, y todos los demás de la tabla de Switch aún no la tienen. Ahora se les puede pedir igual y la petición les llega al unirse.
3. **Texto pequeño en pantallas 2K**: tamaño automático según la pantalla (110 % desde 1800 px de ancho, 120 % desde 2300 px) y ajuste manual en Ajustes. En Windows usa el zoom nativo de Chromium.

## Versión 2.1 (17-11-2026)

| Batería | Resultado |
|---|---|
| Pruebas unitarias | ✅ 45/45 |
| E2E de escritorio | ✅ 37/37: nuevas — burbujas (la consola con más juegos es mayor) → línea temporal con carátulas → ficha; Barras/Tarjetas; grupos plegables en carátulas y tabla |
| E2E de comunidad (web + api.php) | ✅ 24/24: nuevas — préstamos en tabla y plegados, enlace a Créditos Finales, PDF en la web, pedir un juego (mensaje, aviso en el menú, «Prestárselo», queda apuntado y quien lo pidió lo ve) |
| E2E Android / iPhone / accesorios | ✅ 16/16 · 9/9 · 8/8 |

Errores encontrados al probar y corregidos:
1. Los juegos sin fecha no salían en la línea temporal y no se podían abrir desde ella: ahora tienen su columna «Sin fecha».
2. Al pasar el ratón por la carátula de arriba de un año se cortaba.
3. La burbuja de una consola sin foto salía cuadrada.

## Versión 2.0 (17-11-2026)

| Batería | Resultado |
|---|---|
| Pruebas unitarias | ✅ 45/45 |
| E2E de escritorio (Electron) | ✅ 35/35: incluye carátulas grandes, estadísticas nuevas (pulsar → carátulas → ficha → editar) y tema que sigue al sistema con «Auto» |
| E2E de comunidad (web + `api.php` real en PHP, con Créditos Finales simulada al lado) | ✅ 18/18: entrar, bajar la colección, Créditos Finales en Inicio/Juegos/ficha, comunidad, colección ajena en solo lectura, zona de préstamos, préstamos en curso, prestar a un colega, reclamar perfil (aviso y enlace; enlace falso rechazado), móvil con tema claro del sistema, sincronización y conflicto entre dispositivos |
| E2E Android (WebView simulada) | ✅ 16/16 |
| E2E iPhone (dist/web servida por PHP) | ✅ 9/9: ahora empieza en «entrar o seguir sin cuenta» |
| E2E de accesorios | ✅ 8/8 |

Errores encontrados y corregidos al probar:
1. Al entrar en la web con una colección guardada, se bajaba pero volvía a salir el asistente inicial: la marca de «asistente hecho» no llegaba a guardarse antes de recargar.
2. Una cuenta nueva con un perfil por reclamar no veía el aviso (el asistente lo tapaba), y el enlace de reclamar abría el asistente en vez de la página del enlace.
3. Quien entraba sin colección no podía ver la comunidad sin pasar por el asistente: ahora hay «Ahora no: ver lo que tienen mis colegas».
4. En Estadísticas, al editar un juego desde su ficha, las carátulas de abajo no se actualizaban.
5. El service worker de la web podía guardar en caché las respuestas de `api.php` (datos viejos): ahora `api.php` siempre va a la red.
6. Al abrir dos enlaces de reclamar seguidos se quedaba el error del primero.



## Versión 1.9 (14-11-2026)

| Batería | Resultado |
|---|---|
| Pruebas unitarias | ✅ 44/44. Nueva: accesorios (alta, validación, edición parcial, recuento por consola, exportar → importar, borrado con su consola y en «Borrar colección») |
| E2E de accesorios (escritorio) | ✅ 8/8: sección vacía, alta con validación, ×4 unidades y precio, edición, recuento en la tarjeta de la consola, tema claro y eliminación con confirmación |
| E2E de escritorio completa | ✅ 35/35 |
| Base de datos de 1.8 abierta con 1.9 | ✅ La tabla de accesorios se crea sola y no se pierde ningún dato |

Errores encontrados y corregidos:
1. Al editar un accesorio enviando solo algunos campos, se vaciaban los demás. Ahora se conservan.
2. `package-lock.json` estaba desfasado (versión 1.0.0, sin las dependencias reales), y `npm ci` podía fallar al instalar.
3. La prueba de escritorio esperaba la colección de ejemplo antigua (56 juegos de N64, «DreamCast»). Ahora lee los valores de la colección de ejemplo publicada.

## Versión 1.8 (20-10-2026)

| Batería | Resultado |
|---|---|
| Pruebas unitarias | ✅ 43/43. Nueva: borrar por partes (solo deseos, solo juegos), plataformas que arrastran sus juegos, vuelta al asistente y conservación de los ajustes |
| Escritorio E2E | ✅ 35/35. Nuevas: el tema cambia desde la barra de título, se recuerda al reabrir y vuelve a oscuro desde el interruptor lateral; borrado con aviso, casillas premarcadas, Juegos fijo con Plataformas, botón desactivado hasta escribir BORRAR, borrado parcial (solo juegos) y total |
| Android E2E | ✅ 16/16. Nuevas: interruptor de tema en *Más*; borrar toda la colección y comprobar que sigue borrada tras recargar |
| iPhone E2E | ✅ 8/8 |
| Repaso visual del tema claro | Bienvenida, asistente, Dashboard, Plataformas, detalle de consola, Juegos, panel de juego, Nuevo juego, Lista de deseos, Estadísticas y ventana de borrado, en escritorio y en móvil |
| Instalador Windows / APK | ✅ Versión 1.8.0 instalada en limpio; APK con firma v2/v3 verificada |

Errores encontrados y corregidos:
1. Móvil: el título «GAMEVAULT» de la pantalla de bienvenida tocaba el borde de la pantalla; ahora se reduce en pantallas estrechas.
2. Ventana de borrado: la palabra «BORRAR» quedaba en una línea aparte del texto «Para confirmar, escribe».
3. «Master System 2» no recibía su imagen por defecto; se añade como nombre alternativo.

---


## Versión 1.7 (19-10-2026)

| Batería | Resultado |
|---|---|
| Pruebas unitarias del núcleo + importador | ✅ 42/42 |
| Escritorio E2E (Electron) | ✅ 33/33. Paso nuevo: las consolas del asistente guardan su imagen por defecto y esta se ve en la app; además se comprueba que la imagen llega al PDF |
| Android E2E | ✅ 14/14 |
| iPhone E2E (web servida con PHP y `proxy.php` real) | ✅ 8/8. Pasos nuevos: la guía «Añadir a pantalla de inicio» aparece en Safari y no vuelve a salir al cerrarla; las consolas guardan su imagen por defecto |
| Asistente con las 53 consolas (escritorio y móvil) | ✅ 53 tarjetas, 53 imágenes cargadas, ninguna rota; filtros SNK, Atari, Ordenadores y Otras comprobados |
| PDF | ✅ Gráficas al final; cabeceras «Consola (n de N)»; 30 páginas, ningún bloque partido ni fuera de página |
| Instalador Windows | ✅ Instalación silenciosa en Windows limpio (Wine): versión 1.7.0, con las 53 imágenes |
| APK | ✅ Firma v2/v3 verificada; incluye las 53 imágenes |

Imágenes de consola: las 53 originales sumaban **unos 310 MB** y ahora ocupan **1,8 MB** en total (entre 15 y 60 KB cada una). Para ello se recorta el borde transparente, se reduce a 480 px como máximo, se aplica cuantización de paleta con pngquant (como TinyPNG), se quitan los metadatos y se recomprime con optipng. A las fotos con fondo blanco se les quitó el fondo, conservando las partes blancas de la propia consola.

Errores encontrados y corregidos:
1. Al buscar la imagen por nombre, «Nintendo 64» y «Commodore 64» se confundían porque, al quitar la marca, ambos quedaban como «64». Ahora la marca no se quita cuando solo queda un número.
2. PC.png traía un cuadriculado «falso» pintado en la propia imagen en lugar de transparencia. Se limpió el fondo exterior; queda un resto bajo el monitor.
3. Neo Geo CD (versión de Wikipedia): quedaba un hueco blanco entre el cable y la consola. Se resolvió con el modo `--huecos` del script y, finalmente, se sustituyó por tu PNG transparente.
4. optipng fallaba con la imagen del Amiga por una tabla de transparencias mal formada; ahora el script usa `-fix`.
5. La guía de instalación en iPhone tapaba el final de la lista de juegos. Queda por debajo de los diálogos y se puede cerrar.

---


## Versión 1.6 (19-10-2026)

| Batería | Resultado |
|---|---|
| Pruebas unitarias del núcleo + importador | ✅ 42/42 |
| Escritorio E2E (Electron) | ✅ 32/32: arranque con catálogo vacío, importación de una colección de ejemplo y exportación del PDF con revisión página a página |
| Android E2E | ✅ 14/14: catálogo vacío e *Importar JSON* desde el móvil |
| iPhone E2E (versión web servida con PHP y `proxy.php` real, Safari iOS 18 emulado) | ✅ 7/7: manifiesto e icono de pantalla de inicio, detección del proxy, asistente, duración y ventas a través del proxy, gráfica táctil, exportar, datos persistentes y sin desbordes horizontales |
| `proxy.php` | ✅ 8/8: ping, GET, POST con token y UTF-8, filtrado de cabeceras, rechazo de dominios no permitidos (403), de http y de métodos no válidos |
| PDF | ✅ 30 páginas HTML = 30 páginas PDF; ningún elemento sobresale de su página; gráficas, índice y bloques de consola nunca partidos |
| Instalador Windows | ✅ Instalación silenciosa en un Windows limpio (Wine): versión 1.6.0, sin colección inicial, sin pedir administrador |
| APK | ✅ zipalign y firma v2/v3 verificados |

Errores encontrados y corregidos en esta versión:
1. **Android/web:** tras *Importar JSON* la app se recargaba antes de que el navegador terminara de guardar la base de datos, y la colección importada se perdía. Ahora espera a que el guardado se complete.
2. **PDF:** las carátulas salían recortadas por arriba; ahora se ajustan desde el borde superior.
3. **PDF:** el contenido se partía entre páginas. Ahora cada página tiene altura fija y los bloques se reparten enteros.
4. **PDF:** el título de la portada, con texto en degradado, se veía como un recuadro en algunos visores. Ahora es de color sólido.
5. **PDF:** las gráficas salían demasiado pequeñas; ahora las barras y los textos se ajustan al ancho de la página.
6. **Icono:** el triángulo de «play» de la propuesta B3 no estaba centrado y se ha retirado, a petición tuya.
7. **iPhone:** en el asistente de bienvenida, el botón «Continuar sin consolas» se salía de la pantalla; en móvil ahora va debajo del título, a todo el ancho.
8. **Compilación:** la versión web no compilaba por un aviso de ESLint (uso de `location` sin `window.`).

---

## Versión 1.5 (18-10-2026, tarde)

| Batería | Resultado |
|---|---|
| Pruebas unitarias del núcleo + importador | ✅ 42/42 (5 nuevas: títulos en castellano vía Wikipedia, campo «Título original», importación masiva que no borra, nº de juegos por plataforma) |
| Escritorio E2E | ✅ 31/31 (8 pasos nuevos: título castellano → inglés, campo título original, vista «Todos» recordada, ciclo completo de orden por duración con comprobación del orden y del resaltado, contador en tarjetas, zoom ampliado, editar desde Estadísticas con actualización en vivo, importar duraciones con aviso/progreso/cancelar/resumen) |
| Android E2E | ✅ 13/13 |
| Validación en vivo | Wikipedia: *Qué preparamos hoy? Cocina conmigo* → *Cooking Guide: Can't Decide What to Eat?*, *Los Simpsons: El videojuego* → *The Simpsons Game*. HLTB: *Personal Trainer: Cooking* 10,5 h (alias *Cooking Guide…*), *The Simpsons Game* 7,7 / 12 / 17,5 h. VGChartz: 3,18 M y 4 M. |

Errores encontrados y corregidos en esta versión:
1. Al ordenar por fecha, las fechas se comparaban solo por el año (se interpretaban como número): ahora se ordenan por fecha completa.
2. Los valores vacíos se colocaban los primeros al ordenar ascendente: ahora siempre van al final.
3. Los juegos con el título en castellano no encontraban duración ni ventas (no se buscaba el título inglés en Wikipedia).
4. Para las ventas no se aprovechaba el nombre que había encontrado HLTB (p. ej. *Personal Trainer: Cooking*, que es como lo lista VGChartz).

---

# Versión 1.4

Fecha: 18-10-2026

## Qué se ha probado

| Batería | Qué cubre | Resultado |
|---|---|---|
| **Pruebas unitarias del núcleo** (`tests/core.test.js`, 27) | Esquema y migración de BD antiguas, CRUD de plataformas/juegos/deseos, filtros, préstamos, importar/exportar JSON, unidades, borrado en cascada, persistencia, HLTB (protocolo nuevo, endpoint renombrado, token caducado, nombres con región/siglas/otro idioma), ventas (VGChartz con HTML real), cola en segundo plano | ✅ 27/27 |
| **Pruebas del importador** (`tests/parser.test.js`, 10) | CSV de *Mi Colección* y genérico, Excel real, Word (lista y tabla), TXT, JSON, agrupación de duplicados, emparejado de plataformas | ✅ 10/10 |
| **Escritorio E2E** (`tests/e2e/electron.e2e.js`, 23 pasos) | La app Electron real compilada en producción, pulsando la interfaz: asistente inicial, dashboard, plataformas, unidades, alta de juegos con HLTB y ventas automáticos, gráfica con ratón, filtros, edición, importación TXT, deseos, estadísticas, exportar JSON y PDF, importar JSON, borrado, reapertura | ✅ 23/23 |
| **Android E2E** (`tests/e2e/android.e2e.js`, 13 pasos) | La misma interfaz en modo Android (pantalla de móvil táctil): BD en el dispositivo, proxy nativo simulado con el mismo protocolo que el APK, gráfica táctil, fotos de galería, importar Excel, exportar a Descargas, persistencia tras reabrir, importar JSON | ✅ 13/13 |
| **Validación en vivo** (navegador real, webs reales) | El código de HLTB y de ventas ejecutado contra howlongtobeat.com y vgchartz.com con 12 y 10 juegos de tu colección | ✅ HLTB 11/12 a la primera; el 12º (*El Rey León*) se corrigió y se verificó con la lista real que devuelve HLTB · Ventas 9/10 (el que falta, *Alex Kidd in Miracle World*, no tiene cifras en VGChartz) |
| **Instalador Windows** | Instalación silenciosa, ficheros, accesos directos, desinstalador, icono y metadatos del `.exe`; arranque de la app empaquetada | ✅ |
| **APK Android** | Firma v2/v3 verificada, zipalign, manifiesto (minSdk 24, targetSdk 34), DEX desensamblado | ✅ (ver limitaciones) |

Resultados en vivo de HLTB (Historia / +Extras / Completista): *Grand Theft Auto: San Andreas* 30,1 / 44,3 / 69,2 h · *GTA San Andreas* (siglas) → mismo juego · *F-Zero X* 4,4 / 8,3 / 14,1 h · *Final Fantasy VII* 36 / 48,5 / 78,6 h · *Call of Duty: Les Chemins de la Victoire* → *Roads to Victory* 4,2 / 5,1 / 7,7 h · *El Rey León* → *Disney's The Lion King*.

Ventas en vivo: *GTA San Andreas* 27,5 M · *Crash Bandicoot N. Sane Trilogy* 20 M · *Super Mario Party Jamboree* 9,96 M (con historial) · *El Rey León* 3,2 M (SNES + Mega Drive) · *Burnout 2* 1,24 M · *F-Zero X* 1,1 M.

## Errores encontrados y corregidos

### Duración (HowLongToBeat)
1. **No encontraba ningún juego.** HLTB cambió su API: ya no es `/api/search/<hash>` sino `/api/search/site` con un token obtenido antes en `/api/search/site/init`. Cada búsqueda fallaba y la app decía "No se encontró el juego". Reescrito con el protocolo actual, comprobado en vivo.
2. **Se rompería en el próximo cambio de HLTB.** Ahora descubre el endpoint leyendo el JavaScript de la web, renueva el token si caduca (403) y prueba los nombres anteriores conocidos.
3. **Cogía siempre el primer resultado.** Ahora puntúa la similitud con el nombre, sus alias y el año, y descarta coincidencias dudosas en lugar de inventar.
4. **Nombres en español u otros idiomas** (*El Rey León*): si no lo encuentra, busca el título inglés en RAWG y reintenta.
5. **"No veo nada en la pestaña Red":** las peticiones salen del proceso principal de Electron. Ahora cada petición aparece en la **Consola** de DevTools (`[GameVault] [red] …`), y F12 abre DevTools también en la versión instalada.
6. **Posible bloqueo anti-bots:** si la petición directa es rechazada, se repite desde una ventana oculta con la web cargada (igual que un navegador).
7. Los juegos antiguos nunca tenían duración: ahora se consulta sola al abrir su detalle por primera vez.
8. La columna "Duración" no se actualizaba al llegar los datos en segundo plano: ahora se refresca sola.
9. Al importar muchos juegos se lanzaban todas las consultas a la vez (riesgo de bloqueo por exceso de peticiones): ahora van en cola, espaciadas.

### Base de datos
10. **Borrar una plataforma dejaba sus juegos huérfanos** (SQLite no tenía activadas las claves foráneas). Corregido, y al abrir se limpian los huérfanos que ya existieran.
11. **"Importar JSON" avisaba de que sobrescribía, pero mezclaba** con lo existente. Ahora sustituye, como indica el aviso. Tampoco se aborta por un juego sin plataforma ni borra juegos en cascada al reimportar una plataforma.
12. La importación JSON ignoraba los campos que no estaban en una lista fija (se perdían duración, ventas…): ahora importa todas las columnas.
13. Guardado de la BD a prueba de cortes (escribe en un temporal y lo renombra).

### Importar colección
14. **Las fechas de Excel se perdían** (llegaban como "5/3/19").
15. Excel dependía de una función de Electron obsoleta (`file.path`): ahora se lee dentro de la app (y funciona en Android).
16. **Word no estaba soportado** aunque lo pediste: ahora acepta `.docx` (lista o tabla).
17. En CSV genérico la columna "Valoración" se tomaba como "Precio" (contiene "valor").
18. Precios con miles ("1.234,00") se leían como 1,234.
19. Comentarios con saltos de línea dentro de comillas partían las filas del CSV.
20. **Los juegos sin plataforma se descartaban en silencio** aunque el aviso decía que se podrían asignar: ahora se elige la plataforma en el paso de revisión.
21. "Nintendo Switch" no se emparejaba con tu "Switch" (ni "PlayStation 2" con "PS2"): se creaban plataformas duplicadas. Ahora usa la tabla de alias de consolas.
22. Filas repetidas → se agrupan como **unidades** del mismo juego.

### Interfaz
23. **El asistente inicial duplicaba consolas** que ya venían en tu colección (Saturn, DreamCast…): ahora salen marcadas como "Ya la tienes".
24. Pulsar un género en el Dashboard no filtraba la lista de juegos.
25. El Dashboard hacía una consulta por cada fila de plataformas (24 consultas): ahora una.
26. Deseos: el botón "Autorrellenar" se quedaba girando si no encontraba el juego; las imágenes locales no se veían.
27. PDF: las imágenes locales con ruta codificada no se cargaban (parámetro equivocado); nombres con "&" o "<" rompían el PDF; si fallaba no avisaba.
28. El panel de detalle en la vista de una consola no se refrescaba tras editar.
29. Tarjeta de plataforma con una etiqueta vacía cuando no tiene tipo.
30. Los selectores de fecha mostraban formato americano (mm/dd/aaaa): ahora español.
31. La clave de RAWG de Ajustes sólo la usaba la interfaz: ahora también la búsqueda de nombres alternativos.
32. Gráfica: el tooltip tapaba la línea y no respondía al dedo (corregido en las pruebas de Android).
33. Móvil: la barra inferior tapaba el final del panel de detalle y los botones de "Juegos" se salían de la pantalla (encontrado en las pruebas de Android).

### Instalador
34. El instalador pedía **permisos de administrador** en cada arranque (`requireAdministrator`): ahora se instala por usuario sin UAC.
35. El paquete incluía dependencias de desarrollo y mapas de código: `app.asar` pasa de 27 MB a 7,7 MB.
36. Se activa ESLint con las reglas de React (no estaba configurado) y se limpian todos los avisos.

## Limitaciones conocidas
- **APK:** se ha compilado, firmado y verificado, y su interfaz se ha probado en un navegador móvil con el mismo proxy, pero aquí no hay emulador Android para arrancar el APK en sí. Si algo falla al abrirlo, dímelo.
- **HLTB/VGChartz desde tu Windows:** el código se ha validado en vivo en un navegador real con datos reales; desde el entorno de pruebas esas webs están bloqueadas, por eso la app de escritorio se probó con respuestas grabadas de esas mismas webs. Si alguna vez falla, la Consola (F12) mostrará el motivo.
- **Ventas:** VGChartz dejó de seguir semana a semana hace años; muchos juegos retro solo tienen una cifra total (sin gráfica), y algunos no tienen ninguna.
- **PDF** solo en escritorio; en Android la app lo indica.
