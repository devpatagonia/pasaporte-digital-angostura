// CP-09 / RNF01: tras un cierre forzado se recupera el 100 % del avance.
// Se usa un archivo temporal real (no memoria) y se reabre con una conexion nueva.
import type { BaseDatos } from './baseDatos';
import { cargarContenido } from './cargaContenido';
import { avanceSesion, estadoEstaciones, visitasDeSesion } from './consultas';
import { eventosDeSesion } from './eventos';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  superarRonda,
} from './pruebas/utilidades';
import { responderDesafio } from './repoDesafios';
import { rondasDeSesion } from './repoRondas';
import { iniciarSesion, sesionActiva } from './repoSesion';
import { registrarVisita } from './repoVisitas';

async function fotografia(db: BaseDatos) {
  const sesion = await sesionActiva(db);
  if (sesion === null) throw new Error('sin sesion activa');
  return {
    sesion,
    visitas: await visitasDeSesion(db, sesion.uuid_sesion),
    estados: await estadoEstaciones(db, sesion),
    avance: await avanceSesion(db, sesion),
    eventos: await eventosDeSesion(db, sesion.uuid_sesion),
    respuestas: await db.consultar('SELECT * FROM respuesta_desafio ORDER BY uuid_evento'),
    rondas: await rondasDeSesion(db, sesion.uuid_sesion),
  };
}

describe('CP-09: avance en cuatro estaciones -> cierre forzado -> 100 % recuperado', () => {
  it('reabrir la base deja el avance identico', async () => {
    const base = await crearBaseDePrueba();
    try {
      const deps = dependenciasDePrueba();
      await cargarContenido(base.db, leerContenidoPrueba(), deps);
      await iniciarSesion(base.db, deps);
      await registrarVisita(
        base.db,
        { entrada: 'https://pasaporte.ejemplo.cl/e/EST-01', metodo: 'qr' },
        deps,
      );
      await registrarVisita(base.db, { entrada: 'EST-02', metodo: 'manual' }, deps);
      await registrarVisita(base.db, { entrada: '3', metodo: 'manual' }, deps);
      await registrarVisita(
        base.db,
        { entrada: 'https://pasaporte.ejemplo.cl/e/EST-04', metodo: 'qr' },
        deps,
      );
      const desafio = await base.db.primero<{ id_desafio: number; id_opcion: number }>(
        `SELECT o.id_desafio, o.id_opcion FROM opcion o JOIN desafio d ON d.id_desafio = o.id_desafio
           JOIN estacion e ON e.id_estacion = d.id_estacion WHERE e.codigo = 'EST-01' LIMIT 1`,
      );
      await responderDesafio(base.db, desafio!, deps);
      // EST-01: una ronda perdida y luego una superada (la completa, 3 plumas); EST-02: solo perdida.
      await superarRonda(base.db, 'EST-01', deps, {
        superada: false,
        plumas: 0,
        gotas_restantes: 0,
      });
      await superarRonda(base.db, 'EST-01', deps, { plumas: 3, aciertos: 5, errores: 0 });
      await superarRonda(base.db, 'EST-02', deps, {
        modo: 'experto',
        cantidad: 10,
        aciertos: 2,
        errores: 3,
        superada: false,
        plumas: 0,
        gotas_restantes: 0,
      });

      const antes = await fotografia(base.db);
      expect(antes.avance).toMatchObject({
        visitadas: 4,
        porcentaje: 50,
        completadas: 1,
        especiesDescubiertas: 8,
        desafiosRespondidos: 1,
      });
      expect(antes.rondas).toHaveLength(3);
      expect(antes.estados.map((e) => [e.codigo, e.estado, e.plumas]).slice(0, 4)).toEqual([
        ['EST-01', 'completada', 3],
        ['EST-02', 'visitada', 0],
        ['EST-03', 'visitada', 0],
        ['EST-04', 'visitada', 0],
      ]);
      expect(antes.avance.insignias.map((i) => i.nombre)).toEqual([
        'Primeros pasos',
        'Naturalista',
      ]);

      // Cierre forzado: se abre otra conexion SIN cerrar la primera (la app murio sin cerrar).
      const trasCierreForzado = await base.reabrir();
      expect(await fotografia(trasCierreForzado)).toEqual(antes);

      // Cierre normal y reapertura limpia.
      await base.db.cerrar();
      await trasCierreForzado.cerrar();
      const reabierta = await base.reabrir();
      expect(await fotografia(reabierta)).toEqual(antes);

      // La carga de contenido al reiniciar no toca nada (ya instalada).
      expect((await cargarContenido(reabierta, leerContenidoPrueba(), deps)).estado).toBe(
        'ya_instalada',
      );
      // Y la sesion activa sigue siendo la misma: no se crea otra al «comenzar» de nuevo.
      const inicio = await iniciarSesion(reabierta, deps);
      expect(inicio).toEqual({ sesion: antes.sesion, nueva: false });
      expect(await fotografia(reabierta)).toEqual(antes);
    } finally {
      await base.limpiar();
    }
  });
});
