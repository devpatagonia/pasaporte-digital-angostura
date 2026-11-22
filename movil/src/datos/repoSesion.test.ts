import { CLAVES_CARGA, type TipoEvento } from '@/dominio/eventos';
import { esUuidV4 } from '@/dominio/uuid';

import { cargarContenido } from './cargaContenido';
import { estadoEstaciones } from './consultas';
import { eventosDeSesion } from './eventos';
import { crearBaseDePrueba, dependenciasDePrueba, leerContenidoPrueba } from './pruebas/utilidades';
import {
  cerrarSesion,
  guardarConsentimiento,
  iniciarSesion,
  sesionActiva,
  VERSION_AVISO,
} from './repoSesion';
import { registrarVisita } from './repoVisitas';

async function preparar() {
  const base = await crearBaseDePrueba();
  const deps = dependenciasDePrueba();
  await cargarContenido(base.db, leerContenidoPrueba(), deps);
  return { base, deps };
}

describe('CP-01 (datos): sesion anonima sin datos personales', () => {
  it('crea una sesion UUID v4 asociada a la version, sin datos personales y con 8 estaciones', async () => {
    const { base, deps } = await preparar();
    try {
      const { sesion, nueva } = await iniciarSesion(base.db, deps);
      expect(nueva).toBe(true);
      expect(esUuidV4(sesion.uuid_sesion)).toBe(true);
      expect(sesion).toMatchObject({ id_version: 1, consentimiento: null, cerrada_en: null });

      // La tabla sesion solo tiene columnas tecnicas (RNF09): ningun campo personal.
      const columnas = await base.db.consultar<{ name: string }>('PRAGMA table_info(sesion)');
      expect(columnas.map((c) => c.name).sort()).toEqual(
        [
          'cerrada_en',
          'consentimiento',
          'creada_en',
          'id_version',
          'registrada_en', // migracion 005: hora del registro en el servidor (HU13)
          'token', // en desuso desde la 5b: siempre NULL (el token vive en SecureStore)
          'uuid_sesion',
          'version_aviso',
        ].sort(),
      );
      const fila = await base.db.primero<Record<string, unknown>>('SELECT * FROM sesion');
      expect(fila).toEqual({
        uuid_sesion: sesion.uuid_sesion,
        id_version: 1,
        creada_en: sesion.creada_en,
        consentimiento: null,
        version_aviso: null,
        token: null,
        cerrada_en: null,
        registrada_en: null,
      });

      const estaciones = await estadoEstaciones(base.db, sesion);
      expect(estaciones).toHaveLength(8);
      expect(estaciones.every((e) => !e.visitada)).toBe(true);
    } finally {
      await base.limpiar();
    }
  });

  it('las cargas de todos los eventos solo tienen las claves especificadas', async () => {
    const { base, deps } = await preparar();
    try {
      const { sesion } = await iniciarSesion(base.db, deps);
      for (const codigo of ['1', '2', '3']) {
        await registrarVisita(base.db, { entrada: codigo, metodo: 'manual' }, deps);
      }
      await cerrarSesion(base.db, sesion.uuid_sesion, deps);
      const eventos = await eventosDeSesion(base.db, sesion.uuid_sesion);
      expect(new Set(eventos.map((e) => e.tipo))).toEqual(
        new Set(['visita_estacion', 'insignia_obtenida', 'cierre_sesion']),
      );
      for (const evento of eventos) {
        const carga = JSON.parse(evento.carga) as Record<string, unknown>;
        expect(Object.keys(carga).sort()).toEqual(
          [...CLAVES_CARGA[evento.tipo as TipoEvento]].sort(),
        );
        expect(carga.tipo).toBe(evento.tipo);
        expect(esUuidV4(evento.uuid_evento)).toBe(true);
        expect(evento.estado).toBe('pendiente');
      }
    } finally {
      await base.limpiar();
    }
  });
});

