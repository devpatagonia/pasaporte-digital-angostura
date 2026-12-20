import { crearDetector } from './detectorVoz';

function grabacion() {
  const detector = crearDetector();
  let tMs = 0;
  function medir(nivelDb: number, cantidad = 1) {
    for (let i = 1; i < cantidad; i++) detector.agregar({ nivelDb, tMs: (tMs += 100) });
    return detector.agregar({ nivelDb, tMs: (tMs += 100) });
  }
  return {
    medir,
    reiniciar() {
      detector.reiniciar();
      tMs = 0;
    },
  };
}
test('mediana, inicio sostenido, histéresis y fin a los 1200 ms', () => {
  const { medir } = grabacion();
  medir(-50, 2);
  medir(-40);
  expect(medir(-5)).toBe('calibrando');
  medir(-35);
  medir(-36);
  expect(medir(-35)).toBe('esperando');
  expect(medir(-35)).toBe('hablando');
  medir(-30, 2);
  medir(-60, 11);
  expect(medir(-39)).toBe('hablando');
  expect(medir(NaN, 11)).toBe('hablando');
  expect(medir(NaN)).toBe('fin');
  expect(medir(-30)).toBe('fin');
});
test('piso absoluto, espera de ocho segundos y calibración nueva', () => {
  const { medir, reiniciar } = grabacion();
  medir(-90, 4);
  expect(medir(-51, 75)).toBe('esperando');
  expect(medir(-51)).toBe('sin_voz');
  reiniciar();
  medir(-60, 4);
  expect(medir(-50, 146)).toBe('tope');
});
test('una intervención de 300 ms no se envía', () => {
  const { medir } = grabacion();
  medir(-70, 4);
  medir(-20, 3);
  expect(medir(-80, 12)).toBe('sin_voz');
});
