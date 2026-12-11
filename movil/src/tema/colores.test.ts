import { colores } from './colores';

function luminancia(hex: string): number {
  const canales = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * canales[0] + 0.7152 * canales[1] + 0.0722 * canales[2];
}

function contraste(a: string, b: string): number {
  const [claro, oscuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (oscuro + 0.05);
}

describe('tema: contraste de colores (RNF06)', () => {
  it.each([
    ['primarioTexto sobre primario', colores.primarioTexto, colores.primario],
    ['texto sobre fondo', colores.texto, colores.fondo],
    ['textoSuave sobre fondo', colores.textoSuave, colores.fondo],
    ['texto sobre superficie', colores.texto, colores.superficie],
    ['texto sobre acento', colores.texto, colores.acento],
    ['texto sobre agua', colores.texto, colores.agua],
    ['error sobre fondo', colores.error, colores.fondo],
    ['primario (texto de botón secundario) sobre fondo', colores.primario, colores.fondo],
    ['primario sobre superficie', colores.primario, colores.superficie],
    ['error sobre superficie', colores.error, colores.superficie],
    // Versión 2
    ['texto sobre cielo', colores.texto, colores.cielo],
    ['texto sobre cieloClaro', colores.texto, colores.cieloClaro],
    ['textoSuave sobre cielo', colores.textoSuave, colores.cielo],
    ['textoSuave sobre cieloClaro', colores.textoSuave, colores.cieloClaro],
    ['texto sobre verde (sello verde)', colores.texto, colores.verde],
    ['texto sobre verdeComp (sello verde comp.)', colores.texto, colores.verdeComp],
    ['texto sobre celeste (sello celeste)', colores.texto, colores.celeste],
    ['texto sobre naranja (sello naranja)', colores.texto, colores.naranja],
    ['primarioTexto sobre azul (sello azul)', colores.primarioTexto, colores.azul],
    ['primarioTexto sobre gris (sello gris)', colores.primarioTexto, colores.gris],
    ['blanco sobre oscuroEscaner', colores.primarioTexto, colores.oscuroEscaner],
    ['cieloClaro sobre oscuroEscaner', colores.cieloClaro, colores.oscuroEscaner],
    // Etapa 4: letra blanca de la opción incorrecta del desafío (hexágono rojo de error).
    ['primarioTexto sobre error (opción incorrecta)', colores.primarioTexto, colores.error],
    // Etapa 4: Colección (ícono del hexágono de flora/fauna, chip de filtro seleccionado, «?»).
    ['texto sobre flora (ícono de flora)', colores.texto, colores.flora],
    ['primarioTexto sobre fauna (ícono de fauna)', colores.primarioTexto, colores.fauna],
    ['textoSuave sobre superficie («?» por descubrir)', colores.textoSuave, colores.superficie],
  ])('%s cumple 4,5:1', (_nombre, primero, segundo) => {
    expect(contraste(primero, segundo)).toBeGreaterThanOrEqual(4.5);
  });

  it('el ícono de estación completada cumple 3:1 sobre el fondo', () => {
    expect(contraste(colores.completada, colores.fondo)).toBeGreaterThanOrEqual(3);
  });

  it('oscuroEscaner es igual a texto', () => {
    expect(colores.oscuroEscaner).toBe(colores.texto);
  });

  it('barra segmentada (WCAG 1.4.11): el borde de los segmentos cumple 3:1 contra el fondo', () => {
    // El naranja relleno solo da ~2,36:1 contra blanco: lo que delimita el segmento lleno es su borde oscuro.
    expect(contraste(colores.acento, colores.fondo)).toBeLessThan(3);
    expect(contraste(colores.texto, colores.fondo)).toBeGreaterThanOrEqual(3);
    // Segmento vacío: `pendiente` cumple; el token `borde` (gris claro) no llega y no debe usarse aquí.
    expect(contraste(colores.pendiente, colores.fondo)).toBeGreaterThanOrEqual(3);
    expect(contraste(colores.borde, colores.fondo)).toBeLessThan(3);
  });
  it('los íconos de estado cumplen 3:1 sobre el fondo', () => {
    for (const color of [
      colores.primario,
      colores.pendiente,
      colores.completada,
      colores.visitada,
    ]) {
      expect(contraste(color, colores.fondo)).toBeGreaterThanOrEqual(3);
    }
  });

  it('el texto blanco sobre cielo y cieloClaro NO cumple (solo texto oscuro)', () => {
    for (const color of [colores.cielo, colores.cieloClaro]) {
      expect(contraste('#FFFFFF', color)).toBeLessThan(4.5);
    }
  });

  it('flora y fauna son colores de la paleta de Colbún (alias, no colores nuevos)', () => {
    expect(colores.flora).toBe(colores.verdeComp);
    expect(colores.fauna).toBe(colores.azul);
  });

  it('el texto blanco sobre verde, naranja y celeste NO cumple (regla de la marca)', () => {
    for (const color of [colores.verde, colores.naranja, colores.celeste]) {
      expect(contraste('#FFFFFF', color)).toBeLessThan(4.5);
    }
  });
});