describe('repoSesion', () => {
  it('sin contenido instalado no se puede iniciar sesion', async () => {
    const base = await crearBaseDePrueba();
    try {
      await expect(iniciarSesion(base.db, dependenciasDePrueba())).rejects.toMatchObject({
        codigo: 'sin_contenido',
      });
    } finally {
      await base.limpiar();
    }
  });

  it('solo una sesion activa: un segundo inicio devuelve la misma', async () => {
    const { base, deps } = await preparar();
    try {
      const primera = await iniciarSesion(base.db, deps);
      const segunda = await iniciarSesion(base.db, deps);
      expect(segunda).toEqual({ sesion: primera.sesion, nueva: false });
      expect(await base.db.primero('SELECT COUNT(*) AS n FROM sesion')).toEqual({ n: 1 });
    } finally {
      await base.limpiar();
    }
  });

  it('la base impide dos sesiones activas aunque se salte el repositorio', async () => {
    const { base, deps } = await preparar();
    try {
      await iniciarSesion(base.db, deps);
      await expect(
        base.db.ejecutar(
          `INSERT INTO sesion (uuid_sesion, id_version, creada_en)
           VALUES ('3b241101-e2bb-4255-8caf-4136c566a962', 1, '2026-11-02T10:00:00.000Z')`,
        ),
      ).rejects.toThrow(/UNIQUE/);
    } finally {
      await base.limpiar();
    }
  });

  it('rechaza un UUID que no es v4', async () => {
    const { base } = await preparar();
    try {
      const deps = { ...dependenciasDePrueba(), generarUuid: () => 'no-es-uuid' };
      await expect(iniciarSesion(base.db, deps)).rejects.toMatchObject({ codigo: 'uuid_invalido' });
      expect(await sesionActiva(base.db)).toBeNull();
    } finally {
      await base.limpiar();
    }
  });

  it('guardarConsentimiento registra la decision con version_aviso v1 y admite revocacion', async () => {
    const { base, deps } = await preparar();
    try {
      const { sesion } = await iniciarSesion(base.db, deps);
      await guardarConsentimiento(base.db, sesion.uuid_sesion, 'aceptado');
      expect(await sesionActiva(base.db)).toMatchObject({
        consentimiento: 'aceptado',
        version_aviso: VERSION_AVISO,
      });
      await guardarConsentimiento(base.db, sesion.uuid_sesion, 'rechazado');
      expect(await sesionActiva(base.db)).toMatchObject({
        consentimiento: 'rechazado',
        version_aviso: VERSION_AVISO,
      });
      await expect(
        guardarConsentimiento(base.db, sesion.uuid_sesion, 'quizas' as 'aceptado'),
      ).rejects.toMatchObject({ codigo: 'dato_invalido' });
      await expect(guardarConsentimiento(base.db, 'inexistente', 'aceptado')).rejects.toMatchObject(
        { codigo: 'sin_sesion_activa' },
      );
    } finally {
      await base.limpiar();
    }
  });

  it.each(['aceptado', 'rechazado'] as const)(
    'guardarConsentimiento(%s) deja version_aviso = v1 en la tabla sesion',
    async (decision) => {
      const { base, deps } = await preparar();
      try {
        const { sesion } = await iniciarSesion(base.db, deps);
        await guardarConsentimiento(base.db, sesion.uuid_sesion, decision);
        expect(
          await base.db.primero(
            'SELECT consentimiento, version_aviso FROM sesion WHERE uuid_sesion = ?',
            [sesion.uuid_sesion],
          ),
        ).toEqual({ consentimiento: decision, version_aviso: 'v1' });
      } finally {
        await base.limpiar();
      }
    },
  );

  it('cerrarSesion guarda evento cierre_sesion y cerrada_en en la misma transaccion', async () => {
    const { base, deps } = await preparar();
    try {
      const { sesion } = await iniciarSesion(base.db, deps);
      expect(await cerrarSesion(base.db, sesion.uuid_sesion, deps)).toBe(true);
      expect(await sesionActiva(base.db)).toBeNull();
      const eventos = await eventosDeSesion(base.db, sesion.uuid_sesion);
      expect(eventos).toHaveLength(1);
      expect(eventos[0]).toMatchObject({
        tipo: 'cierre_sesion',
        carga: '{"tipo":"cierre_sesion"}',
      });
      const fila = await base.db.primero<{ cerrada_en: string }>('SELECT cerrada_en FROM sesion');
      expect(fila?.cerrada_en).toBe(eventos[0].ocurrido_en);

      // Cerrar de nuevo no crea otro evento.
      expect(await cerrarSesion(base.db, sesion.uuid_sesion, deps)).toBe(false);
      expect(await eventosDeSesion(base.db, sesion.uuid_sesion)).toHaveLength(1);

      // Tras cerrar se puede iniciar una sesion nueva (RN11: dispositivo compartido).
      const otra = await iniciarSesion(base.db, deps);
      expect(otra.nueva).toBe(true);
      expect(otra.sesion.uuid_sesion).not.toBe(sesion.uuid_sesion);
    } finally {
      await base.limpiar();
    }
  });

  it('si falla el UPDATE del cierre, no queda el evento cierre_sesion', async () => {
    const { base, deps } = await preparar();
    try {
      const { sesion } = await iniciarSesion(base.db, deps);
      base.fallo.patron = /UPDATE sesion SET cerrada_en/;
      await expect(cerrarSesion(base.db, sesion.uuid_sesion, deps)).rejects.toThrow(
        /Fallo simulado/,
      );
      expect(await eventosDeSesion(base.db, sesion.uuid_sesion)).toHaveLength(0);
      expect(await sesionActiva(base.db)).not.toBeNull();
    } finally {
      await base.limpiar();
    }
  });
});
