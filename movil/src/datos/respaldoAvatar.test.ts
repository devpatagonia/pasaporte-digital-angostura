// Respaldo del avatar (08_avatar.md): exportar por codigos e importar en una sesion nueva, en UNA
// transaccion y SIN eventos de sincronizacion. El progreso importado debe verse igual que en el telefono
// original (sellos, %, coleccion, insignias, plumas, Gran Travesia, diploma, preguntas falladas).
import type { RespaldoAvance } from '@/dominio/avatar';

import type { BaseDatos } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import { coleccionSesion } from './coleccion';
import {
  aciertosPrimerIntento,
  avanceSesion,
  desafioDeEstacion,
  pasaporteSesion,
  type SesionConsulta,
} from './consultas';
import type { Dependencias } from './dependencias';
import { insigniasSesion } from './insignias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoReal,
  superarRonda,
  type BaseDePrueba,
} from './pruebas/utilidades';
import { leerAvatarLocal } from './repoAvatar';
import { responderDesafio } from './repoDesafios';
import {
  estadoGranTravesiaSesion,
  preguntasFalladasSesion,
  registrarGranTravesia,
} from './repoGranTravesia';
import { mejoresPlumasPorEstacion } from './repoRondas';
import { iniciarSesion, sesionActiva, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';
import { exportarRespaldo, importarRespaldo, validarRespaldo } from './respaldoAvatar';

const CON_DESAFIO = ['EST-01', 'EST-02', 'EST-03', 'EST-04', 'EST-05', 'EST-06', 'EST-07'];

async function contar(db: BaseDatos, tabla: string, donde = ''): Promise<number> {
  return (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla} ${donde}`))?.n ?? 0;
}

/** Todo lo que la interfaz muestra del avance de una sesion. */
async function fotoProgreso(db: BaseDatos, sesion: SesionConsulta) {
  const plumas = await db.transaccion((tx) => mejoresPlumasPorEstacion(tx, sesion.uuid_sesion));
  return {
    pasaporte: await pasaporteSesion(db, sesion),
    avance: await avanceSesion(db, sesion),
    coleccion: await coleccionSesion(db, sesion),
    insignias: await insigniasSesion(db, sesion),
    granTravesia: await estadoGranTravesiaSesion(db, sesion),
    plumas: [...plumas.entries()],
    diploma: await aciertosPrimerIntento(db, sesion),
    falladas: [...(await preguntasFalladasSesion(db, sesion)).entries()],
  };
}

describe('respaldo del avatar: exportar e importar', () => {
  let origen: BaseDePrueba;
  let destino: BaseDePrueba;
  let deps: Dependencias;
  let avisosCola: number;
  let avisosAvance: number;

  beforeEach(async () => {
    origen = await crearBaseDePrueba();
    destino = await crearBaseDePrueba();
    avisosCola = 0;
    avisosAvance = 0;
    deps = {
      ...dependenciasDePrueba(),
      alRegistrarEvento: () => (avisosCola += 1),
      alRegistrarAvance: () => (avisosAvance += 1),
    };
    for (const base of [origen, destino]) {
      expect(await cargarContenido(base.db, leerContenidoReal(), deps)).toMatchObject({
        estado: 'instalada',
        numero: 106,
      });
    }
  });
  afterEach(async () => {
    await origen.limpiar();
    await destino.limpiar();
  });

  /** Avance real: 8 visitas, desafio mal y luego bien, rondas (una perdida, una experta), travesia. */
  async function avanceReal(db: BaseDatos): Promise<Sesion> {
    const { sesion } = await iniciarSesion(db, deps);
    for (const codigo of [...CON_DESAFIO, 'EST-08']) {
      await registrarVisita(
        db,
        { entrada: codigo, metodo: codigo === 'EST-02' ? 'manual' : 'qr' },
        deps,
      );
    }
    for (const codigo of CON_DESAFIO) {
      const desafio = await desafioDeEstacion(db, sesion, codigo);
      const opciones = await db.consultar<{ id_opcion: number; es_correcta: number }>(
        'SELECT id_opcion, es_correcta FROM opcion WHERE id_desafio = ? ORDER BY orden',
        [desafio!.id_desafio],
      );
      const mala = opciones.find((o) => o.es_correcta === 0)!;
      const buena = opciones.find((o) => o.es_correcta === 1)!;
      const primera = codigo === 'EST-03' ? buena : mala;
      await responderDesafio(
        db,
        { id_desafio: desafio!.id_desafio, id_opcion: primera.id_opcion },
        deps,
      );
      if (primera === mala) {
        await responderDesafio(
          db,
          { id_desafio: desafio!.id_desafio, id_opcion: buena.id_opcion },
          deps,
        );
      }
    }
    await superarRonda(db, 'EST-01', deps, {
      superada: false,
      plumas: 0,
      gotas_restantes: 0,
      mejor_racha: 2,
      falladas: ['PRG-001', 'PRG-002'],
    });
    for (const [i, codigo] of CON_DESAFIO.entries()) {
      await superarRonda(db, codigo, deps, {
        plumas: ((i % 3) + 1) as 1 | 2 | 3,
        falladas: i === 0 ? ['PRG-001'] : [],
      });
    }
    await superarRonda(db, 'EST-04', deps, {
      modo: 'experto',
      cantidad: 10,
      aciertos: 10,
      errores: 0,
      plumas: 3,
      mejor_racha: 10,
    });
    expect(
      await registrarGranTravesia(
        db,
        {
          modo: 'guardaparques',
          aciertos: 18,
          errores: 2,
          gotas_restantes: 1,
          mejor_racha: 12,
          plumas: 2,
          superada: true,
          falladas: ['PRG-010'],
        },
        deps,
      ),
    ).toMatchObject({ estado: 'registrada', superadaAhora: true });
    return sesion;
  }

  it('el progreso importado se ve igual que en el telefono original, sin eventos ni avisos', async () => {
    const sesionOrigen = await avanceReal(origen.db);
    const fotoOrigen = await fotoProgreso(origen.db, sesionOrigen);
    expect(fotoOrigen.insignias.obtenidas).toBeGreaterThan(5);
    expect(fotoOrigen.granTravesia.superada).toBe(true);

    const respaldo = await exportarRespaldo(
      origen.db,
      sesionOrigen,
      () => '2026-12-20T12:00:00.000Z',
    );
    // Viaja como JSON (servidor): solo codigos, nunca ids locales ni UUID.
    const texto = JSON.stringify(respaldo);
    expect(texto).not.toContain(sesionOrigen.uuid_sesion);
    expect(texto).not.toMatch(/uuid|id_estacion|id_desafio|id_opcion|id_insignia/);
    expect(respaldo).toMatchObject({ formato: 1, version_contenido: 106 });
    expect(respaldo.visitas).toHaveLength(8);

    avisosCola = 0;
    avisosAvance = 0;
    const resultado = await importarRespaldo(destino.db, JSON.parse(texto), deps);
    expect(resultado).toMatchObject({ estado: 'importada', omitidos: 0 });
    if (resultado.estado !== 'importada') throw new Error('no importada');
    expect(resultado.sesion.uuid_sesion).not.toBe(sesionOrigen.uuid_sesion);
    expect(resultado.importados).toMatchObject({
      visitas: 8,
      respuestas: respaldo.respuestas.length,
      insignias: respaldo.insignias.length,
      rondas: respaldo.rondas.length,
      gran_travesia: 1,
    });

    expect(await fotoProgreso(destino.db, resultado.sesion)).toEqual(fotoOrigen);
    // Nada a la cola: no se duplican indicadores; tampoco hay avisos ni insignias «nuevas».
    expect(await contar(destino.db, 'evento')).toBe(0);
    expect(avisosCola).toBe(0);
    expect(avisosAvance).toBe(0);
    for (const tabla of ['visita_estacion', 'respuesta_desafio', 'insignia_obtenida']) {
      expect(await contar(destino.db, tabla, 'WHERE importada = 0')).toBe(0);
    }
    // Un nuevo respaldo desde el telefono de destino es el mismo avance.
    const otraVez = await exportarRespaldo(
      destino.db,
      resultado.sesion,
      () => respaldo.exportado_en,
    );
    expect(otraVez).toEqual(respaldo);

    // CP-09: tras un cierre forzado sigue igual.
    const reabierta = await destino.reabrir();
    expect(await fotoProgreso(reabierta, resultado.sesion)).toEqual(fotoOrigen);
  });

  it('lo jugado despues de importar sigue las reglas: RN05, insignias una sola vez y con su evento', async () => {
    const sesionOrigen = await avanceReal(origen.db);
    const respaldo = await exportarRespaldo(origen.db, sesionOrigen);
    const resultado = await importarRespaldo(destino.db, respaldo, deps);
    if (resultado.estado !== 'importada') throw new Error('no importada');
    const { sesion } = resultado;
    const db = destino.db;

    // Revisitar no crea nada (RN02).
    expect(await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, deps)).toMatchObject({
      estado: 'ya_visitada',
    });
    // Un nuevo intento del desafio ya respondido no es primer intento (RN05).
    const desafio = await desafioDeEstacion(db, sesion, 'EST-05');
    const opcion = await db.primero<{ id_opcion: number }>(
      'SELECT id_opcion FROM opcion WHERE id_desafio = ? AND es_correcta = 1',
      [desafio!.id_desafio],
    );
    expect(
      await responderDesafio(
        db,
        { id_desafio: desafio!.id_desafio, id_opcion: opcion!.id_opcion },
        deps,
      ),
    ).toMatchObject({ estado: 'registrada', es_primer_intento: false, insigniasNuevas: [] });
    // Otra ronda no repite insignias ya importadas.
    const ronda = await superarRonda(db, 'EST-02', deps);
    expect(ronda).toMatchObject({
      estado: 'registrada',
      completadaAhora: false,
      insigniasNuevas: [],
    });
    // Solo la respuesta nueva genero evento.
    const eventos = await db.consultar<{ tipo: string }>('SELECT tipo FROM evento');
    expect(eventos).toEqual([{ tipo: 'respuesta_desafio' }]);
  });

  it('una insignia de la version instalada que el respaldo no traia se otorga con la proxima accion real', async () => {
    const { sesion } = await iniciarSesion(origen.db, deps);
    for (const codigo of ['EST-01', 'EST-02', 'EST-03']) {
      await registrarVisita(origen.db, { entrada: codigo, metodo: 'qr' }, deps);
    }
    const respaldo = await exportarRespaldo(origen.db, sesion);
    const sinInsignias = { ...respaldo, insignias: [] };
    const resultado = await importarRespaldo(destino.db, sinInsignias, deps);
    if (resultado.estado !== 'importada') throw new Error('no importada');
    expect(await contar(destino.db, 'insignia_obtenida')).toBe(0);
    const visita = await registrarVisita(destino.db, { entrada: 'EST-04', metodo: 'qr' }, deps);
    expect(visita.estado === 'registrada' && visita.insigniasNuevas.length).toBeGreaterThan(0);
  });

  it('omite e informa lo que no existe en la version instalada (o se repite)', async () => {
    const respaldo: RespaldoAvance = {
      formato: 1,
      version_contenido: 999,
      exportado_en: '2026-12-20T12:00:00.000Z',
      visitas: [
        { codigo_estacion: 'EST-01', metodo: 'qr', fecha: '2026-12-20T10:00:00.000Z' },
        { codigo_estacion: 'EST-01', metodo: 'manual', fecha: '2026-12-20T10:01:00.000Z' },
        { codigo_estacion: 'EST-99', metodo: 'qr', fecha: '2026-12-20T10:02:00.000Z' },
      ],
      respuestas: [
        {
          codigo_estacion: 'EST-01',
          orden_opcion: 1,
          es_correcta: false,
          es_primer_intento: true,
          fecha: '2026-12-20T10:03:00.000Z',
        },
        {
          codigo_estacion: 'EST-01',
          orden_opcion: 2,
          es_correcta: true,
          es_primer_intento: true,
          fecha: '2026-12-20T10:04:00.000Z',
        },
        {
          codigo_estacion: 'EST-01',
          orden_opcion: 9,
          es_correcta: true,
          es_primer_intento: false,
          fecha: '2026-12-20T10:05:00.000Z',
        },
        {
          codigo_estacion: 'EST-02',
          orden_opcion: 1,
          es_correcta: true,
          es_primer_intento: true,
          fecha: '2026-12-20T10:06:00.000Z',
        },
      ],
      insignias: [
        { codigo: 'INS-01', fecha: '2026-12-20T10:07:00.000Z' },
        { codigo: 'INS-01', fecha: '2026-12-20T10:08:00.000Z' },
        { codigo: 'INS-99', fecha: '2026-12-20T10:09:00.000Z' },
      ],
      rondas: [
        {
          codigo_estacion: 'EST-01',
          modo: 'explorador',
          cantidad: 5,
          aciertos: 4,
          errores: 1,
          gotas_restantes: 2,
          plumas: 2,
          superada: true,
          mejor_racha: 3,
          fecha: '2026-12-20T10:10:00.000Z',
        },
        {
          codigo_estacion: 'EST-03',
          modo: 'explorador',
          cantidad: 5,
          aciertos: 4,
          errores: 1,
          gotas_restantes: 2,
          plumas: 2,
          superada: true,
          mejor_racha: 3,
          fecha: '2026-12-20T10:11:00.000Z',
        },
      ],
      gran_travesia: [],
      preguntas_falladas: [
        { codigo: 'PRG-001', veces: 2 },
        { codigo: 'PRG-001', veces: 1 },
      ],
    };
    const resultado = await importarRespaldo(destino.db, respaldo, deps);
    expect(resultado).toMatchObject({
      estado: 'importada',
      importados: { visitas: 1, respuestas: 1, insignias: 1, rondas: 1, preguntas_falladas: 2 },
      // visita repetida + EST-99; segundo primer intento + orden 9 + EST-02 sin visita; INS repetida + INS-99;
      // ronda de EST-03 sin visita.
      omitidosPorTipo: { visitas: 2, respuestas: 3, insignias: 2, rondas: 1 },
      omitidos: 8,
    });
    if (resultado.estado !== 'importada') throw new Error('no importada');
    expect([...(await preguntasFalladasSesion(destino.db, resultado.sesion)).entries()]).toEqual([
      ['PRG-001', 3],
    ]);
  });

  it.each([
    ['null literal de otra forma', 'texto'],
    ['formato distinto', { formato: 2 }],
    [
      'sin listas',
      { formato: 1, version_contenido: 106, exportado_en: '2026-12-20T12:00:00.000Z' },
    ],
  ])('rechaza basura sin escribir nada (%s)', async (_caso, valor) => {
    expect(await importarRespaldo(destino.db, valor, deps)).toEqual({
      estado: 'respaldo_invalido',
    });
    expect(await contar(destino.db, 'sesion')).toBe(0);
  });

  it('rechaza un respaldo con un solo elemento invalido (no importa a medias)', async () => {
    const { sesion } = await iniciarSesion(origen.db, deps);
    await registrarVisita(origen.db, { entrada: 'EST-01', metodo: 'qr' }, deps);
    const respaldo = await exportarRespaldo(origen.db, sesion);
    const variantes: unknown[] = [
      {
        ...respaldo,
        visitas: [{ codigo_estacion: 'EST-01', metodo: 'teletransporte', fecha: 'x' }],
      },
      {
        ...respaldo,
        visitas: [
          { codigo_estacion: '1; DROP TABLE sesion', metodo: 'qr', fecha: respaldo.exportado_en },
        ],
      },
      {
        ...respaldo,
        rondas: [
          {
            codigo_estacion: 'EST-01',
            modo: 'experto',
            cantidad: 7,
            aciertos: 1,
            errores: 0,
            gotas_restantes: 0,
            plumas: 0,
            superada: false,
            mejor_racha: 1,
            fecha: respaldo.exportado_en,
          },
        ],
      },
      {
        ...respaldo,
        rondas: [
          {
            codigo_estacion: 'EST-01',
            modo: 'experto',
            cantidad: 5,
            aciertos: 5,
            errores: 0,
            gotas_restantes: 0,
            plumas: 0,
            superada: true,
            mejor_racha: 5,
            fecha: respaldo.exportado_en,
          },
        ],
      },
      {
        ...respaldo,
        gran_travesia: [
          {
            modo: 'experto',
            aciertos: 20,
            errores: 1,
            gotas_restantes: 0,
            mejor_racha: 1,
            plumas: 0,
            superada: false,
            fecha: respaldo.exportado_en,
          },
        ],
      },
      { ...respaldo, preguntas_falladas: [{ codigo: 'DESAFIO', veces: 1 }] },
      { ...respaldo, insignias: [{ codigo: 'INS-01', fecha: 'mañana' }] },
      { ...respaldo, visitas: new Array(2001).fill(respaldo.visitas[0]) },
    ];
    for (const variante of variantes) {
      expect(validarRespaldo(variante)).toBeNull();
      expect(await importarRespaldo(destino.db, variante, deps)).toEqual({
        estado: 'respaldo_invalido',
      });
    }
    expect(await contar(destino.db, 'sesion')).toBe(0);
  });

  it('exige que no haya sesion activa (la recuperacion se ofrece desde Bienvenida)', async () => {
    await iniciarSesion(destino.db, deps);
    expect(await importarRespaldo(destino.db, null, deps)).toEqual({ estado: 'hay_sesion_activa' });
    expect(await contar(destino.db, 'sesion')).toBe(1);
  });

  it('sin respaldo (null) crea la sesion vacia y deja el avatar ligado a ella', async () => {
    const resultado = await importarRespaldo(destino.db, null, deps, {
      avatar: {
        id_avatar: '7',
        apodo: 'Huala del Biobío 4821',
        icono: 'huala',
        respaldado_en: null,
      },
    });
    expect(resultado).toMatchObject({ estado: 'importada', omitidos: 0 });
    if (resultado.estado !== 'importada') throw new Error('no importada');
    expect(await sesionActiva(destino.db)).toMatchObject({
      uuid_sesion: resultado.sesion.uuid_sesion,
    });
    expect(await leerAvatarLocal(destino.db)).toMatchObject({
      id_avatar: '7',
      uuid_sesion: resultado.sesion.uuid_sesion,
      apodo: 'Huala del Biobío 4821',
      respaldado_en: null,
    });
  });

  it('un fallo a mitad no deja nada: ni sesion, ni avance, ni avatar', async () => {
    const sesionOrigen = await avanceReal(origen.db);
    const respaldo = await exportarRespaldo(origen.db, sesionOrigen);
    destino.fallo.patron = /INSERT INTO gran_travesia/;
    await expect(
      importarRespaldo(destino.db, respaldo, deps, {
        avatar: {
          id_avatar: '7',
          apodo: 'Garza del Biobío 1000',
          icono: 'garza',
          respaldado_en: null,
        },
      }),
    ).rejects.toThrow(/Fallo simulado/);
    destino.fallo.patron = null;
    for (const tabla of [
      'sesion',
      'visita_estacion',
      'respuesta_desafio',
      'insignia_obtenida',
      'ronda_quiz',
      'pregunta_fallada',
      'avatar_local',
    ]) {
      expect(await contar(destino.db, tabla)).toBe(0);
    }
  });
});

describe('migracion 014: filas importadas sin evento', () => {
  let base: BaseDePrueba;
  let deps: Dependencias;
  beforeEach(async () => {
    base = await crearBaseDePrueba();
    deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoReal(), deps);
  });
  afterEach(() => base.limpiar());

  it('una fila de la app (importada = 0) sigue exigiendo su evento; borrar el evento borra la fila', async () => {
    const { db } = base;
    const { sesion } = await iniciarSesion(db, deps);
    const estacion = await db.primero<{ id_estacion: number }>(
      "SELECT id_estacion FROM estacion WHERE codigo = 'EST-01'",
    );
    await expect(
      db.ejecutar(
        `INSERT INTO visita_estacion (uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en)
         VALUES (?, ?, ?, 'qr', 'x')`,
        [deps.generarUuid(), sesion.uuid_sesion, estacion!.id_estacion],
      ),
    ).rejects.toThrow(/FOREIGN KEY constraint failed/);
    await expect(
      db.ejecutar(
        `INSERT INTO insignia_obtenida (uuid_evento, uuid_sesion, id_insignia, ocurrido_en)
         SELECT ?, ?, id_insignia, 'x' FROM insignia LIMIT 1`,
        [deps.generarUuid(), sesion.uuid_sesion],
      ),
    ).rejects.toThrow(/FOREIGN KEY constraint failed/);

    await registrarVisita(db, { entrada: 'EST-01', metodo: 'qr' }, deps);
    // Pasar una fila de la app a «importada» y volver exige el evento otra vez.
    await db.ejecutar('UPDATE visita_estacion SET importada = 1');
    await db.ejecutar('UPDATE visita_estacion SET importada = 0');
    await db.ejecutar('DELETE FROM evento');
    expect(await contar(db, 'visita_estacion')).toBe(0);
  });

  it('una fila importada no exige evento y cae en cascada con su sesion', async () => {
    const { db } = base;
    const { sesion } = await iniciarSesion(db, deps);
    await db.ejecutar(
      `INSERT INTO visita_estacion (uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en, importada)
       SELECT ?, ?, id_estacion, 'qr', 'x', 1 FROM estacion WHERE codigo = 'EST-01'`,
      [deps.generarUuid(), sesion.uuid_sesion],
    );
    await expect(db.ejecutar('UPDATE visita_estacion SET importada = 0')).rejects.toThrow(
      /FOREIGN KEY constraint failed/,
    );
    await expect(db.ejecutar('UPDATE visita_estacion SET importada = 2')).rejects.toThrow(/CHECK/);
    await db.ejecutar('DELETE FROM sesion');
    expect(await contar(db, 'visita_estacion')).toBe(0);
  });
});
