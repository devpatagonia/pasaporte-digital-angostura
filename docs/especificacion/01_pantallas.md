# 01 · Pantallas y navegación

Fuente: Informe 1 (HU01–HU20, Anexo A) e Informe 2 (Tabla 25, CU-01 a CU-12).
Navegación con **Expo Router**. Rutas dentro de `movil/src/app/`.

## Mapa de rutas

```
src/app/
├── _layout.tsx            Stack raíz. Abre SQLite, carga el contenido si falta y aplica el tema.
├── index.tsx              Redirige: sin sesión → /bienvenida; con sesión sin decisión de datos → /aviso-datos;
│                          con decisión → /(tabs)/mapa
├── bienvenida.tsx         HU01 · CU-01
├── aviso-datos.tsx        HU12 · CU-02 (también se abre desde Ajustes)
├── (tabs)/
│   ├── _layout.tsx        Barra inferior con 5 pestañas, ícono + texto
│   ├── mapa.tsx           HU03 · CU-03
│   ├── escanear.tsx       HU04 · CU-04 / CU-05
│   ├── coleccion.tsx      HU06 · CU-08
│   ├── pasaporte.tsx      HU09, HU10 · CU-09
│   └── ajustes.tsx        HU12, HU14, HU19, HU20
├── ingresar-codigo.tsx    HU04 · CU-05 (código escrito a mano; en el stack, con botón atrás)
├── reiniciar-dispositivo.tsx HU20 · CU-12 (reinicio de equipo del centro con PIN; solo con EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1)
├── acceso-personal.tsx     Fase 4b · P4 (PIN del centro y luego abre el panel web en el navegador; solo en equipos del centro)
├── estacion/[codigo].tsx  HU05 · CU-06
├── desafio/[id].tsx       HU08 · CU-07
├── especie/[id].tsx       HU07
├── guia-aves.tsx          HU07 · Guía de aves del embalse (consulta; se abre desde la estación 3)
├── guia-estacion/[id]/index.tsx   HU05 · Guía de consulta de una estación (lista; se abre desde la estación)
├── guia-estacion/[id]/[codigo].tsx  HU05 · Ficha de una entrada de la guía
├── ave/[codigo].tsx       HU07 · Ficha de un ave de la guía
└── avatar/                Avatar del pasaporte (08_avatar.md; solo con EXPO_PUBLIC_AVATAR_ACTIVO=1)
    ├── crear.tsx          Elegir ave y apodo, aceptar y crear
    ├── codigo.tsx         Código de recuperación (texto y QR); `?nuevo=1` al crearlo
    └── recuperar.tsx      Escribir o escanear el código, confirmar e importar (desde Bienvenida)
```

## Flujo del visitante

1. **Bienvenida** → «Comenzar recorrido» crea la sesión anónima (UUID) asociada a la versión instalada (RN01).
2. **Aviso de datos** (siempre al iniciar cada sesión, no en cada apertura de la app; CU-01 «include» CU-02) → «Acepto enviar datos anónimos» o
   «Prefiero no enviar». Ambas opciones dejan usar la app igual (RN09). Se guarda la versión del aviso (`v1`).
3. **Mapa** (pestaña inicial).
4. **Escanear** → QR, o «Ingresar código» (pantalla dedicada, a un toque) → **Estación** (en ≤ 2 s, RNF02).
5. Estación con desafío → botón «Responder desafío» → **Desafío** → retroalimentación → vuelve a la estación
   marcada como completada (RN03). La estación 8 no tiene desafío.
6. **Pasaporte** y **Colección** se consultan en cualquier momento.

## Pantallas

### Bienvenida (HU01)

- Arriba a la derecha, el globo «ES / EN» abre el selector con «Español» y «English». El idioma inicial es
  español. Al aplicar se guarda la preferencia local (`pasaporte.idioma`, `es` o `en`, en SecureStore) y
  se actualiza la interfaz sin iniciar otra visita. Cerrar sin aplicar conserva la selección anterior.
  Si falla la escritura se puede reintentar. Si falla la lectura, se abre en español.
- Título de la app, logo autorizado (ver `04_marca.md`), 2–3 líneas: qué es, que es voluntaria (RN08),
  que funciona sin internet y que no pide datos personales.
- Botón principal «Comenzar recorrido».
- Si ya hay sesión activa no se muestra: redirige al aviso si aún no hay decisión de datos, o al mapa si ya la hay.
- CP-01: en modo avión crea la sesión y deja disponibles las 8 estaciones.

### Aviso de datos (HU12, CU-02)

- Texto breve: qué se envía (visitas, respuestas, insignias, plataforma, versión), qué NO
  (nombre, RUT, correo, ubicación, fotos — RNF09), para qué (mejorar el centro), que es opcional y revocable.
- Dos botones de igual peso visual: «Acepto enviar datos anónimos» / «Prefiero no enviar».
- Desde Ajustes se puede cambiar la decisión en cualquier momento.

### Mapa (HU03, CU-03)

- La ruta `/mapa` abre en la vista **Mapa**. El encabezado «Pasaporte Digital Angostura», «Funciona sin
  internet» y la tarjeta de avance con barra y texto «N de M sellos» son comunes a ambas vistas. N y M
  corresponden a las estaciones con sello y al total de la versión de la sesión.
- Bajo el avance, el selector local **Mapa / Estaciones** muestra una vista a la vez. La barra inferior
  mantiene Mapa seleccionado al alternar.
- **Mapa** muestra el **plano oficial del destino Angostura del Biobío** (decisión del usuario del 17/12/2026,
  `docs/fuentes/mapa/plano-angostura-original.png`, optimizado en `movil/assets/mapa/plano-angostura.jpg`),
  con los 24 números de atractivos del plano como botones tocables (12 de Santa Bárbara y 12 de Quilaco), y bajo
  él las listas **Atractivos de Santa Bárbara**, **Atractivos de Quilaco**, **Servicios** (los siete de la leyenda
  del plano) y **Principales festividades** (diez, con su mes). Todo funciona sin conexión: la imagen y los
  textos van dentro de la app (`src/dominio/puntosMapa.ts`), no pasan por la API ni por el paquete de contenido.
- Sobre las listas, el botón **Guía de servicios** abre la ruta `/guia-servicios` (ver abajo).
- Tocar un número del plano, un atractivo o un servicio de las listas abre una **hoja inferior** con el nombre,
  la comuna y el número, la descripción, datos útiles (dónde, horarios, acceso) y la fuente. Los textos salen de
  las fichas del sitio oficial angosturadelbiobio.cl (`docs/fuentes/README.md`); los seis lugares que el sitio
  no describe (Cerro El Calvario de Los Notros, Balneario Los Llanos, Parque Recreativo, Oficina de Turismo,
  Mirador Quilaco y Mirador Presa) lo dicen y citan solo el plano. Las festividades solo tienen nombre y mes:
  el sitio oficial no publica más datos de ellas.
