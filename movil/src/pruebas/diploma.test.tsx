// Diploma del recorrido (Fase 4b, M2) contra SQLite real: pantalla + consultas + contenido de prueba.
// Compartir se simula (react-native-view-shot y expo-sharing). La tarjeta del Pasaporte se prueba con la
// pantalla real del Pasaporte.
import { AccessibilityInfo } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import { captureRef } from 'react-native-view-shot';

import Pasaporte from '@/app/(tabs)/pasaporte';
import Diploma from '@/app/diploma';
import { cargarContenido } from '@/datos/cargaContenido';
import { desafioDeEstacion } from '@/datos/consultas';
import {
  crearBaseDePrueba,
  dependenciasDePrueba,
  leerContenidoPrueba,
  superarRonda,
  type BaseDePrueba,
} from '@/datos/pruebas/utilidades';
import { responderDesafio } from '@/datos/repoDesafios';
import { registrarGranTravesia } from '@/datos/repoGranTravesia';
import { iniciarSesion } from '@/datos/repoSesion';
import { registrarVisita } from '@/datos/repoVisitas';
import { TEXTO_COMPARTIR_NO_DISPONIBLE, TEXTO_CON_HONORES, TITULO_DIPLOMA } from '@/ui';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockDatos: { db: unknown; dependencias: unknown; sesion: unknown } = {
  db: null,
  dependencias: null,
  sesion: null,
};

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return { SafeAreaView: View };
});
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { useEffect } = jest.requireActual('react');
  return {
    useRouter: () => ({
      push: mockPush,
      replace: mockReplace,
      back: mockBack,
      canGoBack: () => true,
    }),
    Redirect: ({ href }: { href: string }) => <Text testID="redireccion">{href}</Text>,
    useFocusEffect: (efecto: () => void | (() => void)) => {
      useEffect(() => efecto(), [efecto]);
    },
  };
});
jest.mock('@/datos/expo/ProveedorDatos', () => ({ useDatos: () => mockDatos }));
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(() => Promise.resolve(true)),
  shareAsync: jest.fn(() => Promise.resolve()),
}));
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(() => Promise.resolve('file:///tmp/diploma.png')),
}));

const CODIGOS = ['EST-01', 'EST-02', 'EST-03', 'EST-04', 'EST-05', 'EST-06', 'EST-07', 'EST-08'];

