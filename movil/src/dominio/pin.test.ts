import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  aplicarActualizacionPin,
  calcularEtagConfiguracionCentro,
  calcularHashPin,
  compararHashesPin,
  DURACION_BLOQUEO_PIN_MS,
  esHashPinValido,
  esModoEquipoCentro,
  esSalPinValida,
  ESTADO_PIN_VACIO,
  evaluarBloqueoPin,
  evaluarIntentoPin,
  interpretarConfiguracionCentro,
  MAXIMO_INTENTOS_PIN,
  verificarPinConHash,
  type EstadoPinLocal,
} from './pin';

interface VectorPin {
  descripcion: string;
  pin: string;
  pin_incorrecto: string;
  pin_sal: string;
  pin_reinicio_hash: string;
  etag: string;
}

interface ArchivoVectoresPin {
  formula: string;
  formula_etag: string;
  vectores: VectorPin[];
}

const RUTA_VECTORES = resolve(__dirname, '../../../api/pruebas/vectores_pin.json');
const ARCHIVO_VECTORES = JSON.parse(readFileSync(RUTA_VECTORES, 'utf8')) as ArchivoVectoresPin;

const sha256Node = async (texto: string): Promise<string> =>
  createHash('sha256').update(texto, 'utf8').digest('hex');

const T0 = Date.parse('2026-11-29T15:00:00.000Z');
const iso = (ms: number): string => new Date(ms).toISOString();

describe('dominio/pin · vectores compartidos con la API (api/pruebas/vectores_pin.json)', () => {
  it('lee al menos un vector desde la fuente unica del repositorio', () => {
    expect(ARCHIVO_VECTORES.vectores.length).toBeGreaterThanOrEqual(5);
  });

  it.each(ARCHIVO_VECTORES.vectores)(
    'coincide byte a byte en hash, ETag y verificacion: $descripcion',
    async (vector) => {
      const hash = await calcularHashPin(vector.pin_sal, vector.pin, sha256Node);
      expect(hash).toBe(vector.pin_reinicio_hash);
      expect(esHashPinValido(hash)).toBe(true);
      expect(esSalPinValida(vector.pin_sal)).toBe(true);

      const etag = await calcularEtagConfiguracionCentro(
        vector.pin_reinicio_hash,
        vector.pin_sal,
        sha256Node,
      );
      expect(etag).toBe(vector.etag);

      expect(
        await verificarPinConHash(vector.pin, vector.pin_sal, vector.pin_reinicio_hash, sha256Node),
      ).toBe(true);
      expect(
        await verificarPinConHash(
          vector.pin_incorrecto,
          vector.pin_sal,
          vector.pin_reinicio_hash,
          sha256Node,
        ),
      ).toBe(false);
    },
  );

  it('normaliza a minusculas si el proveedor SHA-256 devuelve hex en mayusculas', async () => {
    const vector = ARCHIVO_VECTORES.vectores[0];
    const sha256Mayusculas = async (texto: string) => (await sha256Node(texto)).toUpperCase();
    expect(await calcularHashPin(vector.pin_sal, vector.pin, sha256Mayusculas)).toBe(
      vector.pin_reinicio_hash,
    );
    expect(
      await verificarPinConHash(
        vector.pin,
        vector.pin_sal,
        vector.pin_reinicio_hash,
        sha256Mayusculas,
      ),
    ).toBe(true);
  });
});