- El plano se acerca con los botones «+» y «−» (cuatro niveles) y se recorre arrastrando; no hay gestos de
  pellizco, para que funcione igual con lector de pantalla. Cada número es un botón con etiqueta «Santa Bárbara,
  atractivo 3: Parque Apícola»; las listas de abajo son la vía accesible completa (objetivos de 44 pt, letra
  grande). Los anillos sobre los números miden poco con el plano completo: ahí la zona tocable es algo mayor que
  el anillo, y con zoom llega a 44 pt.
- El plano ya no muestra los hexágonos de las estaciones ni la tarjeta «Siguiente estación»: el estado de los
  sellos se ve en la tarjeta de avance y en la vista **Estaciones**. Los números del plano son atractivos
  turísticos del destino; no son las estaciones del pasaporte.
- **Guía de servicios** (`/guia-servicios`, 17/12/2026): pantalla dedicada con los 84 negocios del folleto oficial
  del destino (60 de Santa Bárbara y 24 de Quilaco): alojamiento, comida, guías y aventura, transporte, artesanía
  y otros, agrupados por sector, con su rubro y teléfono, y las marcas del folleto «Registrado en SERNATUR» y
  «Sello de calidad turística». Se busca por nombre o rubro (sin distinguir tildes) y se filtra con un menú desplegable «Filtros» (cerrado muestra cuántos hay activos; abierto trae comuna, categoría y «Quitar filtros») por comuna y
  categoría; al final trae las tres oficinas de información turística (teléfono, correo, web). Tocar un teléfono
  abre la app de llamadas (`tel:`), un correo la de correo y una web el navegador; nada de eso necesita conexión
  de la app y no se envía nada. No exige sesión ni registra nada del visitante. Los datos son contenido local
  (`src/dominio/guiaServicios.ts`), no pasan por la API. Tres números del folleto traen 10 dígitos (El Medio
  Pollo, Juanita y Santa Sofía de Bajo Mininco) y se marcan tal como están impresos.
- **Estaciones** muestra la lista accesible en el orden del recorrido, con nombre, número y estado. Esta vista y
  su lógica no cambian con el plano oficial.
- La estación **guiada** (la 8, `autoguiada: false`) lleva bajo su nombre «Estación guiada» (ícono de personas +
  texto) en la lista, y su etiqueta accesible lo dice tras el nombre: «Estación 8, Tour de la Energía, Estación
  guiada, Pendiente».
- **La lista tiene tres estados**, cada uno con forma **y** texto, no solo color (RNF06, HU09):
  «Pendiente», «Siguiente» (la pendiente de menor `orden`; es una sugerencia, el orden es libre) y
  «Sello obtenido» (estación visitada o completada).
- En **Estación**, en **Pasaporte** y en la **vista Estaciones** se distingue además la estación
  completada. En la lista lleva un único chip «Completada» con estrella y la etiqueta accesible
  «Sello obtenido y completada».
- Tocar una estación con sello abre su contenido; tocar una pendiente muestra «Escanea el código de esta
  estación para abrirla» y un botón a Escanear.
- Para verificar CP-05 con dos sellos entre ocho estaciones, abrir Mapa y comprobar «2 de 8 sellos»; tocar
  «Estaciones» y comprobar dos estaciones con sello y seis sin sello (una «Siguiente» y cinco «Pendiente»), en el
  mismo orden, incluida la distinción de «Completada». Desde el 17/12/2026 el CP-05 se verifica en esa lista y no
  sobre el plano (`movil/.maestro/CP-05.yaml`); el plano oficial se verifica con `movil/.maestro/PL-plano.yaml`.

### Asistente del Centro (función con internet, 18/12/2026)

- Cada consulta usa el idioma elegido en la app para las respuestas y sugerencias del asistente, incluidas
  las consultas con imagen, búsqueda web y reenvíos. Los mensajes anteriores conservan su texto original.
- **No es una pantalla de la barra de pestañas**: es una burbuja flotante (`BurbujaAsistente`, esquina inferior derecha,
  sobre la barra; en Estación se sube sobre el botón «Responder desafío» para no taparlo) que abre una hoja inferior de chat (`HojaAsistente`). Se activa solo con `EXPO_PUBLIC_CHAT_ACTIVO=1`
  al iniciar Metro o construir el APK; sin él no se dibuja nada y la app queda como antes.
- **Dónde aparece:** Mapa, Colección, Pasaporte, Estación y Ficha de especie. **Nunca** en Escanear, Ingresar código,
  Desafío, Quiz, Diploma, Ajustes, Bienvenida, Aviso de datos, Guía de servicios ni los accesos del personal.
- **Primer uso (por ejecución de la app):** aviso de que lo que se escribe viaja a nuestro servidor y a un servicio de IA
  de Google, que no se escriban datos personales y que las respuestas pueden tener errores (con el teléfono del Centro).
  «Aceptar y continuar» o «Ahora no». La aceptación no se guarda en el teléfono (no toca SQLite).
- **Sin conexión o sin servidor:** la burbuja se ve igual; al abrirla (tras aceptar) se comprueba el servidor (`/salud`,
  5 s) y, si no responde, dice «El asistente necesita conexión a internet y ahora no está disponible. El resto de la
  aplicación funciona igual, también sin conexión.» con «Reintentar». Lo mismo ocurre si la conexión cae a mitad.
  La pregunta que quedó sin respuesta no se pierde (19/12/2026): se guarda solo en memoria, con su imagen, y al
  volver la conexión («Reintentar» o al reabrir la hoja) se envía sola, una vez. Si el servicio falla o hay límite de
  uso, bajo el aviso aparece «Reenviar pregunta», que la envía sin reescribirla.
- **Conversación:** sugerencias de preguntas, burbujas de usuario y asistente (etiqueta accesible «Tú:»/«Asistente:»),
  indicador «Escribiendo…» (región en vivo), límite de 500 caracteres, aviso en rojo ante 429 o fallo del servicio. El
  historial vive en memoria mientras la app esté abierta. Solo se envía la conversación activa (`05_api.md`).
- **Chats:** solo al conversar, el botón a la izquierda del título abre la lista de chats. Se empieza con uno
  vacío. Cada título muestra los primeros 40 caracteres de la primera pregunta o «Chat nuevo». «Nuevo chat» abre
  uno vacío o solo cierra el menú si el actual ya está vacío. Al crear el undécimo se descarta el más antiguo.
  Tocar una fila activa ese chat y cierra el menú. El velo y Atrás cierran primero el menú.
- **Limpiar chat:** en el encabezado, deshabilitado si no hay mensajes. Pregunta «¿Borrar los mensajes de este
  chat?». «Cancelar» conserva la conversación. «Borrar» vacía solo el chat activo y vuelven las sugerencias.
  Los chats no se eliminan individualmente de la lista.
- **Preguntas pendientes:** «Escribiendo…» y la respuesta corresponden al chat donde se hizo la pregunta.
  Si se limpió o descartó ese chat, se ignora la respuesta. Cerrar la hoja conserva los chats y la selección
  hasta cerrar la aplicación.
