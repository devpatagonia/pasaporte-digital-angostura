import type { PreguntaBanco, PreguntaQuiz } from './quiz';
import {
  agendarRepaso,
  ajustarCantidadRonda,
  calcularPlumas,
  CODIGO_DESAFIO_OFICIAL,
  etiquetaGotas,
  iniciarRonda,
  maximoPreguntasRonda,
  responderRonda,
  resumirRonda,
  seguirComoPractica,
  siguientePregunta,
  textoPlumas,
  type EstadoRonda,
} from './ronda';

const fijo = () => 0;

const OFICIAL: PreguntaQuiz = {
  codigo: 'X',
  estacion: 'EST-03',
  enunciado: 'Oficial',
  opciones: ['A', 'B', 'C'],
  correcta: 0,
  retroalimentacion: 'R',
  fuente: 'F',
};

function pregunta(codigo: string, dificultad: PreguntaBanco['dificultad']): PreguntaBanco {
  return {
    codigo,
    estacion: 'EST-03',
    dificultad,
    enunciado: codigo,
    opciones: [
      { texto: 'bien', es_correcta: true },
      { texto: 'mal 1', es_correcta: false },
      { texto: 'mal 2', es_correcta: false },
    ],
    retroalimentacion: 'r',
    fuente: 'f',
  };
}

const BANCO: PreguntaBanco[] = [
  ...[1, 2, 3, 4, 5].map((n) => pregunta(`F${n}`, 'facil')),
  ...[1, 2, 3, 4, 5].map((n) => pregunta(`M${n}`, 'medio')),
  ...[1, 2, 3, 4, 5].map((n) => pregunta(`D${n}`, 'dificil')),
];

const bien = (e: EstadoRonda) => responderRonda(e, e.pregunta.correcta);
const mal = (e: EstadoRonda) =>
  responderRonda(e, (e.pregunta.correcta + 1) % e.pregunta.opciones.length);
const original = (e: EstadoRonda) => BANCO.find((p) => p.codigo === e.pregunta.codigo) ?? null;
const avanzar = (e: EstadoRonda) => siguientePregunta(e, BANCO, { aleatorio: fijo })!;