describe('dominio/pin · comparacion en tiempo constante y validaciones', () => {
  const hashValido = ARCHIVO_VECTORES.vectores[0].pin_reinicio_hash;

  it('valida largo 64 y hex minusculas antes de comparar', () => {
    expect(compararHashesPin(hashValido, hashValido)).toBe(true);
    expect(compararHashesPin(hashValido, hashValido.toUpperCase())).toBe(false);
    expect(compararHashesPin(hashValido, hashValido.slice(0, 63))).toBe(false);
    expect(compararHashesPin(hashValido, `${hashValido}a`)).toBe(false);
    expect(compararHashesPin(hashValido, `g${hashValido.slice(1)}`)).toBe(false);
    expect(compararHashesPin('', '')).toBe(false);
  });

  it('recorre los 64 caracteres sin cortocircuito al diferir en el primer o ultimo caracter', () => {
    const distintoInicio = `${hashValido[0] === '0' ? '1' : '0'}${hashValido.slice(1)}`;
    const distintoFinal = `${hashValido.slice(0, 63)}${hashValido[63] === '0' ? '1' : '0'}`;

    const espia = jest.spyOn(String.prototype, 'charCodeAt');
    try {
      expect(compararHashesPin(hashValido, distintoInicio)).toBe(false);
      const llamadasInicio = espia.mock.calls.length;
      espia.mockClear();

      expect(compararHashesPin(hashValido, distintoFinal)).toBe(false);
      const llamadasFinal = espia.mock.calls.length;
      espia.mockClear();

      expect(compararHashesPin(hashValido, hashValido)).toBe(true);
      const llamadasIgual = espia.mock.calls.length;

      expect(llamadasInicio).toBe(128);
      expect(llamadasFinal).toBe(128);
      expect(llamadasIgual).toBe(128);
    } finally {
      espia.mockRestore();
    }
  });

  it('interpretarConfiguracionCentro acepta solo 64 y 32 hex minusculas', () => {
    const v = ARCHIVO_VECTORES.vectores[0];
    expect(
      interpretarConfiguracionCentro({
        pin_reinicio_hash: v.pin_reinicio_hash,
        pin_sal: v.pin_sal,
      }),
    ).toEqual({
      pin_reinicio_hash: v.pin_reinicio_hash,
      pin_sal: v.pin_sal,
    });
    expect(interpretarConfiguracionCentro(null)).toBeNull();
    expect(interpretarConfiguracionCentro([])).toBeNull();
    expect(
      interpretarConfiguracionCentro({
        pin_reinicio_hash: v.pin_reinicio_hash.toUpperCase(),
        pin_sal: v.pin_sal,
      }),
    ).toBeNull();
    expect(
      interpretarConfiguracionCentro({
        pin_reinicio_hash: v.pin_reinicio_hash,
        pin_sal: v.pin_sal.slice(0, 31),
      }),
    ).toBeNull();
  });

  it('calcularHashPin y verificarPinConHash rechazan sal invalida o sustitutos UTF-16 sueltos', async () => {
    const sha256 = jest.fn(sha256Node);
    await expect(calcularHashPin('corta', '482915', sha256)).rejects.toThrow(/sal/);
    await expect(
      calcularHashPin(ARCHIVO_VECTORES.vectores[0].pin_sal, '\ud800', sha256),
    ).rejects.toThrow(/caracteres no validos/);
    expect(
      await verificarPinConHash(
        '\ud800',
        ARCHIVO_VECTORES.vectores[0].pin_sal,
        ARCHIVO_VECTORES.vectores[0].pin_reinicio_hash,
        sha256,
      ),
    ).toBe(false);
    expect(sha256).not.toHaveBeenCalled();
  });

  it('esModoEquipoCentro solo devuelve true para exactamente "1"', () => {
    expect(esModoEquipoCentro('1')).toBe(true);
    for (const valor of [undefined, null, '', '0', 'true', ' 1', '1 ', '2', 1, true, false]) {
      expect(esModoEquipoCentro(valor)).toBe(false);
    }
  });
});