- **Buscar en la web (un solo uso):** sobre el campo hay un interruptor «Buscar en la web», apagado por defecto. Al
  encenderlo se avisa que la próxima pregunta también va a la búsqueda de Google y que el interruptor se apaga solo
  después de enviarla, al cerrar la hoja y al crear o cambiar de chat. La respuesta se marca «Respuesta con búsqueda en la web» y lista sus
  fuentes («no validadas por el Centro»), que se abren en el navegador. Si la web no está disponible, avisa y deja
  seguir sin ella. Sugerencia «Quiero saber el clima»: el asistente pregunta el lugar antes de buscar. Temas ajenos al
  destino reciben «Eso no está disponible en este asistente».
- **Imagen (una por pregunta).** Junto al campo, «Imagen» pide una aceptación aparte por ejecución antes de
  ofrecer «Tomar foto» o «Elegir de la galería». «Ahora no» vuelve al chat. Solo la cámara pide permiso. Si se
  deniega, se puede elegir una imagen de la galería. El botón se deshabilita mientras llega la respuesta.
- La vista previa incluye «Quitar imagen». Si falta texto se envía «Describe esta imagen en relación con el
  destino.». Se puede activar también la búsqueda web. Si el análisis no está disponible, la hoja avisa que se
  puede preguntar sin imagen. El adjunto pendiente se descarta al enviar, quitar, crear o cambiar de chat,
  limpiar o cerrar la hoja. La miniatura enviada dura en memoria lo mismo que el mensaje.
- No participa en sellos, progreso, insignias, eventos ni sincronización.

### Escanear (HU04, CU-04)

- **Sin desplazamiento** (en Android la vista de la cámara se corta al desplazar): título arriba; la cámara ocupa
  todo el espacio disponible hasta la barra de pestañas, con marco hexagonal grande; el estado y la linterna van
  **superpuestos** sobre la cámara, abajo; al pie, botón secundario con ícono de teclado «Ingresar código». Con
  letra grande la cámara se achica; la pantalla nunca se desplaza.
- Vista de cámara (expo-camera, solo QR). Pide permiso la primera vez con explicación previa.
- Código válido de la versión de la sesión → registra visita + evento (misma transacción) → abre la estación.
- QR no reconocido → «Ese código no corresponde a una estación del recorrido» sobre la cámara, sin registrar nada
  (CP-03); el mismo QR que sigue en cuadro no se reprocesa.
- Estación ya visitada → abre el contenido sin nuevo sello (5a de CU-04).
- Extrae el código de la URL `https://pasaporte.<dominio>/e/EST-03` sin abrirla.
- **Sin permiso de cámara (CP-04):** la explicación, «Ingresar código» como acción **principal** y «Permitir cámara»
  (si el sistema aún deja pedirlo) o «Abrir ajustes» como acción secundaria.

### Ingresar código (HU04, CU-05, CP-03, CP-04) — `/ingresar-codigo`

- Pantalla del stack con botón atrás: título, «Escribe el código del panel, por ejemplo EST-04 o 4», campo con foco
  automático (acepta `EST-03`, `est-03`, `3`), botón «Abrir» y el mensaje de error bajo el campo; el teclado no
  tapa nada.
- Mismo camino que el QR: parser → `registrarVisita` → estación. Código inválido: «Ese código no corresponde a una
  estación del recorrido», sin registrar nada. Al abrir la estación **reemplaza** esta pantalla, así «atrás» vuelve
  a Escanear.

### Estación (HU05, CU-06)

> **«Mi pasaporte»** también abre con portada (21/12/2026): el río Biobío en Loncopangue (foto `QUILACO-08`) con «MI
> PASAPORTE» en blanco encima (`fondoPasaporte()` en `src/datos/fondosEstacion.ts`).
>
> **Portada con foto también en las fichas de la Colección y de las guías (21/12/2026):** la Ficha de especie, la Ficha
> de ave y la ficha de cada entrada de guía usan la
> misma portada que Estación: la foto llena el encabezado y encima van los chips, el nombre común y el científico en
> blanco sobre el velo oscuro. Sin foto (o con el archivo faltante) siguen el dibujo y el hexágono de respaldo.

> **Créditos de fotos ocultos (21/12/2026, decisión del usuario por estética):** ninguna foto de la app muestra el pie
> «Imagen: autor · licencia» (`ImagenContenido` y el encabezado con foto). Autor, página y licencia de cada foto siguen
> en los datos y en `docs/fuentes/README.md`. Donde este archivo hable del pie con el crédito, ya no se dibuja.

- Número y nombre, tema, imagen (si hay), texto, fuente al pie («Fuente: …»).
- Encabezado con **foto del tema** en lugar de la ilustración (21/12/2026; prop `fondo` de `VistaEstacion` →
  `foto` de `EncabezadoIlustrado`, datos en `src/datos/fondosEstacion.ts`): EST-01 lago con nubes, EST-02 bosque de
  robles, EST-03 pudú, EST-04 turbina Francis, EST-05 el Biobío en Loncopangue, EST-06 letrero de la Capital de la Miel,
  EST-07 playa de un camping cerca de Quilaco, EST-08 la presa Angostura en montaje. **Portada** (21/12/2026, según
  referencias del usuario): la foto cubre todo el encabezado (alto ≈ ancho, cede con la letra grande); arriba el botón
  Volver y abajo número, nombre, tema y estado en blanco sobre un velo oscuro (`texto` al 74 %) que nace de un degradado.
  El velo cubre todo el bloque de texto: blanco sobre la parte más clara de la foto queda sobre 7:1 (RNF06).
- Especies de la estación (tarjetas) → se agregan a la colección al visitar (RN06); tocar abre la ficha
  (`/especie/<id_especie>`; botón con la etiqueta «nombre, científico» y la indicación «Abre la ficha»). Al volver,
  la estación se relee y se ve igual (los avisos ya cerrados no vuelven).
- Si tiene desafío: botón «Responder desafío» o, si ya se respondió, «Desafío respondido · Ver de nuevo».
- Estado de la estación arriba («Sello obtenido» / «★ Completada»; «Completada» se implementa en la etapa 4).
- La estación **guiada** (la 8) muestra bajo su estado «Estación guiada: te acompaña un guía del parque» (ícono de
  personas + texto). Una estación sin especies oculta la sección y la ficha «Especies» (en el contenido real, las
  estaciones 4, 5 y 6).
- Una estación **sin desafío** (la 8, guiada) queda completada al verla (RN03: contenido mostrado y, si tiene desafío, respondido), así que su estado ya es «★ Completada» desde la etapa 2; en el Mapa sigue contando como «Sello obtenido».
- Tras visitar, si se cumple una insignia, aviso breve en pantalla (HU10). Los avisos («¡Sello obtenido!» e
  insignias) tienen un botón ✕ para cerrarlos y desaparecen al salir de la pantalla: al volver desde el Desafío
  ya no se muestran. **CP-08 (modo avión):** al leer la tercera estación, la pantalla Estación muestra en el
  aviso «¡Sello obtenido!» y «Nueva insignia: Primeros pasos» (una línea por insignia; con el contenido de prueba
  también «Naturalista», que llega a 6 especies en esa misma estación). Es un aviso en pantalla, no un modal, y
  una cuarta visita no lo vuelve a otorgar (RN07).

### Desafío (HU08, CU-07) — ronda «Travesía del Biobío» (19/12/2026)

