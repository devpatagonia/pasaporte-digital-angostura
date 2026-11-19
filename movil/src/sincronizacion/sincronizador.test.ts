// Cliente de sincronizacion (HU13, RN09, RNF04) con SQLite real (node:sqlite) y fetch falso.
import { randomBytes, randomUUID } from 'node:crypto';

import type { BaseDatos } from '@/datos/baseDatos';
import { cargarContenido } from '@/datos/cargaContenido';
import type { Dependencias, DependenciasSincronizacion } from '@/datos/dependencias';
import { eventosDeSesion, insertarEvento, type FilaEvento } from '@/datos/eventos';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { responderDesafio } from '@/datos/repoDesafios';
import {
  cerrarSesion,
  guardarConsentimiento,
  iniciarSesion,
  type Consentimiento,
  type Sesion,
} from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';

import { crearRelojFalso, crearServidorFalso, type ServidorFalso } from './pruebas/servidorFalso';
import { crearSincronizador, type EstadoSincronizacion, type Sincronizador } from './sincronizador';
import { claveToken, crearAlmacenTokensMemoria, esTokenValido } from './token';

const URL_BASE = 'http://127.0.0.1:8000';

describe('sincronizador (HU13)', () => {
  let base: BaseDePrueba;
  let db: BaseDatos;
  let deps: Dependencias;
  let sesion: Sesion;
  let servidor: ServidorFalso;
  let reloj: ReturnType<typeof crearRelojFalso>;
  let almacen: ReturnType<typeof crearAlmacenTokensMemoria>;
  let registrar: jest.Mock;
  let sinc: Sincronizador;
  let estados: EstadoSincronizacion[];

  function crear(extra: Partial<DependenciasSincronizacion> = {}): Sincronizador {
    const s = crearSincronizador(db, {
      fetch: servidor.fetch,
      almacenTokens: almacen,
      bytesAleatorios: (n) => new Uint8Array(randomBytes(n)),
      ahora: deps.ahora,
      programar: reloj.programar,
      urlBase: URL_BASE,
      versionApp: '0.1.0',
      plataforma: 'android',
      registrar,
      ...extra,
    });
    s.suscribir((e) => estados.push(e));
    return s;
  }

  async function preparar(consentimiento: Consentimiento | null = 'aceptado') {
    base = await crearBaseDePrueba();
    db = base.db;
    deps = dependenciasDePrueba();
    await cargarContenido(db, leerContenidoPrueba(), deps);
    sesion = (await iniciarSesion(db, deps)).sesion;
    if (consentimiento !== null)
      await guardarConsentimiento(db, sesion.uuid_sesion, consentimiento);
    servidor = crearServidorFalso();
    reloj = crearRelojFalso();
    almacen = crearAlmacenTokensMemoria();
    registrar = jest.fn();
    estados = [];
    sinc = crear();
  }

  /** Recorrido corto: 3 estaciones (insignia INS-01), desafio mal y bien, cierre. */
  async function recorrido(uuidSesion = sesion.uuid_sesion) {
    for (const entrada of ['1', '2', '3']) {
      await registrarVisita(db, { entrada, metodo: 'qr' }, deps);
    }
    const opciones = await db.consultar<{ id_desafio: number; id_opcion: number }>(
      `SELECT o.id_desafio, o.id_opcion FROM opcion o JOIN desafio d ON d.id_desafio = o.id_desafio
         JOIN estacion e ON e.id_estacion = d.id_estacion
         JOIN sesion s ON s.id_version = e.id_version
        WHERE e.codigo = 'EST-01' AND s.uuid_sesion = ? ORDER BY o.orden`,
      [uuidSesion],
    );
    for (const o of opciones.slice(0, 2)) {
      await responderDesafio(db, { id_desafio: o.id_desafio, id_opcion: o.id_opcion }, deps);
    }
    await cerrarSesion(db, uuidSesion, deps);
  }

  const cola = (uuidSesion = sesion.uuid_sesion): Promise<FilaEvento[]> =>
    eventosDeSesion(db, uuidSesion);

  const porEstado = async (uuidSesion = sesion.uuid_sesion) => {
    const filas = await cola(uuidSesion);
    return {
      pendiente: filas.filter((f) => f.estado === 'pendiente').length,
      confirmado: filas.filter((f) => f.estado === 'confirmado').length,
      rechazado: filas.filter((f) => f.estado === 'rechazado').length,
    };
  };

  /** Inserta `cantidad` eventos de visita directamente en la cola (el servidor falso no valida contenido). */
  async function muchosEventos(cantidad: number) {
    const inicio = Date.parse('2026-11-20T10:00:00.000Z');
    await db.transaccion(async (tx) => {
      for (let i = 0; i < cantidad; i += 1) {
        await insertarEvento(tx, {
          uuid_evento: randomUUID(),
          uuid_sesion: sesion.uuid_sesion,
          carga: { tipo: 'visita_estacion', codigo_estacion: 'EST-01', metodo: 'qr' },
          // Insertados en orden inverso: el envio debe ordenarlos por ocurrido_en.
          ocurrido_en: new Date(inicio + (cantidad - i) * 1000).toISOString(),
        });
      }
    });
  }

  /** Espera a que haya una peticion en vuelo y vence su tiempo maximo (15 s). */
  async function vencerPlazo() {
    for (let i = 0; i < 200 && reloj.pendientes(15_000).length === 0; i += 1) {
      await new Promise((r) => setImmediate(r));
    }
    reloj.ejecutar(15_000);
  }

  afterEach(async () => {
    sinc?.detener();
    await base?.limpiar();
  });

  describe('consentimiento (RN09)', () => {
    it.each<[string, Consentimiento | null]>([
      ['rechazado', 'rechazado'],
      ['sin decidir', null],
    ])('%s: ninguna llamada de red, sin token y eventos solo locales', async (_caso, decision) => {
      await preparar(decision);
      await recorrido();
      await sinc.sincronizar('apertura');
      await sinc.enviarAhora();
      expect(servidor.llamadas).toHaveLength(0);
      expect(almacen.claves()).toEqual([]);
      const conteo = await porEstado();
      expect(conteo).toEqual({ pendiente: (await cola()).length, confirmado: 0, rechazado: 0 });
      expect(sinc.obtenerEstado()).toMatchObject({ estado: 'desactivado', enviados: 0 });
      expect(sinc.obtenerEstado().pendientes).toBe(conteo.pendiente);
    });

    it('revocar el consentimiento detiene los envios siguientes', async () => {
      await preparar('aceptado');
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      await sinc.sincronizar();
      const llamadas = servidor.llamadas.length;
      await registrarVisita(db, { entrada: '2', metodo: 'manual' }, deps);
      await guardarConsentimiento(db, sesion.uuid_sesion, 'rechazado');
      await sinc.sincronizar('sesion');
      expect(servidor.llamadas).toHaveLength(llamadas);
      expect(sinc.obtenerEstado().estado).toBe('desactivado');
    });
  });

  describe('registro y envio', () => {
    it('registra la sesion una vez (plataforma y version_app solo ahi) y confirma todos los eventos', async () => {
      await preparar();
      await recorrido();
      await sinc.sincronizar('apertura');

      const [registro] = servidor.llamadasA('sesiones');
      expect(servidor.llamadasA('sesiones')).toHaveLength(1);
      expect(Object.keys(registro.cuerpo).sort()).toEqual(
        [
          'numero_version',
          'plataforma',
          'token',
          'uuid_sesion',
          'version_app',
          'version_aviso',
        ].sort(),
      );
      expect(registro.cuerpo).toMatchObject({
        uuid_sesion: sesion.uuid_sesion,
        numero_version: 3,
        plataforma: 'android',
        version_app: '0.1.0',
        version_aviso: 'v1',
      });
      expect(registro.cabeceras.Authorization).toBeUndefined();

      const [lote] = servidor.llamadasA('eventos');
      expect(lote.cabeceras.Authorization).toBe(`Bearer ${registro.cuerpo.token}`);
      // Formato del contrato: sin plataforma ni version_app; carga con claves estables.
      for (const evento of lote.cuerpo.eventos) {
        expect(Object.keys(evento).sort()).toEqual(
          ['carga', 'ocurrido_en', 'tipo', 'uuid_evento', 'uuid_sesion'].sort(),
        );
        expect(evento.carga.tipo).toBe(evento.tipo);
      }
      expect(lote.cuerpo.eventos.map((e: { carga: unknown }) => e.carga)).toEqual(
        expect.arrayContaining([
          { tipo: 'insignia_obtenida', codigo_insignia: 'INS-01' },
          {
            tipo: 'respuesta_desafio',
            codigo_estacion: 'EST-01',
            orden_opcion: 1,
            es_primer_intento: true,
          },
          { tipo: 'cierre_sesion' },
        ]),
      );

      const total = (await cola()).length;
      expect(await porEstado()).toEqual({ pendiente: 0, confirmado: total, rechazado: 0 });
      expect((await cola()).every((f) => f.intentos === 1)).toBe(true);
      expect(
        await db.primero('SELECT registrada_en IS NOT NULL AS registrada FROM sesion'),
      ).toEqual({ registrada: 1 });
      expect(sinc.obtenerEstado()).toMatchObject({
        estado: 'al_dia',
        pendientes: 0,
        enviados: total,
        rechazados: 0,
        causaError: null,
      });
      expect(sinc.obtenerEstado().ultimoEnvioCorrecto).toMatch(/^\d{4}-\d{2}-\d{2}T/);
      // Un ciclo sin fallos no deja reintentos programados.
      expect(reloj.pendientes()).toHaveLength(0);
    });

    it('201 eventos → 2 lotes (200 + 1) en orden de ocurrencia', async () => {
      await preparar();
      await muchosEventos(201);
      await sinc.sincronizar();
      const lotes = servidor.llamadasA('eventos');
      expect(lotes.map((l) => l.cuerpo.eventos.length)).toEqual([200, 1]);
      const enviados = lotes.flatMap((l) => l.cuerpo.eventos.map((e: any) => e.ocurrido_en));
      expect(enviados).toEqual([...enviados].sort());
      expect(await porEstado()).toEqual({ pendiente: 0, confirmado: 201, rechazado: 0 });
    });

    it('reenvio idempotente: respuesta perdida y reenvio completo no duplican nada (RNF04)', async () => {
      await preparar();
      await recorrido();
      const total = (await cola()).length;
      // Registro normal; el servidor guarda el lote pero la respuesta no llega.
      servidor.forzar('normal', 'perder_respuesta');
      await sinc.sincronizar();
      expect(servidor.eventos.size).toBe(total);
      expect(await porEstado()).toEqual({ pendiente: total, confirmado: 0, rechazado: 0 });

      reloj.ejecutar(5_000); // reintento
      await sinc.sincronizar(); // espera el ciclo en curso
      expect(await porEstado()).toEqual({ pendiente: 0, confirmado: total, rechazado: 0 });
      expect(servidor.eventos.size).toBe(total);

      // Como si la app perdiera el estado local: todo vuelve a pendiente y sin registrar.
      await db.ejecutar("UPDATE evento SET estado = 'pendiente'");
      await db.ejecutar('UPDATE sesion SET registrada_en = NULL');
      await sinc.sincronizar();
      expect(servidor.llamadasA('sesiones')).toHaveLength(2); // segundo registro: 200, mismo token
      expect(servidor.sesiones.size).toBe(1);
      expect(servidor.eventos.size).toBe(total);
      expect(await porEstado()).toEqual({ pendiente: 0, confirmado: total, rechazado: 0 });
    });

    it('lote con rechazos parciales: rechazados con su motivo, el resto confirmado, nada se borra', async () => {
      await preparar();
      await recorrido();
      const total = (await cola()).length;
      servidor.rechazar = (evento) =>
        evento.tipo === 'insignia_obtenida' || evento.carga.codigo_estacion === 'EST-02'
          ? `Motivo de prueba ${evento.tipo}`
          : null;
      await sinc.sincronizar();
      const filas = await cola();
      expect(filas).toHaveLength(total);
      const rechazados = filas.filter((f) => f.estado === 'rechazado');
      // El recorrido otorga dos insignias (INS-01 tres estaciones, INS-02 seis especies).
      expect(rechazados.map((f) => f.tipo).sort()).toEqual([
        'insignia_obtenida',
        'insignia_obtenida',
        'visita_estacion',
      ]);
      for (const fila of rechazados) {
        expect(fila.motivo_rechazo).toBe(`Motivo de prueba ${fila.tipo}`);
      }
      expect(filas.filter((f) => f.estado === 'confirmado')).toHaveLength(total - 3);
      expect(sinc.obtenerEstado()).toMatchObject({ estado: 'al_dia', rechazados: 3 });

      // Un nuevo ciclo no reenvia confirmados ni rechazados.
      const llamadas = servidor.llamadas.length;
      await sinc.sincronizar();
      expect(servidor.llamadas).toHaveLength(llamadas);
    });
  });

  describe('errores transitorios: espera creciente', () => {
    it('red caida: siguen pendientes; reintentos a 5 s, 10 s, 20 s; tras exito se reinicia', async () => {
      await preparar();
      for (const entrada of ['1', '2', '3']) {
        await registrarVisita(db, { entrada, metodo: 'qr' }, deps);
      }
      const total = (await cola()).length;
      servidor.forzar('red', 'red', 'red');

      await sinc.sincronizar('apertura');
      expect(await porEstado()).toEqual({ pendiente: total, confirmado: 0, rechazado: 0 });
      expect(sinc.obtenerEstado().estado).toBe('sin_conexion');
      expect(reloj.pendientes(5_000)).toHaveLength(1);

      reloj.ejecutar(5_000);
      await sinc.sincronizar();
      expect(reloj.pendientes(10_000)).toHaveLength(1);
      reloj.ejecutar(10_000);
      await sinc.sincronizar();
      expect(reloj.pendientes(20_000)).toHaveLength(1);
      // Solo un reintento programado a la vez.
      expect(reloj.pendientes()).toHaveLength(1);

      reloj.ejecutar(20_000); // la red vuelve
      await sinc.sincronizar();
      expect(await porEstado()).toEqual({ pendiente: 0, confirmado: total, rechazado: 0 });
      expect(reloj.pendientes()).toHaveLength(0);
      expect(sinc.obtenerEstado().estado).toBe('al_dia');

      // Tras el exito el contador vuelve a 0: el siguiente fallo espera 5 s otra vez.
      await registrarVisita(db, { entrada: '4', metodo: 'qr' }, deps);
      servidor.forzar('red');
      await sinc.sincronizar();
      expect(reloj.pendientes(5_000)).toHaveLength(1);
    });

    it('un evento nuevo no adelanta el reintento programado', async () => {
      await preparar();
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      servidor.forzar('red');
      await sinc.sincronizar();
      const llamadas = servidor.llamadas.length;
      await registrarVisita(db, { entrada: '2', metodo: 'qr' }, deps);
      await sinc.sincronizar('evento');
      expect(servidor.llamadas).toHaveLength(llamadas);
      expect(reloj.pendientes(5_000)).toHaveLength(1);
    });

    it.each<[string, Parameters<ServidorFalso['forzar']>[0]]>([
      ['5xx', { estadoHttp: 503, cuerpo: { estado: 'error' } }],
      ['429', { estadoHttp: 429 }],
      ['200 ilegible (portal cautivo)', { estadoHttp: 200, cuerpoIlegible: true }],
      ['200 con otra forma', { estadoHttp: 200, cuerpo: { hola: 1 } }],
    ])('%s al enviar: quedan pendientes, suma un intento y se reintenta', async (_c, forzada) => {
      await preparar();
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      await sinc.sincronizar(); // registra y confirma la primera
      await registrarVisita(db, { entrada: '2', metodo: 'qr' }, deps);
      servidor.forzar(forzada);
      await sinc.sincronizar();
      expect(await porEstado()).toMatchObject({ pendiente: 1, confirmado: 1 });
      const [pendiente] = (await cola()).filter((f) => f.estado === 'pendiente');
      expect(pendiente.intentos).toBe(1);
      expect(sinc.obtenerEstado().estado).toBe('sin_conexion');
      expect(reloj.pendientes(5_000)).toHaveLength(1);
    });

    it('tiempo agotado (AbortController): pendientes y reintento', async () => {
      await preparar();
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      servidor.forzar('colgar');
      const ciclo = sinc.sincronizar();
      // Vence el plazo de la peticion colgada (15 s por omision).
      await vencerPlazo();
      await ciclo;
      expect(await porEstado()).toMatchObject({ pendiente: 1 });
      expect(sinc.obtenerEstado().estado).toBe('sin_conexion');
      expect(reloj.pendientes(5_000)).toHaveLength(1);
    });

    it('sin URL configurada: nunca llama a la red y se muestra como sin conexion', async () => {
      await preparar();
      sinc.detener();
      sinc = crear({ urlBase: null });
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      await sinc.sincronizar('apertura');
      await sinc.enviarAhora();
      expect(servidor.llamadas).toHaveLength(0);
      expect(almacen.claves()).toEqual([]);
      expect(sinc.obtenerEstado()).toMatchObject({ estado: 'sin_conexion', pendientes: 1 });
      expect(reloj.pendientes()).toHaveLength(0);
    });
  });

  describe('errores permanentes', () => {
    it('401 al enviar: error permanente sin bucle; desmarca el registro; «Enviar ahora» reintenta', async () => {
      await preparar();
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      servidor.forzar(
        { estadoHttp: 201 },
        { estadoHttp: 401, cuerpo: { detalle: 'Credencial ausente o inválida.' } },
      );
      await sinc.sincronizar();
      expect(sinc.obtenerEstado()).toMatchObject({
        estado: 'error_permanente',
        causaError: 'credencial_rechazada',
        pendientes: 1,
      });
      expect(reloj.pendientes()).toHaveLength(0);
      expect(await db.primero('SELECT registrada_en FROM sesion')).toEqual({ registrada_en: null });

      // Otros disparadores no insisten (sin bucle).
      const llamadas = servidor.llamadas.length;
      await sinc.sincronizar('primer_plano');
      await sinc.sincronizar('evento');
      expect(servidor.llamadas).toHaveLength(llamadas);

      // «Enviar ahora»: vuelve a registrar (el servidor falso no la tenia) y envia.
      await sinc.enviarAhora();
      expect(await porEstado()).toEqual({ pendiente: 0, confirmado: 1, rechazado: 0 });
      expect(sinc.obtenerEstado()).toMatchObject({ estado: 'al_dia', causaError: null });
    });

    it('409 al registrar: la sesion queda en error permanente y no se envian eventos', async () => {
      await preparar();
      servidor.sesiones.set(sesion.uuid_sesion, 'otro-token-registrado-antes'); // otra credencial
      await recorrido();
      await sinc.sincronizar();
      expect(servidor.llamadasA('sesiones')).toHaveLength(1);
      expect(servidor.llamadasA('eventos')).toHaveLength(0);
      expect(sinc.obtenerEstado()).toMatchObject({
        estado: 'error_permanente',
        causaError: 'sesion_en_conflicto',
      });
      expect((await porEstado()).confirmado).toBe(0);
      expect(reloj.pendientes()).toHaveLength(0);
      await sinc.sincronizar('primer_plano');
      expect(servidor.llamadasA('sesiones')).toHaveLength(1);
    });

    it.each([413, 422])(
      '%i al enviar: lote pendiente, error permanente, sin reintento',
      async (codigo) => {
        await preparar();
        await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
        servidor.forzar({ estadoHttp: 201 }, { estadoHttp: codigo, cuerpo: { detalle: 'x' } });
        await sinc.sincronizar();
        expect(sinc.obtenerEstado()).toMatchObject({
          estado: 'error_permanente',
          causaError: 'lote_rechazado',
        });
        expect(await porEstado()).toEqual({ pendiente: 1, confirmado: 0, rechazado: 0 });
        expect(reloj.pendientes()).toHaveLength(0);
      },
    );

    it('422 al registrar (version que el servidor no tiene): error permanente', async () => {
      await preparar();
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      servidor.forzar({
        estadoHttp: 422,
        cuerpo: { detalle: 'La versión de contenido 3 no existe.' },
      });
      await sinc.sincronizar();
      expect(sinc.obtenerEstado()).toMatchObject({
        estado: 'error_permanente',
        causaError: 'sesion_rechazada',
      });
      expect(servidor.llamadasA('eventos')).toHaveLength(0);
    });
  });

  describe('candado y disparadores', () => {
    it('dos envios simultaneos → un solo envio', async () => {
      await preparar();
      await recorrido();
      const a = sinc.sincronizar('apertura');
      const b = sinc.sincronizar('primer_plano');
      const c = sinc.enviarAhora();
      expect(b).toBe(a);
      expect(c).toBe(a);
      await Promise.all([a, b, c]);
      expect(servidor.llamadasA('sesiones')).toHaveLength(1);
      expect(servidor.llamadasA('eventos')).toHaveLength(1);
    });

    it('evento nuevo: refresca contadores y envia ~2 s despues (debounce), fuera de la transaccion', async () => {
      await preparar();
      let visibleAlAvisar: Promise<{ n: number } | null> | null = null;
      deps.alRegistrarEvento = () => {
        // Si se llamara dentro de la transaccion, esta consulta quedaria esperando la cola.
        visibleAlAvisar = db.primero<{ n: number }>('SELECT COUNT(*) AS n FROM visita_estacion');
        sinc.avisarEventoNuevo();
      };
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps); // ya visitada: sin aviso
      await registrarVisita(db, { entrada: '2', metodo: 'qr' }, deps);
      expect(await visibleAlAvisar).toEqual({ n: 2 });
      expect(reloj.pendientes(2_000)).toHaveLength(1); // dos avisos, un solo envio programado
      expect(servidor.llamadas).toHaveLength(0);
      await sinc.refrescar();
      expect(sinc.obtenerEstado()).toMatchObject({ estado: 'enviando', pendientes: 2 });

      reloj.ejecutar(2_000);
      await sinc.sincronizar();
      expect(await porEstado()).toEqual({ pendiente: 0, confirmado: 2, rechazado: 0 });
    });

    it('un aviso que falla no afecta la accion guardada', async () => {
      await preparar();
      deps.alRegistrarEvento = () => {
        throw new Error('oyente roto');
      };
      await expect(
        registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps),
      ).resolves.toMatchObject({ estado: 'registrada' });
      await expect(cerrarSesion(db, sesion.uuid_sesion, deps)).resolves.toBe(true);
    });
  });

  describe('token (decision C6)', () => {
    it('43 caracteres base64url, uno por sesion, reutilizado y nunca en SQLite', async () => {
      await preparar();
      await recorrido();
      await sinc.sincronizar();
      const token = await almacen.leer(claveToken(sesion.uuid_sesion));
      expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(esTokenValido(token)).toBe(true);

      // Segunda sesion: token distinto; la primera reutiliza el suyo.
      const segunda = (await iniciarSesion(db, deps)).sesion;
      await guardarConsentimiento(db, segunda.uuid_sesion, 'aceptado');
      await registrarVisita(db, { entrada: '5', metodo: 'manual' }, deps);
      await db.ejecutar("UPDATE evento SET estado = 'pendiente' WHERE uuid_sesion = ?", [
        sesion.uuid_sesion,
      ]);
      await sinc.sincronizar();
      const tokenSegunda = await almacen.leer(claveToken(segunda.uuid_sesion));
      expect(esTokenValido(tokenSegunda)).toBe(true);
      expect(tokenSegunda).not.toBe(token);
      expect(await almacen.leer(claveToken(sesion.uuid_sesion))).toBe(token);
      expect(almacen.claves().sort()).toEqual(
        [claveToken(sesion.uuid_sesion), claveToken(segunda.uuid_sesion)].sort(),
      );
      expect(servidor.sesiones.get(sesion.uuid_sesion)).toBe(token);
      expect(servidor.sesiones.get(segunda.uuid_sesion)).toBe(tokenSegunda);
      expect(await porEstado(segunda.uuid_sesion)).toMatchObject({ pendiente: 0 });

      // La columna sesion.token queda en desuso: siempre NULL.
      expect(await db.consultar('SELECT token FROM sesion')).toEqual([
        { token: null },
        { token: null },
      ]);
    });

    it('el token no aparece en ningun log, error, estado ni tabla', async () => {
      const espias = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
        jest.spyOn(console, m).mockImplementation(() => undefined),
      );
      try {
        await preparar();
        await recorrido();
        // Registro OK, luego red caida (el error de red describe la cabecera), luego un 401
        // cuyo detalle repite el token (servidor malicioso), y 409 en otra sesion.
        servidor.forzar({ estadoHttp: 201 }, 'red');
        await sinc.sincronizar();
        const token = (await almacen.leer(claveToken(sesion.uuid_sesion))) as string;
        expect(esTokenValido(token)).toBe(true);
        servidor.forzar({ estadoHttp: 401, cuerpo: { detalle: `Token ${token} invalido` } });
        reloj.ejecutar(5_000);
        await sinc.sincronizar();
        // «Enviar ahora» vuelve a registrar y la peticion queda colgada hasta vencer el plazo.
        servidor.forzar('colgar');
        const envio = sinc.enviarAhora();
        await vencerPlazo();
        await envio;

        const textos: string[] = [
          ...espias.flatMap((e) => e.mock.calls.flat().map((x) => String(x))),
          ...registrar.mock.calls.flat().map(String),
          JSON.stringify(estados),
          JSON.stringify(sinc.obtenerEstado()),
        ];
        for (const tabla of ['sesion', 'evento', 'ajuste', 'visita_estacion']) {
          textos.push(JSON.stringify(await db.consultar(`SELECT * FROM ${tabla}`)));
        }
        expect(registrar).toHaveBeenCalled();
        for (const texto of textos) {
          expect(texto).not.toContain(token);
        }
      } finally {
        espias.forEach((e) => e.mockRestore());
      }
    });

    it('cliente: un error de red con la cabecera en el mensaje nunca se propaga', async () => {
      await preparar();
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      servidor.forzar({ estadoHttp: 201 }, 'red');
      await expect(sinc.sincronizar()).resolves.toBeUndefined();
      await expect(sinc.enviarAhora()).resolves.toBeUndefined();
    });
  });

  describe('RN01: sesiones de distintas versiones', () => {
    it('cada sesion se registra con el numero de SU version', async () => {
      await preparar();
      await registrarVisita(db, { entrada: '1', metodo: 'qr' }, deps);
      await cerrarSesion(db, sesion.uuid_sesion, deps);
      const v4 = leerContenidoPrueba() as { version: { numero: number } };
      v4.version.numero = 4;
      await cargarContenido(db, v4, deps);
      const nueva = (await iniciarSesion(db, deps)).sesion;
      await guardarConsentimiento(db, nueva.uuid_sesion, 'aceptado');
      await registrarVisita(db, { entrada: '2', metodo: 'qr' }, deps);
      await sinc.sincronizar();
      expect(
        servidor.llamadasA('sesiones').map((l) => [l.cuerpo.uuid_sesion, l.cuerpo.numero_version]),
      ).toEqual([
        [sesion.uuid_sesion, 3],
        [nueva.uuid_sesion, 4],
      ]);
      // Cada lote lleva solo eventos de su sesion, con su token.
      for (const lote of servidor.llamadasA('eventos')) {
        const sesiones = new Set(lote.cuerpo.eventos.map((e: any) => e.uuid_sesion));
        expect(sesiones.size).toBe(1);
        const [uuid] = [...sesiones] as string[];
        expect(lote.cabeceras.Authorization).toBe(`Bearer ${servidor.sesiones.get(uuid)}`);
      }
      // Estado de la sesion actual (la nueva).
      expect(sinc.obtenerEstado()).toMatchObject({ estado: 'al_dia', enviados: 1 });
    });
  });
});
