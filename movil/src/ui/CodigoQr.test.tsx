import { render, screen } from '@testing-library/react-native';
import { CodigoQr, rutaQr } from './CodigoQr';

describe('CodigoQr', () => {
  it('codifica el texto con margen de 4 módulos y se anuncia como imagen', async () => {
    const { ruta, modulos } = rutaQr('ABCD-EFGH-JKMN-PQRS');
    // Versión 1 o 2 del QR (21 o 25 módulos) más 4 de margen por lado.
    expect([29, 33]).toContain(modulos);
    expect(ruta.startsWith('M4 4h1v1h-1z')).toBe(true); // esquina del patrón de posición
    await render(
      <CodigoQr valor="ABCD-EFGH-JKMN-PQRS" tamano={200} accessibilityLabel="Código QR" />,
    );
    expect(screen.getByRole('image', { name: 'Código QR' })).toBeTruthy();
  });

  it('dos códigos distintos dan dibujos distintos', () => {
    expect(rutaQr('AAAA-AAAA-AAAA-AAAA').ruta).not.toBe(rutaQr('ZZZZ-ZZZZ-ZZZZ-ZZZZ').ruta);
  });
});
