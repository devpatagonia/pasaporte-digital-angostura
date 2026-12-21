# 07 · Sistema de diseño de la interfaz (versión 2)

Complementa `01_pantallas.md` (qué muestra cada pantalla) y `04_marca.md` (colores y logo).
Este archivo define **cómo se ve y se siente** la app. Se aplica desde la etapa 2.

**Versión 2 (02/11/2026):** adopta la propuesta visual del usuario (`docs/referencias/propuesta-gerald/`,
16 pantallas) **adaptada** a la marca de Colbún, a RNF06 y a las reglas de negocio. Las referencias muestran la
dirección; donde chocan con este archivo, **manda este archivo** (ver §9). Las pantallas Bienvenida y Aviso de
la etapa 1 se rehacen con este estilo en la etapa 2.

## 1. Principios

1. **El hexágono es el sello.** Es la forma que une la app: sellos del pasaporte y del mapa, insignias, íconos
   de especies, marco del escáner y botón principal. Se usa con intención, no como adorno en todo.
2. **Paisaje ilustrado.** Ilustraciones vectoriales simples (cielo, cerros, embalse) hechas con
   `react-native-svg`, en colores de la paleta. Toda ilustración de relleno lleva la etiqueta
   «ilustración provisional» hasta tener imágenes reales con licencia. **Excepción:** la Bienvenida usa el fondo y
   la mascota entregados y autorizados por el Centro (`04_marca.md`), sin la etiqueta y sin texto encima. Su saludo
   «¡Te damos la bienvenida!» va centrado: segunda excepción de alineación, junto con «ESCANEAR».
3. **Una acción principal por pantalla.** Un solo botón hexagonal destacado (`BotonHex`). Lo demás es
   secundario o de texto. Excepción obligatoria: el Aviso de datos (§5).
4. **Legible al sol y para todas las edades.** Texto oscuro sobre fondo claro, tamaños generosos, objetivos
   táctiles grandes. El público incluye niños, adultos mayores y grupos escolares.
5. **El pasaporte se siente como un pasaporte.** Sellos, progreso visible y pequeñas celebraciones.
6. **La interfaz muestra los datos, no los inventa.** Nombres, temas, número de estaciones, especies,
   opciones de desafío e insignias salen del contenido (JSON). Ningún texto de las referencias se copia como
   dato (p. ej. «Energía», «5 min», «2 de 5»).
7. **Coherencia antes que creatividad.** Cada pantalla se arma con los componentes de `src/ui/`.

## 2. Tokens (únicos valores permitidos)

Todo color, espaciado, radio, tipografía, sombra y duración sale de `movil/src/tema/`. **Prohibido** escribir
valores sueltos (`'#3C6CB1'`, `padding: 13`, `fontSize: 17`) en pantallas o componentes.

Tokens existentes: `colores` (roles de interfaz), `espaciado` (xs 4, sm 8, md 16, lg 24, xl 32),
`radio` (sm 8, md 12, lg 20), `tactilMinimo` (44), `tipografia` (titulo, subtitulo, cuerpo, pequeno).

Tokens que se agregan en la etapa 1 (en `src/tema/`, sin colores nuevos fuera de la paleta):

| Token | Valor | Uso |
|---|---|---|
| `espaciado.xxl` | 48 | Separación de bloques grandes en Bienvenida y Pasaporte |
| `radio.completo` | 999 | Chips de estado, avatares de insignia |
| `tipografia.boton` | 17, peso 600 | Texto de botones |
| `tipografia.etiqueta` | 13, peso 600, `letterSpacing` 0.3 | Chips de estado, etiquetas sobre tarjetas |
| `tipografia.cifra` | 34, peso 700 | Números destacados («3 de 8») |
| `elevacion.tarjeta` | sombra suave (iOS `shadowOpacity` 0.08, radio 8, offset 0/2; Android `elevation` 2) | Tarjetas |
| `elevacion.flotante` | sombra media (0.14 / 12 / 0,4; Android 6) | Botón de escanear, modales |
| `duracion.rapida` / `.media` / `.celebracion` | 150 / 250 / 600 ms | Animaciones |
| `altoBoton` | 48 | Alto mínimo de `Boton` |
| `anchoMaximoContenido` | 640 | Ancho máximo legible, centrado en tablet |
| `opacidad.presionado` / `.deshabilitado` | 0.85 / 0.5 | Estados de controles |
| `tamanoIcono.normal` / `.grande` | 24 / 48 | Íconos en botones y listas / en estados vacíos y destacados (nunca números sueltos) |
| `colores.sombra` | `#000000` | No es de marca; **solo** para sombras (`elevacion`) |
| `colores.transparente` | `'transparent'` | Utilitario, no es de marca; bordes que no se ven (p. ej. `Boton` primario) |
| `grosorBorde.fino` / `.grueso` | 1 / 2 | Bordes de tarjetas y marcadores / de controles (botones) |
| `anchoLogo` / `altoLogo` | 192 / `round(192 × 448 ÷ 1552)` ≈ 55 | Tamaño del logo de Colbún (`assets/marca/logo.png`) |

Tokens nuevos de la versión 2:

| Token | Valor | Uso |
|---|---|---|
| `tipografia.display` | Oswald 600–700 (`@expo-google-fonts/oswald`), tamaños 28 / 34 / 40 | Solo títulos cortos y cifras (§3) |
| `colores.cielo` / `colores.cieloClaro` | derivados **solo decorativos** del celeste de Colbún (p. ej. `#BFE3F5` / `#E8F4FB`) | Fondo de ilustraciones; nunca bajo texto blanco |
| `colores.cerro1` / `cerro2` | `verde` y `verdeComp` de la paleta (con opacidad si hace falta) | Cerros de las ilustraciones |
| `colores.oscuroEscaner` | `#1A1A1A` (= `texto`) | Fondo del escáner |
| `hexagono.pequeno` / `.mediano` / `.grande` | 48 / 88 / 120 de ancho | Íconos de especie, sellos del mapa, sellos del pasaporte |
| `sombraForma` | desplazamiento 3, opacidad 0,16 (`src/tema/elevacion.ts`) | Profundidad de `Hexagono` y `BotonHex`: copia translúcida de la forma desplazada hacia abajo (la sombra de `elevacion` no se ve en formas SVG en Android). Los hexágonos no llevan contorno negro: sin borde o `grosorBorde.fino` del token `borde` (excepciones documentadas en §5, punto 03: borde blanco grueso del sello obtenido y borde naranja de «Siguiente») |
| `interlineadoDisplay` | 1,15 × tamaño (`src/tema/tipografia.ts`) | Interlineado de `tipografia.display` (Oswald): 28→32, 34→39, 40→46 |
| `anchoLogoCompacto` / `altoLogoCompacto` | 160 / `round(160 × 448 ÷ 1552)` ≈ 46 (`src/tema/espaciado.ts`) | Logo de Colbún de Bienvenida, para que la pantalla quepa sin desplazar |
| `anchoMaximoLogoCompacto` | `'60%'` | Tope del logo de Colbún como fracción del ancho de la tarjeta de Bienvenida |
| `anchoLogoCentro` / `altoLogoCentro` / `anchoMaximoLogoCentro` | 240 / `round(240 × 233 ÷ 667)` ≈ 84 / `'80%'` | Logo Angostura del Biobío sobre el cielo de la Bienvenida; en teléfonos angostos se achica sin deformarse |
| `anchoMinimoTableta` | 600 | Ancho de ventana desde el que `FondoPaisaje` usa el fondo de tableta (3:4) en vez del de teléfono (9:16) |
| `altoMinimoMascota` / `altoMaximoMascota` / `proporcionMascota` | 96 / 200 / 457 ÷ 323 | Mascota de la Bienvenida: bajo 96 pt no se dibuja; nunca pasa de 200 pt (el sobrante queda como cielo) |
| `anchoMinimoNombreFila` | 96 (× escala de letra) | Ancho base del nombre en `FilaEstacion` (la palabra más larga, «hidroeléctrico», en cuerpo 16): bajo él, el chip baja bajo el nombre en vez de partir palabras |
| `duracion.asomo` | 400 ms | La mascota sube una vez desde detrás de la tarjeta (sin bucle; sin animación con reducir movimiento) |
| `altoMinimoIlustracion` | 64 | Alto mínimo de una banda de ilustración elástica; por debajo se oculta (decorativa, se anuncia como oculta al lector) |
| `escalaMaximaDisplay` | 1,5 | Tope de ampliación del texto del sistema en `Titulo` con `display` (Oswald), que aplica `maxFontSizeMultiplier` y escala la holgura hasta ese tope. El texto de lectura (`Texto`, `Titulo` sin `display`) **no** se limita (RNF06) |
| `escalaMaximaCifraSelloPequeno` | 1,2 | Tope de la cifra de un sello pequeño (48: lista del Mapa y del Pasaporte). A 1,5 desbordaba el hexágono y la marca de estado la tocaba al 200 % (auditoría visual de la etapa 6, I4). En la lista del Pasaporte la marca va fuera de la forma, en la esquina, como en la del Mapa. La cifra se repite en la etiqueta accesible y el nombre de la fila crece sin tope |
| `altoBarraProgreso` | 12 | Alto de los segmentos de `BarraProgreso` (sin texto dentro) |
| `anchoTarjetaInsignia` | 148 | Ancho de cada tarjeta del carrusel de insignias del Pasaporte (en 360 dp caben dos y asoma la tercera); el alto crece con el texto |
| `duracion.estampado` / `escalaEstampado` | 400 ms / 1,3 (`src/tema/duracion.ts`) | «Estampado» de un sello nuevo del Pasaporte: escala 1,3 → 1 y opacidad 0 → 1 |
| `duracion.notificacion` / `duracionMinimaNotificacion` | 7000 / 6000 ms (`src/tema/duracion.ts`) | Tiempo visible de `Notificacion` y su piso: si se cierra sola, nunca antes de 6 s |
| `altoMaximoHoja` | `'85%'` (`src/tema/espaciado.ts`) | Alto máximo de `HojaRetroalimentacion`; deja ver arriba la pantalla de origen y el cuerpo se desplaza si no cabe |
| `holguraDisplay` | 0,1 × tamaño (`src/tema/tipografia.ts`) | Margen arriba y abajo de `Titulo display`, para que Oswald no recorte tildes ni letras que bajan; crece con el texto del sistema |
| `reboteEstampado` / `rotacionEstampado` | 2 / 12° (`src/tema/duracion.ts`, Fase 4b) | Rebote (`Easing.back`) y giro inicial del «estampado»: el sello cae torcido, baja un poco de su tamaño y se endereza |
| `escalaPresionado` | 0,97 (`src/tema/duracion.ts`) | Botones y tarjetas tocables mientras se presionan (cambio instantáneo, junto con `opacidad.presionado`) |
| `confeti` (`piezas` / `tamanoPieza` / `alcance`) | 12 / 10 / 64 pt (`src/tema/duracion.ts`) | Ráfaga de confeti de una insignia nueva y del diploma |
| `escalaBrillo` | 1,8 (`src/tema/duracion.ts`) | Halo amarillo (decorativo) que se expande y apaga detrás de la marca de una insignia nueva |
| `pausaVibracion` | 150 ms (`src/tema/duracion.ts`) | Pausa entre los dos golpes de la vibración de una insignia |

