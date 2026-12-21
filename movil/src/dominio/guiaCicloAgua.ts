// Guía del ciclo del agua en la cuenca del Biobío (estación 1, «Ciclo de la vida»; 20/12/2026). Contenido local de
// consulta: no se colecciona, no cuenta para el pasaporte y no registra nada del visitante. Cada dato sale de las
// fuentes citadas (docs/fuentes/README.md, «Guía del ciclo del agua»); fotos libres de Wikimedia Commons.

export type FuenteCiclo = { id: string; titulo: string; url: string };

export const FUENTES_CICLO_AGUA: readonly FuenteCiclo[] = [
  {
    id: 'usgs',
    titulo: 'USGS, Escuela de Ciencias del Agua: «El ciclo del agua» (dominio público)',
    url: 'https://www.usgs.gov/water-science-school/science/el-ciclo-del-agua-water-cycle-spanish',
  },
  {
    id: 'biobio',
    titulo: 'Wikipedia: «Río Biobío» (CC BY-SA 4.0)',
    url: 'https://es.wikipedia.org/wiki/R%C3%ADo_Biob%C3%ADo',
  },
  {
    id: 'angostura',
    titulo: 'Wikipedia: «Central hidroeléctrica Angostura» (CC BY-SA 4.0)',
    url: 'https://es.wikipedia.org/wiki/Central_hidroel%C3%A9ctrica_Angostura',
  },
  {
    id: 'dinamo',
    titulo: 'El Dínamo: «Colbún inaugura Central Angostura» (08/07/2014)',
    url: 'https://www.eldinamo.cl/ambiente/2014/07/08/colbun-inaugura-central-angostura-el-mayor-proyecto-hidroelectrico-en-10-anos-en-chile/',
  },
  {
    id: 'mch',
    titulo: 'MCH: «Colbún pone a operar Angostura» (2014)',
    url: 'https://www.mch.cl/colbun-pone-operar-angostura-la-mayor-hidroelectrica-de-embalse-en-10-anos/',
  },
];

export type ImagenCiclo = { textoAlternativo: string; origen: string; licencia: string };

export type EtapaCiclo = {
  /** CICLO-01 … CICLO-08, en el orden del viaje del agua. */
  codigo: string;
  orden: number;
  /** Nombre del proceso: «Precipitación». */
  proceso: string;
  /** Frase corta que acompaña al proceso en la lista. */
  titulo: string;
  /** Qué ocurre en el ciclo, en general. */
  queOcurre: string;
  /** Cómo se ve esa etapa en la cuenca del Biobío y en Angostura. */
  enElBiobio: string;
  /** Ícono de la etapa (Ionicons). */
  icono:
    | 'rainy-outline'
    | 'snow-outline'
    | 'water-outline'
    | 'layers-outline'
    | 'flash-outline'
    | 'boat-outline'
    | 'sunny-outline'
    | 'cloud-outline';
  imagen: ImagenCiclo;
  fuentes: readonly string[];
};

