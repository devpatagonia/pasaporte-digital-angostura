// Plano oficial del destino Angostura del Biobío (pestaña Mapa): puntos de interés, servicios y festividades.
// Los números y los nombres salen del propio plano (docs/fuentes/mapa/plano-angostura-original.png). Las
// descripciones están redactadas con lo que publica el sitio oficial angosturadelbiobio.cl (páginas citadas en
// docs/fuentes/README.md). Si el sitio no publica una ficha del lugar, se dice eso y no se agrega nada más: no se
// inventa contenido. Los datos son locales (funcionan sin conexión) y no pasan por la API.

/** Tamaño en píxeles de la imagen del plano; las posiciones de los puntos se miden sobre ese tamaño. */
export const ANCHO_PLANO = 1012;
export const ALTO_PLANO = 757;

export type ComunaPunto = 'Santa Bárbara' | 'Quilaco';

/** Contenido que muestra la hoja de información (un atractivo o un tipo de servicio). */
export type FichaInformacion = {
  id: string;
  /** Texto corto sobre el título: «Santa Bárbara · Atractivo 3», «Servicio»… */
  etiqueta: string;
  titulo: string;
  descripcion: string;
  /** Datos útiles, uno por línea (ubicación, horario, acceso…). */
  datos: string[];
  /** De dónde sale el texto, para mostrarlo al visitante. */
  fuente: string;
};

export type PuntoMapa = {
  id: string;
  comuna: ComunaPunto;
  numero: number;
  nombre: string;
  /** Centro del número dentro del plano, en píxeles de ANCHO_PLANO × ALTO_PLANO. */
  x: number;
  y: number;
  descripcion: string;
  datos: string[];
  fuente: string;
};

const SITIO = 'Sitio oficial Angostura del Biobío (angosturadelbiobio.cl)';
const SIN_FICHA = 'Lugar señalado en el plano oficial del destino Angostura del Biobío.';
const SIN_FICHA_DATO = 'El sitio oficial todavía no publica más información de este lugar.';
const SOLO_PLANO = 'Plano oficial del destino Angostura del Biobío';

const PLAYA_LIBRE =
  'Es uno de los dos balnearios públicos y gratuitos a orillas del Embalse Angostura (uno en Quilaco y otro en Santa Bárbara).';
const PLAYA_DATOS = [
  'Servicios: baños públicos, embarcadero, salvavidas y contenedores de basura.',
  'Hay emprendedores locales que arriendan kayak y ofrecen paseos por el embalse.',
  'Abierto entre el 15 de diciembre y el 15 de marzo: lunes a viernes de 13:00 a 21:00; sábados y domingos de 11:00 a 21:00.',
  'Entrada liberada para todo público.',
];

