import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import contenido from '../../../contenido/contenido_real.json';
import banco from '../../../contenido/banco_preguntas.json';
import { AVES, FUENTES_GUIA_AVES, NOMBRE_GRUPO_AVE } from '@/dominio/guiaAves';
import { GUIAS_ESTACION } from '@/dominio/guias/todas';
import {
  CATEGORIAS_GUIA,
  GUIA_SERVICIOS,
  OFICINAS_INFORMACION,
  filtrarGuia,
} from '@/dominio/guiaServicios';
import { FESTIVIDADES_MAPA, PUNTOS_MAPA, SERVICIOS_MAPA } from '@/dominio/puntosMapa';
import { enIngles, textoEnIngles, tieneTraduccion } from './traduccion';
import textosEstaciones105 from './pruebas/textosEstaciones105.json';

function textosDeGuia(g: (typeof GUIAS_ESTACION)[number]): (string | null)[] {
  return [
    g.titulo,
    g.boton,
    g.indicacion,
    g.introduccion,
    g.notaPie ?? null,
    ...g.grupos.flatMap((x) => [x.nombre, x.descripcion ?? null, x.cierre ?? null]),
    ...g.fuentes.map((f) => f.titulo),
    ...g.entradas.flatMap((e) => [
      e.titulo,
      e.subtitulo ?? null,
      e.textoAlternativo ?? null,
      ...e.secciones.flatMap((x) => [x.titulo, x.texto]),
      ...(e.datos ?? []).map((d) => d.etiqueta),
      ...(e.etiquetas ?? []),
    ]),
  ];
}

function verificar(textos: (string | null)[]) {
  const faltantes = textos.filter((t) => t && !tieneTraduccion(t));
  expect([...new Set(faltantes)]).toEqual([]);
}

it('incluye el recorrido, especies, insignias, desafíos y preguntas con opciones distintas', () => {
  const textos: (string | null)[] = [contenido.aviso, ...Object.values(banco.pistas_desafio)];
  for (const e of contenido.estaciones) textos.push(e.nombre, e.tema, e.texto, e.texto_alternativo);
  for (const e of contenido.especies)
    textos.push(
      e.nombre_comun,
      e.estado_conservacion,
      e.descripcion,
      e.lugar_observacion,
      e.texto_alternativo,
    );
  for (const i of contenido.insignias) textos.push(i.nombre, i.descripcion);
  for (const p of [...banco.preguntas, ...contenido.estaciones.map((e) => e.desafio)]) {
    if (!p) continue;
    textos.push(p.enunciado, p.retroalimentacion, ...p.opciones.map((o) => o.texto));
    if ('pista' in p) {
      textos.push(p.pista);
      const respuesta = p.opciones.find((o) => o.es_correcta)!;
      expect(textoEnIngles(p.pista).toLowerCase()).not.toContain(
        textoEnIngles(respuesta.texto).toLowerCase(),
      );
      expect(textoEnIngles('Pista del guía: ' + p.pista)).toBe(
        'Guide’s hint: ' + textoEnIngles(p.pista),
      );
    }
    expect(new Set(p.opciones.map((o) => textoEnIngles(o.texto).toLowerCase())).size).toBe(
      p.opciones.length,
    );
  }
  verificar(textos);
});

// RN01: la visita abierta sigue leyendo el texto original aunque se instale la versión 106.
it.each(Object.entries(textosEstaciones105))(
  'mantiene en inglés %s en una visita iniciada con la versión 105',
  (_, texto) => {
    expect(tieneTraduccion(texto)).toBe(true);
    expect(textoEnIngles(texto)).not.toBe(texto);
  },
);

it('cubre las fichas de aves, las de destino y los servicios', () => {
  verificar([
    FUENTES_GUIA_AVES,
    ...Object.values(NOMBRE_GRUPO_AVE),
    ...AVES.flatMap((a) => [a.nombreComun, a.uicn, a.descripcion, a.imagen.textoAlternativo]),
    ...GUIAS_ESTACION.flatMap(textosDeGuia),
    ...[...PUNTOS_MAPA, ...SERVICIOS_MAPA].flatMap((p) => [p.nombre, p.descripcion, ...p.datos]),
    ...FESTIVIDADES_MAPA.flatMap((f) => [f.nombre, f.mes]),
    ...CATEGORIAS_GUIA,
    ...GUIA_SERVICIOS.map((s) => s.rubro),
    ...OFICINAS_INFORMACION.map((o) => o.nombre),
  ]);
  expect(
    filtrarGuia(GUIA_SERVICIOS, { texto: 'cabin', categoria: null, comuna: null }, enIngles).length,
  ).toBeGreaterThan(0);
});

it('detecta textos estáticos nuevos en JSX, controles y etiquetas de accesibilidad', () => {
  const textos: string[] = [];
  function revisar(n: ts.Node) {
    if (
      ts.isJsxText(n) ||
      (ts.isStringLiteral(n) &&
        ((ts.isJsxAttribute(n.parent) &&
          /^(titulo|texto|etiqueta|placeholder|mensaje|accessibilityLabel|accessibilityHint)$/.test(
            n.parent.name.getText(),
          )) ||
          (ts.isCallExpression(n.parent) && n.parent.expression.getText() === 'traducir')))
    ) {
      const texto = n.text.trim().replace(/\s+/g, ' ');
      if (/[a-záéíóúñ]/i.test(texto)) textos.push(texto);
    }
    ts.forEachChild(n, revisar);
  }
  for (const dir of ['app', 'ui']) {
    const raiz = join(__dirname, '..', dir);
    for (const ruta of readdirSync(raiz, { recursive: true, encoding: 'utf8' })) {
      if (!ruta.endsWith('.tsx') || ruta.endsWith('.test.tsx')) continue;
      revisar(
        ts.createSourceFile(
          ruta,
          readFileSync(join(raiz, ruta), 'utf8'),
          ts.ScriptTarget.Latest,
          true,
        ),
      );
    }
  }
  verificar(textos);
});

it('mantiene intacto un texto nuevo y traduce cantidades, fechas y etiquetas compuestas', () => {
  expect(textoEnIngles('Pregunta nueva del panel. Flora local.')).toBe(
    'Pregunta nueva del panel. Flora local.',
  );
  expect(
    textoEnIngles(
      'Estación 2 · Flora local. Elige tu modo y cuántas preguntas responder. Tu mejor marca: 2 de 3 plumas.',
    ),
  ).toBe(
    'Station 2 · Local plants. Choose your mode and number of questions. Personal best: 2 of 3 feathers.',
  );
  expect(textoEnIngles('2 de 3 correctas · mejor corriente: 2')).toBe(
    '2 of 3 correct · best streak: 2',
  );
  expect(textoEnIngles('ESTACIÓN 03')).toBe('STATION 03');
  expect(enIngles('Estación 2 · Flora local')).toBe('Station 2 · Local plants');
  expect(enIngles('Visita del 12 de marzo de 2026')).toBe('Visited on March 12, 2026');
  expect(enIngles('2 de 8 sellos')).toBe('2 of 8 stamps');
  expect(enIngles('La respuesta correcta es la A: Evaporación.')).toBe(
    'The correct answer is A: Evaporation.',
  );
});
