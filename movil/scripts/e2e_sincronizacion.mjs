// Prueba EXTREMO A EXTREMO de la sincronizacion (HU13, RNF04) contra el servidor real en Docker.
// No es Jest: usa el MISMO codigo de la app (src/, TypeScript) ejecutado por Node con su soporte
// nativo de TypeScript (solo quita tipos; Node 23.6 o superior) y SQLite de Node (node:sqlite).
// No agrega dependencias.
//
// Que hace:
//   1. Base SQLite en memoria con las migraciones de la app y el contenido de prueba (v3).
//   2. Sesion anonima con consentimiento: 3 estaciones (otorga 2 insignias), desafio de EST-01
//      respondido mal y luego bien, cierre de sesion.
//   3. ENVIO 1 con el sincronizador de la app: registra la sesion y envia los eventos.
//   4. ENVIO 2 del mismo contenido: todos los eventos vuelven a 'pendiente' y la sesion a "no
//      registrada" (como si se hubieran perdido las respuestas) y se envia otra vez.
//   5. Comprueba en PostgreSQL (docker compose exec bd psql) que no hay duplicados.
//   6. LIMPIEZA: borra de PostgreSQL la sesion que creo (el borrado en cascada arrastra sus eventos
//      y registros, como exige el modelo para HU14) y comprueba que no queda nada. Tambien se borra
//      si la prueba falla o se interrumpe (evento 'exit'), asi la base de desarrollo no acumula
//      sesiones de prueba. Se eligio limpiar en vez de usar otra base porque eso exigiria levantar
//      una segunda API; la prueba solo toca la sesion con su UUID aleatorio.
//
// Uso (PowerShell, desde la raiz del repositorio, con el servidor arriba y el contenido cargado):
//   docker compose -f infra/docker-compose.yml up -d --wait
//   docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido
//   cd movil; npm run e2e:sincronizacion
// Variables opcionales: $env:E2E_URL_API (por omision http://127.0.0.1:8000) y $env:E2E_DOCKER
// (ruta del ejecutable de docker si no esta en el PATH).
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const raizMovil = resolve(aqui, '..');
const raizRepo = resolve(raizMovil, '..');
const src = join(raizMovil, 'src');
const URL_API = process.env.E2E_URL_API ?? 'http://127.0.0.1:8000';

// Resolucion como en Metro/Jest: alias "@/..." -> src/ e importaciones sin extension -> .ts.
const esArchivo = (ruta) => existsSync(ruta) && statSync(ruta).isFile();
registerHooks({
  resolve(especificador, contexto, siguiente) {
    let base = null;
    if (especificador.startsWith('@/')) {
      base = join(src, especificador.slice(2));
    } else if (
      (especificador.startsWith('./') || especificador.startsWith('../')) &&
      contexto.parentURL?.startsWith('file:') &&
      contexto.parentURL.endsWith('.ts')
    ) {
      base = resolve(dirname(fileURLToPath(contexto.parentURL)), especificador);
    }
    if (base !== null) {
      for (const candidato of [base, `${base}.ts`, join(base, 'index.ts')]) {
        if (esArchivo(candidato)) return siguiente(pathToFileURL(candidato).href, contexto);
      }
    }
    return siguiente(especificador, contexto);
  },
});

const desde = (ruta) => import(pathToFileURL(join(src, ruta)).href);
const { abrirConexionNode } = await desde('datos/pruebas/conexionNode.ts');
const { prepararBaseDatos } = await desde('datos/migraciones/aplicarMigraciones.ts');
const { cargarContenido } = await desde('datos/cargaContenido.ts');
const { iniciarSesion, guardarConsentimiento, cerrarSesion } = await desde('datos/repoSesion.ts');
const { registrarVisita } = await desde('datos/repoVisitas.ts');
const { responderDesafio } = await desde('datos/repoDesafios.ts');
const { eventosDeSesion } = await desde('datos/eventos.ts');
const { crearSincronizador } = await desde('sincronizacion/sincronizador.ts');
const { crearAlmacenTokensMemoria } = await desde('sincronizacion/token.ts');

let fallos = 0;
function comprobar(condicion, descripcion) {
  console.log(`${condicion ? 'OK   ' : 'FALLA'} ${descripcion}`);
  if (!condicion) fallos += 1;
}

/**
 * Ejecutable de docker. En Windows se busca docker.exe en cada carpeta del PATH (sin comillas ni
 * espacios): junto a docker.exe hay un archivo "docker" sin extension que Node tomaria primero, y
 * una entrada del PATH con comillas no la resuelve CreateProcess aunque PowerShell si.
 */
function rutaDocker() {
  if (process.env.E2E_DOCKER) return process.env.E2E_DOCKER;
  if (process.platform !== 'win32') return 'docker';
  const carpetas = (process.env.Path ?? process.env.PATH ?? '').split(';');
  for (const carpeta of carpetas) {
    const limpia = carpeta.trim().replace(/^"(.*)"$/, '$1');
    if (limpia !== '' && esArchivo(join(limpia, 'docker.exe'))) return join(limpia, 'docker.exe');
  }
  return 'docker.exe';
}