export const PUNTOS_MAPA: readonly PuntoMapa[] = [
  // ---- Santa Bárbara (hexágonos del plano) ----
  {
    id: 'SB-01',
    comuna: 'Santa Bárbara',
    numero: 1,
    nombre: 'Santuario Santa Bárbara',
    x: 293,
    y: 607,
    descripcion:
      'Está frente a la Plaza de Armas Isabel Riquelme y guarda la milagrosa imagen de la virgen de Santa Bárbara. Según el sitio oficial, es el único santuario reconocido en Chile que venera a esta virgen, cada 4 de diciembre.',
    datos: ['Dónde: Arturo Prat 614, Santa Bárbara.'],
    fuente: SITIO,
  },
  {
    id: 'SB-02',
    comuna: 'Santa Bárbara',
    numero: 2,
    nombre: 'Plaza de Armas Isabel Riquelme',
    x: 378,
    y: 602,
    descripcion:
      'Lugar histórico levantado sobre el terreno del antiguo fuerte de Santa Bárbara; recuerda la segunda fundación de la ciudad. Es un sitio de encuentro con espectáculos artísticos a lo largo del año.',
    datos: ['Dónde: calle Arturo Prat, entre Rosas, San Martín y Manuel Rodríguez, Santa Bárbara.'],
    fuente: SITIO,
  },
  {
    id: 'SB-03',
    comuna: 'Santa Bárbara',
    numero: 3,
    nombre: 'Parque Apícola',
    x: 262,
    y: 586,
    descripcion:
      'Parque urbano temático sobre la identidad apícola (de las abejas y la miel) de Santa Bárbara y sus alrededores.',
    datos: [
      'Tiene floración nativa y melífera, feria de productos locales, estacionamientos, servicios higiénicos y circuito de calistenia.',
      'Desde el parque se ve el volcán Callaqui.',
      'Dónde: sector norte de la ciudad, avenida Federico Puga con Diego Portales.',
      'Acceso liberado.',
    ],
    fuente: SITIO,
  },
  {
    id: 'SB-04',
    comuna: 'Santa Bárbara',
    numero: 4,
    nombre: 'Laguna Danubio Azul',
    x: 514,
    y: 694,
    descripcion:
      'Espacio del Complejo Deportivo Alcalde René Correa Hermosilla, junto a la ribera del río Biobío. Su nombre viene de obras de teatro de la década de 1960.',
    datos: [
      'Hay centro de eventos, estadio municipal, cancha de tenis, skatepark, polideportivo y piscina.',
      'Tiene un anfiteatro rodeado de castaños.',
      'Dónde: entrada sur-poniente, ruta Q-61R, calle Arturo Prat.',
    ],
    fuente: SITIO,
  },
  {
    id: 'SB-05',
    comuna: 'Santa Bárbara',
    numero: 5,
    nombre: 'Costanera Mirador Biobío',
    x: 443,
    y: 560,
    descripcion:
      'Mirador desde donde se ven la cordillera de Los Andes, el cordón Tricauco y el Puente Quilaco. Es un buen lugar para sacar fotos.',
    datos: ['Dónde: salida este de Santa Bárbara.'],
    fuente: SITIO,
  },
  {
    id: 'SB-06',
    comuna: 'Santa Bárbara',
    numero: 6,
    nombre: 'Centro Histórico Cultural',
    x: 351,
    y: 684,
    descripcion:
      'Construcción que une las culturas pehuenche y chilena. Muestra la historia del valle, del río Biobío y de los asentamientos Pitrén, y cómo se desarrolló Santa Bárbara hasta hoy. Se visita con guías turísticos.',
    datos: ['Dónde: Q-61, entrada oeste de la ciudad, viniendo desde Los Ángeles.'],
    fuente: SITIO,
  },
  {
    id: 'SB-07',
    comuna: 'Santa Bárbara',
    numero: 7,
    nombre: 'Cerro El Calvario de Los Notros',
    x: 284,
    y: 191,
    descripcion: SIN_FICHA,
    datos: [SIN_FICHA_DATO],
    fuente: SOLO_PLANO,
  },
  {
    id: 'SB-08',
    comuna: 'Santa Bárbara',
    numero: 8,
    nombre: 'Mirador Parque Angostura',
    x: 259,
    y: 361,
    descripcion:
      'Mirador del Parque Angostura. El sitio oficial describe dos miradores en el parque: el Mirador Central Angostura y el Mirador Huequecura.',
    datos: [
      'Mirador Central Angostura: se llega desde el Centro de Visitantes y ofrece la primera vista del embalse. Abre durante la temporada de verano.',
      'Mirador Huequecura: vista del embalse, del muro de la presa y de la casa de máquinas, en un sendero de 400 m (unos 30 minutos). Entrada liberada.',
    ],
    fuente: SITIO,
  },
  {
    id: 'SB-09',
    comuna: 'Santa Bárbara',
    numero: 9,
    nombre: 'Playa Pública Santa Bárbara',
    x: 181,
    y: 291,
    descripcion: PLAYA_LIBRE,
    datos: PLAYA_DATOS,
    fuente: SITIO,
  },
  {
    id: 'SB-10',
    comuna: 'Santa Bárbara',
    numero: 10,
    nombre: 'Cordillera Siete Picos, Trikauco',
    x: 162,
    y: 132,
    descripcion:
      'Cordillera rocosa y afilada de 1.830 metros de altura, que forma una especie de búnker natural. Fue un lugar estratégico de acogida para los pehuenches. Su nombre en chedungün se relaciona con Trentren Vilu, la «Serpiente Terrestre».',
    datos: [
      'Para recorrerla, el sitio oficial recomienda consultar a los operadores turísticos de la zona.',
    ],
    fuente: SITIO,
  },
  {
    id: 'SB-11',
    comuna: 'Santa Bárbara',
    numero: 11,
    nombre: 'Santuario Santa Teresa Aguas Blancas',
    x: 345,
    y: 121,
    descripcion:
      'Centro de oración y reflexión dedicado a la primera santa chilena, Santa Teresa de Jesús de Los Andes. Es de propiedad privada, con acceso liberado al público en ciertos horarios.',
    datos: [
      'Visitas: martes de 14:00 a 19:00; de miércoles a domingo de 09:00 a 12:00 y de 14:00 a 19:00.',
      'Fiesta patronal: 13 de julio.',
      'Dónde: ruta Q-61.',
    ],
    fuente: SITIO,
  },
  {
    id: 'SB-12',
    comuna: 'Santa Bárbara',
    numero: 12,
    nombre: 'Cordillera Pepa',
    x: 236,
    y: 70,
    descripcion:
      'El cerro La Pepa mide 1.853 metros, está rodeado de bosque nativo y tiene paredes rocosas verticales hacia el este. Forma parte de la cordillera Tricauco y es uno de los mejores miradores del volcán Callaqui.',
    datos: [
      'Para recorrerlo, el sitio oficial recomienda consultar a los operadores turísticos de la zona.',
    ],
    fuente: SITIO,
  },
  // ---- Quilaco (cuadrados del plano) ----
  {
    id: 'QU-01',
    comuna: 'Quilaco',
    numero: 1,
    nombre: 'La Higuera',
    x: 617,
    y: 479,
    descripcion:
      'Balneario a orillas del río Lirquén, uno de los más visitados de Quilaco durante todo el año. Parece una laguna natural, con áreas verdes y agua cristalina.',
    datos: [
      'Hay senderos marcados de unos 400 m río arriba hasta El Remolino, otro paraje de la comuna.',
    ],
    fuente: SITIO,
  },
  {
    id: 'QU-02',
    comuna: 'Quilaco',
    numero: 2,
    nombre: 'Balneario Los Llanos',
    x: 696,
    y: 402,
    descripcion: SIN_FICHA,
    datos: [SIN_FICHA_DATO],
    fuente: SOLO_PLANO,
  },
  {
    id: 'QU-03',
    comuna: 'Quilaco',
    numero: 3,
    nombre: 'Parque Recreativo',
    x: 694,
    y: 296,
    descripcion: SIN_FICHA,
    datos: [SIN_FICHA_DATO],
    fuente: SOLO_PLANO,
  },
  {
    id: 'QU-04',
    comuna: 'Quilaco',
    numero: 4,
    nombre: 'Centro de Visitantes',
    x: 513,
    y: 240,
    descripcion:
      'Espacio dentro del Parque Angostura sobre el rol del agua en el ciclo de la vida, la fauna y la flora locales, la historia del proyecto Angostura, los hitos de Quilaco y Santa Bárbara y los atractivos del destino.',
    datos: [
      'Abre de martes a domingo. Temporada baja (1 de marzo al 31 de diciembre): 09:00 a 17:00. Temporada alta (2 de enero al 28 de febrero): 11:00 a 19:00.',
      'Visitas coordinadas: teléfono 43 2524767.',
      'Entrada liberada para todo público.',
    ],
    fuente: SITIO,
  },
  {
    id: 'QU-05',
    comuna: 'Quilaco',
    numero: 5,
    nombre: 'Playa Pública Quilaco',
    x: 503,
    y: 150,
    descripcion: PLAYA_LIBRE,
    datos: PLAYA_DATOS,
    fuente: SITIO,
  },
  {
    id: 'QU-06',
    comuna: 'Quilaco',
    numero: 6,
    nombre: 'Reserva Pemehue',
    x: 673,
    y: 67,
    descripcion:
      'Reserva Nacional Altos de Pemehue: 18.555 hectáreas de bosque nativo cordillerano, con senderos y lagunas. Protege especies como el cóndor, los caiquenes, los zorros y los pumas.',
    datos: [
      'Según el sitio oficial, al revisarlo estaba temporalmente cerrada al acceso público, hasta nuevo aviso. Conviene confirmar antes de ir.',
    ],
    fuente: SITIO,
  },
  {
    id: 'QU-07',
    comuna: 'Quilaco',
    numero: 7,
    nombre: 'Balsadero Callaqui',
    x: 503,
    y: 36,
    descripcion:
      'Servicio gratuito del Ministerio de Obras Públicas para cruzar el río, pensado para quienes viven o trabajan en el sector y para los turistas que visitan la Reserva Nacional Altos de Pemehue. Los operadores trasladan la balsa a pulso.',
    datos: [
      'Pueden cruzar hasta 2 vehículos.',
      'Horario habitual: de lunes a jueves hasta las 17:30 y los viernes hasta las 16:30.',
      'Es gratuito.',
    ],
    fuente: SITIO,
  },
  {
    id: 'QU-08',
    comuna: 'Quilaco',
    numero: 8,
    nombre: 'Oficina de Turismo',
    x: 676,
    y: 512,
    descripcion: SIN_FICHA,
    datos: [SIN_FICHA_DATO],
    fuente: SOLO_PLANO,
  },
  {
    id: 'QU-09',
    comuna: 'Quilaco',
    numero: 9,
    nombre: 'Arboretum',
    x: 576,
    y: 178,
    descripcion:
      'Espacio Arboretum: 4,2 hectáreas en la ribera sur del Biobío, en Quilaco, con un sendero interpretativo de 350 m entre especies nativas como coihue, guindo santo, pitra, roble, raulí, ciprés de cordillera y corcolén. La visita es autoguiada.',
    datos: [
      'Temporada baja (1 de marzo al 31 de diciembre): martes a domingo de 09:00 a 17:00.',
      'Temporada alta (enero y febrero): lunes a viernes de 13:00 a 20:00; sábados, domingos y festivos de 11:00 a 20:00.',
      'Está dentro del Parque Angostura.',
    ],
    fuente: SITIO,
  },
  {
    id: 'QU-10',
    comuna: 'Quilaco',
    numero: 10,
    nombre: 'Mirador Quilaco',
    x: 907,
    y: 689,
    descripcion: SIN_FICHA,
    datos: [SIN_FICHA_DATO],
    fuente: SOLO_PLANO,
  },
  {
    id: 'QU-11',
    comuna: 'Quilaco',
    numero: 11,
    nombre: 'Mirador Presa',
    x: 549,
    y: 361,
    descripcion: SIN_FICHA,
    datos: [SIN_FICHA_DATO],
    fuente: SOLO_PLANO,
  },
  {
    id: 'QU-12',
    comuna: 'Quilaco',
    numero: 12,
    nombre: 'Puente Quilaco',
    x: 492,
    y: 517,
    descripcion:
      'Puente de la década de 1950 que une Santa Bárbara con Quilaco; su nombre en mapudungún es «Tres Aguas». Es un punto de observación tranquilo y una alternativa de conexión con el sur del país.',
    datos: [
      'Mide 214 m de largo y 8 m de ancho.',
      'Dónde: ruta Q-71, a 2 km de la Plaza de Armas.',
    ],
    fuente: SITIO,
  },
];