- «Responder desafío» (en la Estación) abre `/desafio/<código>`: un solo sistema de preguntas en la app (el quiz
  aparte del Pasaporte se retiró). Banda celeste «DESAFÍO · ESTACIÓN 03» con el botón «Volver a la estación».
- **Regla nueva (decisión del usuario, reemplaza a RN03 del Informe 1):** una estación con desafío queda
  **completada solo al superar una ronda**. Responder el desafío oficial no basta. La estación 8 (guiada) no tiene
  desafío y se completa al visitarla, como antes.
- **Configurar:** «Estación N · nombre. Elige tu modo y cuántas preguntas responder.» (+ «Tu mejor marca: N de 3
  plumas» si tiene), nota (cómo completar la estación, o que ya la superó y puede ganar más plumas), **Modo** en lista
  con detalle — Explorador (5 gotas, empieza en fácil), Guardaparques (3, medio), Experto (2, difícil) — y **Cantidad**
  5 · 10 · 15 · 20 (las que superan las preguntas de la estación, «no disponible» con candado).
- **Jugando:** «Pregunta N de M», barra y el **marcador** en la banda: gotas (íconos llenos/medios/vacíos + «2 y media
  de 3») y «Corriente: N de 3». Pregunta 1 = **desafío oficial** (etiqueta «Desafío de la estación»; se guarda al
  tocar con `responderDesafio`, RN05; si falla: «No pudimos guardar tu respuesta. Intenta de nuevo.»). Las demás, del
  banco de la estación (etiqueta «Estación N · nombre · Nivel», o «Repaso · …»). La hoja muestra la explicación y lo
  que pasó con texto: «Perdiste una gota.», «Perdiste tu última gota.», «¡Corriente! Recuperaste una gota.», «Repaso
  acertado: recuperaste media gota.», «Sube/Baja la dificultad: Medio.».
- **Corriente (vibración y animación):** cuando la corriente devuelve una gota, el teléfono vibra con una «ola»
  (golpe suave, medio y fuerte, distinta del acierto) y el marcador se destaca: píldora blanca con «¡Corriente! +1
  gota» hasta la próxima respuesta, y las gotas y la corriente crecen y vuelven con rebote una sola vez. Con
  «Reducir movimiento» no hay movimiento; quedan el destello, el texto y la vibración.
- **Reglas del juego** (`src/dominio/ronda.ts`, pruebas en `ronda.test.ts`): responder mal resta 1 gota; 3 aciertos
  seguidos devuelven 1 (sin pasar del máximo); 2 aciertos seguidos suben un nivel y un error lo baja (si el nivel se
  agota, el más cercano); una pregunta del banco fallada vuelve una sola vez 3 preguntas después con otro orden de
  opciones y acertarla da media gota; sin repetir preguntas nuevas y primero las no recientes. Se supera al responder
  la última pregunta con gotas. **Plumas:** 1 por superarla, +1 con la mitad o más de las gotas, +1 sin errores.
- **Fin:** «¡Ronda superada!» con 1–3 plumas (íconos + «2 plumas de 3», «¡Nuevo récord!» si mejora), «Estación
  completada» la primera vez e insignias nuevas; o «Te quedaste sin gotas» con «Lo que aprendiste» (falladas con su
  respuesta), «Intentar de nuevo» y «Seguir como práctica» (termina las preguntas sin gotas, sin plumas y sin
  completar; luego «Práctica terminada»). Además «Cambiar opciones» y «Volver a la estación». Sin rankings (RN07).
- Datos: cada ronda terminada con gotas o sin ellas se guarda con `registrarRonda` (`src/datos/repoRondas.ts`, tabla
  local `ronda_quiz`, migración 011) en una transacción que otorga las insignias. Las rondas son **solo locales** en
  esta fase (no hay tipo de evento nuevo ni cambio en el servidor); el servidor sigue recibiendo `respuesta_desafio`.
- **CP-07:** responder mal el desafío oficial, quedarse sin gotas o terminar, «Intentar de nuevo» / «Jugar otra vez» y
  responder bien → retroalimentación en ambos; la segunda respuesta se guarda como práctica (`es_primer_intento` 0).
- **Comodines del parque (Fase B, 19/12/2026):** Explorador 2, Guardaparques 1 y Experto 0 por ronda (la
  descripción del modo lo dice). Junto a «Pregunta N de M», «Comodines: 1» con ícono (el lector dice «1 comodín»);
  sobre las opciones, en una fila, dos botones que desaparecen al acabarse o al responder: **Binoculares** descarta
  al azar una opción incorrecta (queda tachada, con ícono y «Descartada con binoculares», y no se puede tocar; deja
  al menos dos opciones) y **Pista** (Pista del guía) muestra «Pista del guía: …» (columna `pista` del banco y
  `pistas_desafios.csv` para el desafío oficial). No cambian las plumas; no hay comodines en la práctica.
- **Pantalla compacta de la ronda (19/12/2026):** en el desafío y la Gran Travesía la pregunta, los comodines y las
  cuatro opciones caben sin desplazarse a tamaño de letra normal: sin la línea «Toca la respuesta…», banda,
  tarjeta y opciones con menos relleno (cada opción sigue midiendo al menos 44 pt). Con letra ampliada sí se
  desplaza (RNF06).
- **Gran Travesía (`/gran-travesia`, Fase B):** tarjeta en el Pasaporte (bajo las plumas). Bloqueada: candado,
  hexágono punteado, «Supera la ronda de las 7 estaciones con desafío para desbloquearla: llevas N de 7» y botón
  deshabilitado. Desbloqueada: bote y «Jugar la Gran Travesía». La pantalla (banda «GRAN TRAVESÍA», «Volver al
  Pasaporte») elige el modo; son 20 preguntas del banco de las 7 estaciones, repartidas entre ellas y con las
  falladas antes primero (tabla local `pregunta_fallada`), con gotas, curva, corriente, repaso y comodines. Al
  superarla: «Gran Travesía superada: diploma con honores», la insignia «Guardián del Biobío» y «Ver mi diploma».
  Se guarda con `registrarGranTravesia` (solo local).
- **Diploma con honores:** con la Gran Travesía superada, el trofeo pasa a medalla y aparece la cinta naranja
  «Con honores · Gran Travesía superada» (texto oscuro).
- **Estación:** «Responder desafío» mientras no se supera; luego «Ronda superada · Jugar de nuevo». **Pasaporte:**
  tarjeta «Plumas de la Travesía» con la mejor marca de cada estación con desafío y el total («7 de 21 plumas»).

### Colección (HU06, CU-08)

- Grilla/lista de especies descubiertas (nombre común, nombre científico, miniatura) y contador
  «4 de 14 especies descubiertas». Las no descubiertas se muestran como «Por descubrir» sin detalle.
- Tocar una **descubierta** abre la ficha (`/especie/<id_especie>`; botón con su etiqueta y la indicación «Abre la
  ficha»). Las **por descubrir no son tocables**. Al volver, el filtro elegido se mantiene (la pestaña sigue montada)
  y la lista se relee al enfocar.
