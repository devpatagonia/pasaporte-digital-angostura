// Guía de servicios del destino Angostura del Biobío: alojamiento, comida, guías, transporte y más, de Santa
// Bárbara y Quilaco, con su teléfono. Transcrita del folleto oficial del destino (docs/fuentes/guia/); los
// teléfonos están tal como se imprimen. Es contenido local (funciona sin conexión): no pasa por la API ni por el
// paquete de contenido. Son datos de negocios y oficinas públicas; la app no guarda datos del visitante.

export type ComunaGuia = 'Santa Bárbara' | 'Quilaco';

export const CATEGORIAS_GUIA = [
  'Alojamiento',
  'Comida',
  'Aventura y guías',
  'Transporte',
  'Artesanía y productos',
  'Otros servicios',
] as const;
export type CategoriaGuia = (typeof CATEGORIAS_GUIA)[number];

export type EntradaGuia = {
  id: string;
  comuna: ComunaGuia;
  /** Sector del folleto: «Urbano», «Los Notros», «Loncopangue»… */
  sector: string;
  nombre: string;
  /** Rubro tal como lo imprime el folleto: «Hospedaje y Restaurante», «Guía montaña»… */
  rubro: string;
  categoria: CategoriaGuia;
  /** Teléfono como se imprime en el folleto. */
  telefono: string;
  /** Marca «Registrado SERNATUR» del folleto. */
  registroSernatur: boolean;
  /** Marca «Sello calidad turística» del folleto. */
  selloCalidad: boolean;
};

type Marca = 'RG' | 'Q' | 'Q+RG';
type Fila = [
  nombre: string,
  rubro: string,
  categoria: CategoriaGuia,
  telefono: string,
  marca?: Marca,
];

const A = 'Alojamiento';
const C = 'Comida';
const V = 'Aventura y guías';
const T = 'Transporte';
const P = 'Artesanía y productos';
const O = 'Otros servicios';

