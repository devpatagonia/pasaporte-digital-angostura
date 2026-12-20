import { fireEvent, render, screen } from '@testing-library/react-native';

import {
  BarraComodines,
  ContadorComodines,
  MarcadorRonda,
  TarjetaGranTravesia,
  textoTarjetaGranTravesia,
  TarjetaPlumas,
  TEXTO_CORRIENTE_GANADA,
  textoCorriente,
  textoTotalPlumas,
  VistaFinRonda,
} from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  };
});

const fin = {
  plumas: 2,
  mejoresPlumasAntes: 1,
  aciertos: 4,
  total: 5,
  mejorRacha: 3,
  resumen: 'Guardaparques · 5 preguntas',
  completadaAhora: true,
  insignias: [] as string[],
  aprendido: [{ enunciado: '¿Pregunta?', correcta: 'Respuesta' }],
  onJugarOtraVez: jest.fn(),
  onSeguirPractica: jest.fn(),
  onCambiarOpciones: jest.fn(),
  onVolver: jest.fn(),
};

describe('Componentes de la ronda', () => {
  it('el marcador dice las gotas y la corriente con texto', async () => {
    await render(<MarcadorRonda medias={5} mediasMaximas={6} racha={4} practica={false} />);
    expect(screen.getByLabelText('Gotas: 2 y media de 3')).toBeTruthy();
    expect(screen.getByText(textoCorriente(4))).toBeTruthy();
    expect(textoCorriente(4)).toBe('Corriente: 1 de 3');
  });

  it('la corriente que devuelve una gota destaca el marcador con texto hasta la próxima respuesta', async () => {
    const props = { mediasMaximas: 10, practica: false };
    const vista = await render(<MarcadorRonda {...props} medias={8} racha={2} />);
    expect(screen.getByText('Corriente: 2 de 3')).toBeTruthy();
    // Tercer acierto seguido: la corriente devuelve una gota.
    await vista.rerender(<MarcadorRonda {...props} medias={10} racha={3} />);
    expect(screen.getByText(TEXTO_CORRIENTE_GANADA)).toBeTruthy();
    expect(screen.getByLabelText('Gotas: 5 de 5')).toBeTruthy();
    // Siguiente respuesta: vuelve el contador.
    await vista.rerender(<MarcadorRonda {...props} medias={10} racha={4} />);
    expect(screen.queryByText(TEXTO_CORRIENTE_GANADA)).toBeNull();
    expect(screen.getByText('Corriente: 1 de 3')).toBeTruthy();
  });

  it('una racha múltiplo de 3 sin gota nueva (gotas llenas) no destaca nada', async () => {
    const props = { mediasMaximas: 10, practica: false };
    const vista = await render(<MarcadorRonda {...props} medias={10} racha={2} />);
    await vista.rerender(<MarcadorRonda {...props} medias={10} racha={3} />);
    expect(screen.queryByText(TEXTO_CORRIENTE_GANADA)).toBeNull();
  });

  it('en práctica el marcador lo dice en vez de las gotas', async () => {
    await render(<MarcadorRonda medias={0} mediasMaximas={6} racha={0} practica />);
    expect(screen.getByText('Práctica: sin gotas ni plumas')).toBeTruthy();
    expect(screen.queryByTestId('ronda-gotas')).toBeNull();
  });

  it('ronda superada: plumas con texto, récord, estación completada y lo aprendido', async () => {
    await render(<VistaFinRonda tipo="superada" {...fin} />);
    expect(screen.getByText('¡Ronda superada!')).toBeTruthy();
    expect(screen.getByText('2 plumas de 3 · ¡Nuevo récord!')).toBeTruthy();
    expect(screen.getByTestId('ronda-completada')).toBeTruthy();
    expect(screen.getByText('Respuesta: Respuesta')).toBeTruthy();
    expect(screen.queryByTestId('ronda-seguir-practica')).toBeNull();
  });

  it('sin gotas: sin plumas, «Intentar de nuevo» y «Seguir como práctica»', async () => {
    await render(<VistaFinRonda tipo="sin_gotas" {...fin} completadaAhora={false} />);
    expect(screen.getByText('Te quedaste sin gotas')).toBeTruthy();
    expect(screen.queryByTestId('ronda-plumas')).toBeNull();
    await fireEvent.press(screen.getByTestId('ronda-seguir-practica'));
    expect(fin.onSeguirPractica).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('ronda-jugar-otra-vez'));
    expect(fin.onJugarOtraVez).toHaveBeenCalled();
  });

  it('la tarjeta de plumas suma el total y dice cada estación con texto', async () => {
    const estaciones = [
      { numero: 1, nombre: 'Ciclo de la vida', plumas: 3 },
      { numero: 2, nombre: 'Flora local', plumas: 0 },
    ];
    expect(textoTotalPlumas(estaciones)).toBe('3 de 6 plumas');
    await render(<TarjetaPlumas estaciones={estaciones} />);
    expect(screen.getByLabelText('Estación 1 · Ciclo de la vida: 3 plumas de 3')).toBeTruthy();
    expect(screen.getByLabelText('Estación 2 · Flora local: 0 plumas de 3')).toBeTruthy();
  });

  it('comodines: dice cuántos quedan y la pista usada queda a la vista con texto', async () => {
    const onBinoculares = jest.fn();
    const onPista = jest.fn();
    const props = {
      comodines: 1,
      conComodines: true,
      puedeBinoculares: true,
      puedePista: false,
      pista: null,
      respondida: false,
      onBinoculares,
      onPista,
    };
    const vista = await render(<BarraComodines {...props} />);
    await fireEvent.press(screen.getByTestId('ronda-binoculares'));
    expect(onBinoculares).toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('ronda-pista'));
    expect(onPista).not.toHaveBeenCalled();
    await vista.rerender(<BarraComodines {...props} respondida pista="Piensa en el Sol" />);
    expect(screen.queryByTestId('ronda-binoculares')).toBeNull();
    expect(screen.getByText('Pista del guía: Piensa en el Sol')).toBeTruthy();
  });

  it('el contador dice cuántos comodines quedan, con texto e ícono', async () => {
    await render(<ContadorComodines comodines={1} />);
    expect(screen.getByLabelText('Comodines: 1 comodín')).toBeTruthy();
    expect(screen.getByText('Comodines: 1')).toBeTruthy();
  });

  it('comodines: al acabarse desaparecen los botones (la pregunta cabe en la pantalla)', async () => {
    await render(
      <BarraComodines
        comodines={0}
        conComodines
        puedeBinoculares={false}
        puedePista={false}
        pista={null}
        respondida={false}
        onBinoculares={jest.fn()}
        onPista={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('ronda-comodines')).toBeNull();
  });

  it('comodines: Experto (sin comodines) no muestra la barra', async () => {
    await render(
      <BarraComodines
        comodines={0}
        conComodines={false}
        puedeBinoculares={false}
        puedePista={false}
        pista={null}
        respondida={false}
        onBinoculares={jest.fn()}
        onPista={jest.fn()}
      />,
    );
    expect(screen.queryByTestId('ronda-comodines')).toBeNull();
  });

  it('Gran Travesía: bloqueada dice cuánto falta y no se puede abrir; desbloqueada sí', async () => {
    const bloqueada = {
      desbloqueada: false,
      estacionesSuperadas: 4,
      totalEstaciones: 7,
      superada: false,
    };
    expect(textoTarjetaGranTravesia(bloqueada)).toContain('llevas 4 de 7');
    const onAbrir = jest.fn();
    const vista = await render(<TarjetaGranTravesia travesia={bloqueada} onAbrir={onAbrir} />);
    await fireEvent.press(screen.getByTestId('pasaporte-gran-travesia-boton'));
    expect(onAbrir).not.toHaveBeenCalled();
    await vista.rerender(
      <TarjetaGranTravesia
        travesia={{ ...bloqueada, desbloqueada: true, estacionesSuperadas: 7 }}
        onAbrir={onAbrir}
      />,
    );
    await fireEvent.press(screen.getByTestId('pasaporte-gran-travesia-boton'));
    expect(onAbrir).toHaveBeenCalled();
    expect(
      textoTarjetaGranTravesia({ ...bloqueada, desbloqueada: true, superada: true }),
    ).toContain('con honores');
  });
});
