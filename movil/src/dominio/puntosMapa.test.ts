import {
  ALTO_PLANO,
  ANCHO_PLANO,
  FESTIVIDADES_MAPA,
  PUNTOS_MAPA,
  SERVICIOS_MAPA,
  fichaDePunto,
  fichaDeServicio,
  puntosDeComuna,
} from './puntosMapa';

// Listas impresas en el plano oficial (docs/fuentes/mapa/plano-angostura-original.png).
const SANTA_BARBARA = [
  'Santuario Santa Bárbara',
  'Plaza de Armas Isabel Riquelme',
  'Parque Apícola',
  'Laguna Danubio Azul',
  'Costanera Mirador Biobío',
  'Centro Histórico Cultural',
  'Cerro El Calvario de Los Notros',
  'Mirador Parque Angostura',
  'Playa Pública Santa Bárbara',
  'Cordillera Siete Picos, Trikauco',
  'Santuario Santa Teresa Aguas Blancas',
  'Cordillera Pepa',
];
const QUILACO = [
  'La Higuera',
  'Balneario Los Llanos',
  'Parque Recreativo',
  'Centro de Visitantes',
  'Playa Pública Quilaco',
  'Reserva Pemehue',
  'Balsadero Callaqui',
  'Oficina de Turismo',
  'Arboretum',
  'Mirador Quilaco',
  'Mirador Presa',
  'Puente Quilaco',
];

describe('puntos del plano oficial', () => {
  it('son los 12 atractivos de cada comuna, numerados y con los nombres del plano', () => {
    expect(puntosDeComuna('Santa Bárbara').map((p) => p.nombre)).toEqual(SANTA_BARBARA);
    expect(puntosDeComuna('Quilaco').map((p) => p.nombre)).toEqual(QUILACO);
    for (const comuna of ['Santa Bárbara', 'Quilaco'] as const) {
      expect(puntosDeComuna(comuna).map((p) => p.numero)).toEqual([
        1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
      ]);
    }
    expect(new Set(PUNTOS_MAPA.map((p) => p.id)).size).toBe(24);
  });

  it('cada punto cae dentro de la imagen y no se encima con otro', () => {
    for (const p of PUNTOS_MAPA) {
      expect(p.x).toBeGreaterThan(10);
      expect(p.x).toBeLessThan(ANCHO_PLANO - 10);
      expect(p.y).toBeGreaterThan(10);
      expect(p.y).toBeLessThan(ALTO_PLANO - 10);
    }
    for (const a of PUNTOS_MAPA) {
      for (const b of PUNTOS_MAPA) {
        if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(25);
      }
    }
  });

  it('todo punto tiene descripción, datos y fuente; los que el sitio oficial no describe lo dicen', () => {
    const sinFicha = PUNTOS_MAPA.filter((p) => p.fuente.startsWith('Plano oficial'));
    expect(sinFicha.map((p) => p.nombre)).toEqual([
      'Cerro El Calvario de Los Notros',
      'Balneario Los Llanos',
      'Parque Recreativo',
      'Oficina de Turismo',
      'Mirador Quilaco',
      'Mirador Presa',
    ]);
    for (const p of PUNTOS_MAPA) {
      expect(p.descripcion.trim()).not.toBe('');
      expect(p.datos.length).toBeGreaterThan(0);
      expect(p.fuente.trim()).not.toBe('');
      if (!sinFicha.includes(p)) expect(p.fuente).toContain('angosturadelbiobio.cl');
    }
  });

  it('las fichas llevan etiqueta con comuna y número (atractivos) o «Servicio»', () => {
    const punto = PUNTOS_MAPA[3]!;
    expect(fichaDePunto(punto).etiqueta).toBe('Santa Bárbara · Atractivo 4');
    expect(fichaDeServicio(SERVICIOS_MAPA[0]!).etiqueta).toBe('Servicio');
  });
});

describe('servicios y festividades del plano', () => {
  it('son los siete servicios de la leyenda, cada uno con descripción y datos', () => {
    expect(SERVICIOS_MAPA).toHaveLength(7);
    for (const s of SERVICIOS_MAPA) {
      expect(s.descripcion.trim()).not.toBe('');
      expect(s.datos.length).toBeGreaterThan(0);
    }
  });

  it('son las diez principales festividades, cinco por comuna', () => {
    expect(FESTIVIDADES_MAPA).toHaveLength(10);
    expect(FESTIVIDADES_MAPA.filter((f) => f.comuna === 'Santa Bárbara')).toHaveLength(5);
    expect(FESTIVIDADES_MAPA.filter((f) => f.comuna === 'Quilaco')).toHaveLength(5);
  });
});

describe('textos visibles', () => {
  it('ninguno usa la palabra «prueba» (decisión del 17/12/2026)', () => {
    const textos = [
      ...PUNTOS_MAPA.flatMap((p) => [p.nombre, p.descripcion, p.fuente, ...p.datos]),
      ...SERVICIOS_MAPA.flatMap((s) => [s.nombre, s.descripcion, ...s.datos]),
      ...FESTIVIDADES_MAPA.flatMap((f) => [f.nombre, f.mes]),
    ];
    for (const t of textos) expect(t).not.toMatch(/prueba/i);
  });
});
