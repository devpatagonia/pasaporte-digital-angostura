import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { validarContenido } from './contenido';

// Las mutaciones de prueba recorren el JSON libremente; el validador recibe `unknown`.
type Json = Record<string, any>;

function contenidoBase(): Json {
  const ruta = resolve(__dirname, '../../../contenido/contenido_prueba.json');
  return JSON.parse(readFileSync(ruta, 'utf8')) as Json;
}

function errores(modificar: (c: Json) => void): string[] {
  const contenido = contenidoBase();
  modificar(contenido);
  const resultado = validarContenido(contenido);
  return resultado.valido ? [] : resultado.errores;
}

describe('validarContenido (03_contenido.md)', () => {
  it('acepta el contenido de prueba: 8 estaciones, 14 especies, 7 desafios, 4 insignias', () => {
    const resultado = validarContenido(contenidoBase());
    expect(resultado.valido).toBe(true);
    if (resultado.valido) {
      const { estaciones, especies, insignias } = resultado.contenido;
      expect(estaciones).toHaveLength(8);
      expect(especies).toHaveLength(14);
      expect(estaciones.filter((e) => e.desafio !== null)).toHaveLength(7);
      expect(insignias).toHaveLength(4);
    }
  });

  it('textos provisionales de estacion marcados [PRUEBA] (CLAUDE.md)', () => {
    const { estaciones } = contenidoBase() as { estaciones: Json[] };
    for (const estacion of estaciones) {
      for (const campo of ['tema', 'texto', 'fuente']) {
        expect(estacion[campo]).toMatch(/^\[PRUEBA\] /);
      }
    }
  });

  it('rechaza lo que no es objeto o le faltan listas', () => {
    expect(validarContenido(null)).toEqual({
      valido: false,
      errores: ['El contenido debe ser un objeto JSON'],
    });
    expect(validarContenido([]).valido).toBe(false);
    expect(errores((c) => delete c.estaciones)).toContain('"estaciones" debe ser una lista');
    expect(errores((c) => (c.especies = {}))).toContain('"especies" debe ser una lista');
    expect(errores((c) => (c.insignias = 'x'))).toContain('"insignias" debe ser una lista');
    expect(errores((c) => (c.version = { numero: 0 }))).toContain(
      '"version.numero" debe ser un entero mayor que 0',
    );
  });

  describe('codigos y orden', () => {
    it('codigo con formato EST-NN', () => {
      expect(errores((c) => (c.estaciones[0].codigo = 'E-1'))).toEqual([
        'Estacion 1: "codigo" debe tener formato EST-NN',
      ]);
    });

    it('codigos unicos', () => {
      expect(errores((c) => (c.estaciones[1].codigo = 'EST-01'))).toEqual([
        'Estacion 2: codigo "EST-01" repetido',
      ]);
    });

    it('ordenes 1..N sin repetir', () => {
      expect(errores((c) => (c.estaciones[1].orden = 1))).toEqual([
        'Los "orden" deben ser 1..8 sin repetir',
      ]);
      expect(errores((c) => (c.estaciones[7].orden = 9))).toEqual([
        'Los "orden" deben ser 1..8 sin repetir',
      ]);
      expect(errores((c) => (c.estaciones[0].orden = 0))).toContain(
        'Estacion 1: "orden" debe ser un entero mayor que 0',
      );
    });

    it('lista de estaciones no vacia', () => {
      expect(errores((c) => (c.estaciones = []))).toContain('"estaciones" no puede estar vacia');
    });
  });

  describe('desafios', () => {
    it('entre 3 y 4 opciones', () => {
      expect(errores((c) => c.estaciones[0].desafio.opciones.pop())).toEqual([
        'Estacion 1 desafio: debe tener entre 3 y 4 opciones (tiene 2)',
      ]);
      expect(
        errores((c) =>
          c.estaciones[0].desafio.opciones.push(
            { orden: 4, texto: 'D', es_correcta: false },
            { orden: 5, texto: 'E', es_correcta: false },
          ),
        ),
      ).toEqual(['Estacion 1 desafio: debe tener entre 3 y 4 opciones (tiene 5)']);
      expect(
        errores((c) =>
          c.estaciones[0].desafio.opciones.push({ orden: 4, texto: 'D', es_correcta: false }),
        ),
      ).toEqual([]);
    });

    describe('orden de las opciones (clave estable de los eventos, parte 5b)', () => {
      it('falta orden → no se instala', () => {
        expect(errores((c) => delete c.estaciones[0].desafio.opciones[1].orden)).toEqual([
          'Estacion 1 desafio opcion 2: "orden" debe ser un entero mayor que 0',
        ]);
        expect(errores((c) => (c.estaciones[0].desafio.opciones[1].orden = '2'))).toEqual([
          'Estacion 1 desafio opcion 2: "orden" debe ser un entero mayor que 0',
        ]);
      });

      it('orden repetido o fuera de 1..N → no se instala', () => {
        expect(errores((c) => (c.estaciones[2].desafio.opciones[2].orden = 1))).toEqual([
          'Estacion 3 desafio: los "orden" de las opciones deben ser 1..3 sin repetir',
        ]);
        expect(errores((c) => (c.estaciones[2].desafio.opciones[2].orden = 7))).toEqual([
          'Estacion 3 desafio: los "orden" de las opciones deben ser 1..3 sin repetir',
        ]);
      });

      it('el orden no tiene que coincidir con la posicion en la lista', () => {
        expect(
          errores((c) => {
            const [a, b] = c.estaciones[0].desafio.opciones;
            [a.orden, b.orden] = [b.orden, a.orden];
          }),
        ).toEqual([]);
      });
    });

    it('exactamente una correcta', () => {
      expect(errores((c) => (c.estaciones[0].desafio.opciones[1].es_correcta = true))).toEqual([
        'Estacion 1 desafio: debe tener exactamente una opcion correcta (tiene 2)',
      ]);
      expect(errores((c) => (c.estaciones[0].desafio.opciones[0].es_correcta = false))).toEqual([
        'Estacion 1 desafio: debe tener exactamente una opcion correcta (tiene 0)',
      ]);
    });

    it('estructura de desafio y opciones', () => {
      expect(errores((c) => (c.estaciones[0].desafio = 'x'))).toEqual([
        'Estacion 1: "desafio" debe ser un objeto o null',
      ]);
      expect(errores((c) => (c.estaciones[0].desafio.opciones = null))).toEqual([
        'Estacion 1 desafio: "opciones" debe ser una lista',
      ]);
      expect(errores((c) => (c.estaciones[0].desafio.opciones[2] = 'x'))).toContain(
        'Estacion 1 desafio opcion 3: debe ser un objeto',
      );
      expect(errores((c) => (c.estaciones[0].desafio.opciones[2].es_correcta = 'no'))).toContain(
        'Estacion 1 desafio opcion 3: "es_correcta" debe ser true o false',
      );
      expect(errores((c) => (c.estaciones[0].desafio.enunciado = ' '))).toEqual([
        'Estacion 1 desafio: "enunciado" debe ser un texto no vacio',
      ]);
    });
  });

  describe('especies', () => {
    it('toda especie referenciada existe', () => {
      expect(errores((c) => c.estaciones[0].especies.push('ESP-99'))).toEqual([
        'Estacion 1: la especie "ESP-99" no existe en "especies"',
      ]);
    });

    it('sin especies repetidas en una estacion ni claves repetidas', () => {
      expect(errores((c) => (c.estaciones[0].especies = ['ESP-01', 'ESP-01', 'ESP-02']))).toEqual([
        'Estacion 1: la especie "ESP-01" esta repetida en la estacion',
      ]);
      expect(errores((c) => (c.especies[1].clave = 'ESP-01'))).toEqual(
        expect.arrayContaining(['Especie 2: clave "ESP-01" repetida']),
      );
    });

    const SHA_PRUEBA = 'a'.repeat(64);
    const limpiarImagenes = (c: Json) => {
      c.imagenes = [];
      for (const est of c.estaciones as Json[]) {
        est.imagen = null;
        est.licencia_imagen = null;
        est.origen_imagen = null;
        est.texto_alternativo = null;
      }
      for (const esp of c.especies as Json[]) {
        esp.imagen = null;
        esp.licencia_imagen = null;
        esp.origen_imagen = null;
        esp.texto_alternativo = null;
      }
    };
    const erroresSinImagenes = (modificar: (c: Json) => void) =>
      errores((c) => {
        limpiarImagenes(c);
        modificar(c);
      });
    const agregarImagen = (c: Json, destino: Json) => {
      c.imagenes = [{ sha256: SHA_PRUEBA, tamano_bytes: 1234, tipo_mime: 'image/png' }];
      destino.imagen = SHA_PRUEBA;
      destino.licencia_imagen = 'CC BY 4.0';
      destino.origen_imagen = 'Equipo Angostura';
      destino.texto_alternativo = 'Ilustracion de prueba';
    };

    it('imagen de especie exige SHA-256 valido, metadatos completos y entrada en manifiesto', () => {
      expect(erroresSinImagenes((c) => (c.especies[0].imagen = 'esp01.webp'))).toEqual([
        'Especie 1: "imagen" debe ser un SHA-256 valido (64 hex minusculas)',
      ]);
      expect(
        erroresSinImagenes((c) => {
          c.imagenes = [{ sha256: SHA_PRUEBA, tamano_bytes: 1234, tipo_mime: 'image/png' }];
          c.especies[0].imagen = SHA_PRUEBA;
        }),
      ).toEqual([
        'Especie 1: tiene imagen pero no "licencia_imagen"',
        'Especie 1: tiene imagen pero no "origen_imagen"',
        'Especie 1: tiene imagen pero no "texto_alternativo"',
      ]);
      expect(erroresSinImagenes((c) => agregarImagen(c, c.especies[0]))).toEqual([]);
    });

    it('imagen de estacion exige licencia, origen, texto_alternativo y manifiesto', () => {
      expect(
        erroresSinImagenes((c) => {
          c.imagenes = [{ sha256: SHA_PRUEBA, tamano_bytes: 1234, tipo_mime: 'image/webp' }];
          c.estaciones[0].imagen = SHA_PRUEBA;
          c.estaciones[0].licencia_imagen = '   ';
          c.estaciones[0].origen_imagen = 'Equipo';
          c.estaciones[0].texto_alternativo = 'Vista';
        }),
      ).toEqual(['Estacion 1: tiene imagen pero no "licencia_imagen"']);
      expect(
        erroresSinImagenes((c) => {
          c.estaciones[0].imagen = SHA_PRUEBA;
          c.estaciones[0].licencia_imagen = 'CC BY 4.0';
          c.estaciones[0].origen_imagen = 'Equipo';
          c.estaciones[0].texto_alternativo = 'Vista';
        }),
      ).toEqual([`Estacion 1: la imagen "${SHA_PRUEBA}" no existe en "imagenes"`]);
      expect(erroresSinImagenes((c) => agregarImagen(c, c.estaciones[0]))).toEqual([]);
    });

    it.each(['licencia_imagen', 'origen_imagen', 'texto_alternativo'])(
      '%s acepta 200 caracteres Unicode y rechaza 201',
      (campo) => {
        const modificar = (letras: number) => (c: Json) => {
          agregarImagen(c, c.estaciones[0]);
          c.estaciones[0][campo] = 'a'.repeat(letras) + '\u{20BB7}';
        };
        expect(erroresSinImagenes(modificar(199))).toEqual([]);
        expect(erroresSinImagenes(modificar(200))).toEqual([
          `Estacion 1: "${campo}" no puede superar 200 caracteres`,
        ]);
      },
    );

    it('cuenta los caracteres Unicode de los demás campos con tope', () => {
      const modificar = (letras: number) => (c: Json) => {
        c.estaciones[0].nombre = 'a'.repeat(79 + letras) + '\u{20BB7}';
        c.especies[0].lugar_observacion = 'a'.repeat(199 + letras) + '\u{20BB7}';
      };
      expect(erroresSinImagenes(modificar(0))).toEqual([]);
      expect(erroresSinImagenes(modificar(1))).toEqual(
        expect.arrayContaining([
          'Estacion 1: "nombre" no puede superar 80 caracteres',
          'Especie 1: "lugar_observacion" no puede superar 200 caracteres',
        ]),
      );
    });

    it('manifiesto imagenes rechaza duplicados, huerfanas, MIME prohibido y tamano > 300 KB', () => {
      expect(
        erroresSinImagenes((c) => {
          c.imagenes = [{ sha256: SHA_PRUEBA, tamano_bytes: 1234, tipo_mime: 'image/png' }];
        }),
      ).toEqual([
        `Imagen "${SHA_PRUEBA}" en "imagenes" no esta referenciada por ninguna estacion ni especie`,
      ]);
      expect(
        erroresSinImagenes((c) => {
          agregarImagen(c, c.estaciones[0]);
          c.imagenes[0].tipo_mime = 'image/gif';
        }),
      ).toEqual([
        'Imagen 1: "tipo_mime" debe ser image/jpeg, image/webp o image/png',
        `Estacion 1: la imagen "${SHA_PRUEBA}" no existe en "imagenes"`,
      ]);
      expect(
        erroresSinImagenes((c) => {
          agregarImagen(c, c.estaciones[0]);
          c.imagenes[0].tamano_bytes = 307201;
        }),
      ).toEqual([
        'Imagen 1: "tamano_bytes" debe ser un entero entre 1 y 307200',
        `Estacion 1: la imagen "${SHA_PRUEBA}" no existe en "imagenes"`,
      ]);
      expect(
        erroresSinImagenes((c) => {
          agregarImagen(c, c.estaciones[0]);
          c.imagenes.push({ sha256: SHA_PRUEBA, tamano_bytes: 1234, tipo_mime: 'image/png' });
        }),
      ).toEqual([`Imagen 2: sha256 "${SHA_PRUEBA}" repetido en "imagenes"`]);
    });

    it('estacion sin imagen: licencia null u omitida se acepta', () => {
      expect(erroresSinImagenes((c) => (c.estaciones[0].licencia_imagen = null))).toEqual([]);
      expect(erroresSinImagenes((c) => delete c.estaciones[0].licencia_imagen)).toEqual([]);
    });

    it('especie antigua sin imagen admite licencia omitida, pero rechaza una licencia suelta', () => {
      expect(erroresSinImagenes((c) => delete c.especies[0].licencia_imagen)).toEqual([]);
      expect(erroresSinImagenes((c) => (c.especies[0].licencia_imagen = 'CC BY 4.0'))).toEqual([
        'Especie 1: no tiene imagen pero declara "licencia_imagen"',
      ]);
    });

    it.each(['', '   '])('imagen %p (vacia) se rechaza en estacion y en especie', (vacia) => {
      expect(erroresSinImagenes((c) => (c.estaciones[0].imagen = vacia))).toEqual([
        'Estacion 1: "imagen" no puede ser un texto vacio (usa null si no hay imagen)',
      ]);
      expect(erroresSinImagenes((c) => (c.especies[0].imagen = vacia))).toEqual([
        'Especie 1: "imagen" no puede ser un texto vacio (usa null si no hay imagen)',
      ]);
    });

    it('imagen vacia se rechaza aunque traiga licencia', () => {
      expect(
        erroresSinImagenes((c) => {
          c.estaciones[0].imagen = '';
          c.estaciones[0].licencia_imagen = 'CC BY 4.0';
          c.especies[0].imagen = ' ';
          c.especies[0].licencia_imagen = 'CC BY 4.0';
        }),
      ).toEqual([
        'Especie 1: "imagen" no puede ser un texto vacio (usa null si no hay imagen)',
        'Estacion 1: "imagen" no puede ser un texto vacio (usa null si no hay imagen)',
      ]);
    });

    it('imagen null o con SHA-256 valido en manifiesto sigue aceptandose', () => {
      expect(
        erroresSinImagenes((c) => {
          c.estaciones[0].imagen = null;
          agregarImagen(c, c.especies[0]);
        }),
      ).toEqual([]);
    });

    it('imagen y metadatos de estacion deben ser texto o null', () => {
      expect(erroresSinImagenes((c) => (c.estaciones[0].imagen = 7))).toEqual([
        'Estacion 1: "imagen" debe ser texto o null',
      ]);
      expect(erroresSinImagenes((c) => (c.estaciones[0].licencia_imagen = 7))).toEqual([
        'Estacion 1: "licencia_imagen" debe ser texto o null',
        'Estacion 1: no tiene imagen pero declara "licencia_imagen"',
      ]);
      expect(erroresSinImagenes((c) => (c.estaciones[0].origen_imagen = 7))).toEqual([
        'Estacion 1: "origen_imagen" debe ser texto o null',
        'Estacion 1: no tiene imagen pero declara "origen_imagen"',
      ]);
      expect(erroresSinImagenes((c) => (c.estaciones[0].texto_alternativo = 7))).toEqual([
        'Estacion 1: "texto_alternativo" debe ser texto o null',
        'Estacion 1: no tiene imagen pero declara "texto_alternativo"',
      ]);
    });

    describe('grupo (flora | fauna)', () => {
      it('el contenido de prueba trae grupo en las 14 especies, 7 de flora y 7 de fauna', () => {
        const { especies } = contenidoBase() as { especies: Json[] };
        const grupos = especies.map((e) => e.grupo);
        expect(grupos.filter((g) => g === 'flora')).toHaveLength(7);
        expect(grupos.filter((g) => g === 'fauna')).toHaveLength(7);
      });

      it('las especies de Flora local son flora y las de Fauna local son fauna', () => {
        const { estaciones, especies } = contenidoBase() as {
          estaciones: Json[];
          especies: Json[];
        };
        const grupoDe = (clave: string) => especies.find((e) => e.clave === clave)?.grupo;
        const flora = estaciones.find((e) => e.nombre === 'Flora local');
        const fauna = estaciones.find((e) => e.nombre === 'Fauna local');
        expect(flora?.especies.map(grupoDe)).toEqual(['flora', 'flora']);
        expect(fauna?.especies.map(grupoDe)).toEqual(['fauna', 'fauna']);
      });

      it.each([undefined, null])('grupo %p (faltante) se rechaza', (valor) => {
        expect(
          errores((c) => {
            if (valor === undefined) delete c.especies[2].grupo;
            else c.especies[2].grupo = valor;
          }),
        ).toEqual(['Especie 3: falta "grupo" (debe ser "flora" o "fauna")']);
      });

      it.each([
        ['hongo', '"hongo"'],
        ['Flora', '"Flora"'],
        ['', '""'],
        [1, '1'],
      ])('grupo %p se rechaza con mensaje claro', (valor, recibido) => {
        expect(errores((c) => (c.especies[0].grupo = valor))).toEqual([
          `Especie 1: "grupo" debe ser "flora" o "fauna" (se recibio ${recibido})`,
        ]);
      });
    });

    it('toda especie aparece en al menos una estacion (si no, nunca se descubriria)', () => {
      expect(errores((c) => (c.estaciones[1].especies = ['ESP-03']))).toEqual([
        'Especie 4: "ESP-04" no aparece en ninguna estacion (no se podria descubrir)',
      ]);
    });

    it('una especie puede repetirse en dos estaciones', () => {
      expect(errores((c) => c.estaciones[1].especies.push('ESP-01'))).toEqual([]);
    });

    it('campos obligatorios de especie', () => {
      expect(errores((c) => (c.especies[0].nombre_cientifico = ''))).toEqual([
        'Especie 1: "nombre_cientifico" debe ser un texto no vacio',
      ]);
      expect(errores((c) => (c.especies[0].lugar_observacion = 5))).toEqual([
        'Especie 1: "lugar_observacion" debe ser texto o null',
      ]);
    });
  });

  describe('posiciones y otros campos de estacion', () => {
    it.each([
      ['pos_x', -1],
      ['pos_x', 100.5],
      ['pos_y', 101],
      ['pos_y', '50'],
    ])('%s = %p fuera de 0..100', (campo, valor) => {
      expect(errores((c) => (c.estaciones[2][campo] = valor))).toEqual([
        `Estacion 3: "${campo}" debe estar entre 0 y 100`,
      ]);
    });

    it('acepta los extremos 0 y 100', () => {
      expect(
        errores((c) => {
          c.estaciones[2].pos_x = 0;
          c.estaciones[2].pos_y = 100;
        }),
      ).toEqual([]);
    });

    it('autoguiada booleana y especies como lista', () => {
      expect(errores((c) => (c.estaciones[0].autoguiada = 1))).toEqual([
        'Estacion 1: "autoguiada" debe ser true o false',
      ]);
      expect(errores((c) => (c.estaciones[0].especies = 'ESP-01'))).toContain(
        'Estacion 1: "especies" debe ser una lista',
      );
    });
  });

  describe('insignias', () => {
    it('tipo de regla y umbral validos', () => {
      expect(errores((c) => (c.insignias[0].tipo_regla = 'ranking'))).toEqual([
        'Insignia 1: "tipo_regla" no es valido',
      ]);
      expect(errores((c) => (c.insignias[0].umbral = 0))).toEqual([
        'Insignia 1: "umbral" debe ser un entero mayor que 0',
      ]);
    });

    it('recorrido_completo con umbral = total de estaciones', () => {
      expect(errores((c) => (c.insignias[3].umbral = 7))).toEqual([
        'Insignia 4: "recorrido_completo" debe tener umbral igual al total de estaciones (8)',
      ]);
    });

    describe('tipos de la version 104 (rondas del desafio)', () => {
      // contenido_prueba.json: 8 estaciones, 7 con desafio (EST-08 sin desafio).
      const conRegla = (tipo: string, umbral: number) => (c: Json) => {
        c.insignias[0].tipo_regla = tipo;
        c.insignias[0].umbral = umbral;
      };

      it('rondas_superadas: 1 a estaciones con desafio', () => {
        expect(errores(conRegla('rondas_superadas', 1))).toEqual([]);
        expect(errores(conRegla('rondas_superadas', 7))).toEqual([]);
        expect(errores(conRegla('rondas_superadas', 8))).toEqual([
          'Insignia 1: "rondas_superadas" debe tener umbral entre 1 y las estaciones con desafio (7)',
        ]);
        expect(errores(conRegla('rondas_superadas', 0))).toEqual([
          'Insignia 1: "umbral" debe ser un entero mayor que 0',
        ]);
      });

      it('plumas_obtenidas: 1 a 3 por estacion con desafio', () => {
        expect(errores(conRegla('plumas_obtenidas', 1))).toEqual([]);
        expect(errores(conRegla('plumas_obtenidas', 21))).toEqual([]);
        expect(errores(conRegla('plumas_obtenidas', 22))).toEqual([
          'Insignia 1: "plumas_obtenidas" debe tener umbral entre 1 y 3 por estacion con desafio (21)',
        ]);
      });

      it('el limite baja si una estacion pierde su desafio', () => {
        expect(
          errores((c) => {
            conRegla('rondas_superadas', 7)(c);
            c.estaciones[0].desafio = null;
          }),
        ).toEqual([
          'Insignia 1: "rondas_superadas" debe tener umbral entre 1 y las estaciones con desafio (6)',
        ]);
        expect(
          errores((c) => {
            conRegla('plumas_obtenidas', 19)(c);
            c.estaciones[0].desafio = null;
          }),
        ).toEqual([
          'Insignia 1: "plumas_obtenidas" debe tener umbral entre 1 y 3 por estacion con desafio (18)',
        ]);
      });
    });

    describe('tipos de la version 105 (Fase B del juego)', () => {
      const conRegla = (tipo: string, umbral: number) => (c: Json) => {
        c.insignias[0].tipo_regla = tipo;
        c.insignias[0].umbral = umbral;
      };

      it('vuelo_perfecto: 1 a estaciones con desafio', () => {
        expect(errores(conRegla('vuelo_perfecto', 1))).toEqual([]);
        expect(errores(conRegla('vuelo_perfecto', 7))).toEqual([]);
        expect(errores(conRegla('vuelo_perfecto', 8))).toEqual([
          'Insignia 1: "vuelo_perfecto" debe tener umbral entre 1 y las estaciones con desafio (7)',
        ]);
        expect(errores(conRegla('vuelo_perfecto', 0))).toEqual([
          'Insignia 1: "umbral" debe ser un entero mayor que 0',
        ]);
      });

      it('racha_maxima: 1 a 20', () => {
        expect(errores(conRegla('racha_maxima', 1))).toEqual([]);
        expect(errores(conRegla('racha_maxima', 20))).toEqual([]);
        expect(errores(conRegla('racha_maxima', 21))).toEqual([
          'Insignia 1: "racha_maxima" debe tener umbral entre 1 y 20',
        ]);
      });

      it('gran_travesia: umbral = 1', () => {
        expect(errores(conRegla('gran_travesia', 1))).toEqual([]);
        expect(errores(conRegla('gran_travesia', 2))).toEqual([
          'Insignia 1: "gran_travesia" debe tener umbral igual a 1',
        ]);
      });
    });

    it('codigo INS-NN obligatorio (clave estable de los eventos, parte 5b)', () => {
      expect(errores((c) => delete c.insignias[1].codigo)).toEqual([
        'Insignia 2: "codigo" debe tener formato INS-NN',
      ]);
      expect(errores((c) => (c.insignias[1].codigo = 'INS-2'))).toEqual([
        'Insignia 2: "codigo" debe tener formato INS-NN',
      ]);
      expect(errores((c) => (c.insignias[1].codigo = 'ins-02'))).toEqual([
        'Insignia 2: "codigo" debe tener formato INS-NN',
      ]);
    });

    it('codigo unico en la version', () => {
      expect(errores((c) => (c.insignias[3].codigo = 'INS-01'))).toEqual([
        'Insignia 4: codigo "INS-01" repetido',
      ]);
    });
  });

  it('informa todos los errores a la vez', () => {
    const lista = errores((c) => {
      c.estaciones[0].codigo = 'X';
      c.estaciones[1].pos_x = 200;
      c.insignias[0].umbral = -1;
    });
    expect(lista).toHaveLength(3);
  });
});