Reglas de color (resumen de `04_marca.md`, ajustadas a la versión 2):
- **Naranja `acento` (`#E09B2D`) = sello, botón principal y elemento activo**, siempre con **texto e íconos
  oscuros** `#1A1A1A` (7,37:1). **Prohibido** el naranja intenso de las referencias (≈ `#F26B1F`) y el texto
  blanco sobre naranja (2,36:1).
- **«Sello obtenido»:** el **hexágono naranja** es el sello (mapa, pasaporte). El **chip de texto «Sello obtenido»**
  (lista del mapa, Estación) va en **azul** `primario` con ✓ y texto: el texto necesita ≥ 4,5:1 y el naranja sobre
  blanco solo da 2,36:1; el azul cumple además el contraste de gráficos ≥ 3:1 (RNF06). Son dos señales distintas
  del mismo hecho, a propósito.
- **Azul `primario`** = enlaces, íconos de información, sellos de estaciones y texto blanco sobre azul (5,29:1).
- Sellos obtenidos del pasaporte con colores de la paleta (azul, verde, verde complementario, celeste,
  naranja): con **azul o gris → número blanco**; con verde, celeste o naranja → **número oscuro**. Nada de
  índigo ni colores fuera de la paleta.
- Títulos sobre cielo o ilustración: **texto oscuro**. El texto blanco solo va sobre azul, gris u `oscuroEscaner`.
- **Verde complementario** = «Completada/Correcta» (ícono + texto). `error` = «Incorrecta» (ícono + texto) en las
  opciones. Excepción (12/12/2026): la banda de «No es la correcta» de `HojaRetroalimentacion` es **naranja** `acento`
  con texto oscuro: acertar no es requisito (RN03) y el rojo `error` queda para errores reales.
- Lima y amarillo: solo decorativos (sol, confeti).
- Solo tema claro (`"userInterfaceStyle": "light"`), salvo el escáner, que es oscuro por la cámara.

## 3. Tipografía y texto

- **Títulos cortos y cifras:** Oswald (licencia SIL Open Font License; registrar en `docs/fuentes/README.md`),
  cargada con `expo-font` antes de ocultar el splash; si falla la carga, se usa la fuente del sistema. Se
  permite MAYÚSCULAS solo en títulos de hasta ~5 palabras («MI PASAPORTE», «CICLO DEL AGUA»).
- **Texto de lectura, botones secundarios, listas y etiquetas:** fuente del sistema, en tipo oración.
  Nunca párrafos en mayúsculas ni en Oswald. Esto incluye los nombres de grupo «Flora» y «Fauna» (mayúscula
  inicial, nunca «FLORA»/«FAUNA») en chips, tarjetas y fichas.
- **Títulos de pantalla vs. de sección:** el título de cada pantalla (y el nombre de la estación o de la especie)
  va en Oswald (`Titulo display`). Los títulos de sección dentro de una pantalla («Sellos de estaciones»,
  «Insignias · N de M», «Estaciones», «Especies de esta estación») van en la fuente del sistema, en negrita
  (`Titulo` sin `display`), también en la Estación.
- Mínimo **16** para lectura; **14** metadatos; **13** etiquetas.
- **Nunca** desactivar `allowFontScaling`. Nada de alturas fijas en contenedores con texto: deben crecer.
  Probar con el texto del sistema al máximo (RNF06): no se corta ni se superpone. (Las referencias tienen
  superposiciones, p. ej. «Por descubrir / Bloqueada»: no se deben repetir.)
- Máximo ~60 caracteres por línea en textos largos.
- Tono: tuteo, frases cortas, positivo y claro. Errores: qué pasó y qué hacer.

## 4. Componentes base (`movil/src/ui/`)

Cada componente: un archivo, props tipadas, solo tokens, `accessibilityRole` y `accessibilityLabel`
correctos, prueba con React Native Testing Library. Se exportan desde `src/ui/index.ts`.

| Componente | Descripción | Reglas clave |
|---|---|---|
| `Pantalla` | Contenedor con `SafeAreaView`, fondo y `ScrollView` opcional. La prop `fondo` recibe un fondo decorativo a pantalla completa (p. ej. `FondoPaisaje`), también bajo las áreas seguras | Margen lateral `espaciado.md`; respeta áreas seguras. Con `fondo`, el pie es transparente mientras no haya contenido desplazándose detrás; si lo hay, toma fondo blanco y borde. Ningún texto va directo sobre el fondo |
| `Boton` | Variantes `primario` (azul, texto blanco), `secundario` (borde azul, texto azul), `texto` y `acento` (naranja `acento`, **texto oscuro**, nunca blanco; para la acción principal de un formulario o pantalla sin cámara, p. ej. «Abrir» en Ingresar código, «Ingresar código» sin permiso de cámara; en el resto de la app la acción principal es `BotonHex`) | Alto ≥ 48 (≥ `tactilMinimo`), `radio.md`, estado deshabilitado y cargando, retroalimentación al presionar (opacidad o escala 0.97) |
| `Titulo` / `Texto` | Envuelven `Text` con las variantes de `tipografia` | `Titulo` usa `accessibilityRole="header"` |
| `Tarjeta` | Superficie blanca, `radio.lg`, `elevacion.tarjeta`, padding `espaciado.md` | Si es tocable: `Pressable` con rol `button` |
| `ChipEstado` | Estado de estación: `pendiente` ○, `visitada` ✓, `completada` ★ | **Ícono + texto siempre**, nunca solo color (RNF06) |
| `BarraProgreso` | Barra **segmentada** (un segmento por unidad, p. ej. por sello); el texto «3 de 8» va al lado | `accessibilityRole="progressbar"` con `accessibilityValue`; llenos macizos y vacíos con contorno (forma, no solo color) |
| `Sello` | Sello circular de una estación en el pasaporte: obtenido (naranja con borde, número e ícono) o vacío (borde punteado gris) | Animación de «estampado» al obtenerlo (ver §6) |
| `TarjetaInsignia` (antes `InsigniaVista`) | Insignia obtenida o por obtener con nombre, estado y condición (`disposicion` `carrusel` o `lista`); `HexagonoInsignia` y `EstadoInsignia` se reutilizan en el detalle | Por obtener: ícono de candado + «Por obtener · 2 de 3» y contorno discontinuo `pendiente`, no solo gris; botón con etiqueta «nombre, estado, progreso, condición» |
| `ModalInsignia` / `SeccionInsignias` | Detalle de una insignia (Modal de React Native) y la sección del Pasaporte que arma el carrusel o la lista y abre el detalle | Foco del lector al título al abrir y de vuelta a la tarjeta al cerrar; «Cerrar» visible y `onRequestClose` |
| `ImagenContenido` | `expo-image` con relación de aspecto fija (16:9 en Estación; 1:1 en Ficha de especie), `radio.lg`, sin pie de crédito visible desde el 21/12/2026 (decisión del usuario; el crédito queda en los datos y en `docs/fuentes/README.md`), estado de carga y estado de error/respaldo con ícono + texto (nunca solo color) | `accessibilityRole="image"` y `accessibilityLabel` = `texto_alternativo` del contenido; nunca consulta la red; respeta reducir movimiento; `Hexagono` queda solo para el ícono de respaldo de especies sin imagen |
| `EstadoVacio` | Ícono grande, título y una acción | Para colección vacía, pasaporte sin sellos, etc. |
| `MensajeError` | Ícono + texto en color `error` + acción para reintentar | Nunca solo un color rojo |
| `Cargando` | Indicador centrado con texto | Para cargas > 300 ms |