- Datos: `coleccionSesion(db, sesion, { grupo? })` en `src/datos/coleccion.ts`. El total sale del contenido (no
  es un 14 fijo) y una especie en dos estaciones cuenta una vez. Filtro Flora / Fauna por `grupo`; `porGrupo` da
  los contadores de cada filtro. Una especie no descubierta solo trae `id_especie`, `grupo` y `estaciones`
  («Por descubrir · Visita la estación 03» sale de `estaciones[0]`). `grupo` puede ser `null` solo en una sesión
  que empezó con contenido anterior a la migración 002: se muestra sin grupo.
- Orden de la lista: primero las descubiertas y luego las por descubrir; en cada bloque, por la primera estación
  (`orden`) donde aparece la especie y luego por `id_especie`. «Visita la estación 0N» usa un espacio sin corte
  (U+00A0) para que el número no quede solo en otra línea.
- Ajustes → Desarrollo (solo `__DEV__`) muestra la escala de letra actual (`fontScale`, 4 decimales, en vivo):
  la Colección pasa a 1 columna desde 1,25 (Android entrega 1,3 como 1,2999999). También muestra «Contenido
  instalado: versión N» y el botón «Buscar contenido nuevo», que ignora el intervalo de 1 hora y deja el resultado
  en texto con ícono (instalada, al día o error con su causa); ver `02_datos_locales.md` (actualización de contenido).

### Ficha de especie (HU07) — `/especie/[id]`

- Se abre desde la Colección (tarjetas descubiertas) o desde una Estación (tarjetas de especies). `id` es el
  `id_especie`; si no es un entero (`abc`, `3.5`, vacío) se trata como inexistente sin consultar.
- Botón «Volver» visible: vuelve a la pantalla de origen (`router.back()`); si se entró directo, a la Colección.
- **Descubierta:** encabezado ilustrado con `Hexagono` grande: la imagen (recortada a la forma) con su licencia
  visible debajo («Imagen: …»), o, sin imagen, la hoja (flora) / la huella (fauna) como en la Colección; chips
  «FLORA»/«FAUNA» (se omite si `grupo` es `null`) y «✓ Descubierta»; nombre común (Oswald) y científico (cursiva);
  «Dónde verla» con **todas** las `estaciones` donde aparece, una línea por estación: «Estación 02 · Flora local»
  (espacio sin corte U+00A0 entre «Estación» y el número); «Hábitat» = `lugar_observacion` (**se oculta** si es
  `null`); descripción; estado de conservación en un recuadro con ícono + texto (si es `null`: **«Por validar con
  fuente oficial»**, no se oculta).
- **No descubierta** (enlace directo): ningún dato de la especie (ni nombre, ni grupo, ni descripción); hexágono
  punteado con «?», «Aún no descubres esta especie», «Visita la estación 0N para descubrirla.» (primera estación por
  `orden`, U+00A0 antes del número) y `BotonHex` «Ir a Escanear» al pie. Al volver se relee: si ya se visitó la
  estación, aparece la ficha completa.
- **`null`** (id de otra versión o inexistente): «No encontramos esa especie» con botón «Volver».
- Estados de carga («Abriendo la ficha…») y error («No pudimos abrir la ficha. Intenta de nuevo.» + «Reintentar»).
- Datos: `fichaEspecie(db, sesion, id)` en `src/datos/coleccion.ts`.
- Imágenes: el contenido de prueba no trae imágenes y aún no existe el mapa archivo → recurso empaquetado de
  `contenido/imagenes/`; mientras tanto la pantalla pasa `imagen: null` (la vista ya admite imagen + licencia).

### Guías de las estaciones — `/guia-estacion/[id]` y `/guia-estacion/[id]/[codigo]` (20 y 21/12/2026)

- Cada estación de la 1 a la 7 tiene botones bajo su texto, uno por guía (prop `guias` de `VistaEstacion`; testIDs
  `estacion-guia-<id>`). Son pantallas de **consulta**: no dan sellos, no cuentan para el pasaporte, el porcentaje ni las
  insignias, no exigen sesión y no registran nada del visitante. Todo es local y sin conexión.
- Guías propias (`src/dominio/guias/`): EST-01 `agua` (ciclo del agua y especies del agua), EST-02 `flora`, EST-03 `fauna`,
  EST-04 `hidro`, EST-05 `quilaco`, EST-06 `santabarbara`, EST-07 `parque`. Además, en EST-03 se abre la Guía de aves del
  embalse (antes en la Colección; `/guia-aves`) y en EST-07 la Guía de servicios (`/guia-servicios`).
- El botón de cada guía propia abre su lista en `/guia-estacion/[id]`. Si se abre una ficha directamente
  sin historial, «Volver» lleva a esa misma lista. Agregar `/index` haría que el enrutador lo leyera como código de ficha.
- Lista: título, introducción y los grupos de la guía. Un grupo puede ser una **secuencia** (`secuencial`: filas con número,
  «Etapa N», «Paso N» o «Hito N» según su `unidad`; con `ciclo` la última vuelve a la primera y `cierre` es la frase final)
  o una colección sin orden. Cada fila (≥ 44 pt) lleva miniatura si hay foto, ícono, título y subtítulo. Al final, la nota
  de fotos y las fuentes.
- Ficha: foto opcional, chip («Etapa N de M» en una secuencia; el grupo
  en los demás), secciones con títulos («Qué ocurre», «En el Biobío»…; una puede ser destacada), datos (familia, estado
  UICN con su fuente, nombre científico), etiquetas, botón «Siguiente» solo en secuencias (en un ciclo, la última vuelve al
  inicio; en una secuencia lineal no hay) y fuentes tocables. Un código inexistente muestra «No encontramos esa ficha» y una
  guía inexistente, «No encontramos esa guía».
- Datos: `src/dominio/guiasEstacion.ts` (tipos y ayudas); fotos en `movil/assets/guias/` (`src/datos/imagenesGuias.generado.ts`,
  créditos en `src/dominio/creditosGuias.generado.ts`); textos en inglés en `src/idiomas/guias.json`. Fuentes y créditos en
  `docs/fuentes/README.md`. Las guías se redactan en `contenido/guias/fuentes_guias/<id>.json` y se componen con los guiones
  de `contenido/guias/`.

### Guía de aves del embalse — `/guia-aves` y `/ave/[codigo]` (19/12/2026)

- Se abre con el botón **Guía de aves del embalse** de la estación 3 «Fauna local» (antes estaba en la Colección). Pantalla de **consulta**: las
  100 especies de la 1ª Guía de Aves del embalse Angostura (Colbún, 2023; listado confirmado por el equipo). No se
  coleccionan, no cuentan para el pasaporte, el porcentaje ni las insignias (RN06, RN07 y CP-06 no cambian), no exigen
  sesión y no registran nada del visitante. Todo es local y funciona sin conexión.