/** Consulta PostgreSQL dentro del contenedor (la base no publica puertos). */
function psql(sql) {
  const salida = execFileSync(
    rutaDocker(),
    [
      'compose',
      '-f',
      'infra/docker-compose.yml',
      'exec',
      '-T',
      'bd',
      'sh',
      '-c',
      'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA -F "|" -c "$1"',
      'psql',
      sql,
    ],
    { cwd: raizRepo, encoding: 'utf8' },
  );
  return salida.trim();
}

/** Borra la sesion de la prueba (y por cascada sus eventos y registros). Idempotente. */
let uuidSesionPrueba = null;
function limpiarServidor() {
  if (uuidSesionPrueba === null) return;
  const u = uuidSesionPrueba; // UUID v4 generado por la app: seguro dentro del SQL.
  uuidSesionPrueba = null;
  psql(`DELETE FROM sesion_visita WHERE uuid_sesion = '${u}'`);
}
function restosEnServidor(u) {
  return psql(
    `SELECT (SELECT COUNT(*) FROM sesion_visita WHERE uuid_sesion = '${u}') +
            (SELECT COUNT(*) FROM evento_sincronizacion WHERE uuid_sesion = '${u}') +
            (SELECT COUNT(*) FROM visita_estacion WHERE uuid_sesion = '${u}') +
            (SELECT COUNT(*) FROM respuesta_desafio WHERE uuid_sesion = '${u}') +
            (SELECT COUNT(*) FROM insignia_obtenida WHERE uuid_sesion = '${u}')`,
  );
}
process.on('exit', () => {
  try {
    limpiarServidor();
  } catch (error) {
    console.error(`No se pudo limpiar la sesion de prueba del servidor: ${error.message}`);
  }
});

// 0. Servidor disponible.
try {
  const salud = await fetch(`${URL_API}/api/v1/salud`);
  const cuerpo = await salud.json();
  if (salud.status !== 200 || cuerpo.estado !== 'ok') throw new Error(JSON.stringify(cuerpo));
} catch (error) {
  console.error(`El servidor ${URL_API} no responde (${error.message}).`);
  console.error('Levantalo con: docker compose -f infra/docker-compose.yml up -d --wait');
  process.exit(2);
}

// 1. Base local en memoria, migraciones y contenido de prueba.
const dependencias = {
  generarUuid: () => randomUUID(),
  ahora: () => new Date().toISOString(),
};
const db = await prepararBaseDatos(abrirConexionNode(':memory:'));
const contenido = JSON.parse(
  // La v3 de prueba (no la que empaqueta la app): el servidor de desarrollo la tiene cargada.
  readFileSync(join(raizRepo, 'contenido/contenido_prueba.json'), 'utf8'),
);
const carga = await cargarContenido(db, contenido, dependencias);
comprobar(
  carga.estado === 'instalada',
  `contenido v${contenido.version.numero} instalado en SQLite`,
);

// 2. Recorrido de una sesion anonima con consentimiento.
const { sesion } = await iniciarSesion(db, dependencias);
uuidSesionPrueba = sesion.uuid_sesion;
await guardarConsentimiento(db, sesion.uuid_sesion, 'aceptado');
await registrarVisita(
  db,
  { entrada: 'https://pasaporte.ejemplo/e/EST-01', metodo: 'qr' },
  dependencias,
);
await registrarVisita(db, { entrada: '2', metodo: 'manual' }, dependencias);
await registrarVisita(db, { entrada: 'EST-03', metodo: 'qr' }, dependencias);
const opciones = await db.consultar(
  `SELECT o.id_desafio, o.id_opcion, o.es_correcta FROM opcion o
     JOIN desafio d ON d.id_desafio = o.id_desafio
     JOIN estacion e ON e.id_estacion = d.id_estacion
    WHERE e.codigo = 'EST-01' AND e.id_version = ? ORDER BY o.orden`,
  [sesion.id_version],
);
const mala = opciones.find((o) => o.es_correcta === 0);
const buena = opciones.find((o) => o.es_correcta === 1);
await responderDesafio(
  db,
  { id_desafio: mala.id_desafio, id_opcion: mala.id_opcion },
  dependencias,
);
await responderDesafio(
  db,
  { id_desafio: buena.id_desafio, id_opcion: buena.id_opcion },
  dependencias,
);
await cerrarSesion(db, sesion.uuid_sesion, dependencias);
const total = (await eventosDeSesion(db, sesion.uuid_sesion)).length;
console.log(`Sesion ${sesion.uuid_sesion}: ${total} eventos en la cola local.`);

