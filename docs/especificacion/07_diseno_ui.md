# 07 · Sistema de diseño de la interfaz

Complementa `01_pantallas.md` (qué muestra cada pantalla) y `04_marca.md` (colores y logo).
Este archivo define **cómo se ve y se siente** la app. Se aplica en todas las etapas.

## 1. Principios

1. **La naturaleza es la protagonista.** Fotos grandes, mucho espacio en blanco y una interfaz que no compite
   con el contenido.
2. **Una acción principal por pantalla.** Un solo botón primario (azul). Lo demás es secundario o de texto.
3. **Legible al sol y para todas las edades.** Texto oscuro sobre fondo claro, tamaños generosos, objetivos
   táctiles grandes. El público incluye niños, adultos mayores y grupos escolares.
4. **El pasaporte se siente como un pasaporte.** Sellos, progreso visible y pequeñas celebraciones al lograr algo.
5. **Coherencia antes que creatividad.** Cada pantalla se arma con los componentes de `src/ui/`. Si falta un
   componente, se crea en `src/ui/` y se reutiliza; no se estiliza «a mano» dentro de una pantalla.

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

Reglas de color (resumen de `04_marca.md`):
- **Azul `primario`** = acción y elemento activo. Texto blanco solo sobre azul o gris.
- **Naranja `acento`** = sellos e insignias, siempre con texto oscuro `#1A1A1A`.
- **Verde complementario** = estado «Completada» (ícono + texto). **Celeste** = agua en el mapa.
- Lima y amarillo: solo decorativos (fondos de ilustración, confeti), nunca con texto blanco.
- `superficie` (#F3F6F8) para fondos de sección; tarjetas en `fondo` (#FFFFFF) con `borde` o `elevacion.tarjeta`.
- Solo tema claro: en `app.json` se fija `"userInterfaceStyle": "light"`. El modo oscuro queda fuera del alcance.

## 3. Tipografía y texto

- Fuente del sistema (San Francisco / Roboto); sin fuentes externas.
- Mínimo **16** para texto de lectura; **14** solo para metadatos; **13** solo en etiquetas en mayúscula inicial.
- **Nunca** desactivar `allowFontScaling`. Nada de alturas fijas en contenedores con texto: deben crecer.
  Probar cada pantalla con el texto del sistema al **200 %** (RNF06): no se corta ni se superpone.
- Títulos en «Tipo oración» (no TODO MAYÚSCULAS). Máximo ~60 caracteres por línea en textos largos
  (`maxWidth` del contenedor en tablets).
- Tono de los textos: tuteo, frases cortas, positivo y claro. «¡Sello obtenido!», no «Operación exitosa».
  Errores: qué pasó y qué hacer («No reconocimos el código. Revisa que sea de una estación o escríbelo abajo»).

## 4. Componentes base (`movil/src/ui/`)

Cada componente: un archivo, props tipadas, solo tokens, `accessibilityRole` y `accessibilityLabel`
correctos, prueba con React Native Testing Library. Se exportan desde `src/ui/index.ts`.

| Componente | Descripción | Reglas clave |
|---|---|---|
| `Pantalla` | Contenedor con `SafeAreaView`, fondo y `ScrollView` opcional | Margen lateral `espaciado.md`; respeta áreas seguras |
| `Boton` | Variantes `primario` (azul, texto blanco), `secundario` (borde azul, texto azul), `texto` | Alto ≥ 48 (≥ `tactilMinimo`), `radio.md`, estado deshabilitado y cargando, retroalimentación al presionar (opacidad o escala 0.97) |
| `Titulo` / `Texto` | Envuelven `Text` con las variantes de `tipografia` | `Titulo` usa `accessibilityRole="header"` |
| `Tarjeta` | Superficie blanca, `radio.lg`, `elevacion.tarjeta`, padding `espaciado.md` | Si es tocable: `Pressable` con rol `button` |
| `ChipEstado` | Estado de estación: `pendiente` ○, `visitada` ✓, `completada` ★ | **Ícono + texto siempre**, nunca solo color (RNF06) |
| `BarraProgreso` | Progreso «3 de 8» con barra y texto | `accessibilityRole="progressbar"` con `accessibilityValue` |
| `Sello` | Sello circular de una estación en el pasaporte: obtenido (naranja con borde, número e ícono) o vacío (borde punteado gris) | Animación de «estampado» al obtenerlo (ver §6) |
| `InsigniaVista` | Insignia obtenida o bloqueada con nombre y condición | Bloqueada: ícono de candado + texto «Bloqueada», no solo gris |
| `ImagenContenido` | `expo-image` con relación de aspecto fija, `radio.lg`, marcador mientras carga | `accessibilityLabel` = texto alternativo del contenido |
| `EstadoVacio` | Ícono grande, título y una acción | Para colección vacía, pasaporte sin sellos, etc. |
| `MensajeError` | Ícono + texto en color `error` + acción para reintentar | Nunca solo un color rojo |
| `Cargando` | Indicador centrado con texto | Para cargas > 300 ms |

Íconos: `@expo/vector-icons` (familia **Ionicons** en toda la app, sin mezclar familias). Tamaño 24 en
botones y listas, 32–48 en estados vacíos. Si el paquete no está declarado en `movil/package.json`, se pide
autorización y se instala con `npx expo install @expo/vector-icons`.

## 5. Dirección visual por pantalla

- **Bienvenida:** fondo blanco; logo de Colbún arriba con margen libre; ilustración o foto del embalse/río
  (de prueba, marcada `[PRUEBA]` si aplica); título grande; 3 líneas con íconos (sin internet · gratis y
  voluntario · sin datos personales); botón primario «Comenzar recorrido» abajo, al alcance del pulgar.
- **Aviso de datos:** texto en bloques cortos con íconos ✓ «Qué se envía» / ✕ «Qué no se envía». Dos botones de
  **igual peso visual** (ambos `secundario` o ambos del mismo tamaño; ninguno destacado) para no inducir la
  decisión (RN09).
- **Mapa:** plano SVG limpio sobre `superficie`; agua en celeste; estaciones como círculos numerados con
  `ChipEstado`; encabezado con `BarraProgreso`; lista accesible debajo.
- **Escanear:** cámara a pantalla completa con un marco guía y una frase («Apunta al código QR de la
  estación»); entrada manual siempre visible abajo; linterna si el dispositivo la tiene.
- **Estación:** foto grande arriba (`ImagenContenido`), número y nombre, `ChipEstado`, texto en párrafos
  cortos, especies como tarjetas horizontales, botón primario «Responder desafío» (no en la estación 8).
- **Desafío:** una pregunta, opciones como tarjetas grandes tocables; tras responder, retroalimentación con
  ícono + texto (✓ «¡Correcto!» / ✕ «No es correcta, pero…») y la explicación; luego «Volver a la estación».
- **Pasaporte:** se ve como libreta: cuadrícula de 8 `Sello`, `BarraProgreso`, insignias debajo.
- **Colección:** cuadrícula de 2 columnas con foto y nombre; especies no descubiertas como silueta con «?»
  y texto «Por descubrir».
- **Ajustes:** lista agrupada con secciones (Datos y privacidad, Acerca de); filas de alto ≥ 48.

## 6. Movimiento y celebración

- Animaciones con `react-native-reanimated` (ya instalado). Cortas y con propósito; nada de animaciones en bucle.
- Al obtener un sello: escala 1.3 → 1.0 con leve rotación (`duracion.celebracion`) y vibración ligera
  solo si `expo-haptics` está disponible en Expo Go y se autorizó instalarlo.
- Al obtener una insignia: tarjeta modal con la insignia, título «¡Nueva insignia!» y botón «Continuar».
- **Respetar «reducir movimiento»** del sistema (`useReducedMotion` de Reanimated): sin animación, solo
  aparece el estado final.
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
3. Revisión en el teléfono con Expo Go: el usuario toma capturas de cada pantalla nueva (texto normal y al
   200 %) y las revisa contra este archivo antes de cerrar la etapa.
4. Referencias visuales opcionales en `docs/referencias/` (capturas de apps de museos o parques): se usan como
   guía de jerarquía y espaciado, **nunca** para copiar marcas, íconos ni ilustraciones de otros.
