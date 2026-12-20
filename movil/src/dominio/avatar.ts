// Avatar del pasaporte (decision de Gerald del 20-12-2026; docs/especificacion/08_avatar.md). Logica pura.
//
// - El apodo NO es texto libre (RNF09): «<Nombre del icono> del Biobío NNNN». La interfaz en ingles traduce
//   el nombre del icono; aqui siempre se arma en espanol (es lo que se envia al servidor).
// - El codigo de recuperacion lo genera el servidor: XXXX-XXXX-XXXX-XXXX con un alfabeto sin caracteres
//   confundibles. Aqui solo se normaliza lo que escribe o escanea el visitante.
// - El respaldo es una foto del avance por CODIGOS (estacion, insignia, pregunta), nunca ids locales ni
//   UUID de eventos o de sesion.
import type { ModoRonda, Plumas } from './ronda';

export const ICONOS_AVATAR = [
  'huala',
  'garza',
  'martin_pescador',
  'perdiz',
  'turca',
  'yeco',
] as const;
export type IconoAvatar = (typeof ICONOS_AVATAR)[number];

/** Nombre visible de cada icono (aves con foto en el contenido de la app). */
export const NOMBRES_ICONO_AVATAR: Readonly<Record<IconoAvatar, string>> = {
  huala: 'Huala',
  garza: 'Garza',
  martin_pescador: 'Martín pescador',
  perdiz: 'Perdiz',
  turca: 'Turca',
  yeco: 'Yeco',
};

export const NUMERO_APODO_MINIMO = 1000;
export const NUMERO_APODO_MAXIMO = 9999;
/** Largo maximo del apodo (CHECK de avatar_local). */
export const LARGO_MAXIMO_APODO = 60;

export function esIconoAvatar(valor: unknown): valor is IconoAvatar {
  return typeof valor === 'string' && (ICONOS_AVATAR as readonly string[]).includes(valor);
}

/**
 * Apodo generado: «Huala del Biobío 4821». `aleatorio` devuelve un numero en [0, 1) (Math.random por
 * omision; inyectable en pruebas). «Otro nombre» = volver a llamar.
 */
export function generarApodo(icono: IconoAvatar, aleatorio: () => number = Math.random): string {
  const rango = NUMERO_APODO_MAXIMO - NUMERO_APODO_MINIMO + 1;
  const valor = aleatorio();
  const fraccion = Number.isFinite(valor) ? Math.min(Math.max(valor, 0), 0.999999999) : 0;
  const numero = NUMERO_APODO_MINIMO + Math.floor(fraccion * rango);
  return `${NOMBRES_ICONO_AVATAR[icono]} del Biobío ${numero}`;
}

/** true si el apodo tiene la forma que genera la app para ese icono (sin texto libre). */
export function esApodoValido(apodo: unknown, icono: IconoAvatar): apodo is string {
  if (typeof apodo !== 'string') return false;
  const prefijo = `${NOMBRES_ICONO_AVATAR[icono]} del Biobío `;
  if (!apodo.startsWith(prefijo)) return false;
  const numero = apodo.slice(prefijo.length);
  return /^\d{4}$/.test(numero) && Number(numero) >= NUMERO_APODO_MINIMO;
}

/**
 * Alfabeto del codigo de recuperacion (sin 0/O, 1/I/L). Ojo: 31 simbolos x 16 caracteres dan ≈ 79,3 bits,
 * apenas bajo los «al menos 80 bits» de 08_avatar.md (lo decide el servidor).
 */
export const ALFABETO_CODIGO = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const PATRON_CODIGO_CANONICO =
  /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}(-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}){3}$/;

/**
 * Normaliza lo que escribe o escanea el visitante: mayusculas, sin espacios ni guiones. Devuelve la forma
 * canonica XXXX-XXXX-XXXX-XXXX o null si no son 16 simbolos del alfabeto (igual que el servidor).
 */
export function normalizarCodigoRecuperacion(texto: unknown): string | null {
  if (typeof texto !== 'string' || texto.length > 64) return null;
  const limpio = texto.toUpperCase().replace(/[\s-]+/g, '');
  if (limpio.length !== 16) return null;
  for (const caracter of limpio) {
    if (!ALFABETO_CODIGO.includes(caracter)) return null;
  }
  return limpio.match(/.{4}/g)!.join('-');
}

