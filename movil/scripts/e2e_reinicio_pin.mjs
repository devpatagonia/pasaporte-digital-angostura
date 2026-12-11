// Prueba EXTREMO A EXTREMO del reinicio con PIN del centro (HU20, CU-12, CP-20) contra la API
// real en Docker. Usa el MISMO codigo de la app (src/, TypeScript nativo en Node 23.6+) y SQLite
// en memoria (node:sqlite). No agrega dependencias ni modifica el PIN del centro.
//
// Que hace:
//   1. Lee el PIN vigente desde la variable de entorno E2E_PIN_CENTRO (NUNCA lo imprime).
//   2. Prepara una base SQLite en memoria con las migraciones de la app y el contenido de prueba.
//   3. Descarga el hash y la sal desde GET /api/v1/configuracion-centro (y comprueba 304 con ETag).
//   4. Verifica un PIN incorrecto (fallo 1 de 5) y luego el PIN real contra el hash+sal locales.
//   5. Crea una sesion sintetica con consentimiento y 3 estaciones, y la sincroniza con la API.
//   6. Ejecuta sincronizador.reiniciarDispositivo() y comprueba:
//      - SQLite sin sesiones, avance, eventos ni avisos;
//      - credencial (token) borrada del almacen seguro;
//      - contenido del recorrido y configuracion_local intactos;
//      - sesion sintetica y sus eventos INTACTOS en PostgreSQL (HU20 nunca envia DELETE central).
//   7. LIMPIEZA: borra en PostgreSQL SOLO la sesion sintetica que creo (por UUID v4, con cascada)
//      y verifica que no quedan restos. Tambien limpia al salir ante errores (evento 'exit').
//
// Uso (PowerShell, desde la raiz del repositorio, con respaldo previo y el PIN ya creado en
// /admin/configuracion):
//   .\infra\respaldar_bd.ps1
//   docker compose -f infra/docker-compose.yml up -d --wait
//   docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido
//   $env:E2E_PIN_CENTRO = '<pin_configurado_en_panel>'
//   cd movil; npm run e2e:reinicio-pin
//   Remove-Item Env:E2E_PIN_CENTRO
// Variables opcionales: $env:E2E_URL_API (por omision http://127.0.0.1:8000) y $env:E2E_DOCKER
// (ruta del ejecutable de docker si no esta en el PATH).
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const raizMovil = resolve(aqui, '..');
const raizRepo = resolve(raizMovil, '..');
const src = join(raizMovil, 'src');
const URL_API = process.env.E2E_URL_API ?? 'http://127.0.0.1:8000';
const PIN_CENTRO = process.env.E2E_PIN_CENTRO ?? '';

if (PIN_CENTRO.trim() === '') {
  console.error('Falta la variable de entorno E2E_PIN_CENTRO con el PIN configurado en el panel.');
  console.error('Ejemplo en PowerShell: $env:E2E_PIN_CENTRO = "<tu_pin>"');
  process.exit(2);
}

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
const { iniciarSesion, guardarConsentimiento, sesionActiva } = await desde('datos/repoSesion.ts');
const { registrarVisita } = await desde('datos/repoVisitas.ts');
const { eventosDeSesion } = await desde('datos/eventos.ts');
const { consultarEstadoPin, verificarPinLocal } = await desde('datos/repoPin.ts');
const { AVISO_BORRADO_VACIO, borradosPendientes, leerAvisoBorrado } =
  await desde('datos/repoBorrado.ts');
const { actualizarConfiguracionCentro } = await desde('actualizacion/actualizadorCentro.ts');
const { crearSincronizador } = await desde('sincronizacion/sincronizador.ts');
const { claveToken, crearAlmacenTokensMemoria } = await desde('sincronizacion/token.ts');

let fallos = 0;
function comprobar(condicion, descripcion) {
  console.log(`${condicion ? 'OK   ' : 'FALLA'} ${descripcion}`);
  if (!condicion) fallos += 1;
}

/**
 * Ejecutable de docker. En Windows busca docker.exe en cada carpeta del PATH (mismo patron que
 * e2e_sincronizacion.mjs).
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

/** Genera un PIN sintetico distinto al real sin imprimir ninguno de los dos. */
function pinDistinto(pinReal) {
  const ultimo = pinReal.at(-1) === '0' ? '1' : '0';
  return `${pinReal.slice(0, -1)}${ultimo}`;
}