Componentes nuevos de la versión 2:

| Componente | Descripción | Reglas clave |
|---|---|---|
| `Hexagono` | Polígono SVG de 6 lados con relleno, borde y contenido centrado | Base de sellos, íconos e insignias. Si es tocable, área ≥ 44 × 44 |
| `BotonHex` | Botón principal con forma de hexágono alargado, ícono en hexágono a la izquierda y «›››» | Fondo `acento` con **texto oscuro**; alto ≥ 56; estados deshabilitado y cargando; rol `button` |
| `BarraPestanas` | 5 pestañas (Mapa, Colección, **Escanear** central destacado en hexágono, Pasaporte, Ajustes) | Ícono + texto en todas; la activa con color **y** peso de texto distinto. **Excepción a RNF06 (texto al 200 %):** la etiqueta visible de cada pestaña crece hasta **1,3×** (`escalaMaxima`, antes se encoge al ancho) y va en una sola línea, para que las 5 quepan en teléfono; compensa que cada pestaña lleva `accessibilityLabel` completo (el título entero, p. ej. «Colección»), que el lector de pantalla lee sin recortes. Se oculta con el teclado abierto (`tabBarHideOnKeyboard`) |
| `Ilustracion` | Paisaje SVG (cielo, cerros, embalse, sol, nubes) con variantes por pantalla | Decorativa: `accessible={false}`; etiqueta «ilustración provisional» visible |
| `EncabezadoIlustrado` | Ilustración arriba + botón atrás circular blanco + (opcional) acción a la derecha | Botones de 48 × 48 con etiqueta accesible. `etiquetaIlustracion="pie"` pone «Ilustración provisional» debajo del dibujo (sobre blanco) para que un `flotante` grande no la tape con letra al 200 % (Ficha de especie); `"ninguna"` la omite cuando la pantalla muestra una foto real con su crédito (Ficha y Estación con imagen). `cedeConLetra` (Estación): con letra normal no cambia; con letra mayor la ilustración pierde alto en proporción (se recorta el cielo) y desde `escalaTextoSinIlustracion` o bajo `altoMinimoIlustracion` no se dibuja, para que el aviso de logros quepa sobre el pie al abrir |
| `BandaElastica` | Banda decorativa sin alto propio: toma el alto libre de una columna (hasta `altoMaximo` o `proporcionMaxima`) y pasa su medida al contenido, que va en una capa absoluta | Lo primero que cede: bajo `altoMinimo` no dibuja nada. La capa absoluta no aporta alto, así que la banda vuelve a medirse si otro elemento crece. La usan `EncabezadoIlustrado` y `MascotaAsomada` |
| `FondoPaisaje` | Paisaje entregado por el Centro a pantalla completa (Bienvenida), versión de teléfono o de tableta según `anchoMinimoTableta`, recortado para cubrir | Decorativo: oculto al lector, sin toques, sin texto encima; mientras carga se ve `cieloClaro` |
| `SelectorIdioma` | Globo y texto bilingüe en Bienvenida, fila con el idioma actual en Ajustes | Hoja inferior desplazable con dos opciones de selección única, cierre y botón «Aplicar / Apply». Foco en el título al abrir. Respeta reducir movimiento. |
| `MascotaAsomada` | Mascota del Centro asomada sobre la tarjeta de Bienvenida, del mayor tamaño que cabe en su `BandaElastica` | Decorativa (oculta al lector). Entre `altoMinimoMascota` y `altoMaximoMascota`; sube una vez (`duracion.asomo`), sin animación con reducir movimiento |
| `FichaDato` | Par «etiqueta / valor» (Especies · 3, Sello · Obtenido); el valor puede ser una lista (una línea por elemento) | Valor en Oswald; con `largo` (nombres de estación, hábitat) va en fuente del sistema sin tope de escala (§3: Oswald solo para valores cortos); solo datos que existen en el contenido |
| `OpcionDesafio` | Opción con letra en hexágono (A, B, C…) | Estados: normal, elegida, correcta (✓ + «Correcta»), incorrecta (✕ + «Tu respuesta») |
| `SelloPasaporte` / `PanalSellos` | Sello hexagonal del Pasaporte (número, marca y estado en texto) y su disposición en panal (filas de 3 y 2) | Estado por forma y texto; tocable con etiqueta «Estación N, nombre, estado»; `Hexagono` admite un `ancho` calculado |
| `Chip` | Filtro o etiqueta (Todas · Flora · Fauna; «✓ Descubierta») | Seleccionado con color **y** borde/peso; alto ≥ 44 si es tocable; la etiqueta admite un ícono decorativo (`icono`, por defecto en `primario`) siempre junto al texto |
| `SeccionEnvioDatos` | Sección «Envío de datos» de Ajustes (HU13), presentacional: la pantalla le pasa lo que entrega `useSincronizacion()`. Estado con ícono + título + detalle («Al día», «Enviando…», «Sin conexión, se reintentará», «Envío desactivado (no aceptaste el envío de datos)»; error permanente: «No pudimos enviar tus datos.» + «Se intentará de nuevo al abrir la app.», sin datos técnicos); contadores Pendientes / Enviados / Rechazados; «Último envío: hoy a las 14:05» (o la fecha larga, o «Aún no se envió nada»); aviso de rechazados en singular/plural; `Boton` «Enviar ahora» | Estado en región viva `polite` (en iOS se anuncia cada cambio, no al montar); íconos de estado solo gráficos (≥ 3:1) y el estado siempre en texto oscuro. «Enviar ahora» desactivado sin consentimiento y ocupado (`busy`) mientras envía, con el **motivo escrito debajo** y como `accessibilityHint`, no solo por la opacidad. Sin alturas fijas ni `numberOfLines` (prueba con `fontScale` 2) |
| `TarjetaPregunta` | Pregunta en tarjeta hexagonal blanca (puntas arriba y abajo) que crece con el texto y sube sobre la banda del encabezado; etiqueta corta (estación) + enunciado | Extraída de `VistaDesafio` (12/12/2026) para reutilizarla en el Quiz; forma SVG a la medida del contenido, borde fino `borde` y `sombraForma`; sin alto fijo |
| `HojaRetroalimentacion` (antes `RetroalimentacionRespuesta` en línea, 12/12/2026) | Hoja inferior (Modal transparente) que sube al responder un Desafío o una pregunta del Quiz. Arriba, **banda del veredicto**: `completada` (verde complementario) con hexágono blanco y ✓ oscuro + «¡Correcto!», o `acento` (naranja) con ✕ oscuro + «No es la correcta», en `Titulo display pequeno` **oscuro** (5,20:1 / 7,37:1; nunca blanco). Debajo, la correcta con su letra si falló, la explicación completa, «Fuente: …» (Quiz) y, en el Desafío, las insignias ganadas (`AvisoLogros`). Al pie, `Boton` primario «Continuar» y, opcional, una acción de borde («Intentar de nuevo» en el Desafío). `RetroalimentacionRespuesta.tsx` queda solo con los textos (`TEXTO_CORRECTO`, `TEXTO_INCORRECTO`, `textoFuente`, `anuncioRetroalimentacion`) | **Solo se cierra con un botón**: el velo no recibe toques y el atrás de Android equivale a «Continuar» (`onRequestClose`). Cerrada, las opciones siguen marcadas (✓ «Correcta» / ✕ «Tu respuesta») y la pantalla ofrece `Boton` de texto «Ver la explicación» para reabrirla. Banda + explicación son un solo elemento accesible (rol `alert`, etiqueta = todo el texto) que recibe el **foco del lector** al abrirse (`sendAccessibilityEvent` tras `duracion.media`); sin anuncio aparte ni región viva, para no leerlo dos veces. Ancho hasta `anchoMaximoContenido`, alto hasta `altoMaximoHoja` (85 %): si no cabe (letra al 200 %) se desplaza y los botones quedan fijos con el área segura inferior. Sube en `duracion.media` (`Animated`, driver nativo); con «reducir movimiento» aparece directa. La respuesta ya se guardó antes de abrirla (RN03, RN05 y CP-07 no cambian) |
| `Notificacion` / `ProveedorNotificaciones` (12/12/2026) | Notificación flotante (toast) para **confirmaciones**. `ProveedorNotificaciones` se monta en `src/app/_layout.tsx` alrededor del Stack y da `useNotificacion().notificar(…)` (un texto o `{ texto, tipo, persistente }`) a cualquier pantalla; sin proveedor no hace nada. Una a la vez (la nueva reemplaza a la anterior). Va **arriba**, bajo la barra de estado (`SafeAreaView edges=['top']`), centrada hasta `anchoMaximoContenido`: nunca tapa la barra de pestañas ni los botones del pie y fuera de la tarjeta deja pasar los toques (`box-none`). Tarjeta blanca, borde fino `borde`, `elevacion.flotante`, `radio.lg`; `Hexagono mini` con ✓ oscuro sobre `completada` (`exito`) o «i» blanca sobre `primario` (`info`), texto `cuerpo` oscuro y ✕ `textoSuave` | Se cierra **al tocarla** (toda la tarjeta, alto mínimo `altoBoton`). Si se cierra sola: `duracion.notificacion` (7 s), nunca menos de `duracionMinimaNotificacion` (6 s); en Android usa el «Tiempo para actuar» del sistema si es mayor (`getRecommendedTimeoutMillis`); **con lector de pantalla activo no se cierra sola**. Rol `alert`, etiqueta = texto, pista «Toca para cerrar la notificación»; región viva `polite` siempre montada en el proveedor (Android) y `announceForAccessibility` solo en iOS. Baja `espaciado.xl` y aparece en `duracion.media`, se va en `duracion.rapida`; con «reducir movimiento» aparece y se va sin animación. Sin alto fijo |
| `SelectorOpciones` | Grupo de una sola elección con título visible (`Titulo` en `subtitulo`); disposición `chips` (fila que se envuelve: Fácil, 5, 10…) o `lista` (una opción por fila con segunda línea `detalle`, p. ej. «12 preguntas») | `radiogroup` con nombre = título; cada opción rol `radio` con `selected`, `checked` y `disabled`. Elegida: fondo `primario`, texto blanco, peso mayor e ícono ◉; normal: blanco, borde `pendiente` (≥ 3:1) e ícono ○; no disponible: candado, borde discontinuo y texto `suave`, **sin opacidad** (no baja el contraste) y etiqueta «…, no disponible». ≥ 44 × 44, sin alto fijo |
| `EncabezadoQuiz` | Banda **celeste** (`agua`) con `BotonCircular` «Salir del quiz» y «QUIZ DE PRÁCTICA» (Oswald pequeño) en **texto oscuro** (6,72:1); admite contenido debajo (número de pregunta y barra) | Celeste a propósito: distingue el Quiz (práctica) del Desafío (naranja, cuenta para la estación). Nunca texto blanco sobre celeste |
| `TarjetaQuiz` | Tarjeta del Pasaporte: hexágono `agua` con «?» oscuro, «Demuestra lo que aprendiste», una línea («Es solo práctica: no cambia tus sellos.») y `Boton` primario «Jugar quiz» | Solo el botón es tocable (un objetivo claro, con pista «Abre el quiz de práctica»); `VistaPasaporte` la muestra si recibe `onJugarQuiz` |
| `MapaInteractivo` | Plano oficial del destino (`assets/mapa/plano-angostura.jpg`) con un botón anillado sobre cada uno de sus 24 números. Zoom con «+» y «−» (cuatro niveles) y recorrido arrastrando, sin pellizco. Anillo azul con filo blanco; el abierto, naranja grueso. Zona tocable: ≥ 44 pt con zoom y algo mayor que el anillo con el plano completo; la vía accesible completa es `GuiaDestino` |
| `GuiaDestino` | Listas del plano en texto: atractivos de cada comuna (número en círculo amarillo para Santa Bárbara y cuadrado naranja para Quilaco, texto oscuro), siete servicios con ícono y diez festividades con su mes. Filas ≥ 44 pt |
| `VistaGuiaServicios` | Pantalla de la guía de servicios: buscador, filtros por comuna y categoría (chips con ✓), tarjetas por sector con filas ≥ 44 pt (nombre, rubro, teléfono con ícono y marcas como chips con texto) y las oficinas de información al final. El resultado se anuncia con región en vivo |
| `BurbujaAsistente` | Botón flotante circular de 56 pt (azul primario, ícono de chat blanco, sombra `flotante`) con etiqueta «Asistente del Centro». Va abajo a la derecha: sobre la barra de pestañas en Mapa, Colección y Pasaporte, a 16 pt del borde en la Ficha de especie y sobre el pie fijo («Responder desafío», unos 112 pt) en Estación, para no tapar la acción principal. No aparece en Escanear, Desafío, Quiz, Diploma, Ajustes ni Bienvenida |
| `HojaAsistente` | Hoja inferior (Modal, 85 % de alto) con aviso de consentimiento, comprobación, estado sin conexión (nube tachada, texto y «Reintentar») y conversación (burbujas azul/gris, «Buscar en la web» de un solo uso con aviso en región en vivo, campo con «Enviar» de 48 pt, «Escribiendo…» y fuentes como enlaces de ≥ 44 pt). | El título recibe el foco y el teclado deja libre el campo. El encabezado incluye «Cerrar» y, solo al conversar, el menú a la izquierda y «Limpiar chat» (papelera deshabilitada si está vacío). La confirmación ofrece «Borrar» y «Cancelar». |
| `MiniaturaAsistente` | Imagen de 72 × 72 pt ajustada sin recorte, con la etiqueta «Imagen adjunta». La vista previa incluye «Quitar imagen» y se desplaza con la conversación. La miniatura enviada aparece en la burbuja del visitante. | El botón «Imagen» junto al campo abre un aviso independiente y luego un menú con cámara y galería. Ambas capas usan el foco, desplazamiento y aislamiento de la confirmación de limpieza. Atrás vuelve al chat. |
| `PanelChatsAsistente` | Panel del 80 % del ancho de la hoja. El título «Chats» recibe el foco. Incluye «Nuevo chat», lista desplazable con ícono de selección y estado accesible en el chat activo, y nota sobre la duración del historial. | Entra desde la izquierda con `Animated` y driver nativo en `duracion.media`, sin animación con movimiento reducido. Oculta la conversación al lector. Se cierra al elegir o crear un chat, con el botón de cierre, con el velo o con Atrás. |
| `HojaInformacion` | Hoja inferior (Modal) con la ficha de un atractivo o servicio: etiqueta, título (recibe el foco del lector), descripción, datos con viñeta y fuente; «Cerrar» siempre visible sobre el margen seguro inferior; el velo también cierra |
| `VistaConfigurarQuiz` / `VistaPreguntaQuiz` / `VistaResultadoQuiz` | Las tres fases del Quiz (ver §5, 11) | Presentacionales: la pantalla `src/app/quiz.tsx` arma las opciones y el estado. La pregunta y el resultado llevan el foco del lector a «Pregunta N de M» / al puntaje al montarse (`sendAccessibilityEvent` tras `duracion.media`) |
| `Confeti` (Fase 4b) | Ráfaga única de `confeti.piezas` hexágonos pequeños de la paleta (amarillo, celeste, lima, naranja, verde, azul) que salen del centro del padre, giran y se apagan en `duracion.celebracion`; luego se desmonta | Decorativo: `pointerEvents="none"`, oculto al lector (`no-hide-descendants`), capa absoluta sin tamaño (no mueve nada). Un solo `Animated.Value` con driver nativo. Quien lo usa lo deja inactivo con «reducir movimiento» |
| `hapticos.ts` → `vibrar(tipo)` (Fase 4b) | Vibraciones suaves con `expo-haptics`: `sello` (golpe medio), `acierto` (notificación de éxito), `error` (notificación de advertencia, más suave que la de error: acertar no es requisito, RN03), `insignia` (golpe fuerte + suave tras `pausaVibracion`) | Nunca lanza ni espera (falla en silencio: web, sin motor, ahorro de batería) y nunca es la única señal. No depende de «reducir movimiento» (no es movimiento). En Jest se simula con un doble de `expo-haptics` |
| `useEstampado` (Fase 4b, antes dentro de `SelloPasaporte`) | Escala `escalaEstampado` → 1 con rebote (`Easing.out(Easing.back(reboteEstampado))`), giro −`rotacionEstampado`° → 0 derivado de la misma escala y opacidad 0 → 1, en `duracion.estampado` | Dos `Animated.timing` con driver nativo; solo transform y opacidad. Lo usan `SelloPasaporte` y `AvisoLogros` |
| `TarjetaDiploma` / `VistaDiploma` (Fase 4b, M2) | Diploma del recorrido completo (ver §5, 12) | Sin datos personales (RNF09): ni nombre ni campo para escribirlo, y lo dice («Tu diploma no lleva tu nombre ni datos personales.»). La tarjeta es una vista con `collapsable={false}` y fondo blanco macizo (se captura como imagen) |
| `TarjetaVerDiploma` (Fase 4b, M2) | Tarjeta del Pasaporte con el recorrido completo: trofeo en `Hexagono` naranja con ícono oscuro, «¡Completaste el recorrido!», una línea y `Boton` primario «Ver mi diploma» | Borde naranja grueso solo como realce gráfico (el texto va sobre blanco); un solo objetivo tocable, con pista «Abre tu diploma del recorrido» |
| `compartirImagen.ts` → `compartirVistaComoImagen(ref, { titulo })` (Fase 4b, M2) | Captura la tarjeta como PNG temporal (`react-native-view-shot`, `result: 'tmpfile'`) y abre la hoja de compartir del sistema (`expo-sharing`) | Local y sin red; no guarda en la galería ni en SQLite. Devuelve `compartido`, `no_disponible` (el teléfono no permite compartir) o `error`; nunca lanza |