- Lista agrupada en los 9 grupos de la guía, con miniatura, nombre común y científico (cursiva). Buscador por nombre
  común, científico, en inglés o familia, sin distinguir tildes; botón desplegable «Filtrar por grupo» (`≥ 44 pt`,
  `expanded` accesible) que oculta por defecto los chips de los 9 grupos más «Todas», los pliega al elegir y ofrece
  «Quitar filtro» cuando hay un grupo activo; contador «N especies» con
  región viva; estado vacío con texto. Cada fila es un botón (≥ 44 pt) con etiqueta «nombre, científico[, también en
  tu Colección]» y la indicación «Abre la ficha del ave».
- Ficha (`/ave/AVE-001`): foto, chips de grupo y «En tu Colección»
  (si es una de las 7 aves que también son especies de la Colección: Huala, Garza grande, Yeco, Martín pescador,
  Perdiz chilena, Turca y Churrín del norte), nombre común y científico, Familia / Orden / En inglés, descripción
  (extracto de Wikipedia en español, CC BY-SA 4.0), categoría UICN global (o «Sin categoría UICN en las fuentes
  consultadas») y la línea de fuentes. Un código inexistente muestra «No encontramos esa ave» con «Volver».
- Datos: `src/dominio/guiaAves.ts` y los archivos generados por `npm run aves:generar` desde
  `contenido/aves/aves_angostura.json` (que produce `contenido/aves/generar_aves.py`); fotos en `movil/assets/aves/`
  (≤ 300 KB cada una, RNF12; las 7 de la Colección usan su imagen ESP-xx). Fuentes en `docs/fuentes/README.md`.
- El asistente aparece en la ficha del ave (`/ave/`), no en la lista.

### Pasaporte (HU09, HU10, CU-09)

- Encabezado ilustrado con «MI PASAPORTE» en texto oscuro.
- **Avance** en una tarjeta: el porcentaje en texto grande («38 %», espacio sin corte U+00A0 antes de «%»),
  «N de M sellos» y cuánto falta («Te faltan 5 sellos para completarlo.» / «Te falta 1 sello…» /
  «¡Completaste tu pasaporte!»); debajo, una **barra segmentada de M segmentos** (uno por sello; llenos en
  naranja macizo, vacíos con contorno gris) con rol `progressbar` y `accessibilityValue {min: 0, max: M, now: N}`.
  N = estaciones con sello (visitadas o completadas); M = estaciones de la versión (no es un 8 fijo). Con letra
  grande el porcentaje y los textos se apilan.
- **Panal de sellos** (filas de 3 y 2, M hexágonos en orden del recorrido), estado por forma **y** texto:
  obtenido = color de la paleta, número y ✓, «OBTENIDO»; completada = además ★ y «COMPLETADA»; siguiente =
  blanco con borde naranja grueso, huellas y «SIGUIENTE»; pendiente = blanco con borde punteado y «PENDIENTE».
  La marca (✓, ★, huellas) va **junto al número, dentro del hexágono**: en la esquina de la caja quedaba encima de
  la punta del sello de la fila de arriba.
- **Estampado:** al mostrarse el Pasaporte, cada sello obtenido que el visitante aún no había visto hace una vez un
  «estampado» (escala 1,3 → 1 y opacidad 0 → 1, 400 ms). Al abrir la app no se anima nada: la primera vez que el
  Pasaporte se muestra en esa ejecución, los sellos que ya tenía la sesión se dan por vistos, salvo los obtenidos
  en esa misma ejecución antes de abrirlo (los avisa el lector), que sí se estampan. La marca vive solo en memoria
  (`src/estado/sellosVistos.ts`); con «reducir movimiento» el sello aparece directo. Nunca bloquea los toques.
- Tocar un sello **con sello** abre su estación (`/estacion/<codigo>`). Tocar uno **pendiente o siguiente no la
  abre**: muestra el mismo aviso del Mapa («Escanea el código de esta estación» + «Ir a Escanear»), que se cierra
  con ✕ o al salir de la pestaña.
- Etiqueta accesible de cada sello (rol `button`), con los textos del Mapa: «Estación 3, Fauna local, Sello
  obtenido» / «…, Sello obtenido y completada» / «…, Siguiente» / «…, Pendiente»; indicación «Abre la estación»
  o «Explica cómo obtener su sello».
- **Letra grande** (`fontScale` ≥ 1,25, que incluye el 1,2999999 de Android) o pantalla muy angosta (el hexágono
  no alcanza el tamaño mediano): el panal pasa a una **lista de una columna** (hexágono + «Estación N», nombre y
  chip de estado), igual que la lista del Mapa. Todo se desplaza; en iPad el ancho lo acota `anchoMaximoContenido`.
- Se relee al enfocar la pestaña, sin parpadeo de «Cargando» al volver; estados de carga («Cargando tu
  pasaporte…») y error («No pudimos mostrar tu pasaporte. Intenta de nuevo.» + «Reintentar»).
- Datos: `pasaporteSesion(db, sesion)` en `src/datos/consultas.ts`; insignias con `insigniasSesion(db, sesion)` en
  `src/datos/insignias.ts` (`obtenidas` de `total`; cada una con `condicion`, `progreso`/`umbral`, `obtenida` y
  `obtenida_en`).
- Ya no hay tarjeta «Jugar quiz»: desde el 19/12/2026 el quiz se juega dentro del desafío de cada estación.

### Quiz de práctica (ampliación de HU08) — `/quiz` (retirado el 19/12/2026)

- **Retirado:** la ruta `/quiz` y la tarjeta del Pasaporte se quitaron; el quiz vive dentro del Desafío de cada
  estación (ver «Desafío»). Lo que sigue se conserva como registro del diseño original.
- Modo aparte del desafío de la estación: **no** da sellos ni insignias, **no** escribe en SQLite, **no** genera
  eventos ni se sincroniza, y funciona sin conexión. Las preguntas salen de `assets/contenido/banco_preguntas.json`
  (ver `03_contenido.md`, banco de preguntas).
- Encabezado **celeste** «QUIZ DE PRÁCTICA» (texto oscuro) con botón «Salir del quiz», para distinguirlo del
  Desafío (naranja). Tres fases en la misma ruta; al salir y volver empieza en Configurar.
- **Configurar:** «Estaciones» («Todo el recorrido» o «Estación N · nombre», cada una con «N preguntas» de la
  dificultad elegida), «Dificultad» (Fácil · Medio · Difícil) y «Cantidad de preguntas» (5 · 10 · 15 · 20). Las
  cantidades que no alcanzan quedan «no disponible» (candado y texto, no solo color) y la elegida baja sola a la
  mayor que alcanza. «Hay N preguntas para esta elección.»; con menos de 5, el motivo escrito. `BotonHex`
  «Comenzar».
- **Jugando:** «Pregunta N de M» con barra segmentada; enunciado en la tarjeta hexagonal del Desafío y opciones en
  orden aleatorio (A, B, C…, ≥ 44×44 pt). El primer toque es la respuesta: se bloquean las opciones, se marca la
  correcta y la elegida si falló, y sube la hoja inferior con «¡Correcto!» o «No es la correcta», la explicación y
  «Fuente: …» («Continuar» la cierra y deja ver lo respondido). Luego
  «Siguiente pregunta» o «Ver resultado». El foco del lector va a «Pregunta N de M».
