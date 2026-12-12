# Auditoría visual · cierre de la etapa 6 (paso 4.2)

Fecha: 12/12/2026 · Auditor: subagente `auditor-visual` (no diseñó ni programó lo revisado; solo mira capturas).

## Alcance

- **Revisado:** las capturas de la app en el emulador Android que hay en `docs/capturas/etapa-6/`, es decir
  55, 56, 58, 66–69, 77–80, 86–88, 92–99, `paso-3.3/` (letra 1,0 y 2,0, más los dos `.txt` de orden accesible) y
  `paso-3.6/` (quiz de práctica). Se compararon con `07_diseno_ui.md` v2 (§2–§9), `04_marca.md`, `01_pantallas.md`
  y RNF06. Se usaron como referencia `docs/capturas/propuesta-bienvenida.png` y `docs/capturas/propuesta-mapa.png`.
- **Panel web (capturas 01–54, 57, 59–65, 70–76, 81–85, 89–91):** es SQLAdmin en el navegador. No aplica el sistema
  de diseño de la app; solo se revisó que sea legible y esté en español (ver M7).
- **No cuentan como hallazgo:** el engranaje gris de Expo Go (arriba a la derecha) y el aviso de LogBox «The action
  'RESET'…» de 94a, 94b y 96. Ese aviso es de desarrollo (observación O1) y ya no aparece en 97–99.
- **Límites:** no hay capturas de iPad y la app está fijada en vertical, así que no hay capturas horizontales.
  Varias capturas de la sección 6 (77–80 y 92–99) muestran **diseños anteriores** de la Bienvenida y el Mapa. Sirven
  como evidencia del flujo de versiones y del borrado, pero no del aspecto actual.

## Resumen

Las pantallas rediseñadas de esta etapa cumplen la marca y la dirección visual: Bienvenida, lista compacta del Mapa,
Pasaporte y quiz. El texto blanco va solo sobre azul. El naranja y el celeste llevan texto oscuro, y los estados se
indican con ícono más texto. La lista sigue la propuesta del usuario y no corta nombres al 200 %. El quiz se distingue
bien del Desafío por su banda celeste.

Hay **5 hallazgos importantes**:
1. Ajustes no permite cambiar la decisión de envío, aunque el Aviso lo promete. Tampoco tiene «Acerca de» con el
   logo y las versiones.
2. La estación 8 no muestra «Estación guiada» en la lista.
3. La captura de la pregunta del quiz sale con el encabezado bajo la barra de estado y sin la tarjeta hexagonal.
4. La marca de estado tapa el número del hexágono pequeño con letra al 200 %.
5. Faltan capturas vigentes de lo más frágil: Bienvenida al 200 %, quiz al 200 % y Bienvenida nueva con el aviso de
   borrado.

**Veredicto: corregir antes de cerrar.**

---

## Hallazgos importantes (bloquean el cierre)

### I1 · Ajustes no permite cambiar la decisión de envío ni tiene «Acerca de» con logo y versiones
- **Capturas:** `docs/capturas/etapa-6/92-cp12-ajustes-al-dia.png` (la más reciente), además de `58-app-s1-enviada.png`,
  `69-app-s2-al-dia.png` y `55-app-ajustes-contenido-v4.png`.
- **Qué se ve:** Ajustes tiene «Envío de datos» (tarjeta de estado) y «Privacidad», con un solo botón: «Borrar mis
  datos de este teléfono». No hay interruptor «Enviar datos anónimos», ni botón para cambiar la decisión, ni sección
  «Acerca de» con el logo de Colbún, la versión de la app, la versión del contenido, créditos y fuentes. En 58 y 69
  aún aparece «[PRUEBA] Más ajustes de privacidad y «Acerca de» llegan en una próxima etapa.». El código actual
  agrega una sección «Acerca del contenido» de solo texto, que no tiene captura.
