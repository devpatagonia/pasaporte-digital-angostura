import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import Estacion from '@/app/estacion/[codigo]';
import GuiaDeEstacion from '@/app/guia-estacion/[id]/index';
import FichaDeGuia from '@/app/guia-estacion/[id]/[codigo]';
import { GUIAS_ESTACION } from '@/dominio/guias/todas';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-image', () => ({ Image: jest.requireActual('react-native').View }));
jest.mock('@/datos/expo/ProveedorDatos', () => {
  const datos = { db: {}, sesion: {} };
  return { useDatos: () => datos };
});
jest.mock('@/datos/consultas', () => ({
  detalleEstacion: async (_db: unknown, _sesion: unknown, codigo: string) => ({
    ...jest
      .requireActual('../../../contenido/contenido_real.json')
      .estaciones.find((e: { codigo: string }) => e.codigo === codigo),
    estado: 'visitada',
    imagen_sha256: null,
    especies: [],
    tiene_desafio: true,
  }),
}));

// Usamos el enrutador real: un «/index» de más se interpreta como el código de una ficha.
const rutas = {
  'estacion/[codigo]': Estacion,
  'guia-estacion/[id]/index': GuiaDeEstacion,
  'guia-estacion/[id]/[codigo]': FichaDeGuia,
};

it.each(GUIAS_ESTACION)(
  'abre la lista de $id desde $estacion y entra a la primera ficha',
  async (guia) => {
    const navegador = await renderRouter(rutas, { initialUrl: `/estacion/${guia.estacion}` });
    await fireEvent.press(await screen.findByTestId(`estacion-guia-${guia.id}`));
    expect(navegador.getPathname()).toBe(`/guia-estacion/${guia.id}`);
    const codigo = guia.entradas[0].codigo;
    await fireEvent.press(screen.getByTestId(`guia-entrada-${codigo}`));
    expect(navegador.getPathname()).toBe(`/guia-estacion/${guia.id}/${codigo}`);
    expect(screen.getByTestId('ficha-chip')).toBeTruthy();
  },
);

it('al abrir una ficha sin historial, Volver lleva a la lista de la guía', async () => {
  const navegador = await renderRouter(rutas, { initialUrl: '/guia-estacion/agua/CICLO-01' });
  await fireEvent.press(screen.getByRole('button', { name: 'Volver' }));
  expect(navegador.getPathname()).toBe('/guia-estacion/agua');
  expect(screen.getByTestId('guia-entrada-CICLO-01')).toBeTruthy();
});
