import { prepararVozDesdeChat, tomarPuenteChat, turnosComoMensajes } from './puenteChat';

describe('puente entre el chat y el modo voz', () => {
  it('entrega a la pantalla de voz lo que preparó el chat', () => {
    const agregar = jest.fn();
    const dependencias = {
      urlBase: 'https://api.ejemplo',
      fetch: jest.fn(),
      idCliente: 'cliente-1',
    };
    prepararVozDesdeChat({ mensajes: [{ rol: 'usuario', texto: 'Hola' }], dependencias, agregar });
    const puente = tomarPuenteChat();
    expect(puente?.mensajes).toEqual([{ rol: 'usuario', texto: 'Hola' }]);
    expect(puente?.dependencias.idCliente).toBe('cliente-1');
    expect(puente?.agregar).toBe(agregar);
  });

  it('convierte los turnos de voz en mensajes del chat, con fuentes solo si las hay', () => {
    const fuentes = [{ titulo: 'Sitio', url: 'https://ejemplo.cl' }];
    expect(
      turnosComoMensajes([
        { id: '1', rol: 'usuario', texto: '¿Qué aves hay?' },
        { id: '2', rol: 'asistente', texto: 'Garzas y cormoranes.', fuentes: [] },
        { id: '3', rol: 'asistente', texto: 'Según la web, también patos.', fuentes },
      ]),
    ).toEqual([
      { rol: 'usuario', texto: '¿Qué aves hay?' },
      { rol: 'asistente', texto: 'Garzas y cormoranes.' },
      { rol: 'asistente', texto: 'Según la web, también patos.', web: true, fuentes },
    ]);
  });
});
