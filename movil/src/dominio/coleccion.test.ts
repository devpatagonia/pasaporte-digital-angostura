import { conteosColeccion } from './coleccion';

describe('conteosColeccion (HU06, RN06)', () => {
  it('sin especies: todo en cero', () => {
    expect(conteosColeccion([])).toEqual({
      conteo: { descubiertas: 0, total: 0 },
      porGrupo: { flora: { descubiertas: 0, total: 0 }, fauna: { descubiertas: 0, total: 0 } },
    });
  });

  it('cuenta descubiertas y total, en general y por grupo', () => {
    expect(
      conteosColeccion([
        { grupo: 'flora', descubierta: true },
        { grupo: 'flora', descubierta: false },
        { grupo: 'fauna', descubierta: true },
        { grupo: 'fauna', descubierta: true },
        { grupo: 'fauna', descubierta: false },
      ]),
    ).toEqual({
      conteo: { descubiertas: 3, total: 5 },
      porGrupo: { flora: { descubiertas: 1, total: 2 }, fauna: { descubiertas: 2, total: 3 } },
    });
  });

  it('una especie sin grupo (contenido anterior a la migracion 002) cuenta solo en el total', () => {
    expect(conteosColeccion([{ grupo: null, descubierta: true }])).toEqual({
      conteo: { descubiertas: 1, total: 1 },
      porGrupo: { flora: { descubiertas: 0, total: 0 }, fauna: { descubiertas: 0, total: 0 } },
    });
  });
});