// 3 y 4. Dos envios con el sincronizador de la app (fetch real de Node).
const temporizadores = new Set();
const sincronizador = crearSincronizador(db, {
  fetch: (url, opciones) => fetch(url, opciones),
  almacenTokens: crearAlmacenTokensMemoria(),
  bytesAleatorios: (n) => new Uint8Array(randomBytes(n)),
  ahora: () => new Date().toISOString(),
  programar: (tarea, ms) => {
    const id = setTimeout(() => {
      temporizadores.delete(id);
      tarea();
    }, ms);
    temporizadores.add(id);
    return () => {
      clearTimeout(id);
      temporizadores.delete(id);
    };
  },
  urlBase: URL_API,
  versionApp: 'e2e',
  plataforma: 'android',
  registrar: (mensaje) => console.log(`  [sincronizacion] ${mensaje}`),
});

async function estadoLocal() {
  const filas = await eventosDeSesion(db, sesion.uuid_sesion);
  const contar = (estado) => filas.filter((f) => f.estado === estado).length;
  return {
    pendiente: contar('pendiente'),
    confirmado: contar('confirmado'),
    rechazado: contar('rechazado'),
    filas,
  };
}

for (const vuelta of [1, 2]) {
  if (vuelta === 2) {
    // Como si las respuestas del envio 1 se hubieran perdido: se reenvia todo.
    await db.ejecutar("UPDATE evento SET estado = 'pendiente', motivo_rechazo = NULL");
    await db.ejecutar('UPDATE sesion SET registrada_en = NULL');
  }
  await sincronizador.sincronizar('manual');
  const local = await estadoLocal();
  const estado = sincronizador.obtenerEstado();
  comprobar(
    local.confirmado === total && local.pendiente === 0 && local.rechazado === 0,
    `envio ${vuelta}: ${local.confirmado}/${total} confirmados (pendientes ${local.pendiente}, rechazados ${local.rechazado})`,
  );
  for (const fila of local.filas.filter((f) => f.estado === 'rechazado')) {
    console.log(`    rechazado ${fila.tipo}: ${fila.motivo_rechazo}`);
  }
  comprobar(estado.estado === 'al_dia', `envio ${vuelta}: estado de la app "${estado.estado}"`);
}
sincronizador.detener();
for (const id of temporizadores) clearTimeout(id);

// 5. Verificacion en PostgreSQL.
const u = sesion.uuid_sesion; // UUID v4 validado por la app: seguro dentro del SQL.
const fila = psql(
  `SELECT
     (SELECT COUNT(*) FROM sesion_visita WHERE uuid_sesion = '${u}'),
     (SELECT COUNT(*) FROM evento_sincronizacion WHERE uuid_sesion = '${u}'),
     (SELECT COUNT(DISTINCT uuid_evento) FROM evento_sincronizacion WHERE uuid_sesion = '${u}'),
     (SELECT COUNT(*) FROM evento_sincronizacion WHERE uuid_sesion = '${u}' AND estado = 'aceptado'),
     (SELECT COUNT(*) FROM visita_estacion WHERE uuid_sesion = '${u}'),
     (SELECT COUNT(*) FROM respuesta_desafio WHERE uuid_sesion = '${u}'),
     (SELECT COUNT(*) FROM respuesta_desafio WHERE uuid_sesion = '${u}' AND es_primer_intento),
     (SELECT COUNT(*) FROM insignia_obtenida WHERE uuid_sesion = '${u}'),
     (SELECT plataforma || ',' || version_app FROM sesion_visita WHERE uuid_sesion = '${u}')`,
);
const [sesiones, eventos, distintos, aceptados, visitas, respuestas, primeros, insignias, app] =
  fila.split('|');
console.log(`PostgreSQL: ${fila}`);
comprobar(sesiones === '1', `una sola sesion en el servidor (${sesiones})`);
comprobar(
  eventos === String(total),
  `eventos en el servidor = ${eventos} (esperado ${total}, sin duplicados)`,
);
comprobar(distintos === eventos, `uuid_evento distintos = ${distintos}`);
comprobar(aceptados === String(total), `eventos aceptados = ${aceptados}`);
comprobar(visitas === '3', `visitas = ${visitas} (esperado 3)`);
comprobar(
  respuestas === '2' && primeros === '1',
  `respuestas = ${respuestas}, primer intento = ${primeros}`,
);
comprobar(insignias === '2', `insignias = ${insignias} (esperado 2)`);
comprobar(app === 'android,e2e', `plataforma y version_app registradas una vez (${app})`);

// 6. Limpieza: se borra la sesion del servidor y se comprueba que la cascada no dejo restos.
const uuidLimpiado = sesion.uuid_sesion;
limpiarServidor();
const restos = restosEnServidor(uuidLimpiado);
comprobar(restos === '0', `limpieza: sin restos de la sesion de prueba en el servidor (${restos})`);

await db.cerrar();
console.log(
  fallos === 0 ? '\nE2E sincronizacion: TODO OK' : `\nE2E sincronizacion: ${fallos} FALLA(S)`,
);
// exitCode (no process.exit): deja cerrar las conexiones de fetch; en Windows, process.exit con
// sockets cerrandose puede abortar libuv.
process.exitCode = fallos === 0 ? 0 : 1;
