import {
  ICONOS_AVATAR,
  bytesUtf8,
  describirRespaldo,
  esApodoValido,
  esCodigoRecuperacion,
  esIconoAvatar,
  generarApodo,
  normalizarCodigoRecuperacion,
  type RespaldoAvance,
} from './avatar';

describe('apodo generado (sin texto libre, RNF09)', () => {
  it('arma «<Nombre> del Biobío NNNN» con el aleatorio inyectado (1000 a 9999)', () => {
    expect(generarApodo('huala', () => 0)).toBe('Huala del Biobío 1000');
    expect(generarApodo('martin_pescador', () => 0.5)).toBe('Martín pescador del Biobío 5500');
    expect(generarApodo('yeco', () => 0.99999999)).toBe('Yeco del Biobío 9999');
    // Valores fuera de rango no rompen el formato.
    expect(generarApodo('garza', () => 1)).toBe('Garza del Biobío 9999');
    expect(generarApodo('perdiz', () => Number.NaN)).toBe('Perdiz del Biobío 1000');
    expect(generarApodo('turca', () => -3)).toBe('Turca del Biobío 1000');
  });

  it('todos los iconos del contrato tienen nombre y su apodo es valido', () => {
    expect(ICONOS_AVATAR).toEqual(['huala', 'garza', 'martin_pescador', 'perdiz', 'turca', 'yeco']);
    for (const icono of ICONOS_AVATAR) {
      expect(esIconoAvatar(icono)).toBe(true);
      expect(esApodoValido(generarApodo(icono), icono)).toBe(true);
    }
    expect(esIconoAvatar('pudu')).toBe(false);
    expect(esApodoValido('Juan Pérez', 'huala')).toBe(false);
    expect(esApodoValido('Huala del Biobío 0999', 'huala')).toBe(false);
    expect(esApodoValido('Garza del Biobío 1234', 'huala')).toBe(false);
  });
});

describe('codigo de recuperacion', () => {
  it('normaliza mayusculas, espacios y guiones a XXXX-XXXX-XXXX-XXXX', () => {
    expect(normalizarCodigoRecuperacion('abcd efgh jkmn pqrs')).toBe('ABCD-EFGH-JKMN-PQRS');
    expect(normalizarCodigoRecuperacion(' ABCD-EFGH-2345-6789 ')).toBe('ABCD-EFGH-2345-6789');
    expect(normalizarCodigoRecuperacion('abcdefgh23456789')).toBe('ABCD-EFGH-2345-6789');
  });

  it('rechaza largo distinto y caracteres confundibles (0, O, 1, I, L)', () => {
    for (const malo of [
      'ABCD-EFGH-JKMN',
      'ABCD-EFGH-JKMN-PQRS-T',
      'ABCD-EFGH-JKMN-PQR0',
      'OBCD-EFGH-JKMN-PQRS',
      'ABCD-EFGH-JKMN-PQRI',
      'LBCD-EFGH-JKMN-PQRS',
      'ABCD-EFGH-JKMN-PQR1',
      '',
      42,
      null,
    ]) {
      expect(normalizarCodigoRecuperacion(malo)).toBeNull();
    }
  });

  it('esCodigoRecuperacion solo acepta la forma canonica', () => {
    expect(esCodigoRecuperacion('ABCD-EFGH-2345-6789')).toBe(true);
    expect(esCodigoRecuperacion('abcd-efgh-2345-6789')).toBe(false);
    expect(esCodigoRecuperacion('ABCDEFGH23456789')).toBe(false);
  });
});

describe('describirRespaldo', () => {
  const ronda = (codigo: string, plumas: 0 | 1 | 2 | 3, superada: boolean) => ({
    codigo_estacion: codigo,
    modo: 'explorador' as const,
    cantidad: 5,
    aciertos: 4,
    errores: 1,
    gotas_restantes: 1,
    plumas,
    superada,
    mejor_racha: 2,
    fecha: '2026-12-20T10:00:00.000Z',
  });

  it('cuenta estaciones, superadas, insignias, mejores plumas y travesia', () => {
    const respaldo: RespaldoAvance = {
      formato: 1,
      version_contenido: 105,
      exportado_en: '2026-12-20T12:00:00.000Z',
      visitas: [
        { codigo_estacion: 'EST-01', metodo: 'qr', fecha: 'x' },
        { codigo_estacion: 'EST-02', metodo: 'manual', fecha: 'x' },
      ],
      respuestas: [],
      insignias: [{ codigo: 'INS-01', fecha: 'x' }],
      rondas: [ronda('EST-01', 1, true), ronda('EST-01', 3, true), ronda('EST-02', 0, false)],
      gran_travesia: [],
      preguntas_falladas: [],
    };
    expect(describirRespaldo(respaldo)).toEqual({
      estacionesVisitadas: 2,
      estacionesSuperadas: 1,
      insignias: 1,
      plumas: 3,
      granTravesiaSuperada: false,
      exportadoEn: '2026-12-20T12:00:00.000Z',
    });
    expect(describirRespaldo(null).estacionesVisitadas).toBe(0);
  });
});

it('bytesUtf8 cuenta como UTF-8 (acentos y emoji)', () => {
  expect(bytesUtf8('abc')).toBe(3);
  expect(bytesUtf8('Biobío')).toBe(7);
  expect(bytesUtf8('🐦')).toBe(4);
  expect(bytesUtf8('€')).toBe(3);
});
