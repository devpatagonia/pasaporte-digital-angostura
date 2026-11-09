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

// Alto mínimo de una banda de ilustración elástica: por debajo se oculta (es decorativa y lo primero
// que cede espacio), para no mostrar un dibujo ilegible ni recortar su etiqueta.
export const altoMinimoIlustracion = 64;

// Tope de ampliación del texto del sistema para títulos Oswald (display): 1,5×. El texto de lectura
// no se limita (RNF06); los títulos en mayúsculas condensadas ya son grandes y se parten a mitad de palabra.
export const escalaMaximaDisplay = 1.5;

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
} as const;

// Lado máximo del visor cuadrado del escáner (en tablet no crece más; en teléfono usa el ancho).
export const anchoMaximoMarcoEscaner = 320;
// El visor es una fracción del alto de la pantalla (así caben título, estado y el inicio de la tarjeta manual
// sin desplazar en un teléfono de ~800 dp), nunca menor que este lado.
export const fraccionAltoMarcoEscaner = 0.3;
export const anchoMinimoMarcoEscaner = 180;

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