**Cuándo usar cada aviso (decisión del usuario, 12/12/2026):**

| Tipo de aviso | Patrón | Ejemplos |
|---|---|---|
| **Confirmación** de algo que el visitante pidió y salió bien | `Notificacion` (toast, arriba, se cierra al tocarla o sola tras ≥ 6 s) | «Borramos los datos de esta visita de este teléfono.» (Ajustes → borrar), «Envío terminado: no quedan datos por enviar.» («Enviar ahora» que termina al día), «Configuración del centro actualizada.», «Registros pendientes enviados al servidor.» (reinicio con PIN), «[PRUEBA] Visita registrada…» (Desarrollo) |
| **Retroalimentación de una respuesta** | `HojaRetroalimentacion` (hoja inferior, solo se cierra con botón) | Desafío de estación y Quiz de práctica |
| **Error** (qué falló y qué hacer) | **En su lugar**, junto al campo o botón (`MensajeError` o ícono + texto `error`); nunca toast | «Ese código no corresponde a una estación del recorrido» (CP-03), «No pudimos completar el borrado…», «No pudimos guardar tu respuesta…», PIN incorrecto o bloqueado |
| **Estado** que sigue vigente (no un evento) | En su lugar, en la tarjeta o región que lo describe | «Al día» / «Sin conexión, se reintentará» de `SeccionEnvioDatos`, estado del escáner, «Hay N preguntas…», resultado de «Buscar contenido nuevo» (Desarrollo) |
| **Logros y resúmenes con reglas propias** | Se mantienen | `AvisoLogros` (CP-08; en el Desafío va dentro de la hoja), `AvisoBorrado` en Bienvenida (debe seguir visible hasta «Entendido», incluso tras cerrar la app, y mezcla fallos y pendientes: HU14), `ModalInsignia` |