- **Resultado:** «N de M correctas», un mensaje siempre positivo sin comparar con nadie (RN07) y lo jugado
  («Todo el recorrido · Fácil»); «Jugar otra vez» (misma configuración, sorteo nuevo), «Cambiar opciones» y
  «Volver al pasaporte».
- Errores: «No pudimos cargar las preguntas del quiz.» si el banco empaquetado no es válido; si fallan las
  estaciones, mensaje con «Reintentar».
- **Azar sin repetir:** `armarQuiz` (`src/dominio/quiz.ts`) mezcla con Fisher-Yates y pone primero las preguntas que
  no salieron en las últimas partidas; el historial vive solo en memoria (`src/quiz/historial.ts`) y se pierde al
  cerrar la app.
- **Insignias (HU10, RN07, CP-08):** título «Insignias · N de M» (obtenidas de las de la versión). Tarjetas en un
  carrusel horizontal (en un teléfono de 360 dp caben dos y asoma la tercera); con letra ≥ 1,25, lista vertical.
  Cada tarjeta lleva un hexágono: **obtenida** = color de la paleta, ícono de cinta y «✓ Obtenida»; **por obtener**
  = blanco con contorno discontinuo gris oscuro, ícono de candado + «Por obtener · 2 de 3» y la condición («Visita 3 estaciones»).
  El progreso nunca pasa de la meta. Cada tarjeta es un botón con la etiqueta «Primeros pasos, Por obtener, 2 de 3,
  Visita 3 estaciones» y la indicación «Abre el detalle de la insignia». Sin rankings ni comparación con otros
  visitantes.
- **Detalle de una insignia** (modal): hexágono grande, nombre (recibe el foco del lector al abrir), estado,
  «Obtenida el 15 de noviembre de 2026» si está obtenida (fecha en el idioma elegido y en la zona del teléfono),
  descripción (se omite si repite la condición), «Cómo se obtiene» y «Tu avance» en texto y en barra segmentada
  (`progressbar` con `accessibilityValue`). El contenido se desplaza con letra grande; «Cerrar» queda fijo al pie;
  también se cierra con el botón atrás de Android. Al cerrar, el foco vuelve a la tarjeta.

### Ajustes

- «Idioma» muestra la selección actual y abre el mismo selector que Bienvenida. La preferencia pertenece
  al dispositivo y es independiente de la sesión, del consentimiento y de la versión del recorrido.
  La app incluye traducciones locales de interfaz, recorrido, preguntas y guías. Si llega un texto nuevo
  del panel sin traducción, se muestra el original hasta que la app incluya la nueva traducción.
  Se conservan nombres propios, créditos, textos de imágenes, mensajes del visitante y respuestas del servidor.
- Decisión de envío de datos (ver/cambiar) — HU12, RN09. Bajo el estado del envío, la decisión vigente en texto
  («Decidiste enviar datos anónimos de tu visita.» / «Decidiste no enviar datos. La app funciona igual.» / «Aún no
  decides si enviar datos anónimos de tu visita.») y el botón «Cambiar mi decisión», que abre el Aviso de datos con
  `?desde=ajustes`: al elegir guarda la decisión y vuelve a Ajustes (sin historial, sigue al mapa). Revocar detiene
  el envío: el sincronizador revisa el consentimiento antes de cada lote.
- Estado de sincronización (etapa 5): «X registros pendientes de envío» y botón «Enviar ahora».
- Privacidad → «Borrar mis datos de este teléfono» (HU14, CU-11). Se muestra con una visita activa.
  - El cuadro «¿Borrar los datos de esta visita?» advierte la pérdida del avance, las respuestas, las
    insignias y los datos pendientes de envío. Informa que, si hubo envío, también se solicitará la
    eliminación central y que, sin conexión, debe volver a abrirse la app con internet.
  - «Cancelar» cierra el cuadro. «Borrar esta visita» elimina los datos locales y reemplaza la pila por
    Bienvenida. Desde allí se puede comenzar un nuevo recorrido.
  - Bienvenida muestra un resumen (`AvisoBorrado`) que distingue simultáneamente solicitudes fallidas,
    pendientes y confirmadas, cada una con ícono y texto que empieza por la cantidad, también en singular
    («1 borrado no se pudo confirmar en el servidor.», «2 borrados pendientes en el servidor.», «1 borrado
    confirmado por el servidor.»). El aviso no
    muestra UUID, tokens, identificadores internos ni códigos HTTP, y anuncia los cambios con accesibilidad.
  - Tanto las confirmaciones como los fallos permanecen visibles —incluso ante confirmaciones posteriores,
    otros borrados locales, nuevas visitas o cierres de la app— hasta que el visitante pulsa el botón
    explícito «Entendido» (área táctil mínima de 48), que descarta únicamente los resultados finalizados
    del resumen mostrado sin afectar pendientes ni resultados concurrentes. Los avisos no bloquean el botón
    «Comenzar recorrido».
- Equipo del centro → «Reiniciar dispositivo» (HU20, CU-12, CP-19, CP-20). Se muestra **únicamente** cuando la
  bandera `EXPO_PUBLIC_MODO_EQUIPO_CENTRO` es exactamente `'1'` (en teléfonos propios de visitantes no se renderiza
  nada y la app no consulta el PIN). Navega a la pantalla dedicada `/reiniciar-dispositivo`:
  - Al abrir la pantalla (y al volver a primer plano) consulta en silencio `/api/v1/configuracion-centro` sin esperar
    el intervalo de una hora, con ETag (si no cambió, 304 sin datos): un PIN recién cambiado en el panel se toma solo,
    sin botón. Sin conexión sigue con el PIN guardado. «Acceso del personal» hace lo mismo.
  - Sin PIN recibido en `configuracion_local`, falla cerrado con un aviso claro y el botón «Actualizar configuración
    ahora» (consulta `/api/v1/configuracion-centro` ignorando el intervalo).
  - Ingreso del PIN numérico enmascarado (`secureTextEntry`, máximo 8 dígitos, sin autocompletar ni autocorrección).
    El PIN se borra del estado inmediatamente después de verificar, al salir de la pantalla y al pasar a segundo plano;
    un PIN validado deja de valer si la pantalla se cierra o pasa a segundo plano.
  - PIN incorrecto muestra los intentos restantes; el 5.º fallo bloquea el reinicio por 5 minutos (persistido en
    SQLite con resistencia a retrocesos de reloj), con ícono, tiempo restante y región viva `assertive`, manteniendo
    intacto el avance (CP-19).
  - Tras un PIN válido, cuenta los eventos pendientes de todas las sesiones locales. Si existen pendientes y al menos
    una sesión tiene consentimiento aceptado y URL configurada, advierte el conteo y ofrece «Sincronizar antes de
    reiniciar» (`enviarAhora()`, mostrando el estado y releyendo el conteo) junto a «Reiniciar sin sincronizar». Si hay
    pendientes sin consentimiento, solo advierte que se perderán sin usar la red (RN09).
  - Confirmación final explícita sobre lo que se borra (sesión, avance local y cola de eventos) y lo que se conserva
    (el contenido del recorrido). Al confirmar ejecuta el reinicio local, limpia avisos y sellos vistos en memoria,
    refresca la sesión y vuelve a Bienvenida únicamente mediante `<Redirect>` (sin `reset` ni `replace`, CP-20). Ante
    un error permanece en la pantalla mostrando el aviso. Nunca muestra hash, sal ni PIN en textos o etiquetas.