/** Borra solo la sesion sintetica de la prueba (por UUID v4, con cascada). Idempotente. */
let uuidSesionPrueba = null;
function limpiarServidor() {
  if (uuidSesionPrueba === null) return;
  const u = uuidSesionPrueba;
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
    console.error(`No se pudo limpiar la sesion sintetica del servidor: ${error.message}`);
  }
});

const sha256Hex = async (texto) => createHash('sha256').update(texto, 'utf8').digest('hex');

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

const temporizadores = new Set();
const programar = (tarea, ms) => {
  const id = setTimeout(() => {
    temporizadores.delete(id);
    tarea();
  }, ms);
  temporizadores.add(id);
  return () => {
    clearTimeout(id);
    temporizadores.delete(id);
  };
};

// 2. Descarga del hash+sal desde GET /api/v1/configuracion-centro y validacion de ETag/304.
const depsActualizacion = {
  fetch: (url, opciones) => fetch(url, opciones),
  sha256Hex,
  ahora: dependencias.ahora,
  programar,
  urlBase: URL_API,
  modoEquipoCentro: true,
};
const primeraDescarga = await actualizarConfiguracionCentro(db, depsActualizacion, {
  ignorarIntervalo: true,
});
comprobar(
  primeraDescarga.estado === 'actualizado' && primeraDescarga.cambiado === true,
  `descarga inicial del PIN desde la API (${primeraDescarga.estado})`,
);
if (primeraDescarga.estado !== 'actualizado') {
  console.error('Define primero un PIN en /admin/configuracion antes de ejecutar esta prueba.');
  await db.cerrar();
  process.exitCode = 1;
  process.exit(1);
}

const segundaDescarga = await actualizarConfiguracionCentro(db, depsActualizacion, {
  ignorarIntervalo: true,
});
comprobar(
  segundaDescarga.estado === 'sin_cambios',
  `segunda consulta responde 304 sin cambios por ETag (${segundaDescarga.estado})`,
);

// 3. Verificacion local del PIN contra el hash+sal descargados (sin imprimir PIN, hash ni sal).
const depsPin = { sha256Hex, ahora: dependencias.ahora };
const intentoMalo = await verificarPinLocal(db, pinDistinto(PIN_CENTRO), depsPin);
comprobar(
  intentoMalo.estado === 'incorrecto' &&
    intentoMalo.intentosFallidos === 1 &&
    intentoMalo.intentosRestantes === 4,
  `PIN incorrecto rechazado con intentos restantes (${intentoMalo.estado})`,
);
const intentoBueno = await verificarPinLocal(db, PIN_CENTRO, depsPin);
comprobar(
  intentoBueno.estado === 'valido',
  `PIN vigente verificado localmente contra hash+sal del servidor (${intentoBueno.estado})`,
);
const estadoPinTrasAcierto = await consultarEstadoPin(db, dependencias.ahora);
comprobar(
  estadoPinTrasAcierto.configurado === true &&
    estadoPinTrasAcierto.bloqueado === false &&
    estadoPinTrasAcierto.intentosFallidos === 0,
  'tras PIN valido el contador local de fallos vuelve a 0',
);

// 4. Sesion sintetica con consentimiento, 3 visitas y sincronizacion previa (CU-10 / CU-12 5a).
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
const totalEventos = (await eventosDeSesion(db, sesion.uuid_sesion)).length;
console.log(`Sesion sintetica ${sesion.uuid_sesion}: ${totalEventos} eventos locales.`);

const almacenTokens = crearAlmacenTokensMemoria();
const sincronizador = crearSincronizador(db, {
  fetch: (url, opciones) => fetch(url, opciones),
  almacenTokens,
  bytesAleatorios: (n) => new Uint8Array(randomBytes(n)),
  ahora: dependencias.ahora,
  programar,
  urlBase: URL_API,
  versionApp: 'e2e',
  plataforma: 'android',
  registrar: (mensaje) => console.log(`  [sincronizacion] ${mensaje}`),
});

await sincronizador.enviarAhora();
const eventosTrasEnvio = await eventosDeSesion(db, sesion.uuid_sesion);
const confirmados = eventosTrasEnvio.filter((e) => e.estado === 'confirmado').length;
const pendientes = eventosTrasEnvio.filter((e) => e.estado === 'pendiente').length;
comprobar(
  confirmados === totalEventos && pendientes === 0,
  `sincronizacion previa: ${confirmados}/${totalEventos} confirmados (pendientes ${pendientes})`,
);
comprobar(
  (await almacenTokens.leer(claveToken(sesion.uuid_sesion))) !== null,
  'credencial de la sesion presente en el almacen seguro antes del reinicio',
);

