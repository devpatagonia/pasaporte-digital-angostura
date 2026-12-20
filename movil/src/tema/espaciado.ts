export const espaciado = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

// Tamaño mínimo de objetivos táctiles (RNF06): 44 × 44 pt.
export const tactilMinimo = 44;

// Tamaños de ícono (Ionicons): normal en botones y listas; grande en estados vacíos y destacados.
export const tamanoIcono = {
  // Íconos dentro de marcas pequeñas (insignia ✓ de un sello del mapa, hexágonos de la leyenda).
  pequeno: 16,
  normal: 24,
  grande: 48,
} as const;

// Grosor de bordes: fino en tarjetas y marcadores; grueso en controles (botones).
export const grosorBorde = {
  fino: 1,
  grueso: 2,
  // Señal de estado sobre una ilustración (p. ej. borde naranja de la estación «Siguiente» del mapa).
  destacado: 4,
} as const;

// Logo de Colbún (assets/marca/logo.png, 1552 × 448 px): ancho en pt y proporción ancho/alto.
export const anchoLogo = 192;
// Alto derivado de la proporción real del logo (1552 × 448 px).
export const altoLogo = Math.round((anchoLogo * 448) / 1552);
// Logo compacto de Bienvenida: deja más alto libre para que la pantalla quepa sin desplazar.
export const anchoLogoCompacto = 160;
export const altoLogoCompacto = Math.round((anchoLogoCompacto * 448) / 1552);

// Logo de Angostura del Biobío (assets/bienvenida/logo-angostura-biobio.webp, 667 × 233 px a @1x), sobre el
// cielo de la Bienvenida: ancho en pt, alto derivado de su proporción y tope como fracción del ancho útil
// (en teléfonos angostos se achica sin deformarse: `contentFit="contain"`).
export const anchoLogoCentro = 240;
export const altoLogoCentro = Math.round((anchoLogoCentro * 233) / 667);
export const anchoMaximoLogoCentro = '80%';

// Logo de Colbún dentro de la tarjeta blanca de Bienvenida: tope como fracción del ancho de la tarjeta.
export const anchoMaximoLogoCompacto = '60%';

// Ancho de ventana desde el que se usa el fondo de tableta (proporción 3:4) en lugar del de teléfono (9:16).
export const anchoMinimoTableta = 600;

// Mascota del Centro (assets/bienvenida/mascota.webp, 457 × 323 px a @1x) asomada sobre la tarjeta de
// Bienvenida. Es decorativa y lo primero que cede: bajo `altoMinimoMascota` no se dibuja; nunca pasa de
// `altoMaximoMascota` (el sobrante queda como cielo). `proporcionMascota` = ancho ÷ alto de la imagen.
export const altoMinimoMascota = 96;
export const altoMaximoMascota = 200;
export const proporcionMascota = 457 / 323;

// Alto mínimo de una banda de ilustración elástica: por debajo se oculta (es decorativa y lo primero
// que cede espacio), para no mostrar un dibujo ilegible ni recortar su etiqueta.
export const altoMinimoIlustracion = 64;

// Escala de texto del sistema en la que la ilustración de un encabezado que cede con la letra
// (`EncabezadoIlustrado cedeConLetra`, Estación) ya no se dibuja. Entre 1 y este valor pierde alto en
// proporción a lo que crece la letra (con letra normal no cambia): así, al 200 %, el aviso de una insignia
// nueva cabe al abrir la estación sobre el botón fijo del pie (Fase 4b, defecto 2).
export const escalaTextoSinIlustracion = 1.75;

// Tope de ampliación del texto del sistema para títulos Oswald (display): 1,5×. El texto de lectura
// no se limita (RNF06); los títulos en mayúsculas condensadas ya son grandes y se parten a mitad de palabra.
export const escalaMaximaDisplay = 1.5;

// Tope para la cifra de un sello pequeño (lista del Mapa y del Pasaporte, 48 pt): a 1,5× desbordaba el
// hexágono y la marca de estado (✓, huellas) la tapaba al 200 % (auditoría visual de la etapa 6, I4). La
// cifra se repite en el texto accesible («Estación 3, …») y el nombre al lado crece sin tope.
export const escalaMaximaCifraSelloPequeno = 1.2;

// Escala de texto del sistema desde la que las cuadrículas de tarjetas (Colección) pasan a 1 columna,
// para que nombres largos no se corten ni se partan a mitad de palabra con letra grande (RNF06).
// 1,25 (y no 1,3): Android entrega la escala como float (1,3f llega como 1,2999999) y `>= 1.3` fallaría;
// 1,25 queda entre los niveles 1,15 y 1,3 de Android.
export const escalaTextoUnaColumna = 1.25;