Íconos: `@expo/vector-icons` (familia **Ionicons**). Se permite un set propio de íconos SVG simples (ave,
árbol, gota) dentro de `Hexagono`, siempre con etiqueta accesible.

## 5. Dirección visual por pantalla (referencia: `docs/referencias/propuesta-gerald/`)

- **01 Bienvenida (versión del 11/12/2026):** fondo ilustrado del Centro a pantalla completa (`FondoPaisaje`,
  `Pantalla fondo`), sin texto directo encima. De arriba abajo: **logo Angostura del Biobío** sobre el cielo
  (`anchoLogoCentro`, imagen con etiqueta «Angostura del Biobío, Quilaco y Santa Bárbara»); **píldora verde** con el
  saludo Oswald `mediano` «¡Te damos la bienvenida!» centrado y en **texto oscuro** (nunca blanco sobre verde);
  **mascota asomada** (`MascotaAsomada`) sobre una **tarjeta blanca** con el subtítulo del contenido («Recorre N
  estaciones…»), las 3 garantías con ícono (sin internet · gratis y voluntaria · «No te pide cuenta ni datos
  personales») y, al final, el **logo de Colbún** (`anchoLogoCompacto`, tope `anchoMaximoLogoCompacto`; obligatorio y
  sobre blanco, `04_marca.md`). Fondo y mascota son la excepción de color de `04_marca.md`.
  **Sin desplazamiento en teléfonos comunes con letra normal:** la mascota ocupa el alto libre entre la píldora y
  la tarjeta (`BandaElastica`), nunca pasa de `altoMaximoMascota` y bajo `altoMinimoMascota` se oculta; es
  decorativa, así que es lo primero que cede (en 640 dp de alto queda oculta, decisión del equipo). **`BotonHex`
  «Comenzar recorrido» va fijo al pie**, fuera del área desplazable (el mensaje de error también). El
  desplazamiento solo se activa si el contenido no cabe (letra al máximo o pantalla pequeña); nunca se corta texto.
- **02 Aviso de datos:** ilustración con hexágono e ícono; título «¿Nos ayudas a mejorar el centro?»; listas
  **exactas** «Qué se envía» / «Qué no se envía» de la etapa 1 (no decir «cuánto tiempo»: no se envía); nota
  de que es opcional y revocable. **Dos botones de igual tamaño y peso visual** (RN09), p. ej. dos botones de
  borde con el mismo estilo. **Prohibido** el patrón «SÍ grande naranja / No, gracias gris» de la referencia.
- **03 Mapa.** Ambas vistas comparten el título «Pasaporte Digital Angostura» con ícono de mapa,
  «Funciona sin internet» y la tarjeta con la barra segmentada y el conteo de sellos de la sesión.
  Bajo la tarjeta, el selector local (`tablist`) tiene dos pestañas (`tab`) con ícono y nombre accesible,
  «Mapa» y «Estaciones». La activa usa azul primario, texto claro, mayor peso y el estado accesible
  `selected`. La inactiva usa fondo claro y texto oscuro. Cada objetivo mide al menos 44 × 44 pt.
  Con letra grande las pestañas se apilan, crecen en alto y admiten saltos de línea.
  Solo se monta la vista seleccionada. Mapa es la inicial.
  - **Mapa.** Leyenda con forma y texto, ilustración con embalse al centro y hexágonos numerados
    unidos por un sendero punteado según `pos_x` y `pos_y`. El plano distingue «Sello obtenido»,
    «Siguiente» y «Pendiente». Debajo, la tarjeta sugiere la pendiente de menor `orden` y ofrece «Ver
    estación». El orden de visita es libre. La tarjeta desaparece al obtener todos los sellos.
  - **Estaciones.** Lista accesible en el mismo orden, con el estado en texto y un único chip por fila.
    Si la estación está completada, el chip dice «Completada» y la etiqueta accesible indica que tiene sello.
    **Fila compacta (11/12/2026, `docs/capturas/propuesta-mapa.png`):** hexágono pequeño con el número, nombre
    y chip **a la derecha del nombre en la misma línea**, y chevron; sin la línea visible «Estación N» (la
    etiqueta accesible sigue empezando por «Estación N, nombre, …»). Los nombres largos van en dos líneas junto
    al chip. El nombre tiene un ancho base de `anchoMinimoNombreFila` × escala de letra; si el chip no cabe, baja
    bajo el nombre, y con letra ≥ `escalaTextoUnaColumna` siempre va debajo. Sin íconos de categoría por
    estación: el contenido no trae ese dato (§1, principio 6). La lista de una columna del Pasaporte usa la misma
    fila.

  **Excepciones a la regla de `Hexagono`** (borde fino `borde` o ninguno): (a) el **sello obtenido** lleva un
  **borde blanco grueso** (token `fondo`), porque el naranja `acento` y el verde del plano tienen luminancia
  parecida y sin ese borde la forma se funde con el terreno; (b) «Siguiente» lleva **borde naranja grueso**
  (`grosorBorde.destacado`), que es solo un refuerzo gráfico (2,36:1 sobre blanco): la señal principal es la
  insignia oscura, la forma continua frente a la punteada de «Pendiente» y el texto. Ningún borde es negro.