- **Regla que incumple:**
  - `01_pantallas.md` (Aviso: «Desde Ajustes se puede cambiar la decisión en cualquier momento»; Ajustes: «Decisión de
    envío de datos (ver/cambiar) — HU12» y «Acerca de: versión de la app, versión del contenido, créditos y fuentes»).
  - `07_diseno_ui.md` §5, punto 10 (interruptor con el texto del estado; Acerca de con logo).
  - `04_marca.md` («El logo aparece en Bienvenida y en Acerca de»).
  - RN09 (aceptación revocable). El Aviso le dice al visitante «Puedes cambiar tu decisión después, en Ajustes»
    (`movil/src/app/aviso-datos.tsx:128`), pero ninguna pantalla lo permite.
- **Corrección propuesta** (`movil/src/app/(tabs)/ajustes.tsx`):
  - En «Privacidad», agregar el control de la decisión con el estado escrito, por ejemplo «Envío de datos: aceptado» /
    «no aceptado». Puede ser un `Switch` con etiqueta accesible o, más simple y fiel a RN09, un `Boton` secundario
    «Cambiar mi decisión» que abra `/aviso-datos` (la ruta ya está pensada para eso, ver el comentario de la línea 2).
  - Agregar la sección «Acerca de» con el logo (`assets/marca/logo.png`, tokens `anchoLogo` / `altoLogo`, sobre fondo
    blanco y con margen libre), la versión de la app, «Contenido: versión N», los créditos y el aviso de contenido
    pendiente de validación que ya existe.

### I2 · La estación 8 (guiada) no muestra «Estación guiada» en la lista
- **Capturas:** `paso-3.3/04b-estaciones-letra-1.0-final.png` y `paso-3.3/05e-estaciones-letra-2.0.png` (fila 8,
  «Tour de la Energía»).
- **Qué se ve:** la fila 8 tiene el hexágono, el nombre y el chip «★ Completada», pero no la línea «Estación guiada»
  con el ícono de personas bajo el nombre. `04-estaciones-orden-accesible.txt` se corta en la estación 6, así que
  tampoco se puede confirmar que la etiqueta accesible la incluya.
- **Regla que incumple:** `01_pantallas.md`, Mapa: «La estación guiada (la 8, `autoguiada: false`) lleva bajo su
  nombre «Estación guiada» (ícono de personas + texto) en la lista, y su etiqueta accesible lo dice».
- **Causa probable y corrección:** `movil/src/ui/FilaEstacion.tsx` ya admite `guiada`, y `src/app/(tabs)/mapa.tsx:96`
  le pasa `!e.autoguiada`. Lo más probable es que la versión instalada en el emulador tenga `autoguiada = 1` en
  EST-08. Esa versión pudo venir del panel (v5/v6) y no del JSON empaquetado, que la trae en `false`.
  1. Revisar en Ajustes › Desarrollo qué versión está instalada y consultar `estacion.autoguiada` de EST-08.
  2. Si el dato viene mal, corregir la versión en el panel o la cadena publicación → paquete → carga. Si viene bien,
     revisar la conversión en `src/datos/consultas.ts:188`.
  3. Volver a capturar 04b y el `.txt` completo.

### I3 · Pregunta del quiz: encabezado bajo la barra de estado y tarjeta de la pregunta sin dibujar
- **Captura:** `paso-3.6/03-pregunta.png`. Para comparar, `paso-3.6/04-respuesta.png` está bien.
- **Qué se ve:**
  - La banda celeste empieza bajo la barra de estado: el botón circular «Salir del quiz» queda encima de la hora
    «12:39».
  - La pregunta aparece sin la tarjeta hexagonal blanca. La etiqueta «Estación 2 · Flora local» queda pegada al
    borde inferior de la banda, que deja un hueco celeste vacío reservado para la tarjeta.
  - En 04 el encabezado baja unos 65 px y la tarjeta ya está dibujada, así que hay un salto visible entre ambos
    estados.
- **Regla que incumple:** `07_diseno_ui.md` §4 (`Pantalla` «respeta áreas seguras»; `TarjetaPregunta` en «tarjeta
  hexagonal blanca… que sube sobre la banda»), §5 punto 11 y §7 (sin superposiciones).
