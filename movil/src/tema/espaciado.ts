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
  normal: 24,
  grande: 48,
} as const;

// Grosor de bordes: fino en tarjetas y marcadores; grueso en controles (botones).
export const grosorBorde = {
  fino: 1,
  grueso: 2,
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
} as const;

// Ancho de los hexágonos (punta arriba). El alto es ancho × proporcionHexagono (2 ÷ √3).
export const hexagono = {
  pequeno: 48,
  mediano: 88,
  grande: 120,
} as const;
export const proporcionHexagono = 2 / Math.sqrt(3);

// Alto mínimo del botón principal hexagonal (BotonHex).
export const altoBotonHex = 56;