describe('Diploma (Fase 4b, M2)', () => {
  let base: BaseDePrueba;

  beforeEach(async () => {
    jest.clearAllMocks();
    // Sin confeti en estas pruebas (su ráfaga se prueba en componentesDiploma y componentesCelebracion).
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    base = await crearBaseDePrueba();
    const deps = dependenciasDePrueba();
    await cargarContenido(base.db, leerContenidoPrueba(), deps);
    const { sesion } = await iniciarSesion(base.db, deps);
    Object.assign(mockDatos, { db: base.db, dependencias: deps, sesion });
  });
  afterEach(() => base.limpiar());

  const visitar = (codigo: string) =>
    registrarVisita(base.db, { entrada: codigo, metodo: 'qr' }, mockDatos.dependencias as never);

  /**
   * Responde el desafío de la estación con su primera opción (acertar no es requisito) y, salvo
   * `superar: false`, supera una ronda: desde el 19/12/2026 eso es lo que completa la estación.
   */
  async function responder(codigo: string, { superar = true } = {}) {
    const desafio = await desafioDeEstacion(base.db, mockDatos.sesion as never, codigo);
    if (desafio === null) return;
    await responderDesafio(
      base.db,
      { id_desafio: desafio.id_desafio, id_opcion: desafio.opciones[0].id_opcion },
      mockDatos.dependencias as never,
    );
    if (superar) await superarRonda(base.db, codigo, mockDatos.dependencias as never);
  }

  async function completarRecorrido() {
    for (const codigo of CODIGOS) {
      await visitar(codigo);
      await responder(codigo);
    }
  }

  it('sin el recorrido completo: no hay diploma ni «Compartir»; ofrece volver al Pasaporte', async () => {
    // Las 8 visitadas y los 7 desafíos respondidos, pero una ronda sin superar: visitada no es
    // completada (regla del 19/12/2026).
    for (const codigo of CODIGOS) await visitar(codigo);
    for (const codigo of CODIGOS.slice(0, 6)) await responder(codigo);
    await responder(CODIGOS[6], { superar: false });
    await render(<Diploma />);
    expect(await screen.findByText('Tu diploma te espera')).toBeTruthy();
    expect(screen.getByText(/Te falta 1 estación por completar\./)).toBeTruthy();
    expect(screen.queryByText(TITULO_DIPLOMA)).toBeNull();
    expect(screen.queryByTestId('diploma-compartir')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver mi pasaporte' }));
    expect(mockReplace).toHaveBeenCalledWith('/pasaporte');
  });

  it('con el recorrido completo: diploma con los datos de la sesión y sin datos personales', async () => {
    await completarRecorrido();
    await render(<Diploma />);
    expect(await screen.findByText(TITULO_DIPLOMA)).toBeTruthy();
    expect(screen.getByText('Completaste las 8 estaciones del recorrido.')).toBeTruthy();
    expect(screen.getByLabelText('Sellos: 8 de 8 estaciones completadas')).toBeTruthy();
    expect(screen.getByLabelText('Especies: 14 de 14')).toBeTruthy();
    expect(screen.getByLabelText(/^Aciertos al primer intento: \d de 7$/)).toBeTruthy();
    expect(screen.queryByTestId('diploma-desafios')).toBeNull();
    expect(screen.getByLabelText(/^Insignias: \d+ de 4$/)).toBeTruthy();
    expect(screen.getByTestId('diploma-fecha')).toBeTruthy();
    expect(screen.queryAllByDisplayValue(/.*/, { includeHiddenElements: true })).toHaveLength(0);
  });

  it('sin Gran Travesía el diploma es el normal; superarla lo deja «con honores»', async () => {
    await completarRecorrido();
    const vista = await render(<Diploma />);
    expect(await screen.findByText(TITULO_DIPLOMA)).toBeTruthy();
    expect(screen.queryByTestId('diploma-honores')).toBeNull();
    await vista.unmount();

    const resultado = await registrarGranTravesia(
      base.db,
      {
        modo: 'explorador',
        aciertos: 20,
        errores: 0,
        gotas_restantes: 5,
        mejor_racha: 20,
        plumas: 3,
        superada: true,
        falladas: [],
      },
      mockDatos.dependencias as never,
    );
    expect(resultado.estado).toBe('registrada');
    await render(<Diploma />);
    expect(await screen.findByText(TEXTO_CON_HONORES)).toBeTruthy();
  });

  it('aciertos al primer intento (RN05, CP-07): un reintento acertado no suma', async () => {
    for (const codigo of CODIGOS) {
      await visitar(codigo);
      const desafio = await desafioDeEstacion(base.db, mockDatos.sesion as never, codigo);
      if (desafio === null) continue;
      const correcta = desafio.id_opcion_correcta;
      const incorrecta = desafio.opciones.find((o) => o.id_opcion !== correcta)!.id_opcion;
      const responderCon = (id_opcion: number) =>
        responderDesafio(
          base.db,
          { id_desafio: desafio.id_desafio, id_opcion },
          mockDatos.dependencias as never,
        );
      // EST-01: mal y luego bien (solo el primer intento cuenta); el resto, bien a la primera.
      if (codigo === 'EST-01') await responderCon(incorrecta);
      await responderCon(correcta);
      await superarRonda(base.db, codigo, mockDatos.dependencias as never);
    }
    await render(<Diploma />);
    expect(await screen.findByText(TITULO_DIPLOMA)).toBeTruthy();
    expect(screen.getByLabelText('Aciertos al primer intento: 6 de 7')).toBeTruthy();
  });

  it('«Compartir» captura la tarjeta y abre la hoja de compartir (sin red)', async () => {
    await completarRecorrido();
    await render(<Diploma />);
    await screen.findByText(TITULO_DIPLOMA);
    await fireEvent.press(screen.getByRole('button', { name: 'Compartir' }));
    await waitFor(() => expect(Sharing.shareAsync).toHaveBeenCalledTimes(1));
    expect(captureRef).toHaveBeenCalledWith(
      expect.objectContaining({ current: expect.anything() }),
      { format: 'png', quality: 1, result: 'tmpfile' },
    );
    expect(Sharing.shareAsync).toHaveBeenCalledWith(
      'file:///tmp/diploma.png',
      expect.objectContaining({ mimeType: 'image/png', dialogTitle: 'Compartir mi diploma' }),
    );
    // Vuelve a quedar libre y sin mensajes.
    await waitFor(() =>
      expect(screen.getByTestId('diploma-compartir').props.accessibilityState).toMatchObject({
        busy: false,
      }),
    );
    expect(screen.queryByTestId('diploma-compartir-motivo')).toBeNull();
  });

  it('si el teléfono no puede compartir, lo dice en su lugar', async () => {
    (Sharing.isAvailableAsync as jest.Mock).mockResolvedValueOnce(false);
    await completarRecorrido();
    await render(<Diploma />);
    await screen.findByText(TITULO_DIPLOMA);
    await fireEvent.press(screen.getByRole('button', { name: 'Compartir' }));
    const motivo = await screen.findByTestId('diploma-compartir-motivo');
    expect(within(motivo).getByText(TEXTO_COMPARTIR_NO_DISPONIBLE)).toBeTruthy();
    expect(captureRef).not.toHaveBeenCalled();
  });

  it('el diploma solo lee: no escribe en la cola de eventos', async () => {
    await completarRecorrido();
    const antes = await base.db.consultar<{ n: number }>('SELECT COUNT(*) AS n FROM evento');
    await render(<Diploma />);
    await screen.findByText(TITULO_DIPLOMA);
    await act(async () => {});
    const despues = await base.db.consultar<{ n: number }>('SELECT COUNT(*) AS n FROM evento');
    expect(despues[0].n).toBe(antes[0].n);
  });

  describe('Pasaporte', () => {
    it('sin el recorrido completo no ofrece el diploma', async () => {
      for (const codigo of CODIGOS) await visitar(codigo);
      await render(<Pasaporte />);
      expect(await screen.findByText('8 de 8 sellos')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Ver mi diploma' })).toBeNull();
    });

    it('con el recorrido completo ofrece «Ver mi diploma» y lo abre', async () => {
      await completarRecorrido();
      await render(<Pasaporte />);
      await fireEvent.press(await screen.findByRole('button', { name: 'Ver mi diploma' }));
      expect(mockPush).toHaveBeenCalledWith('/diploma');
    });
  });
});
