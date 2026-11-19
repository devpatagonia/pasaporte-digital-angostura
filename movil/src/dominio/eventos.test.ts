import { CLAVES_CARGA, serializarCarga, type CargaEvento } from './eventos';
import { esUuidV4 } from './uuid';

describe('serializarCarga (02_datos_locales.md)', () => {
  it('produce exactamente las cargas especificadas', () => {
    expect(
      JSON.parse(
        serializarCarga({ tipo: 'visita_estacion', codigo_estacion: 'EST-03', metodo: 'qr' }),
      ),
    ).toEqual({ tipo: 'visita_estacion', codigo_estacion: 'EST-03', metodo: 'qr' });
    expect(
      JSON.parse(
        serializarCarga({
          tipo: 'respuesta_desafio',
          codigo_estacion: 'EST-03',
          orden_opcion: 2,
          es_primer_intento: true,
        }),
      ),
    ).toEqual({
      tipo: 'respuesta_desafio',
      codigo_estacion: 'EST-03',
      orden_opcion: 2,
      es_primer_intento: true,
    });
    expect(
      JSON.parse(serializarCarga({ tipo: 'insignia_obtenida', codigo_insignia: 'INS-01' })),
    ).toEqual({ tipo: 'insignia_obtenida', codigo_insignia: 'INS-01' });
    expect(JSON.parse(serializarCarga({ tipo: 'cierre_sesion' }))).toEqual({
      tipo: 'cierre_sesion',
    });
  });

  it('descarta campos extra (RNF09) y nunca envia es_correcta', () => {
    const conExtras = {
      tipo: 'respuesta_desafio',
      codigo_estacion: 'EST-01',
      orden_opcion: 2,
      es_primer_intento: false,
      id_desafio: 1,
      id_opcion: 2,
      es_correcta: true,
      nombre: 'Ana',
      correo: 'ana@ejemplo.cl',
    } as unknown as CargaEvento;
    const carga = JSON.parse(serializarCarga(conExtras)) as Record<string, unknown>;
    expect(Object.keys(carga).sort()).toEqual([...CLAVES_CARGA.respuesta_desafio].sort());
  });
});

describe('esUuidV4', () => {
  it('acepta v4 y rechaza otras versiones o textos', () => {
    expect(esUuidV4('3b241101-e2bb-4255-8caf-4136c566a962')).toBe(true);
    expect(esUuidV4('3B241101-E2BB-4255-8CAF-4136C566A962')).toBe(true);
    expect(esUuidV4('3b241101-e2bb-1255-8caf-4136c566a962')).toBe(false); // v1
    expect(esUuidV4('3b241101-e2bb-4255-7caf-4136c566a962')).toBe(false); // variante
    expect(esUuidV4('no-es-uuid')).toBe(false);
    expect(esUuidV4(null)).toBe(false);
  });
});