- **Causa probable:**
  - `src/app/quiz.tsx:185` pone `key={ronda-indice}` sobre la vista entera de cada pregunta, así que se vuelve a
    montar `Pantalla` con su `SafeAreaView`, que en su primer cuadro sale sin márgenes.
  - `src/ui/TarjetaPregunta.tsx` solo dibuja la forma después de `onLayout` (`dibujable`).
  - Si esto ocurre en cada pregunta, el visitante ve un parpadeo con salto de diseño 10 veces por partida.
- **Corrección propuesta:**
  - Mantener montado `Pantalla` y `EncabezadoQuiz`, y poner la `key` solo en el contenido de la pregunta (dentro de
    `VistaPreguntaQuiz`). Así se conserva el regreso arriba y el foco en «Pregunta N de M».
  - En `TarjetaPregunta`, mientras `dibujable` sea `false`, mostrar un respaldo: fondo `fondo`, borde fino `borde` y
    `radio.lg`.
  - Volver a capturar 03.

### I4 · La marca de estado tapa el número del hexágono pequeño con letra al 200 %
- **Capturas:** `paso-3.3/05a-estaciones-letra-2.0.png`, `05b`, `05d` (filas 1, 2 y 4), y
  `paso-3.3/07b-pasaporte-letra-2.0.png`, `07c`, `07d` (filas 1, 2 y 4).
- **Qué se ve:** con letra al 200 % el número crece dentro del hexágono pequeño (48), que no crece. El círculo de la
  marca (✓ blanco o huellas naranjas), en la esquina superior derecha, tapa parte del «1», del «2» y del «4». Se
  leen, pero hay superposición. Con letra normal (04a, 04b) no pasa.
- **Regla que incumple:** `07_diseno_ui.md` §3 («Probar con el texto del sistema al máximo: no se corta ni se
  superpone»), §7 («Texto al 200 % sin cortes ni superposiciones») y el mismo criterio de §9 (marca del panal sobre
  el vecino).
- **Corrección propuesta** (sello pequeño de `FilaEstacion` y `SelloPasaporte` en disposición lista):
  - Opción a: limitar la ampliación del número a la holgura que deja la marca, con `maxFontSizeMultiplier` propio
    del hexágono pequeño, por ejemplo 1,2. El número es redundante: la etiqueta accesible ya dice «Estación N».
  - Opción b: sacar la marca hacia afuera de la caja del hexágono (desplazamiento negativo), ya que en la lista no
    hay vecinos.
  - Agregar una prueba geométrica como la de `componentesPasaporte.test.tsx` con escala 2.

### I5 · Faltan capturas vigentes de las pantallas más frágiles
- **Capturas:**
  - `paso-3.3/02a-bienvenida-letra-2.0.png` muestra la pantalla de carga de Expo Go: «Pasaporte Digital Angostura»
    pegado al borde izquierdo y nada más.
  - `paso-3.3/02b-bienvenida-letra-2.0-final.png` muestra «Preparando tu pasaporte…».
  - Ninguna de las dos es la Bienvenida, aunque `paso-3.3/README.md` dice que muestran «la mascota se oculta, el
    contenido se desplaza y el botón queda fijo al pie».
- **Además faltan:**
  - El quiz con letra al 200 % (Configurar, Pregunta y Resultado).
  - Los estados del quiz «no disponible» (candado y borde discontinuo) y «menos de 5 preguntas» (alerta con borde
    `error` y botón deshabilitado con el motivo).
  - La Bienvenida **nueva** (fondo y mascota) con `AvisoBorrado`. Las capturas 94a y 96–99 son de la Bienvenida
    anterior y con los textos anteriores («El servidor confirmó el borrado.»). El código y `01_pantallas.md` ahora
    dicen «1 borrado confirmado por el servidor.».
  - Ajustes en su estado actual (ver I1).
- **Regla que incumple:** `docs/capturas/README.md` («Cada pantalla nueva o modificada, en Android con letra normal y
  al máximo»; «Estados importantes») y `07_diseno_ui.md` §8.3. Sin esas capturas no se puede dar por verificado el
  200 % (RNF06) en las dos pantallas con más riesgo. En la Bienvenida, el `AvisoBorrado` se agrega a una pantalla
  pensada para no desplazarse.