// Cada sector, en el orden del folleto.
const SANTA_BARBARA: readonly (readonly [sector: string, filas: readonly Fila[]])[] = [
  [
    'Mañil',
    [
      ['Guillermo Purrán', 'Artesanía Pehuenche', P, '9 75702045'],
      ['Brotes Nativos', 'Agroturismo', O, '9 65681892'],
      ['La Barcaza', 'Hospedaje', A, '952180736', 'RG'],
      ['Refugio Las Taguas', 'Hospedaje', A, '9 92630310'],
    ],
  ],
  [
    'Urbano',
    [
      ['Sra. Tina', 'Hospedaje y Restaurante', A, '432 581 205', 'RG'],
      ['Las Totoras', 'Hospedaje y Restaurante', A, '432 581 509', 'RG'],
      ['El Rancho', 'Hospedaje y Restaurante', A, '432 589 265'],
      ['Hostal Baquedano', 'Hospedaje', A, '957818585', 'RG'],
      ['Papa Rica', 'Restaurante', C, '957818585', 'RG'],
      ['Retro Pizza', 'Restaurante y reparto', C, '9 42803805'],
      ['Mieles Entretenidas', 'Miel con sabores', P, '9 66495277'],
      ['La Terraza', 'Comida rápida', C, '432 541 380'],
      ['La Posada', 'Hostal', A, '9 72117247'],
      ['Monte Bajo', 'Centro de eventos', O, '9 66165619'],
      ['La Posada', 'Hotel', A, '432 589521'],
      ['El Rincón Campesino', 'Comidas típicas', C, '9 82841921'],
      ['Gregorio Arriagada', 'Mieles gourmet', P, '9 81390709'],
      ['Tutti Cuanti', 'Artesanía', P, '9 92163632'],
      ['Cuchara de palo', 'Restaurante', C, '9 73156031'],
      ['El Rinconcito', 'Restaurante', C, '9 75104037'],
      ['Delicias de Leonor', 'Cafetería', C, '9 77009577'],
      ['Sabor Natural', 'Comida casera', C, '9 62654352'],
      ['El Medio Pollo', 'Comida rápida', C, '9 442 883 890'],
      ['Los Venegas', 'Restaurante', C, '432 581 715'],
      ['Juanita', 'Fábrica de empanadas', C, '432 5819 916'],
      ['Don Enrique', 'Pensión', A, '9 73156031'],
      ['Ribera del Biobío', 'Cabañas', A, '9 72117244'],
      ['Emilio Rent a Car', 'Transporte turístico', T, '9 65895190'],
      ['Felipe Gangas', 'Transporte turístico', T, '9 85839830'],
      ['José Rocha', 'Transporte turístico', T, '9 87343304'],
      ['Aránguiz', 'Transporte turístico', T, '9 65895190'],
    ],
  ],
  [
    'Guías de turismo',
    [
      ['Ignacio Valdés', 'Guía de montaña', V, '9 77950104'],
      ['Biobío Rafting', 'Guía de descenso de río', V, '9 78659689', 'RG'],
      ['Survival Trekk', 'Actividades deportivas', V, '9 95139408', 'RG'],
    ],
  ],
  [
    'Bajo Mininco',
    [
      ['Kechu Huitral', 'Lanas y tejidos', P, '9 66458507'],
      ['El Nativo', 'Camping y cabañas', A, '9 76889657'],
      ['Callaqui', 'Cerveza artesanal', P, '9 96893187'],
      ['Santa Sofía', 'Cabañas, piscina', A, '43 2 197 4198', 'RG'],
      ['Domo Nelkewe', 'Hospedaje', A, '9 94730634'],
    ],
  ],
  [
    'Los Notros',
    [
      ['Los Notros', 'Cafetería', C, '9 86164643'],
      ['Los Notros', 'Muebles rústicos', P, '9 50351105'],
      ['Los Notros', 'Kiosco', O, '9 74001389'],
      ['Rincón del Lago', 'Restaurante', C, '9 99274696', 'RG'],
      ['Los Notros', 'Camping', A, '9 67354165', 'Q+RG'],
      ['El Correntino', 'Embarcación', V, '9 91597716'],
    ],
  ],
  [
    'Aguas Blancas',
    [
      ['Aldea Antukelen', 'Cabañas, laguna', A, '9 78558785', 'RG'],
      ['Mirador Biobío', 'Cabañas', A, '9 54265518'],
      ['Kume Monguen', 'Spa', O, '9 77816794'],
      ['Piedra Amarilla', 'Cabañas', A, '9 77897343'],
      ['Bernarda Poblete', 'Cabañas', A, '9 50834383'],
    ],
  ],
  [
    'Lo Nieve',
    [
      ['Fuente de Agua', 'Camping', A, '9 93592631'],
      ['La Patagua de lo Nieve', 'Camping', A, '9 75535174', 'Q+RG'],
      ['Martín Pescador', 'Camping y cabañas', A, '9 77902435', 'RG'],
      ['Parque Familiar', 'Camping y cabañas', A, '9 77598355', 'RG'],
      ['Huequecura', 'Camping, outdoor', A, '9 98843914', 'RG'],
      ['Peumayen', 'Cabañas', A, '9 87627297'],
    ],
  ],
  [
    'Quillaileo',
    [
      ['Quillaileo', 'Camping, picnic', A, '9 95958003'],
      ['La Isla', 'Camping, picnic', A, '9 76524613'],
      ['La Compuerta', 'Camping, picnic', A, '9 87432274'],
      ['La Colmena', 'Camping, picnic', A, '9 82544432'],
    ],
  ],
];

const QUILACO: readonly (readonly [sector: string, filas: readonly Fila[]])[] = [
  [
    'Urbano',
    [
      ['Gredas Quilaco', 'Artesanía', P, '946304781'],
      ['La Terraza', 'Restaurante', C, '995083970'],
      ['Conservas Quilaco', 'Fábrica de mermeladas', P, '432 581 204'],
      ['El Esfuerzo', 'Comida al paso', C, '972704247'],
      ['Santa Sofía', 'Hierbas medicinales', P, '945079953'],
      ['El encanto de Quilaco', 'Restaurante', C, '982611114'],
      ['Cabañas Quilaco', 'Hospedaje', A, '954393998'],
      ['Hostería Quilaco', 'Hospedaje', A, '971868911'],
      ['Emilio Matamala', 'Renta car', T, '965895190'],
      ['Transportes Rocha', 'Servicio de transfer', T, '987343304'],
      ['Las Delicias de Mamá', 'Restaurante', C, '990925713'],
    ],
  ],
  ['Rucalhue', [['Magdalena', 'Cabañas', A, '956390715']]],
  [
    'San Ramón',
    [
      ['Ilwen sabores del Campo', 'Restaurante', C, '954541367', 'RG'],
      ['Campo Lindo', 'Camping', A, '432 633 631'],
      ['Trompelhueno', 'Camping', A, '9 67354165', 'Q+RG'],
    ],
  ],
  ['Cerro El Padre', [['Huentruco', 'Camping', A, '942359416']]],
  [
    'Loncopangue',
    [
      ['El Desierto', 'Restaurante', C, '978768211'],
      ['Feley', 'Cafetería', C, '990616106'],
      ['El Rosal', 'Cabañas', A, '972157789'],
      ['La Esperanza', 'Restaurante y pensión', C, '997901610'],
      ['Doña Donatila', 'Hostal familiar', A, '991707230'],
      ['Loncopangue Aventura', 'Aventura', V, '967469437', 'RG'],
      ['Quilme', 'Camping', A, '991425423'],
      ['Ruka Ayin', 'Restaurante', C, '987386538'],
    ],
  ],
];