export type ServicioMapa = {
  id: string;
  nombre: string;
  /** Nombre de ícono de Ionicons. */
  icono:
    | 'home-outline'
    | 'bonfire-outline'
    | 'water-outline'
    | 'boat-outline'
    | 'sunny-outline'
    | 'restaurant-outline'
    | 'leaf-outline';
  descripcion: string;
  datos: string[];
};

// Los siete tipos de servicio de la leyenda del plano.
export const SERVICIOS_MAPA: readonly ServicioMapa[] = [
  {
    id: 'cabana',
    nombre: 'Cabaña',
    icono: 'home-outline',
    descripcion:
      'En el destino hay alojamiento en cabañas, además de campings, domos y hoteles, con una gran variedad de alternativas.',
    datos: ['Lista completa de alojamientos en angosturadelbiobio.cl.'],
  },
  {
    id: 'camping',
    nombre: 'Camping',
    icono: 'bonfire-outline',
    descripcion:
      'Hay campings en la zona, como Los Notros, La Patagua de Lo Nieve y Trompelhueno. El Parque Angostura también cuenta con campings.',
    datos: ['Lista completa de alojamientos en angosturadelbiobio.cl.'],
  },
  {
    id: 'balneario',
    nombre: 'Balneario',
    icono: 'water-outline',
    descripcion:
      'Lugares para bañarse y descansar junto al agua, como el Balneario Higuera, a orillas del río Lirquén, en Quilaco.',
    datos: ['Mira «La Higuera» en el plano para más información.'],
  },
  {
    id: 'aventura',
    nombre: 'Aventura',
    icono: 'boat-outline',
    descripcion:
      'Opciones para quienes disfrutan de las caminatas, la aventura y la adrenalina, como kayak y rafting en el río Biobío.',
    datos: ['Los emprendedores del destino se listan en angosturadelbiobio.cl.'],
  },
  {
    id: 'playa',
    nombre: 'Playa',
    icono: 'sunny-outline',
    descripcion:
      'Dos playas públicas y gratuitas a orillas del Embalse Angostura, una en Quilaco y otra en Santa Bárbara.',
    datos: [
      'Abiertas entre el 15 de diciembre y el 15 de marzo.',
      'Mira «Playa Pública» en el plano para ver horarios y servicios.',
    ],
  },
  {
    id: 'restaurante',
    nombre: 'Restaurante y Cafetería',
    icono: 'restaurant-outline',
    descripcion:
      'Hay desde restaurantes de comida típica chilena hasta locales de comida rápida, además de cafés y pastelerías.',
    datos: ['Lista completa de lugares para comer en angosturadelbiobio.cl.'],
  },
  {
    id: 'spa',
    nombre: 'Spa',
    icono: 'leaf-outline',
    descripcion:
      'Espacios de relajo y salud para descansar durante la visita, como el Spa y Restorán Küme Mongüe y KA Esencial Spa.',
    datos: ['Lista completa en la categoría «Relajo y Salud» de angosturadelbiobio.cl.'],
  },
];