describe('dominio/pin · bloqueo, reloj atrasado y rotacion', () => {
  const v1 = ARCHIVO_VECTORES.vectores[0];
  const v2 = ARCHIVO_VECTORES.vectores[4];

  const estadoConPin = (parcial: Partial<EstadoPinLocal> = {}): EstadoPinLocal => ({
    ...ESTADO_PIN_VACIO,
    pin_reinicio_hash: v1.pin_reinicio_hash,
    pin_sal: v1.pin_sal,
    ...parcial,
  });

  it('falla cerrado sin PIN configurado y no llama a sha256Hex', async () => {
    const sha256 = jest.fn(sha256Node);
    const resultado = await evaluarIntentoPin(ESTADO_PIN_VACIO, v1.pin, iso(T0), sha256);
    expect(resultado).toEqual({
      estado: 'sin_pin',
      persistir: false,
      siguienteEstado: ESTADO_PIN_VACIO,
    });
    expect(sha256).not.toHaveBeenCalled();
  });

  it('cuenta 4 fallos, bloquea 5 minutos al quinto y no evalua ni extiende durante el bloqueo', async () => {
    let estado = estadoConPin();
    for (let intento = 1; intento <= 4; intento += 1) {
      const r = await evaluarIntentoPin(
        estado,
        v1.pin_incorrecto,
        iso(T0 + intento * 1000),
        sha256Node,
      );
      expect(r).toMatchObject({
        estado: 'incorrecto',
        intentosFallidos: intento,
        intentosRestantes: MAXIMO_INTENTOS_PIN - intento,
        persistir: true,
      });
      estado = r.siguienteEstado;
      expect(estado.bloqueado_hasta).toBeNull();
      expect(estado.bloqueado_desde).toBeNull();
    }

    const momentoBloqueo = T0 + 10_000;
    const quinto = await evaluarIntentoPin(
      estado,
      v1.pin_incorrecto,
      iso(momentoBloqueo),
      sha256Node,
    );
    expect(quinto).toMatchObject({
      estado: 'bloqueado',
      recienBloqueado: true,
      reprogramado: false,
      restanteMs: DURACION_BLOQUEO_PIN_MS,
      bloqueadoHasta: iso(momentoBloqueo + DURACION_BLOQUEO_PIN_MS),
      persistir: true,
    });
    estado = quinto.siguienteEstado;
    expect(estado.bloqueado_desde).toBe(iso(momentoBloqueo));
    expect(estado.bloqueado_hasta).toBe(iso(momentoBloqueo + DURACION_BLOQUEO_PIN_MS));

    // Durante el bloqueo, incluso con el PIN correcto, NO llama a sha256Hex ni extiende el plazo.
    const sha256 = jest.fn(sha256Node);
    const durante = await evaluarIntentoPin(estado, v1.pin, iso(momentoBloqueo + 120_000), sha256);
    expect(durante).toMatchObject({
      estado: 'bloqueado',
      recienBloqueado: false,
      reprogramado: false,
      restanteMs: DURACION_BLOQUEO_PIN_MS - 120_000,
      bloqueadoHasta: iso(momentoBloqueo + DURACION_BLOQUEO_PIN_MS),
      persistir: false,
    });
    expect(durante.siguienteEstado).toEqual(estado);
    expect(sha256).not.toHaveBeenCalled();

    // Un milisegundo antes del vencimiento sigue bloqueado.
    const casiVencido = await evaluarIntentoPin(
      estado,
      v1.pin,
      iso(momentoBloqueo + DURACION_BLOQUEO_PIN_MS - 1),
      sha256,
    );
    expect(casiVencido).toMatchObject({ estado: 'bloqueado', restanteMs: 1, persistir: false });
    expect(sha256).not.toHaveBeenCalled();
  });

  it('al vencer el bloqueo reinicia el contador a 0 y permite acertar o iniciar nueva cuenta', async () => {
    const bloqueado = estadoConPin({
      intentos_fallidos: 5,
      bloqueado_desde: iso(T0),
      bloqueado_hasta: iso(T0 + DURACION_BLOQUEO_PIN_MS),
    });

    const vencimiento = T0 + DURACION_BLOQUEO_PIN_MS;
    const falloPostVencimiento = await evaluarIntentoPin(
      bloqueado,
      v1.pin_incorrecto,
      iso(vencimiento),
      sha256Node,
    );
    expect(falloPostVencimiento).toMatchObject({
      estado: 'incorrecto',
      intentosFallidos: 1,
      intentosRestantes: 4,
      persistir: true,
    });
    expect(falloPostVencimiento.siguienteEstado.bloqueado_hasta).toBeNull();
    expect(falloPostVencimiento.siguienteEstado.bloqueado_desde).toBeNull();

    const aciertoPostVencimiento = await evaluarIntentoPin(
      bloqueado,
      v1.pin,
      iso(vencimiento),
      sha256Node,
    );
    expect(aciertoPostVencimiento).toMatchObject({
      estado: 'valido',
      persistir: true,
      siguienteEstado: estadoConPin({ intentos_fallidos: 0 }),
    });
  });

  it('al acertar antes de bloquearse reinicia el contador a 0', async () => {
    const conFallos = estadoConPin({ intentos_fallidos: 4 });
    const resultado = await evaluarIntentoPin(conFallos, v1.pin, iso(T0), sha256Node);
    expect(resultado).toEqual({
      estado: 'valido',
      persistir: true,
      siguienteEstado: estadoConPin({ intentos_fallidos: 0 }),
    });
  });

  it('ante reloj atrasado reprograma 5 minutos completos desde ahora y nunca desbloquea ni evalua PIN', async () => {
    const bloqueado = estadoConPin({
      intentos_fallidos: 5,
      bloqueado_desde: iso(T0),
      bloqueado_hasta: iso(T0 + DURACION_BLOQUEO_PIN_MS),
    });
    const relojAtrasado = T0 - 60_000;
    const sha256 = jest.fn(sha256Node);

    const resultado = await evaluarIntentoPin(bloqueado, v1.pin, iso(relojAtrasado), sha256);
    expect(resultado).toEqual({
      estado: 'bloqueado',
      recienBloqueado: false,
      reprogramado: true,
      restanteMs: DURACION_BLOQUEO_PIN_MS,
      bloqueadoHasta: iso(relojAtrasado + DURACION_BLOQUEO_PIN_MS),
      persistir: true,
      siguienteEstado: estadoConPin({
        intentos_fallidos: 5,
        bloqueado_desde: iso(relojAtrasado),
        bloqueado_hasta: iso(relojAtrasado + DURACION_BLOQUEO_PIN_MS),
      }),
    });
    expect(sha256).not.toHaveBeenCalled();
  });

  it.each([
    ['bloqueado_hasta ilegible', { bloqueado_desde: iso(T0), bloqueado_hasta: 'ilegible' }],
    [
      'bloqueado_desde ilegible',
      { bloqueado_desde: 'ilegible', bloqueado_hasta: iso(T0 + 60_000) },
    ],
    [
      'bloqueado_hasta anterior a bloqueado_desde',
      { bloqueado_desde: iso(T0), bloqueado_hasta: iso(T0 - 1) },
    ],
    [
      'plazo guardado superior a 5 min',
      { bloqueado_desde: iso(T0), bloqueado_hasta: iso(T0 + 600_000) },
    ],
    [
      'bloqueado_desde ausente con bloqueado_hasta',
      { bloqueado_desde: null, bloqueado_hasta: iso(T0 + 60_000) },
    ],
  ])('ante %s reprograma 5 minutos completos y nunca desbloquea', (_caso, parcial) => {
    const estado = estadoConPin({ intentos_fallidos: 5, ...parcial });
    const evaluacion = evaluarBloqueoPin(estado, iso(T0 + 10_000));
    expect(evaluacion).toEqual({
      bloqueado: true,
      reprogramado: true,
      restanteMs: DURACION_BLOQUEO_PIN_MS,
      bloqueadoHasta: iso(T0 + 10_000 + DURACION_BLOQUEO_PIN_MS),
      siguienteEstado: estadoConPin({
        intentos_fallidos: 5,
        bloqueado_desde: iso(T0 + 10_000),
        bloqueado_hasta: iso(T0 + 10_000 + DURACION_BLOQUEO_PIN_MS),
      }),
    });
  });

  it('si el reloj actual es ilegible durante un bloqueo, mantiene el bloqueo sin desbloquear', () => {
    const bloqueado = estadoConPin({
      intentos_fallidos: 5,
      bloqueado_desde: iso(T0),
      bloqueado_hasta: iso(T0 + DURACION_BLOQUEO_PIN_MS),
    });
    expect(evaluarBloqueoPin(bloqueado, 'no-es-una-fecha')).toEqual({
      bloqueado: true,
      reprogramado: false,
      restanteMs: DURACION_BLOQUEO_PIN_MS,
      bloqueadoHasta: null,
      siguienteEstado: bloqueado,
    });
  });

  it('aplicarActualizacionPin nunca borra un bloqueo vigente y sin bloqueo reinicia contador solo ante hash nuevo', () => {
    const bloqueado = estadoConPin({
      intentos_fallidos: 5,
      bloqueado_desde: iso(T0),
      bloqueado_hasta: iso(T0 + DURACION_BLOQUEO_PIN_MS),
    });
    const rotadoBloqueado = aplicarActualizacionPin(
      bloqueado,
      { pin_reinicio_hash: v2.pin_reinicio_hash, pin_sal: v2.pin_sal },
      iso(T0 + 60_000),
    );
    expect(rotadoBloqueado).toEqual({
      cambiado: true,
      bloqueoConservado: true,
      siguienteEstado: {
        pin_reinicio_hash: v2.pin_reinicio_hash,
        pin_sal: v2.pin_sal,
        intentos_fallidos: 5,
        bloqueado_desde: iso(T0),
        bloqueado_hasta: iso(T0 + DURACION_BLOQUEO_PIN_MS),
      },
    });

    // Sin bloqueo: un hash nuevo reinicia el contador a 0.
    const conFallos = estadoConPin({ intentos_fallidos: 3 });
    const rotadoLibre = aplicarActualizacionPin(
      conFallos,
      { pin_reinicio_hash: v2.pin_reinicio_hash, pin_sal: v2.pin_sal },
      iso(T0),
    );
    expect(rotadoLibre).toEqual({
      cambiado: true,
      bloqueoConservado: false,
      siguienteEstado: {
        pin_reinicio_hash: v2.pin_reinicio_hash,
        pin_sal: v2.pin_sal,
        intentos_fallidos: 0,
        bloqueado_desde: null,
        bloqueado_hasta: null,
      },
    });

    // Sin bloqueo: recibir exactamente el mismo hash y la misma sal no regala intentos.
    const mismoPin = aplicarActualizacionPin(
      conFallos,
      { pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal },
      iso(T0),
    );
    expect(mismoPin).toEqual({
      cambiado: false,
      bloqueoConservado: false,
      siguienteEstado: conFallos,
    });

    // Con bloqueo ya vencido: limpia bloqueo y reinicia contador a 0.
    const vencido = aplicarActualizacionPin(
      bloqueado,
      { pin_reinicio_hash: v2.pin_reinicio_hash, pin_sal: v2.pin_sal },
      iso(T0 + DURACION_BLOQUEO_PIN_MS),
    );
    expect(vencido).toEqual({
      cambiado: true,
      bloqueoConservado: false,
      siguienteEstado: {
        pin_reinicio_hash: v2.pin_reinicio_hash,
        pin_sal: v2.pin_sal,
        intentos_fallidos: 0,
        bloqueado_desde: null,
        bloqueado_hasta: null,
      },
    });
  });
});
