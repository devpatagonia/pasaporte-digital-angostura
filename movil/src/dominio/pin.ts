// Logica pura del PIN de reinicio para equipos del centro y su bloqueo local (HU20, CU-12, CP-19).
// Sin React, sin SQLite y sin Expo: la usan src/datos/repoPin.ts, src/actualizacion y las pruebas.
//
// Reglas:
//   - Formula compartida con la API: SHA-256(UTF-8("<pin_sal>:<pin>")) en hex minusculas (64 chars).
//   - Comparacion en tiempo constante tras validar largo 64 y formato hexadecimal minusculas.
//   - Bloqueo local: 5 fallos seguidos -> 5 minutos; durante el bloqueo no evalua el PIN ni extiende
//     el plazo; ante reloj atrasado o fecha ilegible reprograma 5 minutos completos desde ahora
//     (nunca desbloquea); al vencer o acertar, el contador vuelve a 0.
//   - Al recibir un hash nuevo del servidor nunca borra un bloqueo vigente; sin bloqueo, reinicia el
//     contador a 0.
//   - Bandera de entorno: solo '1' activa el modo equipo del centro.

export const LARGO_HASH_PIN = 64;
export const LARGO_SAL_PIN = 32;
export const MAXIMO_INTENTOS_PIN = 5;
export const DURACION_BLOQUEO_PIN_MS = 5 * 60_000;

const PATRON_HASH_PIN = /^[0-9a-f]{64}$/;
const PATRON_SAL_PIN = /^[0-9a-f]{32}$/;

/** Funcion inyectable que calcula SHA-256(UTF-8(texto)) en hexadecimal. */
export type FuncionSha256Hex = (texto: string) => Promise<string>;

/** Respuesta valida de GET /api/v1/configuracion-centro. */
export interface ConfiguracionCentroRemota {
  pin_reinicio_hash: string;
  pin_sal: string;
}

/** Fila unica persistida en la tabla SQLite `configuracion_local`. */
export interface EstadoPinLocal {
  pin_reinicio_hash: string | null;
  pin_sal: string | null;
  intentos_fallidos: number;
  bloqueado_hasta: string | null;
  bloqueado_desde: string | null;
}

export const ESTADO_PIN_VACIO: EstadoPinLocal = {
  pin_reinicio_hash: null,
  pin_sal: null,
  intentos_fallidos: 0,
  bloqueado_hasta: null,
  bloqueado_desde: null,
};

export type EstadoBloqueoPin =
  | {
      bloqueado: true;
      restanteMs: number;
      bloqueadoHasta: string | null;
      /** true si se reprogramo un plazo completo de 5 min por reloj atrasado o fecha ilegible. */
      reprogramado: boolean;
      siguienteEstado: EstadoPinLocal;
    }
  | {
      bloqueado: false;
      /** true si habia un bloqueo guardado que ya vencio y debe limpiarse junto con el contador. */
      vencido: boolean;
      restanteMs: 0;
      siguienteEstado: EstadoPinLocal;
    };

export type ResultadoIntentoPin =
  | {
      estado: 'sin_pin';
      persistir: false;
      siguienteEstado: EstadoPinLocal;
    }
  | {
      estado: 'bloqueado';
      recienBloqueado: boolean;
      reprogramado: boolean;
      restanteMs: number;
      bloqueadoHasta: string | null;
      persistir: boolean;
      siguienteEstado: EstadoPinLocal;
    }
  | {
      estado: 'incorrecto';
      intentosFallidos: number;
      intentosRestantes: number;
      persistir: true;
      siguienteEstado: EstadoPinLocal;
    }
  | {
      estado: 'valido';
      persistir: boolean;
      siguienteEstado: EstadoPinLocal;
    };

export interface ResultadoActualizacionPin {
  /** true si el hash o la sal cambiaron respecto a lo guardado. */
  cambiado: boolean;
  /** true si habia un bloqueo vigente que se conservo intacto (o reprogramado ante reloj atrasado). */
  bloqueoConservado: boolean;
  siguienteEstado: EstadoPinLocal;
}

/** Solo EXPO_PUBLIC_MODO_EQUIPO_CENTRO === '1' activa el modo equipo del centro. */
export function esModoEquipoCentro(valor: unknown): boolean {
  return valor === '1';
}

export function esHashPinValido(valor: unknown): valor is string {
  return typeof valor === 'string' && PATRON_HASH_PIN.test(valor);
}

export function esSalPinValida(valor: unknown): valor is string {
  return typeof valor === 'string' && PATRON_SAL_PIN.test(valor);
}

