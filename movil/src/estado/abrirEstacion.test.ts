import { cargarContenido } from '@/datos/cargaContenido';
import type { Dependencias } from '@/datos/dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { iniciarSesion, type Sesion } from '@/datos/repoSesion';
import * as repoVisitas from '@/datos/repoVisitas';

import {
  abrirEstacionPorCodigo,
  MENSAJE_CODIGO_INVALIDO,
  MENSAJE_FALLO_VISITA,
} from './abrirEstacion';
import { consumirAviso, consumirMsDesdeLectura, vaciarAvisos } from './avisosEstacion';
import { reiniciarSellosVistos, sellosPorEstampar } from './sellosVistos';

describe('abrirEstacionPorCodigo (HU04, CP-02, CP-03, CP-08)', () => {
  let base: BaseDePrueba;
  let deps: Dependencias;
  let sesion: Sesion;

  beforeEach(async () => {
    vaciarAvisos();
    reiniciarSellosVistos();
    base = await crearBaseDePrueba();
    deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    sesion = (await iniciarSesion(base.db, deps)).sesion;
  });
  afterEach(async () => {
    jest.restoreAllMocks();
    await base.limpiar();
  });

  const abrir = (entrada: string) => abrirEstacionPorCodigo(base.db, deps, entrada, 'manual');
  const contar = async (tabla: string) =>
    (await base.db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n;

  it('código inválido: «invalido», sin aviso, sin visita ni evento y sin marca de lectura (CP-03)', async () => {
    expect(await abrir('EST-99')).toEqual({ tipo: 'invalido' });
    expect(consumirAviso('EST-99')).toBeNull();
    expect(await contar('visita_estacion')).toBe(0);
    expect(await contar('evento')).toBe(0);
    expect(consumirMsDesdeLectura('EST-99', Date.now())).toBeNull();
    expect(MENSAJE_CODIGO_INVALIDO).toMatch(/no corresponde a una estación/);
  });

  it('primera visita: abre, deja el aviso «sello» sin insignias, marca la lectura y el sello nuevo', async () => {
    expect(await abrir('1')).toEqual({ tipo: 'abierta', codigo: 'EST-01' });
    expect(consumirAviso('EST-01')).toEqual({ sello: true, insignias: [] });
    expect(consumirMsDesdeLectura('EST-01', Date.now())).toBeGreaterThanOrEqual(0);
    // El Pasaporte estampará este sello al mostrarse (la marca solo vive en memoria).
    expect(sellosPorEstampar(sesion.uuid_sesion, ['EST-01'])).toEqual(['EST-01']);
    expect(await contar('visita_estacion')).toBe(1);
    expect(await contar('evento')).toBe(1);
  });

  it('la tercera estación deja «Primeros pasos» en el aviso; la cuarta no lo repite (CP-08, RN07)', async () => {
    await abrir('EST-01');
    await abrir('EST-02');
    expect(consumirAviso('EST-02')).toEqual({ sello: true, insignias: [] });

    expect(await abrir('EST-03')).toEqual({ tipo: 'abierta', codigo: 'EST-03' });
    // Con el contenido de prueba, al llegar a 3 estaciones también se llega a 6 especies («Naturalista»).
    expect(consumirAviso('EST-03')).toEqual({
      sello: true,
      insignias: ['Primeros pasos', 'Naturalista'],
    });
    expect(await contar('insignia_obtenida')).toBe(2);

    await abrir('EST-04');
    expect(consumirAviso('EST-04')).toEqual({ sello: true, insignias: [] });
    expect(await contar('insignia_obtenida')).toBe(2);
    expect(
      await base.db.primero<{ n: number }>(
        "SELECT COUNT(*) AS n FROM evento WHERE tipo = 'insignia_obtenida'",
      ),
    ).toEqual({ n: 2 });
  });

  it('una estación ya visitada se abre igual, sin aviso nuevo ni visita ni evento extra (RN02)', async () => {
    await abrir('EST-01');
    consumirAviso('EST-01');
    expect(await abrir('EST-01')).toEqual({ tipo: 'abierta', codigo: 'EST-01' });
    expect(consumirAviso('EST-01')).toBeNull();
    expect(await contar('visita_estacion')).toBe(1);
    expect(await contar('evento')).toBe(1);
  });

  it('si falla el almacenamiento lanza el error y no deja aviso ni marca de sello', async () => {
    jest.spyOn(repoVisitas, 'registrarVisita').mockRejectedValueOnce(new Error('SQLite'));
    await expect(abrir('EST-01')).rejects.toThrow('SQLite');
    expect(consumirAviso('EST-01')).toBeNull();
    expect(sellosPorEstampar(sesion.uuid_sesion, ['EST-01'])).toEqual([]);
    expect(MENSAJE_FALLO_VISITA).toMatch(/No pudimos registrar la visita/);
  });
});
