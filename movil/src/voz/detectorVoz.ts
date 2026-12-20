import {
  CONFIG_DETECTOR_PREDETERMINADA,
  type ConfigDetector,
  type MuestraNivel,
  type ResultadoDetector,
} from './tipos';

export function crearDetector(config: Partial<ConfigDetector> = {}) {
  const c = { ...CONFIG_DETECTOR_PREDETERMINADA, ...config };
  const fondo: number[] = [];
  let ruido = -160;
  let anterior = 0;
  let voz = 0;
  let silencio = 0;
  let estado: ResultadoDetector = 'calibrando';

  function reiniciar() {
    fondo.length = 0;
    ruido = -160;
    anterior = voz = silencio = 0;
    estado = 'calibrando';
  }

  // Cada medición representa el intervalo que termina en tMs desde que se abrió el micrófono.
  function agregar({ nivelDb, tMs }: MuestraNivel): ResultadoDetector {
    if (estado === 'fin' || estado === 'tope' || estado === 'sin_voz') return estado;
    const nivel = Number.isFinite(nivelDb) ? nivelDb : -160;
    const intervalo = Math.max(0, tMs - Math.max(anterior, c.calibracionMs));
    anterior = tMs;
    if (tMs <= c.calibracionMs) {
      fondo.push(nivel);
      return estado;
    }
    if (estado === 'calibrando') {
      if (fondo.length) {
        fondo.sort((a, b) => a - b);
        const mitad = Math.floor(fondo.length / 2);
        ruido = (fondo[mitad] + fondo[Math.floor((fondo.length - 1) / 2)]) / 2;
      }
      estado = 'esperando';
    }
    const fuerte = nivel >= Math.max(c.nivelMinimoVozDb, ruido + c.margenInicioDb);
    if (estado === 'esperando') {
      voz = fuerte ? voz + intervalo : 0;
      if (voz >= c.inicioMs) estado = 'hablando';
      else if (tMs >= c.esperaSinVozMs) estado = 'sin_voz';
    } else {
      if (fuerte) voz += intervalo;
      silencio = nivel === -160 || nivel < ruido + c.margenSilencioDb ? silencio + intervalo : 0;
      if (silencio >= c.silencioFinMs) estado = voz >= c.vozMinimaMs ? 'fin' : 'sin_voz';
    }
    if (tMs >= c.maximoMs) estado = voz >= c.vozMinimaMs ? 'tope' : 'sin_voz';
    return estado;
  }
  return { agregar, reiniciar };
}
