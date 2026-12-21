import aves from './aves.json';
import cicloAgua from './cicloAgua.json';
import destino from './destino.json';
import guias from './guias.json';
import interfaz from './interfaz.json';
import preguntas from './preguntas.json';
import recorrido from './recorrido.json';

export type Idioma = 'es' | 'en';

// Las claves son el texto de origen, nunca la posición, la respuesta correcta ni el id.
// Una versión descargada que cambie el texto conserva el original hasta tener traducción.
const ingles: Readonly<Record<string, string>> = {
  ...aves,
  ...cicloAgua,
  ...destino,
  ...guias,
  ...preguntas,
  ...recorrido,
  ...interfaz,
};

function buscar(tabla: Readonly<Record<string, string>>, clave: string) {
  return Object.prototype.hasOwnProperty.call(tabla, clave) ? tabla[clave] : undefined;
}

export function tieneTraduccion(texto: string): boolean {
  return Boolean(buscar(ingles, texto)?.trim());
}

// Los números conservan su orden y ceros iniciales, incluso en las etiquetas accesibles.
const cantidades: Readonly<Record<string, string>> = {
  '# de #': '# of #',
  'Todas #/#': 'All #/#',
  'Flora #/#': 'Plants #/#',
  'Fauna #/#': 'Wildlife #/#',
  '# y media de #': '#.5 of #',
  'media de #': '0.5 of #',
  'Nueva visita con el contenido #.': 'New visit with content version #.',
  'Gran Travesía desbloqueada: # estaciones con ronda superada.':
    'Grand Journey unlocked. Rounds completed at # stations.',
  'No se registró la visita de EST-#.': 'Visit to EST-# could not be recorded.',
  'Escala de letra: #.# (Colección usa # columna desde #.#)':
    'Font scale: #.# (Collection uses # column starting at #.#)',
  '# de # sellos': '# of # stamps',
  '# de # especies descubiertas': '# of # species discovered',
  '# de # descubiertas': '# of # discovered',
  '# de # estaciones completadas': '# of # stations completed',
  '# de # plumas': '# of # feathers',
  '# plumas de #': '# of # feathers',
  '# de # correctas': '# of # correct',
  '# de # correcta': '# of # correct',
  'mejor corriente: #': 'best streak: #',
  'Pregunta # de #': 'Question # of #',
  'Estación #': 'Station #',
  'Etapa #': 'Stage #',
  'Paso #': 'Step #',
  'Hito #': 'Milestone #',
  'Paso # de #': 'Step # of #',
  'Hito # de #': 'Milestone # of #',
  'Etapa # de #': 'Stage # of #',
  'ESTACIÓN #': 'STATION #',
  'Atractivo #': 'Attraction #',
  'atractivo #': 'attraction #',
  'Desafío, estación #': 'Challenge, station #',
  'DESAFÍO · ESTACIÓN #': 'CHALLENGE · STATION #',
  'Contenido de la estación #': 'Station # content',
  'Visita la estación #': 'Visit station #',
  'visita la estación #': 'visit station #',
  'Visita la estación # para descubrirla.': 'Visit station # to discover it.',
  'Recorre # estaciones, descubre especies del entorno y completa tu pasaporte.':
    'Explore # stations, discover local species and complete your passport.',
  'Te faltan # sellos para completarlo.': '# stamps left to complete it.',
  'Te faltan # estaciones por completar.': '# stations left to complete.',
  'Completaste las # estaciones del recorrido.': 'You completed all # stations on the route.',
  'Completa el recorrido: visita las # estaciones': 'Complete the route by visiting all # stations',
  'Visita # estaciones': 'Visit # stations',
  'Visita # estación': 'Visit # station',
  'Descubre # especies': 'Discover # species',
  'Descubre # especie': 'Discover # species',
  'Responde # desafíos': 'Answer # challenges',
  'Responde # desafío': 'Answer # challenge',
  'Reúne # plumas': 'Collect # feathers',
  'Reúne # pluma': 'Collect # feather',
  'Supera las rondas de # estaciones': 'Pass rounds at # stations',
  'Consigue # plumas en modo Experto en # estación': 'Earn # feathers in Expert mode at # station',
  'Consigue # plumas en modo Experto en # estaciones':
    'Earn # feathers in Expert mode at # stations',
  'Logra # aciertos seguidos': 'Get # correct answers in a row',
  '# estaciones': '# stations',
  '# especies': '# species',
  '# resultados': '# results',
  '# preguntas': '# questions',
  'Hay # preguntas para esta elección.': '# questions match your selection.',
  'Se necesitan al menos # para jugar. Elige otra estación u otra dificultad.':
    'You need at least # to play. Choose another station or difficulty.',
  'Tu mejor marca: # de # plumas.': 'Personal best: # of # feathers.',
  '# preguntas de todo el recorrido; primero vuelven las que fallaste antes.':
    '# questions from the whole route. Questions you missed come first.',
  'Supera la ronda de las # estaciones con desafío para desbloquearla: llevas # de #.':
    'Pass all # challenge stations to unlock it. You have passed # of #.',
  'Supera la ronda de las # estaciones con desafío para desbloquearla (llevas # de #).':
    'Pass all # challenge stations to unlock it (# of # passed).',
  'Corriente: # de #': 'Streak: # of #',
  '# comodines': '# lifelines',
  '# gotas': '# drops',
  '# y media gotas': '#.5 drops',
  'Gotas: # de #': 'Drops: # of #',
  'Gotas: media de #': 'Drops: half of #',
  'Gotas: # y media de #': 'Drops: #.5 of #',
  'Contenido: versión #': 'Content version #',
  'Contenido instalado: versión #': 'Installed content version #',
  'Se instaló la versión #': 'Version # installed',
  '# borrados no se pudieron confirmar en el servidor.':
    'The server could not confirm # deletions.',
  '# borrados pendientes en el servidor.': '# deletions pending on the server.',
  '# borrados confirmados por el servidor.': '# deletions confirmed by the server.',
  '# registros no fueron aceptados y no se volverán a enviar. Tu avance en la app no cambia.':
    '# records were rejected and will not be sent again. Your progress is unchanged.',
  'Hiciste muchas preguntas seguidas. Espera # segundos e intenta de nuevo.':
    'Too many questions in a row. Wait # seconds and try again.',
  '# minutos': '# minutes',
  '# segundos': '# seconds',
  'PIN incorrecto. Te quedan # intentos antes del bloqueo.':
    'Incorrect PIN. # attempts left before lockout.',
  'Hay # registros sin enviar al servidor. Si reinicias ahora, se perderán.':
    '# records have not been sent. Resetting now will erase them.',
  'Hay # registros locales sin enviar. Como no se aceptó el envío de datos, no se enviarán al servidor y se perderán al reiniciar.':
    '# local records are pending. Data sharing was declined. Resetting will erase these records without sending them.',
  'Hay # registros sin enviar y este equipo no tiene servidor configurado. Si reinicias ahora, se perderán.':
    '# records are pending and no server is configured. Resetting now will erase them.',
  'También se eliminarán # registros pendientes de envío.':
    '# pending records will also be deleted.',
  'Solo se enviarán los registros de visitas que aceptaron el envío de datos (# de #).':
    'Only records from visits with consent will be sent (# of #).',
  // Avatar del pasaporte (08_avatar.md).
  '# estaciones visitadas': '# stations visited',
  '# superadas': '# passed',
  '# insignias': '# badges',
  '# plumas': '# feathers',
  'Demasiados intentos. Espera # minutos.': 'Too many attempts. Wait # minutes.',
};

