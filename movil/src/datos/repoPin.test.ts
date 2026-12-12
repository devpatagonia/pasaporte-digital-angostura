import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { DURACION_BLOQUEO_PIN_MS, ESTADO_PIN_VACIO } from '@/dominio/pin';

import { crearBaseDePrueba, type BaseDePrueba } from './pruebas/utilidades';
import {
  consultarEstadoPin,
  guardarPinCentro,
  leerConfiguracionLocal,
  verificarPinLocal,
} from './repoPin';

interface VectorPin {
  pin: string;
  pin_incorrecto: string;
  pin_sal: string;
  pin_reinicio_hash: string;
}

const VECTORES = (
  JSON.parse(
    readFileSync(resolve(__dirname, '../../../api/pruebas/vectores_pin.json'), 'utf8'),
  ) as { vectores: VectorPin[] }
).vectores;

const sha256Node = async (texto: string): Promise<string> =>
  createHash('sha256').update(texto, 'utf8').digest('hex');

describe('repoPin · persistencia local del PIN y bloqueo en configuracion_local', () => {
  let base: BaseDePrueba;
  let instante: number;
  const ahora = () => new Date(instante).toISOString();
  const v1 = VECTORES[0];
  const v2 = VECTORES[4];

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    instante = Date.parse('2026-11-29T16:00:00.000Z');
  });

  afterEach(() => base.limpiar());

  it('sin PIN guardado falla cerrado y devuelve estado no configurado', async () => {
    const sha256 = jest.fn(sha256Node);
    expect(await leerConfiguracionLocal(base.db)).toEqual(ESTADO_PIN_VACIO);
    expect(await consultarEstadoPin(base.db, ahora)).toEqual({
      configurado: false,
      bloqueado: false,
      restanteMs: 0,
      bloqueadoHasta: null,
      intentosFallidos: 0,
      intentosRestantes: 5,
    });
    expect(await verificarPinLocal(base.db, v1.pin, { sha256Hex: sha256, ahora })).toEqual({
      estado: 'sin_pin',
    });
    expect(sha256).not.toHaveBeenCalled();
  });

  it('persiste hash y sal en fila unica y sobrevive a reabrir SQLite (cierre forzado)', async () => {
    const guardado = await guardarPinCentro(
      base.db,
      { pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal },
      ahora,
    );
    expect(guardado).toEqual({ cambiado: true, bloqueoConservado: false });

    const reabierta = await base.reabrir();
    expect(await leerConfiguracionLocal(reabierta)).toEqual({
      pin_reinicio_hash: v1.pin_reinicio_hash,
      pin_sal: v1.pin_sal,
      intentos_fallidos: 0,
      bloqueado_hasta: null,
      bloqueado_desde: null,
    });
    expect(await verificarPinLocal(reabierta, v1.pin, { sha256Hex: sha256Node, ahora })).toEqual({
      estado: 'valido',
    });
  });

  it('persiste intentos fallidos y bloqueo de 5 min tras reabrir SQLite sin evaluar el PIN', async () => {
    await guardarPinCentro(
      base.db,
      { pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal },
      ahora,
    );

    for (let i = 1; i <= 4; i += 1) {
      instante += 1000;
      const r = await verificarPinLocal(base.db, v1.pin_incorrecto, {
        sha256Hex: sha256Node,
        ahora,
      });
      expect(r).toEqual({
        estado: 'incorrecto',
        intentosFallidos: i,
        intentosRestantes: 5 - i,
      });
    }

    instante += 1000;
    const inicioBloqueo = instante;
    const quinto = await verificarPinLocal(base.db, v1.pin_incorrecto, {
      sha256Hex: sha256Node,
      ahora,
    });
    expect(quinto).toEqual({
      estado: 'bloqueado',
      recienBloqueado: true,
      reprogramado: false,
      restanteMs: DURACION_BLOQUEO_PIN_MS,
      bloqueadoHasta: new Date(inicioBloqueo + DURACION_BLOQUEO_PIN_MS).toISOString(),
    });

    // Simular cierre forzado: reabrir la base conserva el bloqueo exacto.
    const reabierta = await base.reabrir();
    instante = inicioBloqueo + 90_000;
    const sha256 = jest.fn(sha256Node);
    const durante = await verificarPinLocal(reabierta, v1.pin, { sha256Hex: sha256, ahora });
    expect(durante).toEqual({
      estado: 'bloqueado',
      recienBloqueado: false,
      reprogramado: false,
      restanteMs: DURACION_BLOQUEO_PIN_MS - 90_000,
      bloqueadoHasta: new Date(inicioBloqueo + DURACION_BLOQUEO_PIN_MS).toISOString(),
    });
    expect(sha256).not.toHaveBeenCalled();

    // Tras vencer los 5 minutos, el contador vuelve a 0 y acepta el PIN correcto.
    instante = inicioBloqueo + DURACION_BLOQUEO_PIN_MS;
    expect(await verificarPinLocal(reabierta, v1.pin, { sha256Hex: sha256Node, ahora })).toEqual({
      estado: 'valido',
    });
    expect(await leerConfiguracionLocal(reabierta)).toMatchObject({
      intentos_fallidos: 0,
      bloqueado_hasta: null,
      bloqueado_desde: null,
    });
  });

  it('reprograma y persiste 5 min completos ante reloj atrasado o fecha ilegible en SQLite', async () => {
    await guardarPinCentro(
      base.db,
      { pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal },
      ahora,
    );
    const inicioBloqueo = instante;
    for (let i = 0; i < 5; i += 1) {
      await verificarPinLocal(base.db, v1.pin_incorrecto, { sha256Hex: sha256Node, ahora });
    }

    // Reloj atrasado 2 minutos: reprograma 5 min completos desde la hora atrasada y persiste.
    instante = inicioBloqueo - 120_000;
    const sha256 = jest.fn(sha256Node);
    const resultado = await verificarPinLocal(base.db, v1.pin, { sha256Hex: sha256, ahora });
    expect(resultado).toEqual({
      estado: 'bloqueado',
      recienBloqueado: false,
      reprogramado: true,
      restanteMs: DURACION_BLOQUEO_PIN_MS,
      bloqueadoHasta: new Date(instante + DURACION_BLOQUEO_PIN_MS).toISOString(),
    });
    expect(sha256).not.toHaveBeenCalled();

    const reabierta = await base.reabrir();
    expect(await leerConfiguracionLocal(reabierta)).toMatchObject({
      intentos_fallidos: 5,
      bloqueado_desde: new Date(instante).toISOString(),
      bloqueado_hasta: new Date(instante + DURACION_BLOQUEO_PIN_MS).toISOString(),
    });

    // Fecha ilegible en la base: consultarEstadoPin tambien reprograma 5 min completos y persiste.
    await reabierta.ejecutar(
      "UPDATE configuracion_local SET bloqueado_hasta = 'ilegible', bloqueado_desde = 'ilegible' WHERE id = 1",
    );
    instante = inicioBloqueo + 600_000;
    const estado = await consultarEstadoPin(reabierta, ahora);
    expect(estado).toEqual({
      configurado: true,
      bloqueado: true,
      restanteMs: DURACION_BLOQUEO_PIN_MS,
      bloqueadoHasta: new Date(instante + DURACION_BLOQUEO_PIN_MS).toISOString(),
      intentosFallidos: 5,
      intentosRestantes: 0,
    });
    expect(await leerConfiguracionLocal(reabierta)).toMatchObject({
      bloqueado_desde: new Date(instante).toISOString(),
      bloqueado_hasta: new Date(instante + DURACION_BLOQUEO_PIN_MS).toISOString(),
    });
  });

  it('guardarPinCentro conserva un bloqueo vigente y sin bloqueo reinicia el contador al rotar', async () => {
    await guardarPinCentro(
      base.db,
      { pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal },
      ahora,
    );
    await verificarPinLocal(base.db, v1.pin_incorrecto, { sha256Hex: sha256Node, ahora });
    await verificarPinLocal(base.db, v1.pin_incorrecto, { sha256Hex: sha256Node, ahora });
    expect((await leerConfiguracionLocal(base.db)).intentos_fallidos).toBe(2);

    // Rotacion sin bloqueo: reinicia el contador a 0.
    expect(
      await guardarPinCentro(
        base.db,
        { pin_reinicio_hash: v2.pin_reinicio_hash, pin_sal: v2.pin_sal },
        ahora,
      ),
    ).toEqual({ cambiado: true, bloqueoConservado: false });
    expect(await leerConfiguracionLocal(base.db)).toMatchObject({
      pin_reinicio_hash: v2.pin_reinicio_hash,
      pin_sal: v2.pin_sal,
      intentos_fallidos: 0,
      bloqueado_hasta: null,
    });

    // Provocar bloqueo con 5 fallos y volver a rotar a v1: el bloqueo debe conservarse intacto.
    const inicioBloqueo = instante;
    for (let i = 0; i < 5; i += 1) {
      await verificarPinLocal(base.db, v2.pin_incorrecto, { sha256Hex: sha256Node, ahora });
    }
    instante = inicioBloqueo + 60_000;
    expect(
      await guardarPinCentro(
        base.db,
        { pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal },
        ahora,
      ),
    ).toEqual({ cambiado: true, bloqueoConservado: true });

    const reabierta = await base.reabrir();
    expect(await leerConfiguracionLocal(reabierta)).toEqual({
      pin_reinicio_hash: v1.pin_reinicio_hash,
      pin_sal: v1.pin_sal,
      intentos_fallidos: 5,
      bloqueado_desde: new Date(inicioBloqueo).toISOString(),
      bloqueado_hasta: new Date(inicioBloqueo + DURACION_BLOQUEO_PIN_MS).toISOString(),
    });
  });

  it('revierte la transaccion si SQLite falla al escribir', async () => {
    await guardarPinCentro(
      base.db,
      { pin_reinicio_hash: v1.pin_reinicio_hash, pin_sal: v1.pin_sal },
      ahora,
    );
    base.fallo.patron = /INSERT OR REPLACE INTO configuracion_local/;
    await expect(
      verificarPinLocal(base.db, v1.pin_incorrecto, { sha256Hex: sha256Node, ahora }),
    ).rejects.toThrow();
    base.fallo.patron = null;
    expect((await leerConfiguracionLocal(base.db)).intentos_fallidos).toBe(0);
  });
});