- **Corrección propuesta:** volver a correr `infra/pruebas/capturar_pantallas.ps1`, esperando a que cargue la app
  antes de capturar con letra 2,0, para la Bienvenida y para el quiz en sus 3 fases y 2 estados. Capturar la
  Bienvenida con un aviso de borrado pendiente y uno confirmado, y Ajustes después de I1. Corregir la tabla de
  `paso-3.3/README.md`.

---

## Hallazgos menores (trabajo futuro)

### M1 · «Por obtener · 4 de 6» parte la línea antes del punto medio
- **Captura:** `paso-3.6/00-pasaporte-tarjeta-quiz.png` (carrusel de insignias, tarjetas «Naturalista» y tercera).
- **Qué se ve:** «Por obtener» en una línea y «· 4 de 6» en la siguiente, con el «·» al inicio de la línea. El
  candado queda centrado en alto respecto de las dos líneas, no de la primera.
- **Regla:** `07_diseno_ui.md` §3 (tono claro, frases legibles). El mismo criterio que el U+00A0 de «Visita la
  estación 0N» en `01_pantallas.md`.
- **Corrección:** en `EstadoInsignia` (`src/ui/TarjetaInsignia.tsx`), usar espacios sin corte («Por obtener ·
  4 de 6») o poner el progreso en su propia línea. Alinear el candado con la primera línea
  (`alignItems: 'flex-start'`).

### M2 · El ícono de la opción elegida en `SelectorOpciones` se parece al de la no elegida
- **Capturas:** `paso-3.6/01-configurar.png` y `02-configurar-abajo.png` («Todo el recorrido», «Fácil», «10»).
- **Qué se ve:** la opción elegida muestra un doble aro blanco (el punto interior queda del mismo azul del fondo), muy
  parecido al ○ de las no elegidas. La diferencia la dan el relleno azul y el peso, así que no incumple RNF06, pero
  la forma aporta poco.
- **Corrección:** en `src/ui/SelectorOpciones.tsx`, usar un ícono de forma distinta para la elegida
  (`checkmark-circle`) o asegurarse de que el punto interior de `radio-button-on` sea macizo en `primarioTexto`.

