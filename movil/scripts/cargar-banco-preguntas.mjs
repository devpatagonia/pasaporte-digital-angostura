// Carga masiva del banco de preguntas del quiz (ampliación del desafío, 12/12/2026).
//
// Lee contenido/banco_preguntas.csv (planilla editable en Excel o LibreOffice: UTF-8, separador «;»,
// campos entre comillas dobles si llevan «;», comillas o saltos de línea), lo valida y escribe
// contenido/banco_preguntas.json y su copia byte a byte en movil/assets/contenido/ (la que empaqueta la
// app; una prueba exige que sean idénticas). Si algo falla no escribe nada y lista los errores.
//
// Columnas: codigo; estacion; dificultad; enunciado; correcta; distractor_1; distractor_2;
// distractor_3 (opcional); retroalimentacion; fuente; pista. La opción correcta va siempre en «correcta»: la
// app mezcla el orden de las opciones al armar cada quiz.
//
// «pista» (comodín «Pista del guía», 19/12/2026): una oración de hasta 120 caracteres que orienta sin decir
// la respuesta; sale solo de la retroalimentación y la fuente de esa misma pregunta. Las pistas de los
// desafíos oficiales de EST-01 a EST-07 vienen de contenido/pistas_desafios.csv (estacion;pista) y van al
// JSON como el objeto «pistas_desafio». Se valida: pista presente, ≤ 120 caracteres, que no contenga el
// texto de la opción correcta y que no diga «prueba»; cada estación autoguiada con desafío tiene su pista.
//
// Uso: npm run banco:cargar
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const RUTA_CSV = resolve(aqui, '../../contenido/banco_preguntas.csv');
const RUTA_JSON = resolve(aqui, '../../contenido/banco_preguntas.json');
const RUTA_COPIA = resolve(aqui, '../assets/contenido/banco_preguntas.json');
const RUTA_CONTENIDO = resolve(aqui, '../../contenido/contenido_real.json');
const RUTA_PISTAS_DESAFIO = resolve(aqui, '../../contenido/pistas_desafios.csv');

const COLUMNAS = [
  'codigo',
  'estacion',
  'dificultad',
  'enunciado',
  'correcta',
  'distractor_1',
  'distractor_2',
  'distractor_3',
  'retroalimentacion',
  'fuente',
  'pista',
];
const COLUMNAS_PISTAS_DESAFIO = ['estacion', 'pista'];
const LARGO_MAXIMO_PISTA = 120;
const DIFICULTADES = ['facil', 'medio', 'dificil'];
const MINIMO_POR_DIFICULTAD = 20;
const VERSION_BANCO = 1;

/** CSV con «;» (RFC 4180 con otro separador): comillas dobles, "" escapa una comilla, saltos dentro. */
export function leerCsv(texto, separador = ';') {
  const filas = [];
  let fila = [];
  let campo = '';
  let entreComillas = false;
  const limpio = texto.replace(/^﻿/, '');
  for (let i = 0; i < limpio.length; i += 1) {
    const c = limpio[i];
    if (entreComillas) {
      if (c === '"' && limpio[i + 1] === '"') {
        campo += '"';
        i += 1;
      } else if (c === '"') {
        entreComillas = false;
      } else {
        campo += c;
      }
    } else if (c === '"') {
      entreComillas = true;
    } else if (c === separador) {
      fila.push(campo);
      campo = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && limpio[i + 1] === '\n') i += 1;
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = '';
    } else {
      campo += c;
    }
  }
  if (campo !== '' || fila.length > 0) {
    fila.push(campo);
    filas.push(fila);
  }
  return filas.filter((f) => f.some((valor) => valor.trim() !== ''));
}

const normal = (texto) => texto.trim().toLocaleLowerCase('es');

/** Errores de una pista: vacía, muy larga, dice «prueba» o contiene el texto de la respuesta. */
export function erroresPista(pista, correcta) {
  const errores = [];
  if (pista.trim() === '') return ['falta «pista»'];
  if (pista.length > LARGO_MAXIMO_PISTA) {
    errores.push(`la pista tiene ${pista.length} caracteres (máximo ${LARGO_MAXIMO_PISTA})`);
  }
  if (/prueba/i.test(pista)) errores.push('la pista no puede decir «prueba»');
  if (correcta && normal(pista).includes(normal(correcta))) {
    errores.push(`la pista contiene la respuesta «${correcta}»`);
  }
  return errores;
}

function leerPistasDesafio(contenido, errores) {
  const [cabecera, ...datos] = leerCsv(readFileSync(RUTA_PISTAS_DESAFIO, 'utf8'));
  if (!cabecera || cabecera.map((c) => c.trim()).join(';') !== COLUMNAS_PISTAS_DESAFIO.join(';')) {
    throw new Error(
      `La primera fila de pistas_desafios.csv debe ser: ${COLUMNAS_PISTAS_DESAFIO.join(';')}`,
    );
  }
  const porEstacion = new Map(contenido.estaciones.map((e) => [e.codigo, e]));
  const pistas = {};
  datos.forEach((valores, indice) => {
    const [estacion = '', pista = ''] = valores.map((v) => v.trim());
    const lugar = `pistas_desafios.csv, fila ${indice + 2} (${estacion || 'sin estación'})`;
    if (valores.length !== COLUMNAS_PISTAS_DESAFIO.length) {
      errores.push(`${lugar}: tiene ${valores.length} columnas y deben ser 2`);
    }
    const datosEstacion = porEstacion.get(estacion);
    if (!datosEstacion) {
      errores.push(`${lugar}: la estación no está en contenido_real.json`);
      return;
    }
    if (!datosEstacion.desafio) errores.push(`${lugar}: la estación no tiene desafío`);
    if (estacion in pistas) errores.push(`${lugar}: estación repetida`);
    const correcta = datosEstacion.desafio?.opciones?.find((o) => o.es_correcta)?.texto;
    for (const error of erroresPista(pista, correcta)) errores.push(`${lugar}: ${error}`);
    pistas[estacion] = pista;
  });
  for (const estacion of contenido.estaciones) {
    if (estacion.autoguiada && estacion.desafio && !(estacion.codigo in pistas)) {
      errores.push(`pistas_desafios.csv: falta la pista del desafío de ${estacion.codigo}`);
    }
  }
  return Object.fromEntries(Object.entries(pistas).sort(([a], [b]) => a.localeCompare(b)));
}

