// Genera la Guia de aves del embalse para la app desde contenido/aves/aves_angostura.json (que produce
// contenido/aves/generar_aves.py):
// - copia las fotos AVE-xxx.jpg a movil/assets/aves/ (Metro no importa archivos fuera de movil/);
// - escribe src/dominio/guiaAves.generado.ts (datos puros, testeables) y
//   src/datos/imagenesAves.generado.ts (require de cada foto; las 7 aves de la Coleccion usan su imagen ESP-xx).
// Uso: npm run aves:generar
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, '../..');
const aves = JSON.parse(readFileSync(resolve(raiz, 'contenido/aves/aves_angostura.json'), 'utf8'));
const destinoFotos = resolve(aqui, '../assets/aves');
mkdirSync(destinoFotos, { recursive: true });

const MAXIMO_AUTOR = 60;
const recortar = (texto, maximo) =>
  texto.length <= maximo ? texto : `${texto.slice(0, maximo - 1).trimEnd()}…`;

const datos = [];
const requires = [];
for (const a of aves) {
  const foto = a.multimedia.fotografias[0];
  let archivo;
  let origen;
  if (a.especie_coleccion) {
    archivo = `../../assets/imagenes/${a.especie_coleccion}.jpg`;
    origen = foto.origen;
  } else {
    const nombre = `${a.codigo}.jpg`;
    copyFileSync(resolve(raiz, foto.archivo), resolve(destinoFotos, nombre));
    archivo = `../../assets/aves/${nombre}`;
    origen = `${recortar(foto.autor ?? 'Autor sin registrar', MAXIMO_AUTOR)} / Wikimedia Commons`;
  }
  requires.push(`  '${a.codigo}': require('${archivo}') as number,`);
  datos.push({
    codigo: a.codigo,
    nombreComun: a.nombre_comun,
    nombreCientifico: a.nombre_cientifico,
    nombreIngles: a.nombre_ingles,
    orden: a.taxonomia.orden,
    familia: a.taxonomia.familia,
    grupo: a.categoria,
    uicn: a.conservacion.uicn,
    especieColeccion: a.especie_coleccion,
    descripcion: a.descripcion,
    imagen: {
      textoAlternativo: foto.texto_alternativo ?? `Fotografía de ${a.nombre_comun.toLowerCase()}`,
      origen,
      licencia: foto.licencia ?? 'Licencia sin registrar',
      pagina: foto.origen?.startsWith('https://') ? foto.origen : null,
    },
    wikipedia: a.fuentes.find((f) => f.url?.includes('wikipedia.org'))?.url ?? null,
  });
}

const encabezado = (desde) =>
  `// ARCHIVO GENERADO por scripts/generar-guia-aves.mjs desde ${desde}.\n// No editar a mano: ejecuta \`npm run aves:generar\`.\n`;

writeFileSync(
  resolve(aqui, '../src/dominio/guiaAves.generado.ts'),
  `${encabezado('contenido/aves/aves_angostura.json')}import type { Ave } from './guiaAves';

export const AVES_GENERADAS: readonly Ave[] = ${JSON.stringify(datos, null, 2)};
`,
  'utf8',
);
writeFileSync(
  resolve(aqui, '../src/datos/imagenesAves.generado.ts'),
  `${encabezado('contenido/aves/imagenes/ y contenido/imagenes/')}export const IMAGENES_AVES: Readonly<Record<string, number>> = {
${requires.join('\n')}
};
`,
  'utf8',
);
console.log(`Guía de aves: ${datos.length} aves`);
