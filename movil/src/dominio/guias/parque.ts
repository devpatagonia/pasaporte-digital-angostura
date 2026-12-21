// Guía del Parque Angostura (estación 7; 21/12/2026). Contenido local de consulta: no cuenta para el pasaporte. Horarios y estados pueden cambiar: la guía lo avisa. Fuentes en docs/fuentes/README.md, «Guías de estación».
// Datos generados con contenido/guias/componer.py desde contenido/guias/fuentes_guias/parque.json.
import type { GuiaEstacion } from '../guiasEstacion';

export const GUIA_PARQUE: GuiaEstacion = {
  id: 'parque',
  estacion: 'EST-07',
  titulo: 'GUÍA DEL PARQUE ANGOSTURA',
  boton: 'Guía del Parque Angostura',
  indicacion: 'Abre qué visitar en el Parque Angostura y cerca de él',
  introduccion:
    'Conoce los lugares del Parque Angostura y algunos atractivos cercanos. Los horarios y la apertura de cada lugar pueden cambiar según la temporada: revísalos antes de ir.',
  grupos: [
    {
      id: 'parque',
      nombre: 'En el parque',
      descripcion: 'Seis lugares del Parque Angostura.',
    },
    {
      id: 'cerca',
      nombre: 'Cerca del parque',
      descripcion: 'Tres atractivos de Quilaco y Santa Bárbara.',
    },
  ],
  entradas: [
    {
      codigo: 'PARQUE-01',
      grupo: 'parque',
      titulo: 'Centro de Visitantes',
      subtitulo: 'Donde empieza la visita',
      icono: 'information-circle-outline',
      secciones: [
        {
          titulo: 'Qué ofrece',
          texto:
            'Es un espacio para conocer el rol del agua en el ciclo de la vida, la fauna y la flora local, la historia del proyecto Angostura, los hitos de Quilaco y Santa Bárbara y los atractivos turísticos de Angostura del Biobío.',
        },
        {
          titulo: 'Antes de ir',
          texto:
            'Abre de martes a domingo, con horarios distintos en temporada alta (enero y febrero) y baja, y se visita de forma coordinada. La entrada es liberada. Confirma los horarios con el Centro antes de ir.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Sala de un centro de interpretación con vitrinas y visitantes',
      fuentes: ['centro'],
    },
    {
      codigo: 'PARQUE-02',
      grupo: 'parque',
      titulo: 'Mirador Central Angostura',
      subtitulo: 'La primera vista del embalse',
      icono: 'eye-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Desde el Centro de Visitantes hay acceso directo a este mirador, un punto estratégico para ver el embalse en todo su esplendor. Es la primera de las vistas del parque.',
        },
        {
          titulo: 'Cuándo',
          texto: 'Está abierto durante la temporada de verano.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Embalse Pangue en el Alto Biobío, visto desde lo alto entre cerros',
      fuentes: ['miradorc'],
    },
    {
      codigo: 'PARQUE-03',
      grupo: 'parque',
      titulo: 'Sendero y Mirador Huequecura',
      subtitulo: '400 metros con señalética',
      icono: 'trail-sign-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Un sendero interpretativo de 400 metros, con señalética para reconocer la flora y la fauna del lugar, que termina en un mirador con vista panorámica al embalse, el muro y la caverna de máquinas de la central.',
        },
        {
          titulo: 'Qué saber',
          texto:
            'El circuito tiene dificultad media y la visita completa toma cerca de 30 minutos. A la salida hay artesanía, alimentación y souvenirs de emprendedores locales. La entrada es liberada.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Pasarela de madera a la entrada de un sendero en el bosque',
      fuentes: ['huequecura'],
    },
    {
      codigo: 'PARQUE-04',
      grupo: 'parque',
      titulo: 'Playas de libre acceso',
      subtitulo: 'Quilaco y Santa Bárbara',
      icono: 'sunny-outline',
      secciones: [
        {
          titulo: 'Qué hay',
          texto:
            'Son dos balnearios públicos gratuitos a orillas del embalse, uno en Quilaco y otro en Santa Bárbara, con baños, embarcadero, salvavidas y contenedores de basura. Emprendedores locales ofrecen arriendo de kayak, paseos por el embalse y productos locales.',
        },
        {
          titulo: 'Cuándo',
          texto:
            'Abren entre el 15 de diciembre y el 15 de marzo: de lunes a viernes de 13:00 a 21:00 y sábados y domingos de 11:00 a 21:00. Confirma el horario antes de ir.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Playa de un camping cerca de Quilaco, con quitasoles de paja y cordillera al fondo',
      fuentes: ['playas'],
    },
    {
      codigo: 'PARQUE-05',
      grupo: 'parque',
      titulo: 'Arboretum',
      subtitulo: 'Un centro botánico de árboles nativos',
      icono: 'leaf-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Un centro botánico de 4,2 hectáreas, en la ribera sur del Biobío, en Quilaco, dedicado a conservar la flora local. Se inauguró en octubre de 2017 y tiene un sendero interpretativo de 350 metros.',
        },
        {
          titulo: 'Qué se ve',
          texto:
            'Hay coihue, guindo santo, pitra, roble, raulí, ciprés de la cordillera y corcolén, entre otras especies nativas, con cerca de 2.000 ejemplares plantados en 2017. Era uno de los compromisos ambientales de la central.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Vivero con hileras de árboles jóvenes',
      fuentes: ['arboretum'],
    },
    {
      codigo: 'PARQUE-06',
      grupo: 'parque',
      titulo: 'Observación de aves',
      subtitulo: 'Más de 100 especies registradas',
      icono: 'eye-outline',
      secciones: [
        {
          titulo: 'Qué hay',
          texto:
            'El embalse y su entorno tienen una zona de avistamiento de aves. Colbún informó en 2024 que se han identificado 101 especies de aves en el entorno de la central.',
        },
        {
          titulo: 'Para identificarlas',
          texto:
            'En la estación 3 de la app encuentras la Guía de aves del embalse, con fichas de las especies.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Pareja de cisnes de cuello negro nadando',
      fuentes: ['colbun10'],
    },
    {
      codigo: 'PARQUE-07',
      grupo: 'cerca',
      titulo: 'Puente Quilaco',
      subtitulo: 'Tres Aguas',
      icono: 'git-merge-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Un puente de la década de 1950 que une Santa Bárbara con Quilaco. Su nombre en mapudungun es «Tres Aguas».',
        },
        {
          titulo: 'Para qué sirve',
          texto:
            'Es un punto de observación tranquilo del río y una alternativa de conexión con el sur del país.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Puente sobre el río Biobío en Quilaco, con cerros al fondo',
      fuentes: ['wpq'],
    },
    {
      codigo: 'PARQUE-08',
      grupo: 'cerca',
      titulo: 'Cordillera Siete Picos',
      subtitulo: 'Trikauco',
      icono: 'triangle-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Una cordillera rocosa y afilada de 1.830 metros de altura, que forma una especie de búnker natural. Fue un lugar estratégico de acogida para los pehuenches.',
        },
        {
          titulo: 'Su nombre',
          texto:
            'En chedungün se relaciona con Trentren Vilu, la «Serpiente Terrestre». Para recorrerla, el sitio oficial recomienda consultar a los operadores turísticos de la zona.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Laguna Santa Rosa y cerros rocosos con araucarias en Altos de Pemehue',
      fuentes: ['sietepicos'],
    },
    {
      codigo: 'PARQUE-09',
      grupo: 'cerca',
      titulo: 'Parque Apícola',
      subtitulo: 'La miel de Santa Bárbara',
      icono: 'flower-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Un parque urbano temático sobre la identidad apícola, de las abejas y la miel, de Santa Bárbara. Tiene floración nativa y melífera, feria de productos locales, estacionamientos, servicios higiénicos y un circuito de calistenia.',
        },
        {
          titulo: 'Dónde',
          texto:
            'Está en el sector norte de la ciudad, en avenida Federico Puga con Diego Portales. El acceso es liberado y desde allí se ve el volcán Callaqui.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Colmenas de abejas en un campo con árboles',
      fuentes: ['apicola'],
    },
  ],
  fuentes: [
    {
      id: 'centro',
      titulo: 'Angostura del Biobío: Centro de Visitantes',
      url: 'https://angosturadelbiobio.cl/?p=4383',
    },
    {
      id: 'miradorc',
      titulo: 'Angostura del Biobío: Mirador Central Angostura',
      url: 'https://angosturadelbiobio.cl/?p=4385',
    },
    {
      id: 'huequecura',
      titulo: 'Angostura del Biobío: Mirador Huequecura',
      url: 'https://angosturadelbiobio.cl/?p=4381',
    },
    {
      id: 'playas',
      titulo: 'Angostura del Biobío: Playas de libre acceso',
      url: 'https://angosturadelbiobio.cl/?p=4387',
    },
    {
      id: 'arboretum',
      titulo: 'Diario Concepción: «Colbún suma un centro botánico al Parque Angostura» (2017)',
      url: 'https://www.diarioconcepcion.cl/economia-y-negocios/2017/10/26/colbun-suma-un-centro-botanico-al-parque-angostura.html',
    },
    {
      id: 'colbun10',
      titulo: 'Colbún: «10 años de Central Angostura» (2024)',
      url: 'https://colbun.cl/docs/default-source/noticias/2024/diciembre/05/cp-10-anos-central-angostura.pdf',
    },
    {
      id: 'sietepicos',
      titulo: 'Angostura del Biobío: Cordillera Siete Picos, Trikauco',
      url: 'https://angosturadelbiobio.cl/?p=5366',
    },
    {
      id: 'apicola',
      titulo: 'Angostura del Biobío: Parque Apícola',
      url: 'https://angosturadelbiobio.cl/?p=5662',
    },
    {
      id: 'wpq',
      titulo: 'Wikipedia: «Quilaco» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Quilaco',
    },
  ],
  notaPie:
    'Fotos: Wikimedia Commons, con su autor y licencia en cada ficha. La información práctica es la que publica el sitio oficial Angostura del Biobío y puede haber cambiado: confírmala antes de visitar.',
};
