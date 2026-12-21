// Guía de la Central Angostura (estación 4, «Proyecto hidroeléctrico»; 20/12/2026). Contenido local de consulta: no cuenta para el pasaporte. Fuentes en docs/fuentes/README.md, «Guías de estación».
// Datos generados con contenido/guias/componer.py desde contenido/guias/fuentes_guias/hidro.json.
import type { GuiaEstacion } from '../guiasEstacion';

export const GUIA_HIDRO: GuiaEstacion = {
  id: 'hidro',
  estacion: 'EST-04',
  titulo: 'CÓMO FUNCIONA LA CENTRAL ANGOSTURA',
  boton: 'Guía de la Central Angostura',
  indicacion:
    'Abre cómo el agua se convierte en electricidad y cómo se construyó la Central Angostura',
  introduccion:
    'Sigue el camino del agua dentro de la central, desde el embalse hasta las líneas que llevan la electricidad, y conoce cómo se construyó la Central Angostura entre 2008 y 2014.',
  grupos: [
    {
      id: 'energia',
      nombre: 'Del agua a la electricidad',
      descripcion: 'Cinco pasos; toca uno para ver su ficha.',
      secuencial: true,
      unidad: 'Paso',
    },
    {
      id: 'obra',
      nombre: 'Cómo se construyó',
      descripcion: 'Cinco hitos del proyecto, del estudio ambiental a la inauguración.',
      secuencial: true,
      unidad: 'Hito',
    },
    {
      id: 'entorno',
      nombre: 'La obra y su entorno',
    },
  ],
  entradas: [
    {
      codigo: 'HIDRO-01',
      grupo: 'energia',
      titulo: 'El embalse',
      subtitulo: 'El agua se guarda detrás de la presa',
      icono: 'water-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'Angostura aprovecha el agua de los ríos Biobío y Huequecura, que se acumula detrás de la presa en un embalse de 641 hectáreas, con unos 100 millones de metros cúbicos de agua.',
        },
        {
          titulo: 'En Angostura',
          texto:
            'Es un embalse de regulación mínima: el nivel del agua no varía más de un metro, y el agua que llega al embalse es la misma que sigue después por el río. Por eso tiene poco impacto en el cauce y permite el turismo en su orilla.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Embalse Ralco, aguas arriba en el mismo río Biobío, rodeado de cerros con bosque',
      fuentes: ['dinamo', 'mch'],
    },
    {
      codigo: 'HIDRO-02',
      grupo: 'energia',
      titulo: 'La turbina',
      subtitulo: 'El agua la hace girar',
      icono: 'sync-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'Al fluir el agua por la central, la presión del agua que cae hace girar una turbina grande, parecida a la hélice de un barco.',
        },
        {
          titulo: 'En Angostura',
          texto: 'La central tiene tres turbinas Francis.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Rodete de una turbina Francis, de otra central, expuesto al aire libre',
      fuentes: ['bpa', 'angostura'],
    },
    {
      codigo: 'HIDRO-03',
      grupo: 'energia',
      titulo: 'El generador',
      subtitulo: 'Del giro a la electricidad',
      icono: 'flash-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'La turbina en rotación hace girar un eje que mueve una serie de imanes frente a bobinas de cobre, dentro de un generador. Ese movimiento produce la electricidad.',
        },
        {
          titulo: 'En Angostura',
          texto:
            'Angostura tiene tres unidades de generación, y la central suma una potencia de 323,8 megawatts.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Generadores de una central hidroeléctrica, de otra instalación, en su sala de máquinas',
      fuentes: ['bpa', 'mch', 'angostura', 'colbun10'],
    },
    {
      codigo: 'HIDRO-04',
      grupo: 'energia',
      titulo: 'Las líneas de transmisión',
      subtitulo: 'La electricidad viaja hasta las ciudades',
      icono: 'git-network-outline',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'Desde la central, líneas de transmisión llevan la electricidad hasta las comunidades, donde las empresas locales la distribuyen a los consumidores.',
        },
        {
          titulo: 'En Angostura',
          texto:
            'La central inyecta su energía al Sistema Interconectado Central, que va de Taltal a Chiloé. En junio de 2014 cubrió cerca del 3,3 % de la demanda de ese sistema, y su generación media anual alcanza para unos 180.000 hogares.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Torre de alta tensión con sus cables contra un cielo azul, en otra instalación',
      fuentes: ['bpa', 'dinamo', 'mch'],
    },
    {
      codigo: 'HIDRO-05',
      grupo: 'energia',
      titulo: 'El agua sigue su camino',
      subtitulo: 'No se gasta: vuelve al río',
      icono: 'repeat',
      secciones: [
        {
          titulo: 'Qué ocurre',
          texto:
            'A diferencia de las plantas que queman combustibles, la central no consume el agua: solo mueve la turbina y sigue su curso río abajo, sin modificarse. Es una fuente renovable porque el ciclo del agua la recarga.',
        },
        {
          titulo: 'En Angostura',
          texto:
            'Como el embalse es de regulación mínima, el flujo que llega es el mismo que sale hacia el cauce del Biobío.',
          destacada: true,
        },
      ],
      textoAlternativo: 'El río Biobío visto desde el puente de Quilaco',
      fuentes: ['bpa', 'mch'],
    },
    {
      codigo: 'HIDRO-06',
      grupo: 'obra',
      titulo: 'El estudio ambiental',
      subtitulo: '2008 y 2009',
      icono: 'document-text-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'Colbún presentó el Estudio de Impacto Ambiental en septiembre de 2008, después de un proceso de participación anticipada en la zona. Obtuvo la Resolución de Calificación Ambiental en noviembre de 2009.',
        },
        {
          titulo: 'Por qué importa',
          texto:
            'El Arboretum del Parque Angostura nació como uno de los compromisos ambientales de esa resolución.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Valle con bosque nativo en la Reserva Nacional Alto Biobío',
      fuentes: ['dinamo'],
    },
    {
      codigo: 'HIDRO-07',
      grupo: 'obra',
      titulo: 'Las primeras obras',
      subtitulo: 'Caminos, túneles y minería',
      icono: 'construct-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'Las faenas de construcción empezaron en febrero de 2010. Los dos primeros años se dedicaron a reponer caminos y a trabajos de túneles y minería.',
        },
        {
          titulo: 'Por qué importa',
          texto:
            'Antes de levantar la presa hubo que abrir túneles en la roca junto al río Biobío.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Obras junto al río Biobío, con túneles en la roca e instalaciones de faena',
      fuentes: ['dinamo'],
    },
    {
      codigo: 'HIDRO-08',
      grupo: 'obra',
      titulo: 'La presa y la caverna de máquinas',
      subtitulo: 'El tercer año de obras',
      icono: 'business-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto: 'El tercer año se construyeron la presa, el pretil y la caverna de máquinas.',
        },
        {
          titulo: 'Por qué importa',
          texto:
            'La caverna de máquinas mide 59 metros de alto y 177 de largo, y fue la más grande del país cuando se inauguró.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Grúa pórtico amarilla y contenedores sobre la presa en construcción',
      fuentes: ['dinamo', 'colbun10'],
    },
    {
      codigo: 'HIDRO-09',
      grupo: 'obra',
      titulo: 'El montaje y el llenado',
      subtitulo: 'Compuertas, turbinas y puesta en marcha',
      icono: 'settings-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'Luego se montaron las compuertas y las turbinas, y la puesta en servicio empezó en septiembre de 2013 con el llenado del embalse.',
        },
        {
          titulo: 'Por qué importa',
          texto:
            'El embalse cubre 641 hectáreas y almacena unos 100 millones de metros cúbicos de agua.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Grúa pórtico amarilla y andamios sobre la presa durante el montaje',
      fuentes: ['dinamo'],
    },
    {
      codigo: 'HIDRO-10',
      grupo: 'obra',
      titulo: 'La inauguración',
      subtitulo: '2014',
      icono: 'ribbon-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'La central comenzó su operación comercial en 2014 y fue inaugurada el 8 de julio de ese año, con la presencia de la Presidenta de la República. Fue el mayor proyecto hidroeléctrico construido en Chile desde 2004, con una inversión de 700 millones de dólares.',
        },
        {
          titulo: 'Por qué importa',
          texto:
            'Era la mayor central de embalse en entrar al sistema eléctrico desde Ralco, en 2004.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Presa de la Central Ralco, en el Alto Biobío, con agua saliendo por su vertedero',
      fuentes: ['dinamo', 'mch'],
    },
    {
      codigo: 'HIDRO-11',
      grupo: 'entorno',
      titulo: 'La gente de la zona',
      subtitulo: 'Más de 4.000 trabajadores',
      icono: 'people-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'Durante la construcción trabajaron más de 4.000 personas. En promedio, cerca del 65 % era de la Región del Biobío y el 34 % de Santa Bárbara y Quilaco.',
        },
        {
          titulo: 'Capacitación',
          texto: 'Se capacitó a 900 trabajadores, y 750 de ellos eran de la zona.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Avenida Arturo Prat, en el pueblo de Quilaco',
      fuentes: ['dinamo'],
    },
    {
      codigo: 'HIDRO-12',
      grupo: 'entorno',
      titulo: 'Un destino turístico',
      subtitulo: 'Angostura del Biobío',
      icono: 'map-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'Junto con la central, Colbún trabajó con la comunidad, a través de la Mesa de Turismo, para crear un destino turístico en torno al embalse: Angostura del Biobío.',
        },
        {
          titulo: 'Qué incluye',
          texto:
            'Tres campings concesionados a emprendedores locales, dos playas de libre acceso, un mirador, un sendero autoguiado con información de la flora local y un arboretum con especies nativas.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Playa de un camping cerca de Quilaco, con quitasoles de paja y cordillera al fondo',
      fuentes: ['dinamo'],
    },
  ],
  fuentes: [
    {
      id: 'bpa',
      titulo:
        'Bonneville Power Administration: «Generación de energía eléctrica: De agua a vatios» (EE. UU., dominio público)',
      url: 'https://www.bpa.gov/learn-and-participate/community-education/hydropower-101/power-generation/Subcontent/power-generation-spanish',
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
      id: 'angostura',
      titulo: 'Wikipedia: «Central hidroeléctrica Angostura» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Central_hidroel%C3%A9ctrica_Angostura',
    },
    {
      id: 'colbun10',
      titulo: 'Colbún: «10 años de Central Angostura» (2024)',
      url: 'https://colbun.cl/docs/default-source/noticias/2024/diciembre/05/cp-10-anos-central-angostura.pdf',
    },
  ],
  notaPie:
    'Fotos: Wikimedia Commons, con su autor y licencia en cada ficha. Las fotos de la turbina, del generador y de las líneas son de otras instalaciones y sirven de ejemplo; las de las obras son de la construcción de la presa Angostura.',
};
