// Normalizacion de codigos de estacion (RN02, RN04). Logica pura: no abre URL ni consulta la base.
// Formato canonico: 'EST-NN' (dos digitos, 01 a 99).
// Entradas aceptadas:
//   - QR: https://pasaporte.<dominio>/e/EST-03 (se extrae el codigo sin abrir la URL; funciona sin conexion)
//   - Ingreso manual: 'EST-03', 'est-03', 'EST-3', 'EST 3', '3', '03'
// No se usa el constructor URL porque su implementacion en React Native es incompleta.

const PATRON_CODIGO = /^EST-(\d{2})$/;
const PATRON_URL =
  /^https:\/\/pasaporte\.[a-z0-9-]+(?:\.[a-z0-9-]+)*(?::\d{1,5})?\/e\/([^/?#\s]+)\/?(?:[?#]\S*)?$/i;
const PATRON_CODIGO_EN_URL = /^EST-(\d{2})$/i;
const PATRON_MANUAL = /^(?:EST[-\s]?)?(\d{1,2})$/i;

/** Largo maximo de una entrada; protege contra textos arbitrarios leidos de un QR ajeno. */
export const LARGO_MAXIMO_ENTRADA = 300;

/** Formatea un numero de estacion (1..99) como codigo canonico; null si esta fuera de rango. */
export function formatearCodigo(numero: number): string | null {
  if (!Number.isInteger(numero) || numero < 1 || numero > 99) {
    return null;
  }
  return `EST-${String(numero).padStart(2, '0')}`;
}

/** true si el valor ya esta en formato canonico 'EST-NN' con NN entre 01 y 99. */
export function esCodigoEstacion(valor: string): boolean {
  const coincidencia = PATRON_CODIGO.exec(valor);
  return coincidencia !== null && Number(coincidencia[1]) >= 1;
}

/** Extrae el codigo canonico de una URL de QR del pasaporte; null si la URL no tiene ese formato. */
export function extraerCodigoDeUrl(texto: string): string | null {
  const url = PATRON_URL.exec(texto);
  if (url === null) {
    return null;
  }
  const segmento = PATRON_CODIGO_EN_URL.exec(url[1]);
  if (segmento === null) {
    return null;
  }
  return formatearCodigo(Number(segmento[1]));
}

/**
 * Convierte lo leido del QR o lo escrito a mano en 'EST-NN'.
 * Devuelve null si la entrada no corresponde a un codigo de estacion.
 * Que el codigo exista en la version vigente lo decide el repositorio (consulta a SQLite).
 */
export function normalizarCodigo(entrada: string): string | null {
  if (typeof entrada !== 'string') {
    return null;
  }
  const texto = entrada.trim();
  if (texto.length === 0 || texto.length > LARGO_MAXIMO_ENTRADA) {
    return null;
  }
  if (/^https?:\/\//i.test(texto)) {
    return extraerCodigoDeUrl(texto);
  }
  const manual = PATRON_MANUAL.exec(texto);
  if (manual === null) {
    return null;
  }
  return formatearCodigo(Number(manual[1]));
}