### M3 · El hexágono de la letra de `OpcionDesafio` casi no se ve en estado normal
- **Captura:** `paso-3.6/03-pregunta.png` (A, B y C).
- **Qué se ve:** el hexágono está relleno de `superficie` (#F3F6F8) sobre blanco, así que se ve una letra suelta y
  el hexágono, la forma que une la app (§1, principio 1), se pierde. La letra es oscura y legible, y el borde de la
  opción sí se ve.
- **Corrección:** en `src/ui/OpcionDesafio.tsx`, dar al hexágono normal `grosorBorde.fino` en el token `borde`, como
  permite §2 (`sombraForma`). Afecta igual al Desafío.

### M4 · El encabezado ilustrado del Pasaporte ocupa mucho alto y no cede con letra grande
- **Capturas:** `paso-3.3/06a-pasaporte-letra-1.0.png` y `07a-pasaporte-letra-2.0.png`.
- **Qué se ve:** con letra normal, la ilustración ocupa cerca de un tercio de la pantalla y el panal empieza en el
  borde inferior visible. Al 200 % la ilustración mantiene su alto y solo crece la etiqueta.
- **Regla:** `07_diseno_ui.md` §2 (`altoMinimoIlustracion`, `BandaElastica`: «lo primero que cede») y principio 4.
- **Corrección:** usar `BandaElastica` en el encabezado del Pasaporte, como en `EncabezadoIlustrado`, o bajar su
  alto máximo. Que se achique con letra ≥ `escalaTextoUnaColumna`.

### M5 · Sin capturas del plano del Mapa en su diseño actual
- **Captura:** `79-i2-mapa-antes.png` muestra el diseño anterior («MAPA DEL RECORRIDO», sin selector Mapa /
  Estaciones). En `paso-3.3` solo se capturó la vista Estaciones.
- **Corrección:** agregar al guion de capturas la vista «Mapa», con el plano, la leyenda y la tarjeta «Siguiente»,
  con letra 1,0 y 2,0.

### M6 · «Borrar mis datos de este teléfono» queda descompensado
- **Captura:** `92-cp12-ajustes-al-dia.png`.
- **Qué se ve:** el ícono de papelera está pegado a la izquierda y el texto va centrado en dos líneas. Visualmente
  pesa igual que «Enviar ahora», aunque es una acción irreversible. Esto no incumple ninguna regla, porque hay
  confirmación (93).
- **Corrección opcional:** en `src/ui/Boton.tsx`, agrupar ícono y texto centrados juntos cuando el texto se parte.
  Pintar el ícono de la papelera en `error` (es solo gráfico, ≥ 3:1) como refuerzo, sin cambiar el texto.

### M7 · Panel web: plurales con paréntesis
- **Captura:** `30-contenido-borrador-5-completo.png` («8 estación(es), 14 especie(s), 4 insignia(s)»).
- **Corrección:** usar singular o plural según la cifra en la plantilla del panel (`api/`). Es una tarea de
  `especialista-api`. Por lo demás, el panel es legible, está en español y tiene foco visible en los botones.

---

## Lo que está bien

- **Bienvenida nueva** (`paso-3.3/01`, `03`):
  - Sigue la propuesta del usuario y corrige sus problemas de §9: el saludo va en texto oscuro sobre la píldora
    verde (no blanco), no hay texto sobre el fondo ni sobre la mascota, el logo de Colbún está en la tarjeta blanca y
    el del Centro arriba, y «Comenzar recorrido» lleva el naranja de marca con texto oscuro (no el naranja intenso).
  - Las 3 garantías llevan ícono más texto y el saludo va centrado (excepción documentada).
  - Cabe sin desplazar con letra normal. Con reducir movimiento se ve igual de completa.
  - El orden accesible (`01-bienvenida-orden-accesible.txt`) es lógico.
- **Lista compacta del Mapa** (`04a`, `04b`, `05a–05e`):
  - Coincide con `propuesta-mapa.png`: hexágono, nombre, chip a la derecha y chevron, sin la línea «Estación N» ni
    íconos de categoría inventados.
  - Hay un solo chip por fila, con los 4 estados distinguibles por forma, ícono y texto (✓, huellas, ○, ★).
  - Al 200 % el nombre ocupa todo el ancho y el chip baja, sin cortar palabras. El problema «Ci / cl / o» quedó
    corregido.
  - Las pestañas Mapa / Estaciones se apilan con letra grande, y la activa tiene color y peso distintos.
- **Pasaporte** (`06a`, `07a–07d`):
  - «38 %» va en Oswald con el avance escrito («3 de 8 sellos», «Te faltan 5 sellos para completarlo.»).
  - La barra segmentada distingue llenos (naranja con borde oscuro) de vacíos (contorno) por forma.
  - Los sellos usan colores de la paleta, con número blanco solo sobre azul.
  - Al 200 % el panal pasa a lista de una columna, y «MI PASAPORTE» limita su ampliación sin cortarse.
- **Tarjeta del quiz** (`00`): hexágono celeste con «?» oscuro, una sola acción («Jugar quiz», azul con texto
  blanco) y el aviso «Es solo práctica».
- **Quiz** (`01`, `02`, `04`, `05`):
  - La banda celeste con «QUIZ DE PRÁCTICA» en texto oscuro lo distingue del Desafío naranja.
  - La nota «solo práctica» lleva ícono, y los selectores tienen título visible, opciones ≥ 44 pt y segunda línea
    «N preguntas».
  - «Hay 40 preguntas para esta elección.» va con ícono, y «Comenzar» queda fijo al pie.
  - En la respuesta, la correcta lleva ✓ y «Correcta», y la retroalimentación «¡Correcto!» lleva hexágono con ✓ y
    explicación. «Siguiente pregunta» aparece solo después de responder.
  - El resultado es positivo y no compara con nadie (RN07). Muestra lo jugado y las tres acciones con jerarquía
    clara (`BotonHex`, secundario y de texto).
- **Estación** (`56`, `67`, `68`, `80`, `88`):
  - El nombre va en Oswald sobre el cielo en texto oscuro, y «Ilustración provisional» es visible.
  - `FichaDato` solo muestra datos reales (Especies · 2, Sello · Obtenido), sin «Duración».
  - Las especies van en tarjetas con hexágono, y el texto de prueba lleva la marca `[PRUEBA]`.
  - El aviso «¡Sello obtenido!» lleva ícono, texto y ✕.
  - El tema con emoji publicado desde el panel (88) se ve bien, sin romper la línea.
- **Envío de datos** (`55`, `58`, `69`, `92`): estado con ícono más texto oscuro, contadores, fecha en lenguaje
  natural, sin token ni códigos HTTP y sin ID de sesión.
- **Confirmación de borrado** (`93`): el texto es claro sobre lo que se pierde y lo que pasa sin conexión, con dos
  acciones con texto («Cancelar», «Borrar esta visita»).
- **Avisos de borrado** (`97`, `98`, `99`, aunque sobre la Bienvenida anterior): el estado pendiente lleva reloj más
  texto y el confirmado ✓ más texto, con «Entendido» de 48 de alto. Nunca muestran UUID ni datos técnicos.
- **Coherencia general:**
  - Los íconos son todos de Ionicons de contorno. Ningún texto blanco va sobre verde, naranja, celeste, lima o
    amarillo.
  - La barra de pestañas tiene ícono más texto en las 5 y su etiqueta no se corta con letra grande.
  - Los márgenes laterales son iguales (16) en todas las pantallas revisadas.

## No verificable con capturas

- Lo que se oye con TalkBack: los `.txt` de uiautomator dan un orden lógico, pero no reemplazan escucharlo. El de la
  lista se corta en la estación 6.
- El foco del lector en «Pregunta N de M» y en el puntaje, y los anuncios `polite` del quiz y del aviso de borrado.
- Animaciones: la entrada de la mascota (`duracion.asomo`), el estampado de sellos y la ausencia de animación con
  reducir movimiento. 01 y 03 se ven iguales en reposo, que es lo esperado.
- Tiempos: RNF02 (estación ≤ 2 s) y si el problema de I3 dura un cuadro o más.
- Contraste exacto: se estimó a la vista contra la tabla de `04_marca.md`. Todas las combinaciones vistas están en
  la tabla permitida.
- iPad (contenido centrado con `anchoMaximoContenido`, fondo de tableta de la Bienvenida) y orientación horizontal:
  no hay capturas (límite declarado).

## Estado de las correcciones (paso 4.3)

| Hallazgo | Estado | Dónde |
|---|---|---|
| I1 | Corregido: decisión vigente con «Cambiar mi decisión» y «Acerca de» con logo y versiones | `HU12: cambiar la decisión de envío y acerca de en Ajustes` |
| I2 | Las capturas estaban desactualizadas; la versión vigente ya muestra «Estación guiada» | `paso-4.3/02-estaciones-final-guiada.png` |
| I3 | Corregido: la vista de pregunta queda montada entre preguntas; verificado a 0,3 s | `HU08: el quiz mantiene montada la vista de pregunta` |
| I4 | Corregido: tope de 1,2 en la cifra de los sellos pequeños y marca fuera del hexágono en la lista del Pasaporte | `HU19: tope de letra en la cifra de los sellos pequeños` |
| I5 | Parcial: quiz al 200 % y «no disponible» capturados; corregida la descripción errada de `paso-3.3/02a` y `02b`. Faltan la Bienvenida al 200 % y el aviso de borrado (requieren borrar la visita del emulador). «Menos de 5 preguntas» no se alcanza con el banco real | `docs/capturas/etapa-6/paso-4.3/` |

Los hallazgos menores M1 a M7 quedan como trabajo futuro.