function principal() {
  const contenido = JSON.parse(readFileSync(RUTA_CONTENIDO, 'utf8'));
  const estaciones = new Set(contenido.estaciones.map((e) => e.codigo));
  const filas = leerCsv(readFileSync(RUTA_CSV, 'utf8'));
  const [cabecera, ...datos] = filas;
  const errores = [];
  if (!cabecera || cabecera.map((c) => c.trim()).join(';') !== COLUMNAS.join(';')) {
    throw new Error(`La primera fila del CSV debe ser: ${COLUMNAS.join(';')}`);
  }

  const vistos = new Set();
  const preguntas = datos.map((valores, indice) => {
    const linea = indice + 2;
    if (valores.length !== COLUMNAS.length) {
      errores.push(
        `Fila ${linea}: tiene ${valores.length} columnas y deben ser ${COLUMNAS.length}`,
      );
    }
    const f = Object.fromEntries(COLUMNAS.map((c, i) => [c, (valores[i] ?? '').trim()]));
    const lugar = `Fila ${linea} (${f.codigo || 'sin código'})`;
    if (!/^PRG-\d{3}$/.test(f.codigo)) errores.push(`${lugar}: código con formato PRG-NNN`);
    else if (vistos.has(f.codigo)) errores.push(`${lugar}: código repetido`);
    vistos.add(f.codigo);
    if (!estaciones.has(f.estacion)) {
      errores.push(`${lugar}: la estación «${f.estacion}» no está en contenido_real.json`);
    }
    if (!DIFICULTADES.includes(f.dificultad)) {
      errores.push(`${lugar}: dificultad «${f.dificultad}» (facil, medio o dificil)`);
    }
    for (const campo of ['enunciado', 'correcta', 'distractor_1', 'distractor_2']) {
      if (f[campo] === '') errores.push(`${lugar}: falta «${campo}»`);
    }
    for (const campo of ['retroalimentacion', 'fuente']) {
      if (f[campo] === '') errores.push(`${lugar}: falta «${campo}»`);
    }
    for (const error of erroresPista(f.pista, f.correcta)) errores.push(`${lugar}: ${error}`);
    if (/\[PRUEBA\]/.test(Object.values(f).join(' '))) {
      errores.push(`${lugar}: el banco real no lleva la marca [PRUEBA]`);
    }
    const textos = [f.correcta, f.distractor_1, f.distractor_2, f.distractor_3].filter(Boolean);
    if (new Set(textos.map((t) => t.toLocaleLowerCase('es'))).size !== textos.length) {
      errores.push(`${lugar}: opciones repetidas`);
    }
    return {
      codigo: f.codigo,
      estacion: f.estacion,
      dificultad: f.dificultad,
      enunciado: f.enunciado,
      opciones: textos.map((texto, i) => ({ texto, es_correcta: i === 0 })),
      retroalimentacion: f.retroalimentacion,
      fuente: f.fuente,
      pista: f.pista,
    };
  });
  const pistasDesafio = leerPistasDesafio(contenido, errores);

  const conteo = {};
  for (const p of preguntas) {
    conteo[p.dificultad] = (conteo[p.dificultad] ?? 0) + 1;
  }
  for (const dificultad of DIFICULTADES) {
    if ((conteo[dificultad] ?? 0) < MINIMO_POR_DIFICULTAD) {
      errores.push(
        `Dificultad ${dificultad}: ${conteo[dificultad] ?? 0} preguntas; se necesitan al menos ${MINIMO_POR_DIFICULTAD}`,
      );
    }
  }
  if (errores.length > 0) {
    console.error(`El banco tiene ${errores.length} error(es); no se escribió nada:`);
    for (const error of errores) console.error(`  - ${error}`);
    process.exit(1);
  }

  const banco = { version: VERSION_BANCO, preguntas, pistas_desafio: pistasDesafio };
  const json = `${JSON.stringify(banco, null, 2)}\n`;
  mkdirSync(dirname(RUTA_COPIA), { recursive: true });
  writeFileSync(RUTA_JSON, json, 'utf8');
  writeFileSync(RUTA_COPIA, json, 'utf8');

  const tabla = [...estaciones].sort().map((codigo) => {
    const deEstacion = preguntas.filter((p) => p.estacion === codigo);
    const por = DIFICULTADES.map((d) => deEstacion.filter((p) => p.dificultad === d).length);
    return `  ${codigo}: ${deEstacion.length} (fácil ${por[0]}, medio ${por[1]}, difícil ${por[2]})`;
  });
  console.log(`Banco cargado: ${preguntas.length} preguntas en ${RUTA_JSON} y su copia en la app.`);
  console.log(tabla.join('\n'));
  console.log(
    `Pistas: ${preguntas.length} de preguntas y ${Object.keys(pistasDesafio).length} de desafíos oficiales.`,
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal();
}
