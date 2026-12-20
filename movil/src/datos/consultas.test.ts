import type { BaseDatos } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import {
  aciertosPrimerIntento,
  desafioDeEstacion,
  detalleEstacion,
  estadoRecorrido,
  totalEstacionesInstaladas,
} from './consultas';
import type { Dependencias } from './dependencias';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  superarRonda,
  type BaseDePrueba,
} from './pruebas/utilidades';
import { responderDesafio } from './repoDesafios';
import { iniciarSesion, type Sesion } from './repoSesion';
import { registrarVisita } from './repoVisitas';

describe('consultas del recorrido (etapa 2)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let sesion: Sesion;

  beforeEach(async () => {
    base = await crearBaseDePrueba();
    db = base.db;
    deps = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoPrueba(), deps);
    sesion = (await iniciarSesion(db, deps)).sesion;
  });
  afterEach(() => base.limpiar());

  const visitar = (entrada: string) => registrarVisita(db, { entrada, metodo: 'manual' }, deps);

  /** Desafio de la estacion y una opcion correcta o incorrecta. */
  const opcionDe = async (codigo: string, correcta: boolean) => {
    const fila = await db.primero<{ id_desafio: number; id_opcion: number }>(
      `SELECT d.id_desafio, o.id_opcion FROM desafio d
         JOIN estacion e ON e.id_estacion = d.id_estacion
         JOIN opcion o ON o.id_desafio = d.id_desafio
        WHERE e.codigo = ? AND o.es_correcta = ? ORDER BY o.id_opcion LIMIT 1`,
      [codigo, correcta ? 1 : 0],
    );
    if (fila === null) throw new Error(`sin desafio en ${codigo}`);
    return fila;
  };

  describe('totalEstacionesInstaladas', () => {
    it('cuenta las estaciones de la version instalada (8 en el contenido de prueba)', async () => {
      expect(await totalEstacionesInstaladas(db)).toBe(8);
    });

    it('sin contenido cargado devuelve 0', async () => {
      const vacia = await crearBaseDePrueba();
      try {
        expect(await totalEstacionesInstaladas(vacia.db)).toBe(0);
      } finally {
        await vacia.limpiar();
      }
    });
  });

  describe('estadoRecorrido', () => {
    it('sin visitas: 8 pendientes, siguiente EST-01, conteo 0 de 8', async () => {
      const recorrido = await estadoRecorrido(db, sesion);
      expect(recorrido.estaciones).toHaveLength(8);
      expect(recorrido.estaciones.every((e) => e.estado === 'pendiente')).toBe(true);
      expect(recorrido.siguiente?.codigo).toBe('EST-01');
      expect(recorrido.conteo).toEqual({ visitadas: 0, total: 8 });
    });

    it('CP-05: EST-01 y EST-02 visitadas -> 2 visitadas, 6 pendientes, siguiente EST-03, 2 de 8', async () => {
      await visitar('EST-01');
      await visitar('EST-02');
      const recorrido = await estadoRecorrido(db, sesion);

      const porEstado = (estado: string) =>
        recorrido.estaciones.filter((e) => e.estado === estado).map((e) => e.codigo);
      expect(porEstado('visitada')).toEqual(['EST-01', 'EST-02']);
      expect(porEstado('pendiente')).toEqual([
        'EST-03',
        'EST-04',
        'EST-05',
        'EST-06',
        'EST-07',
        'EST-08',
      ]);
      expect(porEstado('completada')).toEqual([]);
      expect(recorrido.siguiente).toMatchObject({
        codigo: 'EST-03',
        orden: 3,
        estado: 'pendiente',
      });
      expect(recorrido.conteo).toEqual({ visitadas: 2, total: 8 });
      // Ordenadas por `orden` y coherentes con los booleanos existentes.
      expect(recorrido.estaciones.map((e) => e.orden)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      for (const e of recorrido.estaciones) {
        expect(e.visitada).toBe(e.estado !== 'pendiente');
        expect(e.completada).toBe(e.estado === 'completada');
      }
    });

    it('siguiente es la pendiente de menor orden aunque se haya saltado una', async () => {
      await visitar('EST-01');
      await visitar('EST-03');
      const recorrido = await estadoRecorrido(db, sesion);
      expect(recorrido.siguiente?.codigo).toBe('EST-02');
    });

    it('RN03: EST-08 (sin desafio) queda completada al visitarla', async () => {
      await visitar('EST-08');
      const recorrido = await estadoRecorrido(db, sesion);
      expect(recorrido.estaciones[7]).toMatchObject({
        codigo: 'EST-08',
        tiene_desafio: false,
        estado: 'completada',
      });
      // Una completada cuenta como visitada.
      expect(recorrido.conteo).toEqual({ visitadas: 1, total: 8 });
    });

    it('19/12/2026: con desafio queda visitada aunque responda el oficial; completada solo al superar una ronda', async () => {
      await visitar('EST-01');
      let recorrido = await estadoRecorrido(db, sesion);
      expect(recorrido.estaciones[0]).toMatchObject({
        tiene_desafio: true,
        estado: 'visitada',
        plumas: 0,
      });

      const { id_desafio, id_opcion } = await opcionDe('EST-01', false);
      const respuesta = await responderDesafio(db, { id_desafio, id_opcion }, deps);
      expect(respuesta).toMatchObject({ estado: 'registrada', es_correcta: false });
      recorrido = await estadoRecorrido(db, sesion);
      expect(recorrido.estaciones[0]).toMatchObject({ estado: 'visitada', completada: false });

      // Una ronda perdida tampoco completa.
      await superarRonda(db, 'EST-01', deps, { superada: false, plumas: 0, gotas_restantes: 0 });
      recorrido = await estadoRecorrido(db, sesion);
      expect(recorrido.estaciones[0].estado).toBe('visitada');

      await superarRonda(db, 'EST-01', deps, { plumas: 1 });
      recorrido = await estadoRecorrido(db, sesion);
      expect(recorrido.estaciones[0]).toMatchObject({
        estado: 'completada',
        completada: true,
        plumas: 1,
      });
      expect(recorrido.conteo).toEqual({ visitadas: 1, total: 8 });
    });

    it('todas visitadas: siguiente es null y conteo 8 de 8', async () => {
      for (let n = 1; n <= 8; n += 1) await visitar(String(n));
      const recorrido = await estadoRecorrido(db, sesion);
      expect(recorrido.siguiente).toBeNull();
      expect(recorrido.conteo).toEqual({ visitadas: 8, total: 8 });
    });

    it('solo cuenta las visitas de la sesion consultada', async () => {
      await visitar('EST-01');
      const otra = {
        uuid_sesion: '00000000-0000-4000-8000-000000000000',
        id_version: sesion.id_version,
      };
      const recorrido = await estadoRecorrido(db, otra);
      expect(recorrido.conteo).toEqual({ visitadas: 0, total: 8 });
    });
  });

  describe('detalleEstacion', () => {
    it('estacion pendiente: null (no se abre)', async () => {
      expect(await detalleEstacion(db, sesion, 'EST-03')).toBeNull();
    });

    it.each(['EST-09', '42', 'hola', '', 'https://otro.cl/e/EST-03'])(
      'codigo %p inexistente o invalido: null',
      async (codigo) => {
        await visitar('EST-03');
        expect(await detalleEstacion(db, sesion, codigo)).toBeNull();
      },
    );

    it('EST-03 visitada: contenido completo con sus dos especies', async () => {
      await visitar('EST-03');
      const detalle = await detalleEstacion(db, sesion, 'EST-03');
      expect(detalle).toEqual({
        id_estacion: expect.any(Number),
        codigo: 'EST-03',
        nombre: 'Fauna local',
        tema: '[PRUEBA] Animales silvestres y aves del entorno',
        orden: 3,
        autoguiada: true,
        texto: expect.stringContaining('[PRUEBA] Texto de la estación 3'),
        fuente: '[PRUEBA] Fuente pendiente',
        imagen: null,
        imagen_sha256: null,
        tipo_mime: null,
        licencia_imagen: null,
        origen_imagen: null,
        texto_alternativo: null,
        tiene_desafio: true,
        estado: 'visitada',
        desafioRespondido: false,
        rondaSuperada: false,
        plumas: 0,
        especies: [
          {
            id_especie: expect.any(Number),
            nombre_comun: '[PRUEBA] Especie 5',
            nombre_cientifico: 'Genus species5',
            grupo: 'fauna',
          },
          {
            id_especie: expect.any(Number),
            nombre_comun: '[PRUEBA] Especie 6',
            nombre_cientifico: 'Genus species6',
            grupo: 'fauna',
          },
        ],
      });
      // Los id_especie son los de la tabla especie.
      const ids = await db.consultar<{ id_especie: number }>(
        `SELECT ee.id_especie FROM estacion_especie ee JOIN estacion e ON e.id_estacion = ee.id_estacion
          WHERE e.codigo = 'EST-03' ORDER BY ee.id_especie`,
      );
      expect(detalle?.especies.map((e) => e.id_especie)).toEqual(ids.map((f) => f.id_especie));
    });

    it('grupo de cada especie igual al de la tabla especie (flora en EST-02)', async () => {
      await visitar('EST-02');
      const detalle = await detalleEstacion(db, sesion, 'EST-02');
      const filas = await db.consultar<{ id_especie: number; grupo: string | null }>(
        `SELECT es.id_especie, es.grupo FROM estacion_especie ee
           JOIN estacion e ON e.id_estacion = ee.id_estacion
           JOIN especie es ON es.id_especie = ee.id_especie
          WHERE e.codigo = 'EST-02' ORDER BY es.id_especie`,
      );
      expect(filas.length).toBeGreaterThan(0);
      expect(detalle?.especies.map((e) => ({ id_especie: e.id_especie, grupo: e.grupo }))).toEqual(
        filas,
      );
      expect(detalle?.especies.every((e) => e.grupo === 'flora')).toBe(true);
    });

    it('grupo null en contenido instalado antes de la migracion 002', async () => {
      // Simula filas previas a 002: el trigger que exige grupo solo actua en INSERT.
      await db.ejecutar('UPDATE especie SET grupo = NULL WHERE id_version = ?', [
        sesion.id_version,
      ]);
      await visitar('EST-03');
      const detalle = await detalleEstacion(db, sesion, 'EST-03');
      expect(detalle?.especies).toHaveLength(2);
      expect(detalle?.especies.every((e) => e.grupo === null)).toBe(true);
    });

    it('normaliza el codigo: "3", "est-3" y la URL del QR abren la misma estacion', async () => {
      await visitar('EST-03');
      for (const codigo of ['3', 'est-3', 'https://pasaporte.ejemplo.cl/e/EST-03']) {
        expect((await detalleEstacion(db, sesion, codigo))?.codigo).toBe('EST-03');
      }
    });

    it('tras responder el desafio oficial (aunque bien): desafioRespondido pero sigue visitada', async () => {
      await visitar('EST-03');
      const { id_desafio, id_opcion } = await opcionDe('EST-03', true);
      await responderDesafio(db, { id_desafio, id_opcion }, deps);
      expect(await detalleEstacion(db, sesion, 'EST-03')).toMatchObject({
        estado: 'visitada',
        desafioRespondido: true,
        rondaSuperada: false,
        plumas: 0,
      });
    });

    it('tras superar una ronda (aunque el oficial se respondiera MAL): completada con sus mejores plumas', async () => {
      await visitar('EST-03');
      expect(await detalleEstacion(db, sesion, 'EST-03')).toMatchObject({
        estado: 'visitada',
        desafioRespondido: false,
      });
      const { id_desafio, id_opcion } = await opcionDe('EST-03', false);
      expect(await responderDesafio(db, { id_desafio, id_opcion }, deps)).toMatchObject({
        estado: 'registrada',
        es_correcta: false,
      });
      await superarRonda(db, 'EST-03', deps, { plumas: 3, aciertos: 5, errores: 0 });
      await superarRonda(db, 'EST-03', deps, { plumas: 1 });
      expect(await detalleEstacion(db, sesion, 'EST-03')).toMatchObject({
        estado: 'completada',
        desafioRespondido: true,
        rondaSuperada: true,
        plumas: 3,
      });
    });

    it('EST-08 visitada: completada, sin desafio y sin especies', async () => {
      await visitar('EST-08');
      expect(await detalleEstacion(db, sesion, '8')).toMatchObject({
        codigo: 'EST-08',
        tiene_desafio: false,
        estado: 'completada',
        desafioRespondido: false,
        rondaSuperada: false,
        plumas: 0,
        especies: [],
      });
    });

    it('solo abre estaciones de la version de la sesion (RN01)', async () => {
      await visitar('EST-03');
      const otraVersion = { ...sesion, id_version: sesion.id_version + 1 };
      expect(await detalleEstacion(db, otraVersion, 'EST-03')).toBeNull();
    });

    it('es solo lectura: no crea visitas ni eventos', async () => {
      await visitar('EST-03');
      const contar = async (tabla: string) =>
        (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n;
      const antes = [await contar('visita_estacion'), await contar('evento')];
      await detalleEstacion(db, sesion, 'EST-03');
      await detalleEstacion(db, sesion, 'EST-04');
      expect([await contar('visita_estacion'), await contar('evento')]).toEqual(antes);
    });
  });

  describe('desafioDeEstacion (HU08, CU-07)', () => {
    interface DesafioJson {
      enunciado: string;
      retroalimentacion: string;
      opciones: { texto: string; es_correcta: boolean }[];
    }
    /** Desafio de la estacion tal como viene en el JSON de contenido (fuente de lo esperado). */
    const desafioJson = (codigo: string): DesafioJson => {
      const { estaciones } = leerContenidoPrueba() as {
        estaciones: { codigo: string; desafio: DesafioJson | null }[];
      };
      const desafio = estaciones.find((e) => e.codigo === codigo)?.desafio;
      if (!desafio) throw new Error(`sin desafio en el JSON para ${codigo}`);
      return desafio;
    };

    it('estacion visitada sin respuesta: enunciado, opciones ordenadas, correcta y respondido=false', async () => {
      await visitar('EST-03');
      const esperado = desafioJson('EST-03');
      const desafio = await desafioDeEstacion(db, sesion, 'EST-03');
      expect(desafio).not.toBeNull();
      if (desafio === null) return;

      const ids = await db.primero<{ id_desafio: number; id_estacion: number }>(
        `SELECT d.id_desafio, e.id_estacion FROM desafio d
           JOIN estacion e ON e.id_estacion = d.id_estacion WHERE e.codigo = 'EST-03'`,
      );
      expect(desafio).toMatchObject({
        id_desafio: ids?.id_desafio,
        id_estacion: ids?.id_estacion,
        codigo_estacion: 'EST-03',
        enunciado: esperado.enunciado,
        retroalimentacion: esperado.retroalimentacion,
        respondido: false,
        ronda_superada: false,
        plumas: 0,
      });
      // Mismo orden y textos que el JSON; orden 1..n; ids de la tabla opcion.
      expect(desafio.opciones.map((o) => o.texto)).toEqual(esperado.opciones.map((o) => o.texto));
      expect(desafio.opciones.map((o) => o.orden)).toEqual(esperado.opciones.map((_, i) => i + 1));
      const filas = await db.consultar<{ id_opcion: number; es_correcta: number }>(
        'SELECT id_opcion, es_correcta FROM opcion WHERE id_desafio = ? ORDER BY id_opcion',
        [desafio.id_desafio],
      );
      expect(desafio.opciones.map((o) => o.id_opcion)).toEqual(filas.map((f) => f.id_opcion));
      const indiceCorrecta = esperado.opciones.findIndex((o) => o.es_correcta);
      expect(desafio.id_opcion_correcta).toBe(desafio.opciones[indiceCorrecta].id_opcion);
      expect(filas.find((f) => f.es_correcta === 1)?.id_opcion).toBe(desafio.id_opcion_correcta);
      // Las opciones no exponen es_correcta.
      expect(Object.keys(desafio.opciones[0]).sort()).toEqual(['id_opcion', 'orden', 'texto']);
    });

    it('con respuesta previa (aunque incorrecta): respondido=true', async () => {
      await visitar('EST-03');
      const { id_desafio, id_opcion } = await opcionDe('EST-03', false);
      await responderDesafio(db, { id_desafio, id_opcion }, deps);
      expect(await desafioDeEstacion(db, sesion, 'EST-03')).toMatchObject({
        id_desafio,
        respondido: true,
      });
      // La respuesta de otra estacion no cuenta para esta.
      await visitar('EST-04');
      expect(await desafioDeEstacion(db, sesion, 'EST-04')).toMatchObject({ respondido: false });
    });

    it('ronda_superada y plumas: la mejor ronda superada de la sesion en esa estacion', async () => {
      await visitar('EST-03');
      await visitar('EST-04');
      await superarRonda(db, 'EST-03', deps, { superada: false, plumas: 0, gotas_restantes: 0 });
      expect(await desafioDeEstacion(db, sesion, 'EST-03')).toMatchObject({
        respondido: false,
        ronda_superada: false,
        plumas: 0,
      });
      await superarRonda(db, 'EST-03', deps, { plumas: 1 });
      await superarRonda(db, 'EST-03', deps, { plumas: 3, aciertos: 5, errores: 0 });
      await superarRonda(db, 'EST-03', deps, { plumas: 2 });
      expect(await desafioDeEstacion(db, sesion, 'EST-03')).toMatchObject({
        ronda_superada: true,
        plumas: 3,
      });
      // Las rondas de una estacion no cuentan para otra.
      expect(await desafioDeEstacion(db, sesion, 'EST-04')).toMatchObject({
        ronda_superada: false,
        plumas: 0,
      });
    });

    it('la visita y la respuesta de una sesion no abren el desafio en otra', async () => {
      await visitar('EST-03');
      const { id_desafio, id_opcion } = await opcionDe('EST-03', true);
      await responderDesafio(db, { id_desafio, id_opcion }, deps);
      const otra = {
        uuid_sesion: '00000000-0000-4000-8000-000000000000',
        id_version: sesion.id_version,
      };
      expect(await desafioDeEstacion(db, otra, 'EST-03')).toBeNull();
    });

    it('estacion sin desafio (EST-08) visitada: null', async () => {
      await visitar('EST-08');
      expect(await desafioDeEstacion(db, sesion, 'EST-08')).toBeNull();
    });

    it('estacion no visitada: null (no se puede responder)', async () => {
      expect(await desafioDeEstacion(db, sesion, 'EST-03')).toBeNull();
    });

    it.each(['EST-09', '42', 'hola', ''])(
      'codigo %p inexistente o invalido: null',
      async (codigo) => {
        await visitar('EST-03');
        expect(await desafioDeEstacion(db, sesion, codigo)).toBeNull();
      },
    );

    it('normaliza el codigo y respeta la version de la sesion (RN01)', async () => {
      await visitar('EST-03');
      for (const codigo of ['3', 'est-3', 'https://pasaporte.ejemplo.cl/e/EST-03']) {
        expect((await desafioDeEstacion(db, sesion, codigo))?.codigo_estacion).toBe('EST-03');
      }
      const otraVersion = { ...sesion, id_version: sesion.id_version + 1 };
      expect(await desafioDeEstacion(db, otraVersion, 'EST-03')).toBeNull();
    });

    it('es solo lectura: no crea respuestas ni eventos', async () => {
      await visitar('EST-03');
      const contar = async (tabla: string) =>
        (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n;
      const antes = [await contar('respuesta_desafio'), await contar('evento')];
      await desafioDeEstacion(db, sesion, 'EST-03');
      await desafioDeEstacion(db, sesion, 'EST-08');
      expect([await contar('respuesta_desafio'), await contar('evento')]).toEqual(antes);
    });
  });

  describe('aciertosPrimerIntento (RN05, CP-07)', () => {
    const responder = async (codigo: string, correcta: boolean) => {
      const { id_desafio, id_opcion } = await opcionDe(codigo, correcta);
      const resultado = await responderDesafio(db, { id_desafio, id_opcion }, deps);
      expect(resultado.estado).toBe('registrada');
    };

    it('sin respuestas: 0 de 0', async () => {
      expect(await aciertosPrimerIntento(db, sesion)).toEqual({
        correctas: 0,
        respondidos: 0,
        conHonores: false,
      });
      await visitar('EST-01');
      expect(await aciertosPrimerIntento(db, sesion)).toEqual({
        correctas: 0,
        respondidos: 0,
        conHonores: false,
      });
    });

    it('CP-07: mal y luego bien -> 0 de 1 (el reintento es practica)', async () => {
      await visitar('EST-01');
      await responder('EST-01', false);
      await responder('EST-01', true);
      expect(await aciertosPrimerIntento(db, sesion)).toEqual({
        correctas: 0,
        respondidos: 1,
        conHonores: false,
      });
    });

    it('bien al primer intento -> 1 de 1, y un reintento posterior no lo cambia', async () => {
      await visitar('EST-01');
      await responder('EST-01', true);
      expect(await aciertosPrimerIntento(db, sesion)).toEqual({
        correctas: 1,
        respondidos: 1,
        conHonores: false,
      });
      await responder('EST-01', false);
      await responder('EST-01', true);
      expect(await aciertosPrimerIntento(db, sesion)).toEqual({
        correctas: 1,
        respondidos: 1,
        conHonores: false,
      });
    });

    it('dos desafios: uno acertado al primer intento y otro no -> 1 de 2', async () => {
      await visitar('EST-01');
      await visitar('EST-02');
      await responder('EST-01', true);
      await responder('EST-02', false);
      await responder('EST-02', true);
      expect(await aciertosPrimerIntento(db, sesion)).toEqual({
        correctas: 1,
        respondidos: 2,
        conHonores: false,
      });
    });

    it('solo cuenta la sesion y la version indicadas (RN01)', async () => {
      await visitar('EST-01');
      await responder('EST-01', true);
      const otraVersion = { ...sesion, id_version: sesion.id_version + 1 };
      expect(await aciertosPrimerIntento(db, otraVersion)).toEqual({
        correctas: 0,
        respondidos: 0,
        conHonores: false,
      });
      const otraSesion = { ...sesion, uuid_sesion: '00000000-0000-4000-8000-000000000000' };
      expect(await aciertosPrimerIntento(db, otraSesion)).toEqual({
        correctas: 0,
        respondidos: 0,
        conHonores: false,
      });
    });

    it('es solo lectura: no crea respuestas ni eventos', async () => {
      await visitar('EST-01');
      await responder('EST-01', true);
      const contar = async (tabla: string) =>
        (await db.primero<{ n: number }>(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n;
      const antes = [await contar('respuesta_desafio'), await contar('evento')];
      await aciertosPrimerIntento(db, sesion);
      expect([await contar('respuesta_desafio'), await contar('evento')]).toEqual(antes);
    });
  });
});