export function tienePinConfigurado(
  estado: Pick<EstadoPinLocal, 'pin_reinicio_hash' | 'pin_sal'>,
): boolean {
  return esHashPinValido(estado.pin_reinicio_hash) && esSalPinValida(estado.pin_sal);
}

/**
 * Valida el cuerpo de GET /api/v1/configuracion-centro. Exige exactamente 64 y 32 hex minusculas
 * para cumplir el contrato y los CHECK de configuracion_local.
 */
export function interpretarConfiguracionCentro(cuerpo: unknown): ConfiguracionCentroRemota | null {
  if (typeof cuerpo !== 'object' || cuerpo === null || Array.isArray(cuerpo)) return null;
  const { pin_reinicio_hash: hash, pin_sal: sal } = cuerpo as Record<string, unknown>;
  if (!esHashPinValido(hash) || !esSalPinValida(sal)) return null;
  return { pin_reinicio_hash: hash, pin_sal: sal };
}

/** Rechaza sustitutos UTF-16 sueltos que no tienen representacion UTF-8 valida. */
function esCadenaUtf8Valida(texto: string): boolean {
  for (let i = 0; i < texto.length; i += 1) {
    const unidad = texto.charCodeAt(i);
    if (unidad >= 0xd800 && unidad <= 0xdbff) {
      if (i + 1 >= texto.length) return false;
      const siguiente = texto.charCodeAt(i + 1);
      if (siguiente < 0xdc00 || siguiente > 0xdfff) return false;
      i += 1;
    } else if (unidad >= 0xdc00 && unidad <= 0xdfff) {
      return false;
    }
  }
  return true;
}

/**
 * Compara dos hashes SHA-256 en tiempo constante tras validar largo 64 y hex en minusculas.
 * Recorre siempre los 64 caracteres sin cortocircuito.
 */