- **04 Escanear:** fondo `oscuroEscaner`, **sin desplazamiento** (layout fijo): título arriba; la cámara ocupa todo
  el espacio libre hasta la barra de pestañas, con velo y marco hexagonal grande (~70 % del ancho, acotado por el alto);
  el estado con punto/ícono **y texto** («Buscando código…», «Código reconocido», «Código no reconocido»), el mensaje
  de QR no reconocido y la linterna van **superpuestos** abajo sobre la cámara; al pie, botón secundario con ícono de
  teclado «Ingresar código». Con letra grande la cámara se achica (nunca se desplaza). El título «ESCANEAR» va **centrado**: excepción de
  pantalla de cámara (en el resto de las pantallas los títulos van a la izquierda). Sin permiso: explicación con
  «Ingresar código» como acción principal y «Permitir cámara» / «Abrir ajustes» como secundaria.
  **Ingresar código** (`/ingresar-codigo`, pantalla dedicada del stack): botón atrás, título Oswald, explicación con el
  ejemplo **`EST-04` o `4`** (no «ANG-04»), campo con foco automático, botón «Abrir» con texto oscuro y el error bajo
  el campo; el ingreso manual ya no es una tarjeta dentro de Escanear.
- **05 Estación:** `EncabezadoIlustrado`; «ESTACIÓN 03 · <categoría corta>»; título Oswald con el **nombre**;
  `FichaDato` solo con datos reales (Especies · N, Sello · Obtenido/Pendiente), **sin «Duración»**; texto;
  especies en tarjetas con `Hexagono`; `BotonHex` «Responder desafío» (deshabilitado con «Disponible
  próximamente» hasta la etapa 4; no aparece en la estación 8). Una estación pendiente **no** se abre: el mapa
  muestra «Escanea el código de esta estación» + botón a Escanear (01_pantallas.md).
- **06 Pasaporte:** encabezado ilustrado con «MI PASAPORTE» en **texto oscuro**; fondo `superficie`.
  **Tarjeta de avance:** el porcentaje en texto (Oswald, «38 %» con U+00A0) + «N de M sellos» + cuánto falta, y
  la **`BarraProgreso` segmentada** de M segmentos (uno por sello; llenos en `acento` macizo con borde fino `texto`, vacíos en `fondo`
  con contorno `pendiente`: se distinguen por forma; ver §9, contraste 1.4.11), rol `progressbar` y `accessibilityValue {min, max: M, now: N}`.
  La barra nunca va sola: el avance siempre está escrito. **Panal** de M `SelloPasaporte` (filas de 3 y 2; el
  ancho de cada hexágono reparte el ancho de la pantalla entre 3, entre `hexagono.mediano` y `.grande`):
  obtenidos con color de la paleta (azul, verde complementario, celeste, verde, naranja, en ese orden por número,
  sin vecinos repetidos), borde blanco, número («03») + marca ✓ + «OBTENIDO»; completadas con marca ★ +
  «COMPLETADA»; el siguiente blanco con borde naranja `destacado`, marca de huellas y «SIGUIENTE»; pendientes en
  blanco con borde punteado y «PENDIENTE». Número y texto blancos solo sobre azul; oscuros sobre el resto. En el
  panal la marca de estado va **en una fila con el número, a su derecha y dentro del hexágono** (en la esquina de
  la caja caía sobre la punta del sello de arriba: ver §9); en la lista, sin vecinos, sigue en la esquina. Con letra ≥
  `escalaTextoUnaColumna` (o si el hexágono no llega a mediano) el panal pasa a una **lista de una columna**
  (`FilaEstacion` con el `SelloPasaporte` pequeño y el chip de estado, que crece sin tope).
  **Estampado:** un sello obtenido que el visitante aún no veía hace una vez escala `escalaEstampado` → 1 con
  rebote, un giro leve que se endereza y opacidad 0 → 1 en `duracion.estampado` (`useEstampado`, `Animated` con
  driver nativo; Fase 4b). Al abrir la app no se anima
  nada: la primera vista de la ejecución da por vistos los sellos que ya existían, salvo los obtenidos en esa
  ejecución antes de abrir el Pasaporte (los avisa `abrirEstacionPorCodigo`); la marca vive en memoria
  (`src/estado/sellosVistos.ts`). Con «reducir movimiento» (o mientras se consulta) no se anima.
  **Insignias:** `SeccionInsignias` con el título «Insignias · N de M» (texto oscuro) y `TarjetaInsignia` en un
  carrusel horizontal (`anchoTarjetaInsignia`; con letra ≥ `escalaTextoUnaColumna`, lista vertical a todo el
  ancho). Obtenida: hexágono macizo con los colores de los sellos (mismo orden; ícono blanco solo sobre azul) y
  «✓ Obtenida»; por obtener: hexágono blanco con contorno discontinuo `pendiente`, candado + «Por obtener · 2 de 3»
  y la condición. Al tocarla, `ModalInsignia` (detalle con hexágono grande, fecha «Obtenida el …», condición y
  `BarraProgreso`). Sin rankings (RN07).
  **Diploma (Fase 4b, M2):** con todas las estaciones **completadas** (RN03; visitadas no basta) aparece, bajo la
  tarjeta de avance, `TarjetaVerDiploma` con «Ver mi diploma», que abre `/diploma` (§5, 12).
- **07 Colección:** «MI COLECCIÓN» + «N de M especies descubiertas» (M = total del contenido de la versión); filtros `Chip` Todas ·
  Flora · Fauna; cuadrícula 2 columnas; no descubiertas con «?» y «Por descubrir · Visita la estación 0N».
  Descubiertas con foto: miniatura de la foto recortada en `Hexagono` grande (fase 4b, M1), decorativa porque
  la tarjeta ya se lee por su nombre; el crédito de la foto va en la Ficha. Sin foto o con el archivo faltante:
  hexágono mediano con hoja (flora) o huella (fauna). Una especie por descubrir nunca muestra su foto.
  **Requiere el campo `grupo` ('flora' | 'fauna') en cada especie** (contenido, esquema y validación; lo
  agrega el especialista-datos en la etapa 4).
- **08 Ficha de especie:** encabezado ilustrado, chips «Fauna» (o «Flora») y «✓ Descubierta»,
  nombre común (Oswald) y científico (cursiva); `FichaDato` «Dónde verla» (estación) y «Hábitat»
  (`lugar_observacion`); descripción; estado de conservación del contenido (si es null: «Por validar con
  fuente oficial»).
  La imagen de la especie aparece bajo el encabezado en `ImagenContenido` con relación 1:1, texto alternativo y
  pie con origen y licencia. Si la especie no tiene imagen, el encabezado muestra la hoja o huella del grupo en
  un `Hexagono` grande (ícono oscuro sobre verde, blanco sobre azul). El borde blanco grueso
  (`fondo`, `grosorBorde.grueso`) separa el verde de flora de los cerros del fondo.
  «Ilustración provisional» va al pie del dibujo (`etiquetaIlustracion="pie"`); con foto real de la especie se omite
  (`"ninguna"`): la foto ya lleva su crédito y la etiqueta confundiría.
  «Dónde verla» y «Hábitat» usan `FichaDato largo` (fuente del sistema), una línea
  por estación. El estado de conservación va en un recuadro con ícono (`information-circle-outline` o, si falta,
  `help-circle-outline`) + texto. Especie por descubrir: hexágono punteado con «?», sin ningún dato de la especie,
  y `BotonHex` «Ir a Escanear» fijo al pie.
- **09 Desafío:** encabezado naranja con «DESAFÍO · ESTACIÓN 0N» en **texto oscuro**; pregunta en tarjeta
  hexagonal; `OpcionDesafio` por cada opción del contenido (3 o 4); `BotonHex` «Confirmar». Tras confirmar:
  correcta con ✓ + «Correcta»; si falló, ✕ + «Tu respuesta» **y además** se marca la correcta y se muestra la
  **explicación** (HU08) en la hoja inferior (`HojaRetroalimentacion`, «Continuar» / «Intentar de nuevo»); al pie
  queda «Volver a la estación». Solo el primer intento cuenta (RN05).
- **10 Ajustes:** secciones Privacidad (interruptor «Enviar datos anónimos» con texto del estado; «Borrar mis
  datos» con confirmación, etapa 6) y Acerca de (logo de Colbún, versión de la app y del contenido, créditos y
  fuentes). **No mostrar el ID de sesión.** Sección «Desarrollo» solo con `__DEV__`.
  **Envío de datos** (HU13, `SeccionEnvioDatos`, visible para el visitante): bajo el título, en una `Tarjeta`, el
  estado del envío, los contadores, la hora del último envío correcto y «Enviar ahora». Nunca muestra el token,
  códigos HTTP ni la causa técnica del error. **Sin consentimiento** (`desactivado`) solo se ven el estado, el
  botón desactivado y su motivo: sin contadores, último envío ni aviso de rechazados («Nada sale de este teléfono»).
  El texto que sigue a la tarjeta se separa con `espaciado.lg` (estilo `seccion`, igual que «Desarrollo»).