const meses: Record<string, string> = {
  enero: 'January',
  febrero: 'February',
  marzo: 'March',
  abril: 'April',
  mayo: 'May',
  junio: 'June',
  julio: 'July',
  agosto: 'August',
  septiembre: 'September',
  octubre: 'October',
  noviembre: 'November',
  diciembre: 'December',
};

export function enIngles(original: string): string {
  return traducirFrase(original, true);
}

// Un texto editorial nuevo puede contener palabras que coincidan con botones o títulos.
// Solo se descomponen las etiquetas accesibles y los formatos conocidos de la interfaz.
export function textoEnIngles(original: string): string {
  const compuesto =
    original.includes(' ·') ||
    /^(?:Estación\s\d+|\d+ |[A-D]\. |La ronda final del recorrido\.|Hay \d+ preguntas |Listado: )/.test(
      original,
    );
  return traducirFrase(original, compuesto);
}

function traducirFrase(original: string, compuesta: boolean): string {
  const texto = original.trim().replace(/\s+/g, ' ');
  const literal = buscar(ingles, original) ?? buscar(ingles, texto);
  if (literal) return literal;
  if (!texto || !/[a-záéíóúñ]/i.test(texto)) return original;
  const numeros = texto.match(/\d+/g);
  if (numeros) {
    const formato = buscar(cantidades, texto.replace(/\d+/g, '#'));
    if (formato) {
      let i = 0;
      return formato.replace(/#/g, () => numeros[i++]);
    }
  }
  const fecha = /^(Visita del |Obtenida el |Respaldado el )?(\d+) de ([a-z]+) de (\d{4})$/.exec(
    texto,
  );
  if (fecha && buscar(meses, fecha[3])) {
    const prefijo =
      fecha[1] === 'Visita del '
        ? 'Visited on '
        : fecha[1] === 'Respaldado el '
          ? 'Backed up on '
          : fecha[1]
            ? 'Earned on '
            : '';
    return prefijo + meses[fecha[3]] + ' ' + fecha[2] + ', ' + fecha[4];
  }
  const correcta = /^La respuesta correcta es la ([A-D]): (.+)\.$/.exec(texto);
  if (correcta) return 'The correct answer is ' + correcta[1] + ': ' + enIngles(correcta[2]) + '.';
  const opcion = /^Opción ([A-D]): (.+)$/.exec(texto);
  if (opcion) return 'Option ' + opcion[1] + ': ' + enIngles(opcion[2]);
  const ultimo = /^Último envío: (.+) a las (.+)$/.exec(texto);
  if (ultimo) return 'Last sent ' + enIngles(ultimo[1]) + ' at ' + ultimo[2];
  const respaldo = /^Último respaldo: (.+) a las (.+)$/.exec(texto);
  if (respaldo) return 'Last backup ' + enIngles(respaldo[1]) + ' at ' + respaldo[2];
  const tiempo = /^(\d+ minutos?) y (\d+ segundos?)$/.exec(texto);
  if (tiempo) return enIngles(tiempo[1]) + ' and ' + enIngles(tiempo[2]);
  const ajuste = /^(Sube|Baja) la dificultad: (.+)\.$/.exec(texto);
  if (ajuste)
    return (
      'Difficulty ' +
      (ajuste[1] === 'Sube' ? 'increased' : 'decreased') +
      ' to ' +
      enIngles(ajuste[2]) +
      '.'
    );

  const rotulo = /^([^:]+): (.+)$/.exec(texto);
  if (rotulo && tieneTraduccion(rotulo[1])) return ingles[rotulo[1]] + ': ' + enIngles(rotulo[2]);
  const alternativa = /^([A-D]\. )(.+)$/.exec(texto);
  if (alternativa) return alternativa[1] + textoEnIngles(alternativa[2]);
  for (const [inicio, traduccion] of prefijos) {
    if (texto.startsWith(inicio)) return traduccion + enIngles(texto.slice(inicio.length));
  }
  if (texto.endsWith('…')) return enIngles(texto.slice(0, -1)) + '…';
  if (!compuesta) return original;
  // Conservar el punto al traducir cada oración, por ejemplo en las instrucciones del quiz.
  if (texto.includes('. ')) {
    return texto
      .split('. ')
      .map((parte, i, partes) => enIngles(i === partes.length - 1 ? parte : parte + '.'))
      .join(' ');
  }
  if (texto.endsWith('.')) return enIngles(texto.slice(0, -1)) + '.';
  for (const separador of [', ', ' · ', ': ']) {
    if (texto.includes(separador)) return texto.split(separador).map(enIngles).join(separador);
  }
  return original;
}

const prefijos = [
  ['Llamar al ', 'Call '],
  ['Escribir a ', 'Email '],
  ['Abrir el sitio ', 'Open website '],
  ['teléfono ', 'phone '],
  ['Atractivos de ', 'Attractions in '],
  ['Avance de la insignia ', 'Badge progress for '],
  [
    'Descripción: Wikipedia en español, artículo «',
    'Description adapted from Spanish Wikipedia, article «',
  ],
  ['Completa todas las estaciones para obtenerlo. ', 'Complete every station to earn it. '],
  ['Reinicio bloqueado. Intenta de nuevo en ', 'Reset locked. Try again in '],
] as const;