// Ancho base del nombre en una fila de lista con chip de estado a su derecha (FilaEstacion), por unidad de
// escala de texto (se multiplica por `fontScale`). Equivale a la palabra más larga de un nombre de estación
// en `cuerpo` 16 («hidroeléctrico» ≈ 96 dp): el nombre nunca queda más angosto que eso, así no se parte a
// mitad de palabra. Si junto a ese ancho no cabe el chip, el chip baja bajo el nombre (flexWrap).
export const anchoMinimoNombreFila = 96;

// Alto máximo de la hoja inferior de retroalimentación (fracción del alto de la ventana): deja ver arriba
// parte de la pantalla de la que sale; si el texto no cabe (letra al 200 %), el cuerpo se desplaza.
export const altoMaximoHoja = '85%';

// Alto mínimo de botones (≥ tactilMinimo).
export const altoBoton = 48;

// Ancho máximo legible del contenido en tablet (~60 caracteres por línea).
export const anchoMaximoContenido = 640;

export const radio = {
  sm: 8,
  md: 12,
  lg: 20,
  completo: 999,
} as const;

// Opacidades de retroalimentación (presionado) y de estado deshabilitado.
export const opacidad = {
  presionado: 0.85,
  deshabilitado: 0.5,
  // Velo oscuro sobre la cámara fuera del marco hexagonal del escáner: muestra dónde apuntar.
  velo: 0.55,
  // Velo sobre el contenido detrás de un panel inferior (p. ej. estación pendiente en el mapa).
  veloPanel: 0.4,
} as const;

// Ancho de la ventana hexagonal del escáner como fracción del ancho de la zona de cámara (también se acota
// por el alto libre sobre los avisos superpuestos, para que con letra grande la ventana se achique).
export const fraccionAnchoMarcoEscaner = 0.7;

// Ancho de los hexágonos (punta arriba). El alto es ancho × proporcionHexagono (2 ÷ √3).
export const hexagono = {
  // Solo leyendas (no tocable: queda bajo 44 × 44).
  mini: 28,
  pequeno: 48,
  mediano: 88,
  grande: 120,
} as const;
export const proporcionHexagono = 2 / Math.sqrt(3);

// Alto mínimo del botón principal hexagonal (BotonHex).
export const altoBotonHex = 56;

// Barra de progreso segmentada (Pasaporte): alto de cada segmento. No lleva texto dentro (el avance va
// escrito al lado), así que su alto puede ser fijo.
export const altoBarraProgreso = 12;

// Ancho de cada tarjeta del carrusel de insignias (Pasaporte): en un teléfono de 360 dp caben dos y asoma
// la tercera, para que se note que hay más. El alto crece con el texto; con letra grande es una lista.
export const anchoTarjetaInsignia = 148;

// Imagen del diploma al compartir (Fase 4b, defecto 5): se captura una copia de la tarjeta fuera de la pantalla,
// con este ancho fijo (pt) y con el texto a `escalaTextoImagen` (sin la ampliación del sistema), para que la
// imagen tenga la misma proporción con cualquier letra. La tarjeta visible sigue creciendo con la letra (RNF06).
export const anchoImagenDiploma = 360;
export const escalaTextoImagen = 1;

// Plano del mapa (03 Mapa). Conserva la proporción de su ilustración y no se estira: en tablet se centra
// con este ancho máximo. Con un plano de al menos `anchoPlanoSellosMedianos` los sellos son `mediano`;
// por debajo (teléfono) son `pequeno` para que no se toquen entre sí (siguen siendo ≥ 44 × 44).
export const anchoMaximoPlano = 560;
export const anchoPlanoSellosMedianos = 440;

// Sendero punteado que une las estaciones en orden: grosor del trazo y separación entre puntos.
export const sendero = {
  grosor: 4,
  separacion: 10,
} as const;

// Avatar del pasaporte (08_avatar.md): diámetro de la foto del ave (pequeno en Ajustes, mediano en la
// tarjeta del Pasaporte y en la grilla para elegir, grande en la confirmación de recuperar).
export const tamanoFotoAvatar = {
  pequeno: 56,
  mediano: 80,
  grande: 112,
} as const;

// Lado máximo del QR del código de recuperación (se achica si la pantalla es más angosta).
export const ladoQrRecuperacion = 180;