- Equipo del centro → «Acceso del personal» (fase 4b, P4). Misma condición que el reinicio. Navega a
  `/acceso-personal`: pide el PIN del centro con las mismas reglas (enmascarado, borrado al verificar, al salir y en
  segundo plano; bloqueo de 5 minutos tras 5 fallos) y luego ofrece «Abrir el panel en el navegador», que abre
  `<EXPO_PUBLIC_URL_API>/admin/` con `Linking.openURL`. El personal inicia sesión en el panel con su cuenta: la app no
  guarda ni envía credenciales. Sin URL configurada lo explica con ícono y texto y no abre nada.
- Acerca de (también fuera de desarrollo): tarjeta blanca con el logo de Colbún (`anchoLogo` × `altoLogo`),
  «Versión de la app: X» (`app.json`), «Contenido: versión N» (la más alta instalada), el aviso único del contenido
  («Contenido basado en fuentes públicas, pendiente de validación del Centro de Visitantes.») y el crédito del
  proyecto de título. Las fuentes de cada texto están en `docs/fuentes/README.md`.

### Avatar del pasaporte (opcional, 20/12/2026, `08_avatar.md`)

Todo depende de `EXPO_PUBLIC_AVATAR_ACTIVO=1` (`useAvatar().activo`): sin la bandera ninguna pantalla cambia y las
rutas `/avatar/*` redirigen a `/`. Necesita internet; el resto de la app sigue igual sin conexión. Sin burbuja del
asistente en estas rutas. Textos en español e inglés (`src/idiomas/interfaz.json`); el apodo es un nombre propio y
no se traduce.

- **Pasaporte → tarjeta «Tu avatar»** (después de Plumas y Gran Travesía; `TarjetaAvatar`). Sin avatar: «Guarda tu
  pasaporte en la nube para recuperarlo si cambias de teléfono.», «Es opcional y necesitas internet…» y «Crear mi
  avatar». Con avatar: foto del ave, apodo, estado con ícono y texto («Último respaldo: hoy a las 14:05» / «…: 17 de
  diciembre de 2026 a las 09:03», «Aún sin respaldo», «Respaldando…»), «Respaldar ahora» (toast «Listo: tu pasaporte
  quedó respaldado.»; error en la tarjeta con ícono y rol alert) y «Ver mi código». Si el teléfono no tiene el
  código, lo dice y no ofrece esos botones. Mientras carga no se dibuja.
- **Crear** (`/avatar/crear`, botón «Volver»): grilla de 6 aves con foto (`SelectorAvatar`, grupo de radio; la
  elegida con borde azul, fondo suave y «✓ Elegida»; 2 columnas con letra grande), apodo generado con «Otro nombre»,
  qué se guarda y el aviso del código, casilla propia «Entiendo y quiero guardar mi avance en la nube.» (RN09) que,
  con un ave elegida, habilita «Crear mi avatar» (fijo al pie). Éxito: reemplaza por `/avatar/codigo?nuevo=1`.
  Fallos con texto: «Necesitas internet para crear tu avatar…», «Demasiados intentos. Espera N minutos.», «Algo
  falló…».
- **Código** (`/avatar/codigo`): «Tu código de recuperación», el código en letra monoespaciada grande
  (seleccionable: mantener presionado para copiar; el lector lo deletrea por grupos), QR (`CodigoQr`), «Sácale una
  captura de pantalla o anótalo en un lugar seguro.» y la advertencia de que sin él no se recupera. Con `?nuevo=1`,
  casilla «Ya guardé mi código» que habilita «Listo» (vuelve al Pasaporte); sin `nuevo`, solo «Volver». No hay botón
  «Copiar» porque `expo-clipboard` no está instalado.
- **Bienvenida:** botón secundario «Ya tengo un pasaporte» bajo «Comenzar recorrido» → `/avatar/recuperar`.
- **Recuperar** (`/avatar/recuperar`): campo del código (mayúsculas, sin autocorrección; acepta minúsculas, espacios
  y guiones); el formato se valida antes de llamar al servidor. «Buscar mi pasaporte» → «¿ES TU PASAPORTE?» con foto,
  apodo, «5 estaciones visitadas · 3 superadas · 7 insignias · 9 plumas», «Gran Travesía superada» si aplica y
  «Respaldado el …»; «Sí, es mi pasaporte» importa (sesión nueva sin decisión de datos) y vuelve a Bienvenida, que
  redirige sola al Aviso de datos; «No es el mío» vuelve al campo. «Escanear mi código» abre la cámara (expo-camera, en la
  misma pantalla, sin tocar el lector de estaciones): un QR con formato de código llena el campo y busca solo; otro QR
  muestra «Este QR no es un código de recuperación.» sin llamar al servidor. Sin permiso lo pide; bloqueado ofrece
  «Abrir ajustes del teléfono»; «Escribir el código» vuelve al campo. «Leer desde una foto» abre la galería
  (expo-image-picker) y lee el QR de la imagen (`scanFromURLAsync` de expo-camera); sin código válido lo avisa.
- **Código** (`/avatar/codigo`): «Guardar o enviar la imagen» captura el código y su QR como PNG
  (react-native-view-shot) y abre la hoja de compartir del sistema (expo-sharing): Fotos, Drive, WhatsApp o correo.
  Sin dependencias nuevas; la app no escribe directo en la galería (expo-media-library no está instalado).
- **Ajustes → «Tu avatar»** (solo con avatar): «Ver mi código» y «Borrar mi avatar de la nube» con confirmación que
  explica que se borra el respaldo del servidor y no se puede deshacer; sin conexión lo dice y no borra. Si la nube
  ya no reconoce el código (401/404), la app olvida el avatar en este teléfono y lo explica.

## Reglas de interfaz (todas las pantallas)

- Español de Chile con tuteo e inglés. Frases cortas, sin jerga técnica para el visitante.
  El español es el original. Las traducciones se incluyen en `movil/src/idiomas/` y se aplican al mostrar
  el texto. El dominio sigue usando los mismos códigos, opciones, respuestas correctas y reglas.
  Los textos libres del visitante se muestran literalmente. Al cambiar contenido, ejecutar desde `movil/`
  `npx jest src/idiomas --runInBand` y revisar las frases que combinan datos y etiquetas.
- No desactivar el escalado de fuente del sistema (`allowFontScaling` por defecto); las pantallas deben
  funcionar con texto al 200 % (RNF06) usando `ScrollView` y sin alturas fijas en textos.
- `accessibilityLabel` y `accessibilityRole` en todos los controles de los flujos críticos (TalkBack/VoiceOver).
- Contraste mínimo 4,5:1 con los colores del tema.
- Sin animaciones obligatorias; nada que invite a caminar mirando la pantalla.
- Orientación vertical en teléfono; en iPad, el contenido centrado con ancho máximo legible.
