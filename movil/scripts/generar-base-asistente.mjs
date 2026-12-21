// Genera contenido/asistente/base_conocimiento.md: el texto del que el asistente (chat con conexion) saca TODAS sus
// respuestas. Junta lo que ya trae la app (contenido_real.json, plano oficial, guia de servicios), asi que no se
// escribe nada nuevo del Centro: si un dato no esta aqui, el asistente debe decir que no lo sabe.
// Uso: npm run asistente:base   (despues de cambiar el contenido, el plano o la guia)
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = resolve(aqui, '../..');

// Los modulos de dominio son TypeScript puro sin dependencias: se compilan al vuelo y se evaluan.
function cargarModuloTs(ruta) {
  const fuente = readFileSync(resolve(raiz, ruta), 'utf8');
  const { outputText } = ts.transpileModule(fuente, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const modulo = { exports: {} };
  new Function('module', 'exports', 'require', outputText)(modulo, modulo.exports, require);
  return modulo.exports;
}

const contenido = JSON.parse(readFileSync(resolve(raiz, 'contenido/contenido_real.json'), 'utf8'));
const mapa = cargarModuloTs('movil/src/dominio/puntosMapa.ts');
const guia = cargarModuloTs('movil/src/dominio/guiaServicios.ts');
// Guías de estación: cada archivo de dominio/guias/ (menos el registro) es una guía de datos puros.
const guiasEstacion = readdirSync(resolve(raiz, 'movil/src/dominio/guias'))
  .filter((f) => f.endsWith('.ts') && f !== 'todas.ts')
  .sort()
  .map((f) => Object.values(cargarModuloTs(`movil/src/dominio/guias/${f}`))[0]);
guiasEstacion.sort((a, b) => a.estacion.localeCompare(b.estacion) || a.id.localeCompare(b.id));

const lineas = [];
const L = (texto = '') => lineas.push(texto);

L('# Base de conocimiento del asistente del Centro de Visitantes Angostura');
L();
L(
  'Generado automáticamente (npm run asistente:base). No editar a mano: se corrige en el contenido de la app y se vuelve a generar.',
);
L();
L('## Sobre el Centro y el Pasaporte Digital');
L();
L(
  '- El Centro de Visitantes Angostura es de Colbún S.A. y está en el destino Angostura del Biobío, entre las comunas de Santa Bárbara y Quilaco (región del Biobío).',
);
L(
  '- El Pasaporte Digital Visitante Angostura es una aplicación móvil que acompaña la visita. En cada estación se escanea un código QR (o se escribe el código, por ejemplo EST-03 o 3), se lee el contenido, se descubren especies, se responde un desafío y se gana un sello.',
);
L(
  '- El recorrido tiene 8 estaciones: las 7 primeras son autoguiadas y la octava, el Tour de la Energía, es guiada por el personal del Centro. El recorrido orientativo dura unos 20 minutos.',
);
L(
  '- La app funciona sin conexión a internet. Los datos de la visita son anónimos; solo se envían al servicio central si el visitante lo acepta. El uso de la app es voluntario.',
);
L(
  '- Avatar opcional: para no perder el avance al cambiar de teléfono o reinstalar la app, el visitante puede crear un avatar del pasaporte. No pide nombre, correo ni teléfono: el apodo lo genera la app (por ejemplo «Huala del Biobío 4821») y la llave es un código de recuperación. Solo se guarda en la nube una copia del avance del juego. Es voluntario y sin avatar la app funciona igual.',
);
L(
  '- La app está en español y en inglés: el idioma se elige en la Bienvenida o en Ajustes (Español / English).',
);
L(
  '- Acertar un desafío no es requisito para avanzar. Solo el primer intento de cada desafío cuenta para las estadísticas.',
);
L(
  '- Contacto del Centro de Visitantes: teléfono 43 2524767, correo cdv@parqueangostura.cl, sitio www.angosturadelbiobio.cl.',
);
L(`- Aviso del contenido: ${contenido.aviso}`);
L();

L('## Cómo usar la aplicación (guía de pantallas y funciones)');
L();
L(
  'Usa esta guía cuando pregunten cómo se usa la app, qué es o para qué sirve una sección, botón o función. Explica en pasos cortos y nombra los botones tal como aparecen.',
);
L();
L('### Primeros pasos');
L(
  '- Bienvenida: el botón «Comenzar recorrido» crea una visita anónima (sin nombre, correo ni datos personales).',
);
L(
  '- Si el visitante ya tenía un pasaporte con avatar (en otro teléfono o antes de reinstalar), en la Bienvenida toca «Ya tengo un pasaporte» para recuperarlo con su código (ver «Tu avatar: guardar y recuperar el pasaporte»).',
);
L(
  '- Aviso de datos: se elige «Acepto enviar datos anónimos» o «Prefiero no enviar». Con cualquiera de las dos la app funciona igual, y la decisión se puede cambiar en Ajustes.',
);
L(
  '- La barra inferior tiene cinco pestañas: Mapa, Colección, Escanear (el botón hexagonal del centro), Pasaporte y Ajustes.',
);
L();
L('### Mapa');
L('- Muestra el avance («N de 8 sellos») y un selector con dos vistas: Mapa y Estaciones.');
L(
  '- Vista Mapa: el plano oficial del destino Angostura del Biobío con los atractivos numerados de Santa Bárbara y Quilaco (se tocan para ver su detalle), la leyenda de servicios y las principales festividades. El botón «Guía de servicios» abre alojamiento, comida, guías y otros servicios con teléfonos y buscador; el botón «Filtros» despliega un menú para filtrar por comuna y categoría (muestra cuántos filtros hay activos y trae «Quitar filtros»).',
);
L(
  '- Vista Estaciones: la lista de las 8 estaciones con su estado (Siguiente, Pendiente, Sello obtenido, Completada). Tocar una estación con sello la abre; una pendiente explica cómo obtener su sello.',
);
L();
L('### Escanear e Ingresar código');
L(
  '- Escanear abre la cámara: se apunta al código QR del panel de la estación y la estación se abre sola, sin internet.',
);
L(
  '- Si la cámara no funciona o no se dio permiso, el botón «Ingresar código» permite escribir el código del panel, por ejemplo EST-04 o solo 4.',
);
L(
  '- Al abrir una estación por primera vez se gana su sello y sus especies se agregan a la Colección.',
);
L();
L('### Estación');
L(
  '- Muestra el contenido de la estación, sus especies (se tocan para abrir la ficha) y su estado.',
  '- Arriba, cada estación muestra a todo lo ancho una foto de su tema, con el nombre encima (por ejemplo, un lago con nubes en la 1, un pudú en la 3 o una turbina en la 4). Las fichas de especies, de aves y de las guías también abren con su foto arriba y el nombre encima, y «Mi pasaporte» abre con una foto del río Biobío en Loncopangue (Quilaco).',
);
L(
  '- Las estaciones 1 a 7 tienen un desafío: botón «Responder desafío». La estación 8, el Tour de la Energía, es guiada por el personal del Centro y no tiene desafío.',
);
L(
  '- Una estación con desafío queda completada (★) al superar una ronda del desafío. Acertar todo no es obligatorio.',
);
L();
L('### Desafío: la ronda «Travesía del Biobío»');
L(
  '- Se elige un modo y cuántas preguntas responder (5, 10, 15 o 20). La primera pregunta es siempre el desafío oficial de la estación; las demás son de la misma estación.',
);
L(
  '- Modos: Explorador (5 gotas, 2 comodines, empieza con preguntas fáciles), Guardaparques (3 gotas, 1 comodín, nivel medio) y Experto (2 gotas, sin comodines, preguntas difíciles).',
);
L(
  '- Gotas: son las vidas de la ronda. Cada respuesta incorrecta resta una gota. Si se acaban, la ronda no se supera: se puede «Intentar de nuevo» o «Seguir como práctica».',
);
L('- Corriente: 3 aciertos seguidos devuelven una gota (el teléfono vibra con una ola).');
L('- Dificultad adaptable: 2 aciertos seguidos suben el nivel y un error lo baja.');
L('- Repaso: una pregunta fallada vuelve más adelante; acertarla devuelve media gota.');
L(
  '- Plumas de la Travesía: al superar una ronda se gana 1 pluma, otra si se termina con la mitad o más de las gotas y otra si no hubo errores (máximo 3 por estación). El Pasaporte guarda la mejor marca de cada estación y el total, por ejemplo «7 de 21 plumas».',
);
L(
  '- Comodines del parque: «Binoculares» descarta una opción incorrecta y «Pista» muestra una pista del guía. Hay 2 por ronda en Explorador, 1 en Guardaparques y ninguno en Experto. No restan plumas.',
);
L(
  '- Solo el primer intento del desafío oficial cuenta para las estadísticas; los demás intentos son práctica.',
);
L();
L('### Pasaporte');
L(
  '- Muestra el porcentaje del recorrido, los sellos de las 8 estaciones (Obtenido, Completada, Siguiente o Pendiente), las insignias ganadas y por ganar con su progreso, y las Plumas de la Travesía.',
);
L('- Tocar un sello obtenido abre su estación.');
L(
  '- Gran Travesía: se desbloquea al superar la ronda de las 7 estaciones con desafío. Son 20 preguntas de todo el recorrido, y primero vuelven las que se fallaron antes. Superarla da la insignia «Guardián del Biobío» y el diploma con honores.',
);
L(
  '- Diploma: con todas las estaciones completadas aparece «Ver mi diploma» en el Pasaporte. Si además se supera la Gran Travesía, el diploma queda «Con honores».',
);
L(
  '- Insignias: se ganan solas al cumplir su condición (por ejemplo visitar estaciones, descubrir especies, superar rondas o juntar plumas). Son digitales, sin valor y sin rankings.',
);
L();
L('### Colección y Guía de aves');
L(
  '- Colección: las especies de flora y fauna descubiertas al visitar las estaciones, con filtro Flora o Fauna. Las no descubiertas aparecen como «Por descubrir» e indican qué estación visitar. Tocar una descubierta abre su ficha.',
);
L(
  '- El botón «Guía de aves del embalse», en la estación 3 «Fauna local», abre las 100 aves del embalse Angostura con buscador, filtro por grupo y ficha con foto.',
);
L();
L('### Tu avatar: guardar y recuperar el pasaporte');
L(
  '- Para qué sirve: guardar el avance (sellos, especies, insignias, rondas, plumas y Gran Travesía) en la nube y recuperarlo si se pierde, se cambia o se reinstala el teléfono. Es opcional y no usa datos personales. Crearlo, respaldarlo y recuperarlo necesita internet.',
);
L(
  '- Crear: en el Pasaporte, tarjeta «Tu avatar» → «Crear mi avatar». Se elige un ícono (huala, garza, martín pescador, perdiz, turca o yeco) y un apodo generado («Otro nombre» propone otro), se acepta el aviso de qué se guarda y se toca «Crear mi avatar».',
);
L(
  '- Código de recuperación: al crearlo la app muestra una vez un código de 16 letras y números (por ejemplo ABCD-EFGH-JKMN-PQRS) y su código QR. Es la única llave del pasaporte: hay que guardarlo fuera del teléfono, con una captura o con «Guardar o enviar la imagen» (Fotos, WhatsApp o correo), y marcar «Ya guardé mi código». Si se pierde el código, no se puede recuperar el pasaporte. Después se puede volver a ver en Ajustes con «Ver mi código».',
);
L(
  '- Autoguardado: no hay que respaldar a mano. La app respalda sola al crear el avatar, al abrir la app y después de cada visita, ronda o Gran Travesía; sin internet lo reintenta cada minuto. La tarjeta muestra «Último respaldo» y el botón «Respaldar ahora» por si se quiere forzar.',
);
L(
  '- Recuperar en otro teléfono o tras reinstalar: Bienvenida → «Ya tengo un pasaporte» → escribir el código, «Escanear mi código» (con la cámara, por ejemplo apuntando a la imagen del código en otro teléfono) o «Leer desde una foto» (una captura guardada en la galería) → «Buscar mi pasaporte» → confirmar con «Sí, es mi pasaporte». El avance vuelve completo.',
);
L(
  '- Dos teléfonos con el mismo pasaporte: manda el último que lo recuperó. El teléfono anterior deja de respaldar y avisa; para seguir en él hay que recuperar el pasaporte otra vez.',
);
L(
  '- Borrar: en Ajustes, «Borrar mi avatar de la nube» elimina el avatar y su copia del avance del servidor.',
);
L(
  '- Sin avatar, el avance queda solo en el teléfono: si se borra la app o se pierde el teléfono, ese avance no se puede recuperar.',
);
L();
L('### Ajustes');
L(
  '- Muestra si se decidió enviar datos anónimos, cuántos datos quedan por enviar y el botón «Enviar ahora»; «Cambiar mi decisión» permite cambiarla.',
);
L('- «Borrar mis datos de este teléfono» borra la visita actual (avance, respuestas e insignias).');
L('- Idioma: Español o English.');
L('- «Tu avatar» (si se creó uno): «Ver mi código» y «Borrar mi avatar de la nube».');
L('- También muestra la versión de la app y del contenido.');
L();
L('### Este asistente');
L(
  '- Es la burbuja de la esquina inferior derecha. Necesita internet; el resto de la app funciona sin conexión.',
);
L(
  '- Responde sobre el Centro, el recorrido, la app y el destino. «Buscar en la web» busca una vez en internet, y se puede adjuntar una foto con el botón de imagen. No escribas datos personales.',
);
L(
  '- Modo voz: el botón «Conversar por voz», dentro del asistente, permite conversar hablando, como una audioguía y sin tocar la pantalla. El asistente escucha, responde en voz alta con una voz natural (si esa voz no está disponible en ese momento, con la voz del teléfono) y vuelve a escuchar. En «Voz de la respuesta» eliges la voz: «Cálida», «Amigable», «Animada» o «Del teléfono»; la app la recuerda y, si la voz elegida no está disponible, responde con la del teléfono y lo avisa. Se puede silenciar el micrófono, interrumpir la respuesta o terminar. Necesita internet y permiso de micrófono. La voz se envía para entender la pregunta y no se guarda; las preguntas y respuestas quedan también en el chat.',
);
L();
L('## Estaciones del recorrido');
L();
const especiePorClave = new Map(contenido.especies.map((e) => [e.clave, e]));
for (const e of contenido.estaciones) {
  L(`### ${e.codigo} · ${e.nombre} (${e.autoguiada ? 'autoguiada' : 'guiada por el personal'})`);
  L(`Tema: ${e.tema}`);
  L(e.texto);
  const especies = (e.especies ?? [])
    .map((c) => especiePorClave.get(c)?.nombre_comun)
    .filter(Boolean);
  if (especies.length > 0) L(`Especies de esta estación: ${especies.join(', ')}.`);
  L(`Fuente: ${e.fuente}`);
  L();
}

L('## Especies');
L();
for (const s of contenido.especies) {
  const cientifico = s.nombre_cientifico ? ` (${s.nombre_cientifico})` : '';
  const estado = s.estado_conservacion ? ` Estado de conservación: ${s.estado_conservacion}.` : '';
  const lugar = s.lugar_observacion ? ` Dónde se observa: ${s.lugar_observacion}.` : '';
  L(`- ${s.nombre_comun}${cientifico}, ${s.grupo}. ${s.descripcion}${estado}${lugar}`);
}
L();

L('## Insignias del pasaporte');
L();
for (const i of contenido.insignias) L(`- ${i.nombre}: ${i.descripcion}.`);
L();

L('## Atractivos del destino (plano oficial)');
L();
for (const comuna of ['Santa Bárbara', 'Quilaco']) {
  L(`### ${comuna}`);
  for (const p of mapa.puntosDeComuna(comuna)) {
    const datos = p.datos.length > 0 ? ` ${p.datos.join(' ')}` : '';
    L(`- Atractivo ${p.numero}: ${p.nombre}. ${p.descripcion}${datos} (Fuente: ${p.fuente})`);
  }
  L();
}

L('## Tipos de servicio del plano');
L();
for (const s of mapa.SERVICIOS_MAPA)
  L(`- ${s.nombre}: ${s.descripcion} ${s.datos.join(' ')}`.trim());
L();

L('## Principales festividades');
L();
L('Solo se conoce el nombre y el mes que trae el plano oficial; no hay más datos.');
for (const f of mapa.FESTIVIDADES_MAPA) L(`- ${f.comuna}: ${f.nombre} (${f.mes}).`);
L();

L('## Oficinas de información turística');
L();
for (const o of guia.OFICINAS_INFORMACION) {
  L(
    `- ${o.nombre}: teléfono ${o.telefono}, correo ${o.correo}, sitio ${o.web}, Facebook «${o.facebook}».`,
  );
}
L();

L('## Guía de servicios (folleto oficial del destino)');
L();
L(
  'Negocios y servicios con su teléfono, tal como los trae el folleto oficial. Los datos pueden estar desactualizados: se recomienda confirmar por teléfono. RG = Registrado en SERNATUR; Q = Sello de calidad turística.',
);
let sector = '';
for (const e of guia.GUIA_SERVICIOS) {
  const clave = `${e.comuna} · ${e.sector}`;
  if (clave !== sector) {
    sector = clave;
    L();
    L(`### ${clave}`);
  }
  const marcas = [e.registroSernatur ? 'RG' : null, e.selloCalidad ? 'Q' : null].filter(Boolean);
  L(
    `- ${e.nombre} — ${e.rubro} (${e.categoria}) — tel. ${e.telefono}${marcas.length ? ` [${marcas.join(', ')}]` : ''}`,
  );
}
L();

L('## Guías de consulta de las estaciones');
L();
L(
  'En las estaciones 1 a 7, toca el botón de la guía bajo el texto de la estación para abrir la lista. Toca una entrada para leer su ficha y usa «Volver» para regresar a la lista. Las fichas incluyen datos y enlaces a las fuentes. Las fotos indican autor y licencia. Las guías funcionan sin conexión, no dan sellos ni cuentan para el pasaporte. La estación 3 también ofrece la Guía de aves del embalse y la estación 7, la Guía de servicios.',
);
L();
for (const g of guiasEstacion) {
  const numero = Number(g.estacion.slice(-2));
  L(`### ${g.boton} (estación ${numero})`);
  L(g.introduccion);
  for (const grupo of g.grupos) {
    L(`#### ${grupo.nombre}`);
    if (grupo.descripcion) L(grupo.descripcion);
    const entradas = g.entradas.filter((e) => e.grupo === grupo.id);
    entradas.forEach((e, i) => {
      const prefijo = grupo.secuencial ? `Etapa ${i + 1}: ` : '';
      L(`- ${prefijo}${e.titulo}${e.subtitulo ? ` — ${e.subtitulo}` : ''}`);
      for (const sec of e.secciones) L(`  - ${sec.titulo}: ${sec.texto}`);
      if (e.datos?.length)
        L(`  - Datos: ${e.datos.map((d) => `${d.etiqueta}: ${d.valor}`).join('; ')}`);
      if (e.etiquetas?.length) L(`  - Etiquetas: ${e.etiquetas.join(', ')}`);
    });
    if (grupo.cierre) L(grupo.cierre);
  }
  L(`Fuentes: ${g.fuentes.map((f) => f.titulo).join('; ')}.`);
  L();
}

L('## Aves del embalse Angostura');
L();
L(
  'Según Colbún (5/12/2024), el sector de avistamiento de aves del embalse alberga 101 especies identificadas, que pueden verse por cámaras conectadas en vivo con el Centro de Visitantes. En diciembre de 2023 el Complejo Biobío de Colbún publicó la 1ª Guía de Aves del embalse Angostura (casi cien páginas). Este es el listado de 100 especies de esa guía (confirmado por el equipo), por grupo, con su familia y su categoría UICN cuando se conoce. Las fichas con foto de 7 de ellas están en la Colección del pasaporte.',
);
const aves = JSON.parse(readFileSync(resolve(raiz, 'contenido/aves/aves_angostura.json'), 'utf8'));
const GRUPOS_AVES = {
  patos_cisnes_cauquenes: 'Patos, cisnes y caiquenes',
  taguas_pidencos_zambullidores: 'Taguas, pidenes y zambullidores',
  garzas_ibis_otras_acuaticas: 'Garzas, ibis y otras acuáticas',
  gaviotas_playeros_riberenas: 'Gaviotas, playeros y ribereñas',
  rapaces_diurnas_carroñeras: 'Rapaces diurnas y carroñeras',
  aves_nocturnas: 'Aves nocturnas',
  loros_carpinteros_picaflores: 'Loros, carpinteros y picaflores',
  bosque_nativo_sotobosque: 'Bosque nativo y sotobosque',
  praderas_matorrales_espacios_abiertos: 'Praderas, matorrales y espacios abiertos',
};
let grupoAve = '';
for (const a of aves) {
  if (a.categoria !== grupoAve) {
    grupoAve = a.categoria;
    L();
    L(`### ${GRUPOS_AVES[a.categoria] ?? a.categoria}`);
  }
  const datos = [a.taxonomia.familia, a.conservacion.uicn].filter(Boolean).join(', ');
  L(`- ${a.nombre_comun} (${a.nombre_cientifico})${datos ? ` — ${datos}` : ''}`);
}
L();

const destino = resolve(raiz, 'contenido/asistente/base_conocimiento.md');
const texto = lineas.join('\n');
// --comprobar: no escribe; falla si la base guardada no es la que sale de este guion (la usa una prueba Jest).
if (process.argv.includes('--comprobar')) {
  let actual = null;
  try {
    actual = readFileSync(destino, 'utf8');
  } catch {
    actual = null;
  }
  if (actual !== texto) {
    console.error(
      'La base del asistente está desactualizada: ejecuta npm run asistente:base desde movil/.',
    );
    process.exit(1);
  }
  console.log('Base del asistente al día.');
  process.exit(0);
}
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, texto, 'utf8');
console.log(`Base del asistente: ${destino} (${lineas.join('\n').length} caracteres)`);
