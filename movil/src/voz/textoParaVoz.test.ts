import { textoParaVoz } from './textoParaVoz';
test('conserva el texto legible y retira direcciones, formato y símbolos', () => {
  expect(
    textoParaVoz('## **Río**\n- [Más](https://sitio.cl) | www.sitio.cl\n1. _Aquí_ \u2605.'),
  ).toBe('Río Más Aquí.');
  expect(textoParaVoz('¿A las 12:30? https://sitio.cl/a')).toBe('¿A las 12:30?');
});
