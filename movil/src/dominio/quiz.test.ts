import {
  ALCANCE_TODAS,
  armarQuiz,
  cantidadesDisponibles,
  LARGO_MAXIMO_PISTA,
  mezclar,
  pistaDesafio,
  pistaDesafioEn,
  preguntasDisponibles,
  registrarVistas,
  textoPuntaje,
  validarBanco,
  type BancoPreguntas,
  type Dificultad,
  type PreguntaBanco,
} from './quiz';

function pregunta(
  numero: number,
  estacion = 'EST-01',
  dificultad: Dificultad = 'facil',
): PreguntaBanco {
  return {
    codigo: `PRG-${String(numero).padStart(3, '0')}`,
    estacion,
    dificultad,
    enunciado: `Pregunta ${numero}`,
    opciones: [
      { texto: `Correcta ${numero}`, es_correcta: true },
      { texto: `Distractor A ${numero}`, es_correcta: false },
      { texto: `Distractor B ${numero}`, es_correcta: false },
    ],
    retroalimentacion: `Porque ${numero}`,
    fuente: 'Fuente',
    pista: `Pista ${numero}`,
  };
}

/** 20 preguntas por dificultad, repartidas entre EST-01 y EST-02. */
function bancoValido(): BancoPreguntas {
  const preguntas: PreguntaBanco[] = [];
  let n = 1;
  for (const dificultad of ['facil', 'medio', 'dificil'] as const) {
    for (let i = 0; i < 20; i += 1) {
      preguntas.push(pregunta(n, i % 2 === 0 ? 'EST-01' : 'EST-02', dificultad));
      n += 1;
    }
  }
  return { version: 1, preguntas };
}

/** Generador fijo y repetible (congruencial) para pruebas de azar. */
function semilla(valor: number) {
  let estado = valor;
  return () => {
    estado = (estado * 1103515245 + 12345) % 2147483648;
    return estado / 2147483648;
  };
}

describe('validarBanco', () => {
  it('acepta un banco con 20 preguntas por dificultad', () => {
    expect(validarBanco(bancoValido(), ['EST-01', 'EST-02'])).toMatchObject({ valido: true });
  });

  it('rechaza códigos repetidos, estación desconocida, dificultad inválida y dos correctas', () => {
    const banco = bancoValido();
    banco.preguntas[1].codigo = banco.preguntas[0].codigo;
    banco.preguntas[2].estacion = 'EST-09';
    (banco.preguntas[3] as { dificultad: string }).dificultad = 'experto';
    banco.preguntas[4].opciones[1].es_correcta = true;
    const resultado = validarBanco(banco, ['EST-01', 'EST-02']);
    expect(resultado.valido).toBe(false);
    const errores = resultado.valido ? [] : resultado.errores;
    expect(errores).toEqual(
      expect.arrayContaining([
        'Pregunta PRG-001: "codigo" repetido',
        'Pregunta PRG-003: la estacion EST-09 no existe en el contenido',
        'Pregunta PRG-004: "dificultad" debe ser facil, medio o dificil',
        'Pregunta PRG-005: debe tener exactamente una opcion correcta',
        'Dificultad facil: tiene 19 preguntas y necesita al menos 20',
      ]),
    );
  });

  it('rechaza menos de 3 o más de 4 opciones, opciones repetidas y textos vacíos', () => {
    const banco = bancoValido();
    banco.preguntas[0].opciones = banco.preguntas[0].opciones.slice(0, 2);
    banco.preguntas[1].opciones[2].texto = banco.preguntas[1].opciones[1].texto;
    banco.preguntas[2].fuente = '  ';
    const resultado = validarBanco(banco);
    const errores = resultado.valido ? [] : resultado.errores;
    expect(errores).toEqual(
      expect.arrayContaining([
        'Pregunta PRG-001: debe tener 3 o 4 opciones',
        'Pregunta PRG-002: opciones repetidas',
        'Pregunta PRG-003: falta "fuente"',
      ]),
    );
  });

  it('rechaza lo que no es un banco', () => {
    expect(validarBanco(null).valido).toBe(false);
    expect(validarBanco({ version: 1 }).valido).toBe(false);
  });
});

describe('preguntasDisponibles y cantidadesDisponibles', () => {
  it('filtra por dificultad y por estación o todo el recorrido', () => {
    const banco = bancoValido();
    expect(preguntasDisponibles(banco, ALCANCE_TODAS, 'medio')).toHaveLength(20);
    const est1 = preguntasDisponibles(banco, 'EST-01', 'medio');
    expect(est1).toHaveLength(10);
    expect(est1.every((p) => p.estacion === 'EST-01' && p.dificultad === 'medio')).toBe(true);
  });

  it('ofrece solo las cantidades que alcanzan (5, 10, 15, 20)', () => {
    expect(cantidadesDisponibles(4)).toEqual([]);
    expect(cantidadesDisponibles(7)).toEqual([5]);
    expect(cantidadesDisponibles(15)).toEqual([5, 10, 15]);
    expect(cantidadesDisponibles(40)).toEqual([5, 10, 15, 20]);
  });
});

