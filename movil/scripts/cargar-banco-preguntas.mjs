// Carga masiva del banco de preguntas del quiz (ampliación del desafío, 12/12/2026).
//
// Lee contenido/banco_preguntas.csv (planilla editable en Excel o LibreOffice: UTF-8, separador «;»,
// campos entre comillas dobles si llevan «;», comillas o saltos de línea), lo valida y escribe
// contenido/banco_preguntas.json y su copia byte a byte en movil/assets/contenido/ (la que empaqueta la
// app; una prueba exige que sean idénticas). Si algo falla no escribe nada y lista los errores.
//
// Columnas: codigo; estacion; dificultad; enunciado; correcta; distractor_1; distractor_2;
// distractor_3 (opcional); retroalimentacion; fuente. La opción correcta va siempre en «correcta»: la app
// mezcla el orden de las opciones al armar cada quiz.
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
];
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
    };
  });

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

  const banco = { version: VERSION_BANCO, preguntas };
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
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal();
}
