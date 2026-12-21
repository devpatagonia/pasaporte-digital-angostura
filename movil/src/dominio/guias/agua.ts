// Guía del ciclo del agua y de las especies del agua (estación 1, «Ciclo de la vida»; 20/12/2026). Contenido local de
// consulta: no se colecciona, no cuenta para el pasaporte y no registra nada del visitante. Cada dato sale de las
// fuentes citadas (docs/fuentes/README.md, «Guías de estación»); fotos libres de Wikimedia Commons.
import type { GuiaEstacion } from '../guiasEstacion';

export const GUIA_AGUA: GuiaEstacion = {
  id: 'agua',
  estacion: 'EST-01',
  titulo: 'GUÍA DEL CICLO DEL AGUA',
  boton: 'Guía del ciclo del agua',
  indicacion:
    'Abre el viaje del agua por la cuenca del Biobío y las especies que viven gracias a ella',
  introduccion:
    'Sigue el agua por la cuenca del Biobío: de la nieve de la cordillera al embalse Angostura, al mar y de vuelta a las nubes. Después conoce a los peces, anfibios, mamíferos y árboles que viven gracias a ella.',
  grupos: [
    {
      id: 'viaje',
      nombre: 'El viaje del agua',
      descripcion: 'Son 8 etapas; toca una para ver su ficha.',
      secuencial: true,
      ciclo: true,
      cierre:
        'Después de la condensación, el agua vuelve a caer en la cordillera y el ciclo empieza otra vez.',
    },
    {
      id: 'peces',
      nombre: 'Peces del río y del embalse',
      descripcion: 'Nativos del Biobío y una especie introducida.',
    },
    {
      id: 'orilla',
      nombre: 'Anfibios, mamíferos y plantas de la orilla',
    },
  ],
  entradas: [
    {
      codigo: 'CICLO-01',
      grupo: 'viaje',
      titulo: 'Precipitación',
      subtitulo: 'Lluvia y nieve en la cordillera',
      icono: 'rainy-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'Cuando el agua de las nubes vuelve a la superficie como lluvia, nieve o granizo, hablamos de precipitación. La gravedad es la que la hace caer.',
        },
        {
          titulo: 'En el Biobío',
          texto:
            'El Biobío nace en la cordillera de los Andes, en el extremo nororiental de La Araucanía. En la parte alta de su cuenca, las lluvias de invierno provocan grandes crecidas en julio.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Volcán Lonquimay cubierto de nieve después de una nevada, con árboles nativos en primer plano',
      fuentes: ['usgs', 'biobio'],
    },
    {
      codigo: 'CICLO-02',
      grupo: 'viaje',
      titulo: 'Deshielo',
      subtitulo: 'La nieve se derrite',
      icono: 'snow-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'En las montañas, el agua se guarda como nieve. Cuando sube la temperatura, la nieve se derrite y esa agua baja por las laderas hacia lagunas, esteros y ríos.',
        },
        {
          titulo: 'En el Biobío',
          texto:
            'El Biobío nace en la laguna Galletué y recibe las aguas del lago Icalma, cerca del límite con Argentina. Su parte alta es de régimen pluvio-nival: además de las crecidas por lluvia, tiene grandes crecidas en noviembre por el deshielo.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Laguna Galletué vista desde un mirador, rodeada de lomas con araucarias y matorrales de otoño',
      fuentes: ['usgs', 'biobio'],
    },
    {
      codigo: 'CICLO-03',
      grupo: 'viaje',
      titulo: 'Escorrentía',
      subtitulo: 'El agua corre hacia el río',
      icono: 'water-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'La lluvia y el deshielo que no entran al suelo corren por la superficie: es la escorrentía. Los esteros se juntan en ríos cada vez más grandes, que llevan el agua desde la cordillera hacia el mar.',
        },
        {
          titulo: 'En el Biobío',
          texto:
            'El Biobío recibe ríos como el Lonquimay, el Rahue y el Ránquil, y pasa junto a Quilaco y Santa Bárbara. Con 380 kilómetros es el segundo río más largo de Chile, y su cuenca es la tercera más grande del país.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Río Biobío visto desde el puente de Quilaco, con bosque en la ribera y la cordillera al fondo',
      fuentes: ['usgs', 'biobio'],
    },
    {
      codigo: 'CICLO-04',
      grupo: 'viaje',
      titulo: 'Infiltración',
      subtitulo: 'El agua que entra al suelo',
      icono: 'layers-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'Parte del agua se infiltra en el suelo. Una porción queda como humedad del suelo y otra baja más profundo y recarga los acuíferos, donde el agua subterránea ocupa grietas y poros de las rocas. Con el tiempo vuelve a salir por vertientes o llega a los ríos.',
        },
        {
          titulo: 'En el Biobío',
          texto:
            'Entre enero y marzo llueve poco en la cuenca del Biobío y se usa más agua para riego: es el período de estiaje, con los caudales más bajos del año.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Araucarias en un cerro junto a la laguna Icalma, con el agua al fondo',
      fuentes: ['usgs', 'biobio'],
    },
    {
      codigo: 'CICLO-05',
      grupo: 'viaje',
      titulo: 'Embalse',
      subtitulo: 'Un lago hecho por personas',
      icono: 'flash-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'Las personas también cambiamos el ciclo del agua: construimos presas para almacenar agua y la usamos en las casas, en el riego y en la industria. Un embalse guarda agua dulce, igual que los lagos, los ríos y los humedales.',
        },
        {
          titulo: 'En el Biobío',
          texto:
            'La Central Angostura usa el agua de los ríos Biobío y Huequecura. Su embalse, de 641 hectáreas, es de mínima regulación: su nivel varía muy poco. La fuerza del agua mueve tres turbinas que generan electricidad (estación 4).',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Obras de la presa Angostura en 2013, con una grúa pórtico amarilla y la entrada de un túnel en el cerro',
      fuentes: ['usgs', 'angostura', 'dinamo', 'mch'],
    },
    {
      codigo: 'CICLO-06',
      grupo: 'viaje',
      titulo: 'Desembocadura',
      subtitulo: 'El río llega al mar',
      icono: 'boat-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'Los ríos terminan su viaje en el océano, que guarda el 96 % de toda el agua de la Tierra. Esa agua es salada.',
        },
        {
          titulo: 'En el Biobío',
          texto:
            'El Biobío desemboca en el océano Pacífico entre San Pedro de la Paz y Hualpén, en el Gran Concepción. Allí llega a medir dos kilómetros de ancho y lleva, en promedio, casi 1.000 metros cúbicos de agua por segundo.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Desembocadura del Biobío vista desde un cerro: un puente, la ciudad y el océano con un islote al fondo',
      fuentes: ['usgs', 'biobio'],
    },
    {
      codigo: 'CICLO-07',
      grupo: 'viaje',
      titulo: 'Evapotranspiración',
      subtitulo: 'El sol eleva el agua',
      icono: 'sunny-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'La energía del sol evapora el agua de océanos, lagos, ríos y embalses y la convierte en vapor. Las plantas también liberan vapor por sus hojas. Juntas, la evaporación y la transpiración son la principal forma en que el agua sube a la atmósfera.',
        },
        {
          titulo: 'En el Biobío',
          texto:
            'Los bosques de la cuenca, como los robles y raulíes del Arboretum del Parque Angostura, devuelven agua al aire por sus hojas. Ese vapor no se ve, pero sigue siendo parte del mismo ciclo.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Bosque de robles en una ladera con pasto, con luz entre las copas',
      fuentes: ['usgs'],
    },
    {
      codigo: 'CICLO-08',
      grupo: 'viaje',
      titulo: 'Condensación',
      subtitulo: 'Se forman las nubes',
      icono: 'cloud-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'Al subir, el vapor de agua se enfría y se condensa: así se forman las nubes. El viento las mueve y, cuando el agua vuelve a caer, el ciclo empieza otra vez.',
        },
        {
          titulo: 'En el Biobío',
          texto:
            'Las nubes que llegan a la cordillera dejan otra vez lluvia y nieve donde nace el Biobío. Cuidar el agua en cualquier parte del ciclo es cuidar todo lo que vive gracias a ella.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Laguna Galletué con cerros cubiertos de bosque y nubes blancas en el cielo',
      fuentes: ['usgs'],
    },
    {
      codigo: 'AGUA-01',
      grupo: 'peces',
      titulo: 'Puye',
      subtitulo: 'Pez pequeño y alargado',
      icono: 'fish-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Pez de agua dulce de cuerpo alargado y sin escamas. De adulto mide hasta unos 17 centímetros.',
        },
        {
          titulo: 'En la zona',
          texto:
            'Vive en ríos, estuarios y mar, y migra cada año para reproducirse. La comuna de Santa Bárbara lo cita entre los peces de su territorio.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Galaxiidae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Preocupación menor (LC)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Galaxias maculatus',
        },
      ],
      etiquetas: ['Nativa'],
      textoAlternativo: 'Puye, un pez pequeño y alargado de cuerpo moteado',
      fuentes: ['wp-agua-01', 'wikisb'],
    },
    {
      codigo: 'AGUA-02',
      grupo: 'peces',
      titulo: 'Carmelita de Concepción',
      subtitulo: 'Endémico del Biobío, en peligro',
      icono: 'fish-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Pez pequeño, de no más de 85 milímetros, con grandes escamas. Es endémico de la Región del Biobío y está en peligro.',
        },
        {
          titulo: 'En la zona',
          texto:
            'Entre las centrales Ralco y Angostura vive sobre todo en los afluentes del río; en el cauce principal quedan poblaciones muy pequeñas. Un plan de manejo de peces de la Central Angostura, hecho con la Universidad de Concepción, ha retirado salmónidos introducidos de algunos sectores de la cuenca, y la carmelita es la especie que más ha aumentado.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Percichthyidae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'En peligro (EN)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Percilia irwini',
        },
      ],
      etiquetas: ['Nativa'],
      textoAlternativo: 'Carmelita de Concepción, un pez pequeño de cuerpo alargado y moteado',
      fuentes: ['wp-agua-02', 'udec'],
    },
    {
      codigo: 'AGUA-03',
      grupo: 'peces',
      titulo: 'Bagrecito',
      subtitulo: 'Pez nativo de los ríos de la zona',
      icono: 'fish-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Pez pequeño y alargado; los machos llegan a unos 11,6 centímetros. Se encuentra en la vertiente occidental de Chile central.',
        },
        {
          titulo: 'En la zona',
          texto: 'La comuna de Santa Bárbara lo cita entre su fauna endémica.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Trichomycteridae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Datos insuficientes (DD)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Trichomycterus areolatus',
        },
      ],
      etiquetas: ['Nativa'],
      textoAlternativo: 'Bagrecito, un pez pequeño y alargado de cuerpo moteado',
      fuentes: ['wp-agua-03', 'wikisb'],
    },
    {
      codigo: 'AGUA-04',
      grupo: 'peces',
      titulo: 'Trucha arcoíris',
      subtitulo: 'Pez introducido',
      icono: 'fish-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Pez de agua dulce y de mar, nativo del norte del océano Pacífico. Lo normal es que mida unos 60 centímetros.',
        },
        {
          titulo: 'En la zona',
          texto:
            'No es nativa de Chile. Santa Bárbara la cita entre sus peces, y la UICN la incluye entre las 100 especies exóticas invasoras más dañinas del mundo. El plan de manejo de peces de la Central Angostura retira salmónidos de algunos sectores de la cuenca porque son grandes depredadores de los peces nativos.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Salmonidae',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Oncorhynchus mykiss',
        },
      ],
      etiquetas: ['Introducida'],
      textoAlternativo: 'Trucha arcoíris sostenida con la mano, con su franja rosada en el costado',
      fuentes: ['wp-agua-04', 'wikisb', 'udec'],
    },
    {
      codigo: 'AGUA-05',
      grupo: 'orilla',
      titulo: 'Rana chilena',
      subtitulo: 'El anfibio más grande de Chile',
      icono: 'bug-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Es el anfibio más grande de Chile: mide de 15 a 25 centímetros y suele pesar de uno a dos kilos. Es endémica de la zona centro-sur del país.',
        },
        {
          titulo: 'En la zona',
          texto:
            'Pone sus huevos en aguas con mucha vegetación, y su vida larvaria dura unos 2 años. La comuna de Santa Bárbara la cita entre sus anfibios.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Calyptocephalellidae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Vulnerable (VU)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Calyptocephalella gayi',
        },
      ],
      etiquetas: ['Nativa'],
      textoAlternativo: 'Rana chilena, una rana grande y robusta de piel rugosa',
      fuentes: ['wp-agua-05', 'wikisb'],
    },
    {
      codigo: 'AGUA-06',
      grupo: 'orilla',
      titulo: 'Ranita de Darwin',
      subtitulo: 'Rana diminuta del bosque nativo',
      icono: 'bug-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Rana diminuta: los machos miden de 22 a 28 milímetros y las hembras de 25 a 31. Vive en los bosques templados de Chile y Argentina.',
        },
        {
          titulo: 'En la zona',
          texto:
            'En Chile se distribuye desde Concepción hasta Aysén, y es más abundante en bosques nativos maduros. La comuna de Santa Bárbara la cita entre sus anfibios.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Rhinodermatidae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'En peligro (EN)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Rhinoderma darwinii',
        },
      ],
      etiquetas: ['Nativa'],
      textoAlternativo:
        'Ranita de Darwin, una rana pequeña de hocico puntiagudo sobre una superficie húmeda',
      fuentes: ['wp-agua-06', 'wikisb'],
    },
    {
      codigo: 'AGUA-07',
      grupo: 'orilla',
      titulo: 'Coipo',
      subtitulo: 'Roedor de los humedales',
      icono: 'paw-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Roedor grande parecido a un castor, que vive en humedales. Su nombre viene del mapudungun «koypu».',
        },
        {
          titulo: 'En la zona',
          texto:
            'En Chile se le llama coipo o coipú. La comuna de Santa Bárbara lo cita entre sus mamíferos.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Echimyidae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Preocupación menor (LC)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Myocastor coypus',
        },
      ],
      etiquetas: ['Nativa'],
      textoAlternativo: 'Coipo, un roedor grande de pelaje pardo, junto al agua',
      fuentes: ['wp-agua-07', 'wikisb'],
    },
    {
      codigo: 'AGUA-08',
      grupo: 'orilla',
      titulo: 'Pitra',
      subtitulo: 'Árbol que vive con los pies en el agua',
      icono: 'leaf-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Árbol pequeño y siempreverde, que puede llegar a 20 metros. Crece en lugares pantanosos y húmedos, incluso dentro del agua. Su fruto es una baya comestible de sabor dulce.',
        },
        {
          titulo: 'En la zona',
          texto:
            'Crece en el Arboretum del Parque Angostura, junto al Biobío, y es una de las especies de la estación 2.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Myrtaceae',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Myrceugenia exsucca',
        },
      ],
      etiquetas: ['Nativa'],
      textoAlternativo: 'Ramas con hojas y frutos de pitra',
      fuentes: ['wp-agua-08', 'arboretum'],
    },
  ],
  fuentes: [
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
    {
      id: 'wikisb',
      titulo: 'Wikipedia: «Santa Bárbara (Chile)», flora y fauna (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Santa_B%C3%A1rbara_(Chile)',
    },
    {
      id: 'udec',
      titulo:
        'Universidad de Concepción: «Carmelita de Concepción: pez nativo del Biobío continúa en retroceso» (2026)',
      url: 'https://noticias.udec.cl/carmelita-de-concepcion-pez-nativo-del-biobio-continua-en-retroceso-pese-a-veda-que-la-ha-protegido-por-15-anos/',
    },
    {
      id: 'arboretum',
      titulo: 'Diario Concepción: «Colbún suma un centro botánico al Parque Angostura» (2017)',
      url: 'https://www.diarioconcepcion.cl/economia-y-negocios/2017/10/26/colbun-suma-un-centro-botanico-al-parque-angostura.html',
    },
    {
      id: 'wp-agua-01',
      titulo: 'Wikipedia: «Galaxias maculatus» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Galaxias_maculatus',
    },
    {
      id: 'wp-agua-02',
      titulo: 'Wikipedia: «Percilia irwini» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Percilia_irwini',
    },
    {
      id: 'wp-agua-03',
      titulo: 'Wikipedia: «Trichomycterus areolatus» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Trichomycterus_areolatus',
    },
    {
      id: 'wp-agua-04',
      titulo: 'Wikipedia: «Oncorhynchus mykiss» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Oncorhynchus_mykiss',
    },
    {
      id: 'wp-agua-05',
      titulo: 'Wikipedia: «Calyptocephalella gayi» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Calyptocephalella_gayi',
    },
    {
      id: 'wp-agua-06',
      titulo: 'Wikipedia: «Rhinoderma darwinii» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Rhinoderma_darwinii',
    },
    {
      id: 'wp-agua-07',
      titulo: 'Wikipedia: «Myocastor coypus» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Myocastor_coypus',
    },
    {
      id: 'wp-agua-08',
      titulo: 'Wikipedia: «Myrceugenia exsucca» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Myrceugenia_exsucca',
    },
  ],
  notaPie:
    'Fotos: Wikimedia Commons, con su autor y licencia en cada ficha. Las especies se explican en general; que estén en la lista no significa que las veas hoy.',
};
