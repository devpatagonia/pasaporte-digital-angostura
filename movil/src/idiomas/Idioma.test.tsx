import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Almacen from 'expo-secure-store';
import { Boton } from '@/ui/Boton';
import { SelectorIdioma } from '@/ui/SelectorIdioma';
import { Texto } from '@/ui/Texto';
import { Titulo } from '@/ui/Titulo';
import { leerIdioma, ProveedorIdioma } from './Idioma';

jest.mock('expo-secure-store', () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn() }));
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: jest.requireActual('react-native').View,
}));
jest.mock('@/ui/useReducirMovimiento', () => ({ useReducirMovimiento: () => true }));

const pulsar = (id: string) => fireEvent.press(screen.getByTestId(id));

it('parte en español ante una preferencia ausente, inválida o ilegible', async () => {
  jest
    .mocked(Almacen.getItemAsync)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce('otro')
    .mockRejectedValueOnce(new Error());
  for (let i = 0; i < 3; i++) expect(await leerIdioma()).toBe('es');
});

it('permite cancelar, guardar desde Bienvenida y volver al español desde Ajustes', async () => {
  const guardar = jest.mocked(Almacen.setItemAsync);
  guardar.mockClear().mockResolvedValue(undefined);
  const vista = await render(
    <ProveedorIdioma inicial="es">
      <SelectorIdioma compacto />
      <Titulo>Ciclo de la vida</Titulo>
      <Texto>
        {2} de {8} sellos
      </Texto>
      <Texto literal>Mapa</Texto>
      <Boton titulo="Comenzar recorrido" onPress={() => {}} />
    </ProveedorIdioma>,
  );
  await pulsar('idioma-abrir');
  await pulsar('idioma-opciones-en');
  await pulsar('idioma-cerrar');
  expect(guardar).not.toHaveBeenCalled();
  expect(screen.getByText('Ciclo de la vida')).toBeTruthy();
  await pulsar('idioma-abrir');
  expect(screen.getByTestId('idioma-opciones-es').props.accessibilityState.checked).toBe(true);
  await pulsar('idioma-opciones-en');
  await pulsar('idioma-aplicar');
  expect(await screen.findByText('Cycle of life')).toBeTruthy();
  expect(screen.getByText('2 of 8 stamps')).toBeTruthy();
  expect(screen.getByText('Mapa')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Start tour' })).toBeTruthy();
  expect(guardar).toHaveBeenCalledWith('pasaporte.idioma', 'en');
  await vista.unmount();

  jest.mocked(Almacen.getItemAsync).mockResolvedValueOnce('en');
  await render(
    <ProveedorIdioma inicial={await leerIdioma()}>
      <SelectorIdioma />
      <Titulo>AJUSTES</Titulo>
    </ProveedorIdioma>,
  );
  expect(screen.getByText('SETTINGS')).toBeTruthy();
  await pulsar('idioma-abrir');
  expect(screen.getByRole('radio', { name: 'English' }).props.accessibilityState.checked).toBe(
    true,
  );
  await pulsar('idioma-opciones-es');
  await pulsar('idioma-aplicar');
  expect(await screen.findByText('AJUSTES')).toBeTruthy();
  expect(guardar).toHaveBeenLastCalledWith('pasaporte.idioma', 'es');
});

it('avisa si falla el guardado y permite reintentar', async () => {
  jest
    .mocked(Almacen.setItemAsync)
    .mockRejectedValueOnce(new Error())
    .mockResolvedValueOnce(undefined);
  await render(
    <ProveedorIdioma inicial="es">
      <SelectorIdioma />
    </ProveedorIdioma>,
  );
  await pulsar('idioma-abrir');
  await pulsar('idioma-opciones-en');
  await pulsar('idioma-aplicar');
  expect(await screen.findByText('No pudimos guardar el idioma. Intenta de nuevo.')).toBeTruthy();
  await pulsar('idioma-aplicar');
  expect(await screen.findByText('Language')).toBeTruthy();
});