export function compararHashesPin(a: string, b: string): boolean {
  if (!esHashPinValido(a) || !esHashPinValido(b)) return false;
  let diferencia = 0;
  for (let i = 0; i < LARGO_HASH_PIN; i += 1) {
    diferencia |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diferencia === 0;
}

/** Calcula SHA-256(UTF-8("<pin_sal>:<pin>")) en hex minusculas. Nunca incluye el PIN en errores. */
export async function calcularHashPin(
  pinSal: string,
  pin: string,
  sha256Hex: FuncionSha256Hex,
): Promise<string> {
  if (!esSalPinValida(pinSal)) {
    throw new Error('La sal del PIN no cumple el formato hexadecimal de 32 caracteres.');
  }
  if (typeof pin !== 'string' || !esCadenaUtf8Valida(pin)) {
    throw new Error('El PIN contiene caracteres no validos.');
  }
  const calculado = (await sha256Hex(`${pinSal}:${pin}`)).toLowerCase();
  if (!esHashPinValido(calculado)) {
    throw new Error('El calculo SHA-256 del PIN devolvio un formato invalido.');
  }
  return calculado;
}

/** ETag fuerte del servidor para /api/v1/configuracion-centro: `"<sha256(hash + ':' + sal)>"`. */
export async function calcularEtagConfiguracionCentro(
  pinReinicioHash: string,
  pinSal: string,
  sha256Hex: FuncionSha256Hex,
): Promise<string> {
  if (!esHashPinValido(pinReinicioHash) || !esSalPinValida(pinSal)) {
    throw new Error('El hash o la sal del PIN no cumplen el formato exigido.');
  }
  const huella = (await sha256Hex(`${pinReinicioHash}:${pinSal}`)).toLowerCase();
  if (!esHashPinValido(huella)) {
    throw new Error('El calculo SHA-256 del ETag devolvio un formato invalido.');
  }
  return `"${huella}"`;
}

/** Verifica un PIN contra sal y hash guardados usando comparacion en tiempo constante. */
export async function verificarPinConHash(
  pin: string,
  pinSal: string,
  hashGuardado: string,
  sha256Hex: FuncionSha256Hex,
): Promise<boolean> {
  if (
    typeof pin !== 'string' ||
    !esCadenaUtf8Valida(pin) ||
    !esSalPinValida(pinSal) ||
    !esHashPinValido(hashGuardado)
  ) {
    return false;
  }
  const calculado = await calcularHashPin(pinSal, pin, sha256Hex);
  return compararHashesPin(calculado, hashGuardado);
}

/**
 * Evalua el bloqueo persistido respecto al reloj inyectado `ahora`.
 * - Sin bloqueo guardado: devuelve desbloqueado conservando el contador actual.
 * - Reloj actual ilegible con bloqueo activo: nunca desbloquea.
 * - Fecha guardada ilegible/incoherente o reloj atrasado (`ahora < bloqueado_desde` o demora > 5 min):
 *   reprograma 5 minutos completos desde `ahora` (nunca desbloquea).
 * - Bloqueo vigente: no extiende el plazo.
 * - Bloqueo vencido (`ahora >= bloqueado_hasta`): reinicia contador a 0 y limpia el bloqueo.
 */
export function evaluarBloqueoPin(estado: EstadoPinLocal, ahora: string): EstadoBloqueoPin {
  if (estado.bloqueado_hasta === null && estado.bloqueado_desde === null) {
    return {
      bloqueado: false,
      vencido: false,
      restanteMs: 0,
      siguienteEstado: { ...estado },
    };
  }

  const ahoraMs = Date.parse(ahora);
  if (!Number.isFinite(ahoraMs)) {
    return {
      bloqueado: true,
      restanteMs: DURACION_BLOQUEO_PIN_MS,
      bloqueadoHasta: null,
      reprogramado: false,
      siguienteEstado: { ...estado },
    };
  }

  const hastaMs = estado.bloqueado_hasta !== null ? Date.parse(estado.bloqueado_hasta) : Number.NaN;
  const desdeMs = estado.bloqueado_desde !== null ? Date.parse(estado.bloqueado_desde) : Number.NaN;
  const fechaInvalida =
    !Number.isFinite(hastaMs) ||
    !Number.isFinite(desdeMs) ||
    hastaMs <= desdeMs ||
    hastaMs - desdeMs > DURACION_BLOQUEO_PIN_MS;
  const relojAtrasado =
    !fechaInvalida && (ahoraMs < desdeMs || hastaMs - ahoraMs > DURACION_BLOQUEO_PIN_MS);

  if (fechaInvalida || relojAtrasado) {
    const nuevoDesde = new Date(ahoraMs).toISOString();
    const nuevoHasta = new Date(ahoraMs + DURACION_BLOQUEO_PIN_MS).toISOString();
    return {
      bloqueado: true,
      restanteMs: DURACION_BLOQUEO_PIN_MS,
      bloqueadoHasta: nuevoHasta,
      reprogramado: true,
      siguienteEstado: {
        ...estado,
        intentos_fallidos: Math.max(estado.intentos_fallidos, MAXIMO_INTENTOS_PIN),
        bloqueado_desde: nuevoDesde,
        bloqueado_hasta: nuevoHasta,
      },
    };
  }

  if (ahoraMs >= hastaMs) {
    return {
      bloqueado: false,
      vencido: true,
      restanteMs: 0,
      siguienteEstado: {
        ...estado,
        intentos_fallidos: 0,
        bloqueado_desde: null,
        bloqueado_hasta: null,
      },
    };
  }

  return {
    bloqueado: true,
    restanteMs: hastaMs - ahoraMs,
    bloqueadoHasta: estado.bloqueado_hasta,
    reprogramado: false,
    siguienteEstado: { ...estado },
  };
}

/** Aplica el resultado (acierto o fallo) sobre un estado ya evaluado como no bloqueado. */
export function registrarResultadoPin(
  estadoDesbloqueado: EstadoPinLocal,
  coincide: boolean,
  ahora: string,
): Exclude<ResultadoIntentoPin, { estado: 'sin_pin' }> {
  if (coincide) {
    const requiereLimpiar =
      estadoDesbloqueado.intentos_fallidos !== 0 ||
      estadoDesbloqueado.bloqueado_hasta !== null ||
      estadoDesbloqueado.bloqueado_desde !== null;
    return {
      estado: 'valido',
      persistir: requiereLimpiar,
      siguienteEstado: {
        ...estadoDesbloqueado,
        intentos_fallidos: 0,
        bloqueado_desde: null,
        bloqueado_hasta: null,
      },
    };
  }

  const intentos = Math.max(0, estadoDesbloqueado.intentos_fallidos) + 1;
  if (intentos >= MAXIMO_INTENTOS_PIN) {
    const ahoraMs = Date.parse(ahora);
    const fechaValida = Number.isFinite(ahoraMs);
    const desde = fechaValida ? new Date(ahoraMs).toISOString() : 'invalida';
    const hasta = fechaValida
      ? new Date(ahoraMs + DURACION_BLOQUEO_PIN_MS).toISOString()
      : 'invalida';
    return {
      estado: 'bloqueado',
      recienBloqueado: true,
      reprogramado: false,
      restanteMs: DURACION_BLOQUEO_PIN_MS,
      bloqueadoHasta: fechaValida ? hasta : null,
      persistir: true,
      siguienteEstado: {
        ...estadoDesbloqueado,
        intentos_fallidos: intentos,
        bloqueado_desde: desde,
        bloqueado_hasta: hasta,
      },
    };
  }

  return {
    estado: 'incorrecto',
    intentosFallidos: intentos,
    intentosRestantes: MAXIMO_INTENTOS_PIN - intentos,
    persistir: true,
    siguienteEstado: {
      ...estadoDesbloqueado,
      intentos_fallidos: intentos,
      bloqueado_desde: null,
      bloqueado_hasta: null,
    },
  };
}

/**
 * Evalua un intento de PIN completo:
 * - Sin PIN guardado: falla cerrado sin llamar a `sha256Hex`.
 * - Durante un bloqueo vigente: rechaza sin evaluar el PIN ni extender el plazo (solo persiste si
 *   hubo reprogramacion por reloj atrasado o fecha ilegible).
 * - Sin bloqueo (o bloqueo recien vencido): verifica el PIN y actualiza intentos / bloqueo.
 */
export async function evaluarIntentoPin(
  estado: EstadoPinLocal,
  pin: string,
  ahora: string,
  sha256Hex: FuncionSha256Hex,
): Promise<ResultadoIntentoPin> {
  const hashGuardado = estado.pin_reinicio_hash;
  const salGuardada = estado.pin_sal;
  if (!esHashPinValido(hashGuardado) || !esSalPinValida(salGuardada)) {
    return {
      estado: 'sin_pin',
      persistir: false,
      siguienteEstado: { ...estado },
    };
  }

  const bloqueo = evaluarBloqueoPin(estado, ahora);
  if (bloqueo.bloqueado) {
    return {
      estado: 'bloqueado',
      recienBloqueado: false,
      reprogramado: bloqueo.reprogramado,
      restanteMs: bloqueo.restanteMs,
      bloqueadoHasta: bloqueo.bloqueadoHasta,
      persistir: bloqueo.reprogramado,
      siguienteEstado: bloqueo.siguienteEstado,
    };
  }

  const coincide = await verificarPinConHash(pin, salGuardada, hashGuardado, sha256Hex);
  const resultado = registrarResultadoPin(bloqueo.siguienteEstado, coincide, ahora);
  if (resultado.estado === 'valido') {
    return { ...resultado, persistir: resultado.persistir || bloqueo.vencido };
  }
  return resultado;
}

/**
 * Aplica un hash+sal recibido desde el servidor:
 * - Nunca borra un bloqueo vigente (si el reloj retrocedio, conserva la reprogramacion).
 * - Sin bloqueo vigente: si el hash o la sal son nuevos (o el bloqueo ya vencio), reinicia el
 *   contador a 0; si son exactamente los mismos que ya estaban guardados, conserva el contador.
 */
export function aplicarActualizacionPin(
  estadoActual: EstadoPinLocal,
  nuevoPin: ConfiguracionCentroRemota,
  ahora: string,
): ResultadoActualizacionPin {
  if (!esHashPinValido(nuevoPin.pin_reinicio_hash) || !esSalPinValida(nuevoPin.pin_sal)) {
    throw new Error('El hash o la sal del PIN recibidos no cumplen el formato exigido.');
  }

  const mismoPin =
    estadoActual.pin_reinicio_hash === nuevoPin.pin_reinicio_hash &&
    estadoActual.pin_sal === nuevoPin.pin_sal;
  const bloqueo = evaluarBloqueoPin(estadoActual, ahora);

  if (bloqueo.bloqueado) {
    return {
      cambiado: !mismoPin,
      bloqueoConservado: true,
      siguienteEstado: {
        ...bloqueo.siguienteEstado,
        pin_reinicio_hash: nuevoPin.pin_reinicio_hash,
        pin_sal: nuevoPin.pin_sal,
      },
    };
  }

  const reiniciarContador = !mismoPin || bloqueo.vencido;
  return {
    cambiado: !mismoPin,
    bloqueoConservado: false,
    siguienteEstado: {
      pin_reinicio_hash: nuevoPin.pin_reinicio_hash,
      pin_sal: nuevoPin.pin_sal,
      intentos_fallidos: reiniciarContador ? 0 : bloqueo.siguienteEstado.intentos_fallidos,
      bloqueado_desde: null,
      bloqueado_hasta: null,
    },
  };
}