/** true si ya esta en la forma canonica (lo que se guarda en el almacen seguro). */
export function esCodigoRecuperacion(valor: unknown): valor is string {
  return typeof valor === 'string' && PATRON_CODIGO_CANONICO.test(valor);
}

// ---------------------------------------------------------------------------------------------
// Respaldo del avance (formato 1). Lo arma src/datos/respaldoAvatar.ts y lo guarda el servidor.

export const FORMATO_RESPALDO = 1;
/** Tope del servidor para el respaldo (413 si se supera). */
export const MAXIMO_BYTES_RESPALDO = 256 * 1024;

export interface VisitaRespaldo {
  codigo_estacion: string;
  metodo: 'qr' | 'manual';
  fecha: string;
}

export interface RespuestaRespaldo {
  codigo_estacion: string;
  orden_opcion: number;
  es_correcta: boolean;
  es_primer_intento: boolean;
  fecha: string;
}

export interface InsigniaRespaldo {
  codigo: string;
  fecha: string;
}

export interface RondaRespaldo {
  codigo_estacion: string;
  modo: ModoRonda;
  cantidad: number;
  aciertos: number;
  errores: number;
  gotas_restantes: number;
  plumas: Plumas;
  superada: boolean;
  mejor_racha: number;
  fecha: string;
}

export interface GranTravesiaRespaldo {
  modo: ModoRonda;
  aciertos: number;
  errores: number;
  gotas_restantes: number;
  mejor_racha: number;
  plumas: Plumas;
  superada: boolean;
  fecha: string;
}

export interface PreguntaFalladaRespaldo {
  codigo: string;
  veces: number;
}

export interface RespaldoAvance {
  formato: typeof FORMATO_RESPALDO;
  /** Numero de la version de contenido de la sesion respaldada (RN01). */
  version_contenido: number;
  exportado_en: string;
  visitas: VisitaRespaldo[];
  respuestas: RespuestaRespaldo[];
  insignias: InsigniaRespaldo[];
  rondas: RondaRespaldo[];
  gran_travesia: GranTravesiaRespaldo[];
  preguntas_falladas: PreguntaFalladaRespaldo[];
}

/** Resumen para «¿Este es tu pasaporte?» (sin abrir la base). */
export interface DescripcionRespaldo {
  estacionesVisitadas: number;
  /** Estaciones con al menos una ronda superada. */
  estacionesSuperadas: number;
  insignias: number;
  /** Suma de las mejores plumas por estacion (como plumas_obtenidas). */
  plumas: number;
  granTravesiaSuperada: boolean;
  exportadoEn: string | null;
}

export const DESCRIPCION_VACIA: DescripcionRespaldo = {
  estacionesVisitadas: 0,
  estacionesSuperadas: 0,
  insignias: 0,
  plumas: 0,
  granTravesiaSuperada: false,
  exportadoEn: null,
};

export function describirRespaldo(respaldo: RespaldoAvance | null): DescripcionRespaldo {
  if (respaldo === null) return DESCRIPCION_VACIA;
  const mejores = new Map<string, number>();
  for (const ronda of respaldo.rondas) {
    if (!ronda.superada) continue;
    mejores.set(
      ronda.codigo_estacion,
      Math.max(mejores.get(ronda.codigo_estacion) ?? 0, ronda.plumas),
    );
  }
  let plumas = 0;
  for (const valor of mejores.values()) plumas += valor;
  return {
    estacionesVisitadas: new Set(respaldo.visitas.map((v) => v.codigo_estacion)).size,
    estacionesSuperadas: mejores.size,
    insignias: new Set(respaldo.insignias.map((i) => i.codigo)).size,
    plumas,
    granTravesiaSuperada: respaldo.gran_travesia.some((g) => g.superada),
    exportadoEn: respaldo.exportado_en,
  };
}

/** Bytes UTF-8 de un texto (sin TextEncoder: igual en Hermes y Node). */
export function bytesUtf8(texto: string): number {
  let total = 0;
  for (let i = 0; i < texto.length; i += 1) {
    const codigo = texto.charCodeAt(i);
    if (codigo < 0x80) total += 1;
    else if (codigo < 0x800) total += 2;
    else if (codigo >= 0xd800 && codigo <= 0xdbff && i + 1 < texto.length) {
      total += 4;
      i += 1;
    } else total += 3;
  }
  return total;
}
