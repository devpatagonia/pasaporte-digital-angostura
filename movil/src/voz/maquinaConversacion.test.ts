import { estadoInicial, reducirConversacion as reducir } from './maquinaConversacion';
const permiso = reducir(estadoInicial, { tipo: 'iniciar' });
const escucha = reducir(permiso, { tipo: 'escuchar' });
const proceso = reducir(reducir(escucha, { tipo: 'nivel', nivel: 2 }), { tipo: 'procesar' });
test('permiso, nivel y reanudación', () => {
  expect(reducir(permiso, { tipo: 'denegar' }).estado).toBe('sin_permiso');
  expect(reducir(escucha, { tipo: 'nivel', nivel: 2 }).nivel).toBe(1);
  expect(reducir(reducir(escucha, { tipo: 'silenciar' }), { tipo: 'iniciar' })).toEqual(permiso);
  expect(proceso.nivel).toBe(0);
  expect(reducir(proceso, { tipo: 'error', error: 'limite', esperaSegundos: 8 })).toMatchObject({
    estado: 'error',
    esperaSegundos: 8,
  });
});
test('solo acepta pares durante el procesamiento y conserva la conversación al terminar', () => {
  const respuesta = {
    tipo: 'responder',
    turnos: [
      { id: '1', rol: 'usuario', texto: 'Pregunta' },
      { id: '2', rol: 'asistente', texto: 'Respuesta' },
    ],
  } as const;
  const pausa = reducir(proceso, { tipo: 'pausar' });
  expect(reducir(pausa, respuesta)).toBe(pausa);
  const lectura = reducir(proceso, respuesta);
  expect(lectura.estado).toBe('hablando');
  expect(reducir(lectura, { tipo: 'terminar' })).toEqual({
    ...estadoInicial,
    turnos: respuesta.turnos,
  });
});