- **11 Quiz de práctica (`/quiz`, 12/12/2026):** pantalla de stack que se abre desde `TarjetaQuiz`, al final del
  Pasaporte (después de las insignias), sin pestaña propia. Es un **modo aparte** del Desafío: no da sellos ni
  insignias, no escribe en SQLite ni genera eventos; por eso su color es el **celeste** (`EncabezadoQuiz`) y no el
  naranja del Desafío, y repite en Configurar y en Resultado «Es solo práctica: no cambia tus sellos ni tus
  insignias.». Tres fases en la misma ruta (al salir y volver empieza en Configurar):
  - **Configurar:** banda celeste; texto breve y la nota «solo práctica» (recuadro `superficie` con borde
    `primario` e ícono de información, como «Práctica» del Desafío); tres `SelectorOpciones`: «Estaciones» en
    `lista` («Todo el recorrido» + «Estación N · nombre» de la versión de la sesión, cada una con «N preguntas» de
    la dificultad elegida o «Sin preguntas en esta dificultad»), «Dificultad» (Fácil · Medio · Difícil) y
    «Cantidad de preguntas» (5 · 10 · 15 · 20) en `chips`; las cantidades que superan las disponibles van **no
    disponibles** (candado, borde discontinuo, `disabled`) y la elegida baja sola a la mayor que alcanza. Debajo,
    recuadro con ícono + «Hay N preguntas para esta elección.» (región viva `polite`); con menos de 5, ícono de
    alerta, borde `error` grueso y el motivo escrito («Se necesitan al menos 5 para jugar. Elige otra estación u
    otra dificultad.»). `BotonHex` «Comenzar» fijo al pie, deshabilitado con el mismo motivo como pista.
  - **Jugando:** banda celeste con «Pregunta 3 de 10» (`Titulo` en `subtitulo`) y `BarraProgreso` de tantos
    segmentos como preguntas; la pregunta en `TarjetaPregunta` (etiqueta «Estación N · nombre») y sus opciones con
    `OpcionDesafio` (mismo lenguaje que el Desafío, letras A, B, C… según el orden ya mezclado). **Sin
    «Confirmar»:** el primer toque es la respuesta; todas se bloquean, se marca la correcta (✓ «Correcta») y la
    elegida si falló (✕ «Tu respuesta») y sube `HojaRetroalimentacion` con la explicación y «Fuente: …».
    «Continuar» cierra la hoja y deja ver lo respondido; solo entonces queda al alcance, al pie, `BotonHex`
    «Siguiente pregunta» (o «Ver resultado» en la última), y «Ver la explicación» reabre la hoja. Cada pregunta
    monta una vista nueva: el desplazamiento vuelve arriba y el foco del lector va a «Pregunta N de M».
  - **Resultado:** fondo `superficie`; `Tarjeta` centrada con hexágono mediano `agua` y ícono de cinta oscuro, el
    puntaje en Oswald grande («7 de 10 correctas», `textoPuntaje`), un mensaje breve según la proporción de
    aciertos (siempre positivo, sin comparar con nadie: RN07) y lo jugado («Todo el recorrido · Fácil»).
    `BotonHex` «Jugar otra vez» al pie (misma configuración, sorteo nuevo que evita las preguntas recién vistas);
    `Boton` secundario «Cambiar opciones» y `Boton` de texto «Volver al pasaporte».
  La única animación es la subida de la hoja (sin ella con «reducir movimiento»). Sin alturas fijas ni `numberOfLines`: los chips se
  envuelven y las filas crecen con la letra al 200 %.
- **12 Diploma (`/diploma`, Fase 4b, M2):** pantalla de stack que se abre desde el Pasaporte con el recorrido
  completo; sube desde abajo (`fade_from_bottom`, fundido con «reducir movimiento»). Solo lee (pasaporte,
  insignias, colección y primeros intentos de la sesión); no escribe en SQLite, no genera eventos y no usa la red. Fondo
  `superficie`; encabezado con `BotonCircular` «Volver» y «MI DIPLOMA» (Oswald). La **tarjeta** (`TarjetaDiploma`):
  marco naranja `acento` grueso (`grosorBorde.destacado`, gráfico sin texto encima); banda azul `primario` con
  «PASAPORTE DIGITAL ANGOSTURA» en **texto blanco** (5,29:1); logo de Angostura del Biobío sobre blanco; trofeo en
  `Hexagono` grande naranja con borde blanco e ícono **oscuro** (con confeti una vez si no hay «reducir
  movimiento»); «¡RECORRIDO COMPLETO!» en Oswald oscuro; «Completaste las N estaciones del recorrido.» (N sale del
  contenido); «Visita del 21 de diciembre de 2026» con ícono de calendario (**solo el día**: fecha de inicio de la
  sesión, sin hora); los N `SelloPasaporte` pequeños con su ★ (un solo elemento para el lector: «Sellos: 8 de 8
  estaciones completadas»); cifras en `FichaDato` sobre `superficie` (Sellos, Insignias, Especies y «Aciertos al
  primer intento · N de M», donde M cuenta una respuesta por desafío de la sesión y N cuenta los aciertos (RN05)); las
  insignias obtenidas con hexágono mini naranja e ícono oscuro; y al pie, sobre blanco con línea `borde`, el **logo
  de Colbún**. Bajo la tarjeta, ícono de candado + «Tu diploma no lleva tu nombre ni datos personales.». Al pie fijo,
  `BotonHex` «Compartir» (ocupado mientras captura). La imagen no es la tarjeta visible sino una copia fuera de la
  pantalla, oculta al lector, de ancho `anchoImagenDiploma` y con el texto a `escalaTextoImagen`
  (`ContextoTextoImagen`): sale igual con cualquier letra, mientras la tarjeta visible crece con la letra (RNF06).
  Si no se puede compartir, el motivo queda escrito sobre el botón con
  ícono + texto `error` y rol `alert` («Este teléfono no permite compartir imágenes desde la app. Puedes mostrar el
  diploma en pantalla.» / «No pudimos compartir el diploma. Intenta de nuevo.»). Sin el recorrido completo (entrada
  directa a la ruta) no hay diploma: `EstadoVacio` «Tu diploma te espera» con lo que falta y «Ver mi pasaporte».
  Los logos en esta tarjeta son una excepción a «el logo aparece en Bienvenida y en Acerca de» (`04_marca.md`): el
  diploma es una pieza de marca que sale de la app como imagen; ambos van sobre blanco y con su autorización
  (`docs/fuentes/marca/autorizacion.md`, secciones 3 y 4). Sin alturas fijas ni `numberOfLines`: crece con la letra
  al 200 % (la imagen compartida también).

## 6. Movimiento y celebración

- Animaciones con `Animated` de React Native y `useNativeDriver: true`. Cortas (400–600 ms) y con propósito; nada de
  animaciones en bucle. **No se usa `react-native-reanimated`** (aunque está instalado, 4.7.1): no tiene
  configuración en Jest (`react-native-worklets` falla al importarse) y cualquier import suyo en `src/ui` rompe las
  pruebas; configurarla exigiría tocar la sección `jest` de `package.json`. `Animated` con driver nativo corre en el
  hilo de interfaz igual de fluido para estas animaciones cortas (Fase 4b, 12/12/2026).
- **Al registrar un sello (Fase 4b, M3):** en la Estación, el hexágono de «¡Sello obtenido!» de `AvisoLogros` se
  «estampa» (`useEstampado`: escala 1,3 → 1 con rebote, giro de −12° que se endereza y opacidad 0 → 1 en
  `duracion.estampado`) y el teléfono vibra (`vibrar('sello')`). El sello nuevo del Pasaporte se estampa igual la
  primera vez que se ve.
- **Al obtener una insignia:** **aviso en pantalla** (`AvisoLogros`), no un modal. En la Estación aparece sobre el
  contenido con ícono + texto («¡Sello obtenido!» y una línea «Nueva insignia: Primeros pasos» por cada
  insignia), con rol `alert`/región `polite`, y se descarta con la ✕ (`tactilMinimo`). Decisión del usuario
  (17/11/2026): sustituye a la tarjeta modal «¡Nueva insignia!» + «Continuar» que se había propuesto. El modal
  `ModalInsignia` solo muestra el **detalle** de una insignia que el visitante toca en el Pasaporte.
  **Celebración (Fase 4b, M3):** con `celebrar`, tras `duracion.celebracion` (después del estampado o de la
  vibración de la respuesta) la marca de cada insignia nueva brilla (halo amarillo que se expande hasta
  `escalaBrillo` y se apaga) con una ráfaga de `Confeti`, y el teléfono vibra (`vibrar('insignia')`). Se celebra
  una sola vez por logro: en la Estación el aviso se consume al abrirla; en el Desafío, «Ver la explicación»
  reabre la hoja sin repetir confeti ni vibración. Cerrar el aviso antes cancela la vibración pendiente.