function armar(
  comuna: ComunaGuia,
  prefijo: string,
  sectores: readonly (readonly [string, readonly Fila[]])[],
): EntradaGuia[] {
  const entradas: EntradaGuia[] = [];
  for (const [sector, filas] of sectores) {
    for (const [nombre, rubro, categoria, telefono, marca] of filas) {
      entradas.push({
        id: `${prefijo}-${String(entradas.length + 1).padStart(2, '0')}`,
        comuna,
        sector,
        nombre,
        rubro,
        categoria,
        telefono,
        registroSernatur: marca === 'RG' || marca === 'Q+RG',
        selloCalidad: marca === 'Q' || marca === 'Q+RG',
      });
    }
  }
  return entradas;
}

export const GUIA_SERVICIOS: readonly EntradaGuia[] = [
  ...armar('Santa Bárbara', 'GSB', SANTA_BARBARA),
  ...armar('Quilaco', 'GQU', QUILACO),
];

export type OficinaInformacion = {
  id: string;
  nombre: string;
  telefono: string;
  correo: string;
  /** Sitio web, sin «https://». */
  web: string;
  /** Página en Facebook, solo el nombre (no se enlaza: el folleto no trae la dirección). */
  facebook: string;
};

// «Datos prácticos» del folleto.
export const OFICINAS_INFORMACION: readonly OficinaInformacion[] = [
  {
    id: 'santa-barbara',
    nombre: 'Información turística en la Municipalidad de Santa Bárbara',
    telefono: '43 2 2409 900',
    correo: 'Jaime.Sanhueza@santabarbara.cl',
    web: 'www.santabarbara.cl',
    facebook: 'Turismo comunal Santa Bárbara',
  },
  {
    id: 'quilaco',
    nombre: 'Información turística en la Municipalidad de Quilaco',
    telefono: '+569 56294857',
    correo: 'deporteycultura@municipalidadquilaco.cl',
    web: 'www.municipalidadquilaco.cl',
    facebook: 'Municipalidad de Quilaco',
  },
  {
    id: 'centro-visitantes',
    nombre: 'Información turística en el Centro de Visitantes',
    telefono: '43 2524767',
    correo: 'cdv@parqueangostura.cl',
    web: 'www.angosturadelbiobio.cl',
    facebook: 'Angostura del Biobío',
  },
];

/**
 * Enlace `tel:` de un teléfono impreso en el folleto. Los celulares (9 + 8 dígitos) y los fijos de la región
 * (43 + 7 dígitos) llevan el +56 para llamar también desde fuera de Chile; un número con otra cantidad de
 * dígitos se marca tal como está impreso (no se corrige a ciegas).
 */
export function enlaceTelefono(telefono: string): string {
  const digitos = telefono.replace(/\D/g, '');
  if (telefono.trim().startsWith('+')) return `tel:+${digitos}`;
  const nacional = digitos.length === 9 && (digitos.startsWith('9') || digitos.startsWith('43'));
  return nacional ? `tel:+56${digitos}` : `tel:${digitos}`;
}

export const enlaceCorreo = (correo: string): string => `mailto:${correo}`;
export const enlaceWeb = (web: string): string => `https://${web}`;

/** Sin tildes ni mayúsculas, para buscar «hospedaje» o «Hospedaje» y «Aránguiz» o «aranguiz». */
export function normalizarBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export type FiltroGuia = {
  comuna: ComunaGuia | null;
  categoria: CategoriaGuia | null;
  texto: string;
};

export function filtrarGuia(
  entradas: readonly EntradaGuia[],
  { comuna, categoria, texto }: FiltroGuia,
  traducir?: (texto: string) => string,
): EntradaGuia[] {
  const busqueda = normalizarBusqueda(texto);
  return entradas.filter(
    (e) =>
      (comuna === null || e.comuna === comuna) &&
      (categoria === null || e.categoria === categoria) &&
      (busqueda === '' ||
        normalizarBusqueda(`${e.nombre} ${e.rubro} ${e.sector}`).includes(busqueda) ||
        (traducir && normalizarBusqueda(traducir(e.rubro)).includes(busqueda))),
  );
}