export type FestividadMapa = { id: string; comuna: ComunaPunto; nombre: string; mes: string };

// «Principales festividades» del plano oficial; el sitio oficial no publica más datos de ellas.
export const FESTIVIDADES_MAPA: readonly FestividadMapa[] = [
  { id: 'SB-F1', comuna: 'Santa Bárbara', nombre: 'Festival de la Miel', mes: 'Febrero' },
  {
    id: 'SB-F2',
    comuna: 'Santa Bárbara',
    nombre: 'Feria Costumbrista de Santa Bárbara',
    mes: 'Febrero',
  },
  { id: 'SB-F3', comuna: 'Santa Bárbara', nombre: 'Feria de Invierno', mes: 'Agosto' },
  { id: 'SB-F4', comuna: 'Santa Bárbara', nombre: 'Feria de la Chilenidad', mes: 'Septiembre' },
  { id: 'SB-F5', comuna: 'Santa Bárbara', nombre: 'Juegos Artificiales', mes: 'Diciembre' },
  { id: 'QU-F1', comuna: 'Quilaco', nombre: 'Feria Costumbrista de la Cereza', mes: 'Enero' },
  { id: 'QU-F2', comuna: 'Quilaco', nombre: 'Fiesta del Chivo', mes: 'Enero' },
  { id: 'QU-F3', comuna: 'Quilaco', nombre: 'Fiesta Los Llanos', mes: 'Febrero' },
  { id: 'QU-F4', comuna: 'Quilaco', nombre: 'Fiesta de la Cruz de Mayo', mes: 'Mayo' },
  {
    id: 'QU-F5',
    comuna: 'Quilaco',
    nombre: 'Festival de la voz «Quilaco canta entre ríos»',
    mes: 'Enero',
  },
];

export function fichaDePunto(punto: PuntoMapa): FichaInformacion {
  return {
    id: punto.id,
    etiqueta: `${punto.comuna} · Atractivo ${punto.numero}`,
    titulo: punto.nombre,
    descripcion: punto.descripcion,
    datos: punto.datos,
    fuente: punto.fuente,
  };
}

export function fichaDeServicio(servicio: ServicioMapa): FichaInformacion {
  return {
    id: servicio.id,
    etiqueta: 'Servicio',
    titulo: servicio.nombre,
    descripcion: servicio.descripcion,
    datos: servicio.datos,
    fuente: SITIO,
  };
}

/** Puntos de una comuna, por número del plano. */
export function puntosDeComuna(comuna: ComunaPunto): PuntoMapa[] {
  return PUNTOS_MAPA.filter((p) => p.comuna === comuna).sort((a, b) => a.numero - b.numero);
}