describe('armarQuiz', () => {
  const disponibles = preguntasDisponibles(bancoValido(), ALCANCE_TODAS, 'facil');

  it('entrega la cantidad pedida, sin repetir, con la correcta bien indicada tras mezclar', () => {
    const quiz = armarQuiz(disponibles, 10, { aleatorio: semilla(7) });
    expect(quiz).toHaveLength(10);
    expect(new Set(quiz.map((p) => p.codigo)).size).toBe(10);
    for (const p of quiz) {
      const numero = Number(p.codigo.slice(4));
      expect(p.opciones[p.correcta]).toBe(`Correcta ${numero}`);
      expect(p.opciones).toHaveLength(3);
    }
  });

  it('con otra semilla sale otro orden (al azar)', () => {
    const a = armarQuiz(disponibles, 10, { aleatorio: semilla(1) }).map((p) => p.codigo);
    const b = armarQuiz(disponibles, 10, { aleatorio: semilla(99) }).map((p) => p.codigo);
    expect(a).not.toEqual(b);
  });

  it('prefiere las preguntas no vistas: dos quizzes de 10 sobre 20 no repiten ninguna', () => {
    const primero = armarQuiz(disponibles, 10, { aleatorio: semilla(3) }).map((p) => p.codigo);
    const recientes = new Set(registrarVistas([], primero));
    const segundo = armarQuiz(disponibles, 10, { aleatorio: semilla(4), recientes }).map(
      (p) => p.codigo,
    );
    expect(segundo.filter((c) => primero.includes(c))).toEqual([]);
  });

  it('si no hay tantas preguntas entrega las que hay', () => {
    expect(armarQuiz(disponibles.slice(0, 3), 5)).toHaveLength(3);
  });

  it('no muta el banco', () => {
    const copia = JSON.stringify(disponibles);
    armarQuiz(disponibles, 20, { aleatorio: semilla(5) });
    expect(JSON.stringify(disponibles)).toBe(copia);
  });
});

describe('pistas (comodín «Pista del guía»)', () => {
  it('validarBanco exige pista, de hasta 120 caracteres y sin el texto de la opción correcta', () => {
    const banco = bancoValido();
    const [sinPista, larga, conRespuesta] = banco.preguntas;
    (sinPista as Partial<PreguntaBanco>).pista = undefined;
    larga.pista = 'a'.repeat(LARGO_MAXIMO_PISTA + 1);
    conRespuesta.pista = `Piensa en la ${conRespuesta.opciones[0].texto.toLowerCase()}.`;
    const resultado = validarBanco(banco);
    expect(resultado.valido).toBe(false);
    const errores = resultado.valido ? [] : resultado.errores;
    expect(errores).toEqual(
      expect.arrayContaining([
        'Pregunta PRG-001: falta "pista"',
        'Pregunta PRG-002: "pista" supera 120 caracteres',
        'Pregunta PRG-003: "pista" contiene el texto de la opcion correcta',
      ]),
    );
  });

  it('validarBanco acepta pistas_desafio válidas y rechaza estaciones desconocidas o pistas vacías', () => {
    const bien = { ...bancoValido(), pistas_desafio: { 'EST-01': 'Mira el texto.' } };
    expect(validarBanco(bien, ['EST-01', 'EST-02'])).toMatchObject({ valido: true });
    const mal = { ...bancoValido(), pistas_desafio: { 'EST-09': 'Hola', 'EST-01': '' } };
    const resultado = validarBanco(mal, ['EST-01', 'EST-02']);
    expect(resultado.valido ? [] : resultado.errores).toEqual([
      'pistas_desafio: la estacion EST-09 no existe en el contenido',
      'pistas_desafio EST-01: la pista debe tener entre 1 y 120 caracteres',
    ]);
  });

  it('armarQuiz lleva la pista de cada pregunta', () => {
    const disponibles = bancoValido().preguntas.slice(0, 5);
    const quiz = armarQuiz(disponibles, 5, { aleatorio: semilla(2) });
    for (const p of quiz) {
      expect(p.pista).toBe(disponibles.find((d) => d.codigo === p.codigo)?.pista);
    }
  });

  it('pistaDesafioEn lee pistas_desafio y devuelve null si la estación no tiene', () => {
    const banco = { ...bancoValido(), pistas_desafio: { 'EST-01': 'Mira el texto.' } };
    expect(pistaDesafioEn(banco, 'EST-01')).toBe('Mira el texto.');
    expect(pistaDesafioEn(banco, 'EST-08')).toBeNull();
    expect(pistaDesafioEn(bancoValido(), 'EST-01')).toBeNull();
  });

  it('pistaDesafio usa el banco empaquetado: EST-01 tiene pista y EST-08 (guiada) no', () => {
    const pista = pistaDesafio('EST-01');
    expect(typeof pista).toBe('string');
    expect(pista!.length).toBeGreaterThan(0);
    expect(pista!.length).toBeLessThanOrEqual(LARGO_MAXIMO_PISTA);
    expect(pistaDesafio('EST-08')).toBeNull();
  });
});

describe('utilidades', () => {
  it('mezclar conserva los elementos', () => {
    expect(mezclar([1, 2, 3, 4, 5], semilla(2)).sort()).toEqual([1, 2, 3, 4, 5]);
  });

  it('registrarVistas recuerda las últimas sin repetir y respeta el máximo', () => {
    expect(registrarVistas(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(registrarVistas(['a', 'b', 'c'], ['d'], 3)).toEqual(['b', 'c', 'd']);
  });

  it('textoPuntaje', () => {
    expect(textoPuntaje(7, 10)).toBe('7 de 10 correctas');
    expect(textoPuntaje(1, 1)).toBe('1 de 1 correcta');
  });
});