- **Respuesta del Desafío (Fase 4b, M3):** al guardarse, `vibrar('acierto')` o `vibrar('error')` (patrones
  distintos); el veredicto sigue escrito en la hoja con ícono y color de banda.
- **Transiciones (Fase 4b, M3):** el Stack desliza lateralmente (`ios_from_right`; en iOS, el deslizamiento del
  sistema) y el diploma sube con fundido (`fade_from_bottom`); con «reducir movimiento» (o mientras se consulta)
  todo es un fundido (`fade`). Las pestañas se deslizan de lado a lado a pantalla completa, sin opacidad (`sceneStyleInterpolator`
  propio con solo `translateX`, `duracion.media`), y con «reducir movimiento» cambian al instante (`'none'`). Los presets
  `fade` y `shift` mezclan dos pestañas semitransparentes y en Android dejaban ver la anterior y las sombras de sus
  tarjetas sobre la nueva («pantalla fantasma», visto en un teléfono real el 19/12/2026). No retrasa la Estación (RNF02): la medición corre cuando la pantalla
  ya tiene sus datos, no al terminar la transición.
- **Microinteracciones (Fase 4b, M3):** `Boton`, `BotonHex`, `BotonCircular` y `Tarjeta` tocable (también las de
  la Colección y las insignias, que la usan) se ven más tenues (`opacidad.presionado`) y un poco más chicos
  (`escalaPresionado`) mientras se presionan. Es un cambio instantáneo, sin animación: vale con «reducir
  movimiento».
- **Vibración (Fase 4b, M3):** solo por `vibrar()` de `src/ui/hapticos.ts` (`expo-haptics`); falla en silencio y
  nunca es la única señal. No depende de «reducir movimiento».
- **Respetar «reducir movimiento»** del sistema: sin animación, solo aparece el estado final. El hook
  `useReducirMovimiento` (`AccessibilityInfo.isReduceMotionEnabled` + evento `reduceMotionChanged`; null = aún
  no se sabe = no animar) lo aplica al estampado del Pasaporte, a la apertura del modal de detalle, a la subida de
  `HojaRetroalimentacion` y a la entrada y salida de `Notificacion` (la pantalla o el proveedor les pasan el valor ya
  consultado: recién montado el hook aún da null y no se animaría). En la Fase 4b también al estampado y confeti de
  `AvisoLogros` (Estación y Desafío le pasan el valor), al confeti del diploma y a las transiciones del Stack (el
  layout raíz lo consulta): sin movimiento, solo el estado final o un fundido.
- Las animaciones nunca bloquean: el dato ya se guardó antes de animar (regla de oro de `02_datos_locales.md`).

## 7. Accesibilidad (RNF06), lista obligatoria por pantalla

- [ ] Contraste ≥ 4,5:1 en todo texto (usar solo combinaciones de la tabla de `04_marca.md`).
- [ ] Todo elemento tocable ≥ 44 × 44 pt (usar `hitSlop` si el ícono es más pequeño).
- [ ] Estados con ícono + texto, nunca solo color.
- [ ] `accessibilityRole` y `accessibilityLabel` en botones, imágenes con contenido y elementos tocables;
      imágenes decorativas con `accessible={false}`.
- [ ] Orden de lectura lógico con lector de pantalla (TalkBack/VoiceOver).
- [ ] Texto al 200 % sin cortes ni superposiciones.
- [ ] Sin dependencia de gestos complejos: toda acción tiene un botón visible.

## 8. Cómo se valida el diseño

1. Pruebas de componentes (RNTL): rol, etiqueta, tamaño mínimo y que los estados muestran texto.
2. La prueba de contraste existente (`src/tema/colores.test.ts`) se amplía si se agregan combinaciones.
3. Revisión en el teléfono y el iPad con Expo Go: el usuario guarda capturas de cada pantalla nueva (letra
   normal y al máximo) en `docs/capturas/etapa-N/` según `docs/capturas/README.md`.
4. Auditoría visual: el subagente `auditor-visual` revisa esas capturas al cerrar cada etapa y hace una
   auditoría completa de toda la app antes de la versión candidata (16–18/11).
5. Referencias visuales opcionales en `docs/referencias/` (capturas de apps de museos o parques): se usan como
   guía de jerarquía y espaciado, **nunca** para copiar marcas, íconos ni ilustraciones de otros.

## 9. Correcciones obligatorias respecto a las referencias

| Referencia | Problema | Cómo se resuelve |
|---|---|---|
| Naranja intenso con texto blanco (botones, «MI PASAPORTE») | No es de Colbún; ~3:1, incumple RNF06 | Naranja `#E09B2D` con texto oscuro; texto blanco solo sobre azul/gris |
| Aviso: «SÍ» grande vs «No, gracias» gris | Induce la decisión (RN09) | Dos botones iguales |
| Aviso: «cuánto tiempo» | No se envía | Listas exactas de la etapa 1 |
| Bienvenida sin logo | `04_marca.md` exige el logo | Logo de Colbún dentro de la tarjeta blanca; logo del Centro arriba (§5, 01) |
| Sellos en índigo, cerros fuera de paleta | Colores inventados | Solo paleta Colbún y derivados decorativos |
| Categorías «Energía, Biodiversidad…», «Duración 5 min», «2 de 5», «5/12» | Datos inventados | Todo desde el contenido |
| Ejemplo de código «ANG-04» | Formato real `EST-04` o `4` | Corregir el ejemplo |
| Desafío fallido sin la correcta ni explicación | HU08 exige retroalimentación | Marcar la correcta + explicación |
| ID de sesión visible en Ajustes | No aporta al visitante | Quitarlo |
| Botón de audio en Estación | Fuera de alcance | Solo si sobra tiempo al final (opcional) |
| Textos superpuestos en tarjetas | Rompe con texto grande | Contenedores que crecen |
| Barra segmentada del Pasaporte: naranja `#E09B2D` sobre blanco da 2,36:1 | Incumple WCAG 1.4.11 (3:1 en componentes gráficos) | Se mantiene el naranja en los segmentos llenos, con borde `grosorBorde.fino` en `colores.texto` (`#1A1A1A`, 17,4:1 contra el fondo). Los vacíos llevan borde `colores.pendiente` (`#505259`, 7,8:1); el token `borde` (`#C9D1D8`, 1,5:1) no llega a 3:1 y no se usa. Cubierto en `colores.test.ts`; el avance además va siempre escrito |
| Marca de estado del panal en la esquina de la caja del hexágono | En un panal esa esquina la ocupa el vecino de arriba a la derecha: el ✓ del sello 04 quedaba sobre la punta del 02 | En el panal la marca va en una fila con el número, dentro de la forma; en la lista (sin vecinos) sigue en la esquina. Prueba geométrica en `componentesPasaporte.test.tsx` (peor caso con letra 1,25 y anchos 88, 106 y 120) |
| Insignia «por obtener» con contorno gris claro | El token `borde` (1,5:1) no llega al 3:1 de WCAG 1.4.11 | Contorno discontinuo `pendiente` (`#505259`, 7,8:1), como los segmentos vacíos de la barra; el estado además va en texto con ícono |
| Foco con `setAccessibilityFocus(findNodeHandle(…))` | Obsoleto en RN 0.88 (solo nueva arquitectura): va por el camino de las vistas antiguas | `AccessibilityInfo.sendAccessibilityEvent(instancia, 'focus')`, su reemplazo documentado, tras `duracion.media` para que el modal ya esté (o ya no esté) en pantalla |

- **Mensajes del asistente (19/12/2026):** la pregunta va en burbuja azul (`radio.lg`, esquina de salida `radio.sm`).
  La respuesta va sin burbuja, a todo el ancho, con cabecera «Asistente» (ícono de destellos sobre `cieloClaro`) y
  píldora «Respuesta con búsqueda en la web» si la usó. `TextoFormateado` dibuja párrafos, subtítulos, listas con
  viñeta o número en `primario` y negritas. Cada fuente es una píldora de borde fino (≥ 44 pt) con el título en una
  línea. El lector de pantalla recibe el texto sin marcas (`textoSinFormato`).
- **Sigue preguntando:** bajo la última respuesta, si trae `sugerencias`, hasta tres píldoras azul claro
  (`cieloClaro`, borde `primario`, ≥ 44 pt) con ícono de conversación y flecha; al tocar una se envía como pregunta.
  Desaparecen al llegar la siguiente respuesta.