describe('Ronda del desafío', () => {
  it('empieza con el desafío oficial y las gotas del modo', () => {
    const r = iniciarRonda(OFICIAL, 'guardaparques', 5);
    expect(r.pregunta.codigo).toBe(CODIGO_DESAFIO_OFICIAL);
    expect(r.pregunta.nivel).toBeNull();
    expect(r.medias).toBe(6);
    expect(r.nivel).toBe('medio');
    expect(etiquetaGotas(r.medias, r.mediasMaximas)).toBe('Gotas: 3 de 3');
  });

  it('responder mal resta una gota y baja el nivel; sin gotas termina sin superarse', () => {
    let r = iniciarRonda(OFICIAL, 'experto', 5);
    ({ estado: r } = mal(r));
    expect(r.medias).toBe(2);
    expect(r.nivel).toBe('medio');
    r = avanzar(r);
    const { estado, efecto } = mal(r);
    expect(efecto.gotaPerdida).toBe(true);
    expect(estado.final).toBe('sin_gotas');
    expect(resumirRonda(estado)).toMatchObject({ superada: false, plumas: 0 });
  });

  it('dos aciertos seguidos suben el nivel (curva adaptativa)', () => {
    let r = iniciarRonda(OFICIAL, 'explorador', 10);
    ({ estado: r } = bien(r));
    r = avanzar(r);
    expect(r.pregunta.nivel).toBe('facil');
    const { estado, efecto } = bien(r);
    expect(efecto.nivelNuevo).toBe('medio');
    expect(avanzar(estado).pregunta.nivel).toBe('medio');
  });

  it('la corriente (3 aciertos seguidos) devuelve una gota sin pasar del máximo', () => {
    let r = iniciarRonda(OFICIAL, 'guardaparques', 10);
    ({ estado: r } = mal(r)); // 2 gotas
    r = avanzar(r);
    ({ estado: r } = bien(r));
    r = avanzar(r);
    ({ estado: r } = bien(r));
    r = avanzar(r);
    const { estado, efecto } = bien(r);
    expect(efecto.gotaPorCorriente).toBe(true);
    expect(estado.medias).toBe(6);
  });

  it('una pregunta fallada vuelve una vez tres preguntas después; acertarla da media gota', () => {
    let r = iniciarRonda(OFICIAL, 'explorador', 10);
    ({ estado: r } = bien(r));
    r = avanzar(r); // pregunta 2
    const fallada = r.pregunta.codigo;
    ({ estado: r } = mal(r));
    r = agendarRepaso(r, original(r));
    for (let i = 0; i < 2; i += 1) {
      r = avanzar(r);
      expect(r.pregunta.codigo).not.toBe(fallada);
      ({ estado: r } = bien(r));
    }
    r = avanzar(r); // pregunta 5 = repaso
    expect(r.pregunta.codigo).toBe(fallada);
    expect(r.pregunta.repaso).toBe(true);
    const medias = r.medias;
    const { estado, efecto } = bien(r);
    expect(efecto.mediaGotaPorRepaso || efecto.gotaPorCorriente).toBe(true);
    expect(estado.medias).toBeGreaterThan(medias);
    // No vuelve otra vez.
    expect(agendarRepaso(estado, original(estado)).repasos).toHaveLength(0);
  });

  it('no repite preguntas nuevas y termina superada al responder la última con gotas', () => {
    let r = iniciarRonda(OFICIAL, 'explorador', 5);
    const vistas = new Set<string>();
    ({ estado: r } = bien(r));
    while (r.final === null) {
      r = avanzar(r);
      expect(vistas.has(r.pregunta.codigo)).toBe(false);
      vistas.add(r.pregunta.codigo);
      ({ estado: r } = bien(r));
    }
    expect(r.final).toBe('superada');
    expect(r.numero).toBe(5);
    expect(siguientePregunta(r, BANCO)).toBeNull();
    expect(resumirRonda(r)).toEqual({
      superada: true,
      plumas: 3,
      aciertos: 5,
      errores: 0,
      gotasRestantes: 5,
      mejorRacha: 5,
    });
  });

  it('plumas: 1 por superar, +1 con la mitad de las gotas, +1 sin errores', () => {
    const base = { ...iniciarRonda(OFICIAL, 'guardaparques', 5), final: 'superada' as const };
    expect(calcularPlumas({ ...base, errores: 0 })).toBe(3);
    expect(calcularPlumas({ ...base, errores: 1, medias: 4 })).toBe(2);
    expect(calcularPlumas({ ...base, errores: 2, medias: 2 })).toBe(1);
    expect(calcularPlumas({ ...base, final: 'sin_gotas' })).toBe(0);
  });

  it('seguir como práctica: sin gotas que perder y sin plumas', () => {
    let r = iniciarRonda(OFICIAL, 'experto', 5);
    ({ estado: r } = mal(r));
    r = avanzar(r);
    ({ estado: r } = mal(r));
    r = seguirComoPractica(r);
    expect(r.final).toBeNull();
    r = avanzar(r);
    const { estado, efecto } = mal(r);
    expect(efecto.gotaPerdida).toBe(false);
    expect(estado.final).toBeNull();
    expect(resumirRonda(estado).superada).toBe(false);
  });

  it('cantidades: las que no alcanzan bajan a la mayor posible', () => {
    expect(maximoPreguntasRonda(BANCO)).toBe(16);
    expect(ajustarCantidadRonda(20, 16)).toBe(15);
    expect(ajustarCantidadRonda(10, 16)).toBe(10);
    expect(ajustarCantidadRonda(20, 3)).toBe(5);
  });

  it('textos accesibles de gotas y plumas', () => {
    expect(etiquetaGotas(5, 6)).toBe('Gotas: 2 y media de 3');
    expect(etiquetaGotas(1, 4)).toBe('Gotas: media de 2');
    expect(textoPlumas(1)).toBe('1 pluma de 3');
    expect(textoPlumas(3)).toBe('3 plumas de 3');
  });
});