export const ETAPAS_CICLO_AGUA: readonly EtapaCiclo[] = [
  {
    codigo: 'CICLO-01',
    orden: 1,
    proceso: 'Precipitación',
    titulo: 'Lluvia y nieve en la cordillera',
    icono: 'rainy-outline',
    queOcurre:
      'Cuando el agua de las nubes vuelve a la superficie como lluvia, nieve o granizo, hablamos de precipitación. La gravedad es la que la hace caer.',
    enElBiobio:
      'El Biobío nace en la cordillera de los Andes, en el extremo nororiental de La Araucanía. En la parte alta de su cuenca, las lluvias de invierno provocan grandes crecidas en julio.',
    imagen: {
      textoAlternativo:
        'Volcán Lonquimay cubierto de nieve después de una nevada, con árboles nativos en primer plano',
      origen: 'TRTPUWU / Wikimedia Commons',
      licencia: 'CC BY-SA 4.0',
    },
    fuentes: ['usgs', 'biobio'],
  },
  {
    codigo: 'CICLO-02',
    orden: 2,
    proceso: 'Deshielo',
    titulo: 'La nieve se derrite',
    icono: 'snow-outline',
    queOcurre:
      'En las montañas, el agua se guarda como nieve. Cuando sube la temperatura, la nieve se derrite y esa agua baja por las laderas hacia lagunas, esteros y ríos.',
    enElBiobio:
      'El Biobío nace en la laguna Galletué y recibe las aguas del lago Icalma, cerca del límite con Argentina. Su parte alta es de régimen pluvio-nival: además de las crecidas por lluvia, tiene grandes crecidas en noviembre por el deshielo.',
    imagen: {
      textoAlternativo:
        'Laguna Galletué vista desde un mirador, rodeada de lomas con araucarias y matorrales de otoño',
      origen: 'Ersepulveda / Wikimedia Commons (recortada)',
      licencia: 'CC BY-SA 4.0',
    },
    fuentes: ['usgs', 'biobio'],
  },
  {
    codigo: 'CICLO-03',
    orden: 3,
    proceso: 'Escorrentía',
    titulo: 'El agua corre hacia el río',
    icono: 'water-outline',
    queOcurre:
      'La lluvia y el deshielo que no entran al suelo corren por la superficie: es la escorrentía. Los esteros se juntan en ríos cada vez más grandes, que llevan el agua desde la cordillera hacia el mar.',
    enElBiobio:
      'El Biobío recibe ríos como el Lonquimay, el Rahue y el Ránquil, y pasa junto a Quilaco y Santa Bárbara. Con 380 kilómetros es el segundo río más largo de Chile, y su cuenca es la tercera más grande del país.',
    imagen: {
      textoAlternativo:
        'Río Biobío visto desde el puente de Quilaco, con bosque en la ribera y la cordillera al fondo',
      origen: 'LuisCG11 / Wikimedia Commons',
      licencia: 'CC BY-SA 4.0',
    },
    fuentes: ['usgs', 'biobio'],
  },
  {
    codigo: 'CICLO-04',
    orden: 4,
    proceso: 'Infiltración',
    titulo: 'El agua que entra al suelo',
    icono: 'layers-outline',
    queOcurre:
      'Parte del agua se infiltra en el suelo. Una porción queda como humedad del suelo y otra baja más profundo y recarga los acuíferos, donde el agua subterránea ocupa grietas y poros de las rocas. Con el tiempo vuelve a salir por vertientes o llega a los ríos.',
    enElBiobio:
      'Entre enero y marzo llueve poco en la cuenca del Biobío y se usa más agua para riego: es el período de estiaje, con los caudales más bajos del año.',
    imagen: {
      textoAlternativo: 'Araucarias en un cerro junto a la laguna Icalma, con el agua al fondo',
      origen: 'Carlos Teixidor Cadenas / Wikimedia Commons',
      licencia: 'CC BY-SA 4.0',
    },
    fuentes: ['usgs', 'biobio'],
  },
  {
    codigo: 'CICLO-05',
    orden: 5,
    proceso: 'Embalse',
    titulo: 'Un lago hecho por personas',
    icono: 'flash-outline',
    queOcurre:
      'Las personas también cambiamos el ciclo del agua: construimos presas para almacenar agua y la usamos en las casas, en el riego y en la industria. Un embalse guarda agua dulce, igual que los lagos, los ríos y los humedales.',
    enElBiobio:
      'La Central Angostura usa el agua de los ríos Biobío y Huequecura. Su embalse, de 641 hectáreas, es de mínima regulación: su nivel varía muy poco. La fuerza del agua mueve tres turbinas que generan electricidad (estación 4).',
    imagen: {
      textoAlternativo:
        'Obras de la presa Angostura en 2013, con una grúa pórtico amarilla y la entrada de un túnel en el cerro',
      origen: 'Marcelo A Contreras (Panoramio) / Wikimedia Commons',
      licencia: 'CC BY-SA 3.0',
    },
    fuentes: ['usgs', 'angostura', 'dinamo', 'mch'],
  },
  {
    codigo: 'CICLO-06',
    orden: 6,
    proceso: 'Desembocadura',
    titulo: 'El río llega al mar',
    icono: 'boat-outline',
    queOcurre:
      'Los ríos terminan su viaje en el océano, que guarda el 96 % de toda el agua de la Tierra. Esa agua es salada.',
    enElBiobio:
      'El Biobío desemboca en el océano Pacífico entre San Pedro de la Paz y Hualpén, en el Gran Concepción. Allí llega a medir dos kilómetros de ancho y lleva, en promedio, casi 1.000 metros cúbicos de agua por segundo.',
    imagen: {
      textoAlternativo:
        'Desembocadura del Biobío vista desde un cerro: un puente, la ciudad y el océano con un islote al fondo',
      origen: 'Serdna31 / Wikimedia Commons (recortada)',
      licencia: 'CC BY-SA 4.0',
    },
    fuentes: ['usgs', 'biobio'],
  },
  {
    codigo: 'CICLO-07',
    orden: 7,
    proceso: 'Evapotranspiración',
    titulo: 'El sol eleva el agua',
    icono: 'sunny-outline',
    queOcurre:
      'La energía del sol evapora el agua de océanos, lagos, ríos y embalses y la convierte en vapor. Las plantas también liberan vapor por sus hojas. Juntas, la evaporación y la transpiración son la principal forma en que el agua sube a la atmósfera.',
    enElBiobio:
      'Los bosques de la cuenca, como los robles y raulíes del Arboretum del Parque Angostura, devuelven agua al aire por sus hojas. Ese vapor no se ve, pero sigue siendo parte del mismo ciclo.',
    imagen: {
      textoAlternativo: 'Bosque de robles en una ladera con pasto, con luz entre las copas',
      origen: 'Krzysztof Ziarnek, Kenraiz / Wikimedia Commons',
      licencia: 'CC BY 4.0',
    },
    fuentes: ['usgs'],
  },
  {
    codigo: 'CICLO-08',
    orden: 8,
    proceso: 'Condensación',
    titulo: 'Se forman las nubes',
    icono: 'cloud-outline',
    queOcurre:
      'Al subir, el vapor de agua se enfría y se condensa: así se forman las nubes. El viento las mueve y, cuando el agua vuelve a caer, el ciclo empieza otra vez.',
    enElBiobio:
      'Las nubes que llegan a la cordillera dejan otra vez lluvia y nieve donde nace el Biobío. Cuidar el agua en cualquier parte del ciclo es cuidar todo lo que vive gracias a ella.',
    imagen: {
      textoAlternativo:
        'Laguna Galletué con cerros cubiertos de bosque y nubes blancas en el cielo',
      origen: 'Carolina Ramos C / Wikimedia Commons',
      licencia: 'CC BY-SA 4.0',
    },
    fuentes: ['usgs'],
  },
];

/** Estación desde la que se abre la guía. */
export const ESTACION_GUIA_CICLO = 'EST-01';

export function buscarEtapaCiclo(codigo: string): EtapaCiclo | null {
  return ETAPAS_CICLO_AGUA.find((e) => e.codigo === codigo.toUpperCase()) ?? null;
}

/** Etapa que sigue en el ciclo; después de la última vuelve a la primera (el ciclo no termina). */
export function siguienteEtapaCiclo(codigo: string): EtapaCiclo {
  const i = ETAPAS_CICLO_AGUA.findIndex((e) => e.codigo === codigo.toUpperCase());
  return ETAPAS_CICLO_AGUA[(i + 1) % ETAPAS_CICLO_AGUA.length];
}

export function fuentesDeEtapa(etapa: EtapaCiclo): FuenteCiclo[] {
  return FUENTES_CICLO_AGUA.filter((f) => etapa.fuentes.includes(f.id));
}