// 5. Reinicio local coordinado (HU20, CP-20) y espera a la limpieza asincrona de la credencial.
const reiniciado = await sincronizador.reiniciarDispositivo();
comprobar(reiniciado === true, 'sincronizador.reiniciarDispositivo() devolvio true');
for (let intento = 0; intento < 40; intento += 1) {
  if ((await borradosPendientes(db)).length === 0) break;
  await new Promise((resolver) => setTimeout(resolver, 25));
}

const contarLocal = async (tabla) =>
  (await db.primero(`SELECT COUNT(*) AS n FROM ${tabla}`))?.n ?? -1;

comprobar((await sesionActiva(db)) === null, 'SQLite sin sesion activa tras el reinicio');
comprobar(
  (await contarLocal('sesion')) === 0 &&
    (await contarLocal('visita_estacion')) === 0 &&
    (await contarLocal('respuesta_desafio')) === 0 &&
    (await contarLocal('insignia_obtenida')) === 0 &&
    (await contarLocal('evento')) === 0,
  'SQLite limpia: 0 sesiones, visitas, respuestas, insignias y eventos',
);
comprobar(
  (await borradosPendientes(db)).length === 0,
  'cola borrado_pendiente vacia tras limpiar la credencial',
);
comprobar(
  (await almacenTokens.leer(claveToken(sesion.uuid_sesion))) === null,
  'credencial borrada del almacen seguro tras el reinicio',
);
const avisoLocal = await leerAvisoBorrado(db);
comprobar(
  avisoLocal.pendientes === AVISO_BORRADO_VACIO.pendientes &&
    avisoLocal.confirmados === AVISO_BORRADO_VACIO.confirmados &&
    avisoLocal.fallidos === AVISO_BORRADO_VACIO.fallidos,
  'sin avisos de borrado pendientes ni finalizados para el siguiente grupo',
);
comprobar(
  (await contarLocal('estacion')) === 8 &&
    (await contarLocal('desafio')) === 7 &&
    (await contarLocal('insignia')) === 4 &&
    (await contarLocal('especie')) > 0,
  'contenido del recorrido conservado intacto en SQLite',
);
const estadoPinFinal = await consultarEstadoPin(db, dependencias.ahora);
comprobar(
  estadoPinFinal.configurado === true && estadoPinFinal.bloqueado === false,
  'configuracion_local conserva el PIN del centro tras el reinicio',
);

sincronizador.detener();
for (const id of temporizadores) clearTimeout(id);

// 6. Verificacion en PostgreSQL: la sesion sintetica sincronizada sigue INTACTA (cero DELETE).
const u = sesion.uuid_sesion;
const fila = psql(
  `SELECT
     (SELECT COUNT(*) FROM sesion_visita WHERE uuid_sesion = '${u}'),
     (SELECT COUNT(*) FROM evento_sincronizacion WHERE uuid_sesion = '${u}' AND estado = 'aceptado'),
     (SELECT COUNT(*) FROM visita_estacion WHERE uuid_sesion = '${u}'),
     (SELECT COUNT(*) FROM insignia_obtenida WHERE uuid_sesion = '${u}')`,
);
const [sesionesPg, aceptadosPg, visitasPg, insigniasPg] = fila.split('|');
console.log(`PostgreSQL tras reinicio local: ${fila}`);
comprobar(sesionesPg === '1', `sesion sintetica intacta en PostgreSQL (${sesionesPg})`);
comprobar(
  aceptadosPg === String(totalEventos),
  `eventos aceptados intactos en PostgreSQL (${aceptadosPg}/${totalEventos})`,
);
comprobar(visitasPg === '3', `visitas intactas en PostgreSQL (${visitasPg})`);
comprobar(insigniasPg === '2', `insignias intactas en PostgreSQL (${insigniasPg})`);

// 7. Limpieza: borra SOLO la sesion sintetica creada por esta prueba.
const uuidLimpiado = sesion.uuid_sesion;
limpiarServidor();
const restos = restosEnServidor(uuidLimpiado);
comprobar(restos === '0', `limpieza: sin restos de la sesion sintetica en PostgreSQL (${restos})`);

await db.cerrar();
console.log(
  fallos === 0 ? '\nE2E reinicio con PIN: TODO OK' : `\nE2E reinicio con PIN: ${fallos} FALLA(S)`,
);
process.exitCode = fallos === 0 ? 0 : 1;
