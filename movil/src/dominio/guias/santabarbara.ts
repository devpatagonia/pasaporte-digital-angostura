// Guía de la comuna de Santa Bárbara (estación 6; 21/12/2026). Contenido local de consulta: no cuenta para el pasaporte. Fuentes en docs/fuentes/README.md, «Guías de estación».
// Datos generados con contenido/guias/componer.py desde contenido/guias/fuentes_guias/santabarbara.json.
import type { GuiaEstacion } from '../guiasEstacion';

export const GUIA_SANTABARBARA: GuiaEstacion = {
  id: 'santabarbara',
  estacion: 'EST-06',
  titulo: 'GUÍA DE SANTA BÁRBARA',
  boton: 'Guía de Santa Bárbara',
  indicacion: 'Abre la historia, el territorio y las fiestas de la comuna de Santa Bárbara',
  introduccion:
    'Conoce cómo nació Santa Bárbara, qué la hace distinta y cómo celebra a lo largo del año: de los primeros pueblos del valle al fuerte de 1756, la miel, el río y sus fiestas.',
  grupos: [
    {
      id: 'historia',
      nombre: 'Historia de Santa Bárbara',
      descripcion: 'Cuatro hitos, del valle de Nelkewe a la comuna.',
      secuencial: true,
      unidad: 'Hito',
    },
    {
      id: 'comuna',
      nombre: 'La comuna hoy',
    },
    {
      id: 'fiestas',
      nombre: 'Fiestas, música y tradiciones',
    },
  ],
  entradas: [
    {
      codigo: 'SB-01',
      grupo: 'historia',
      titulo: 'El valle de Nelkewe',
      subtitulo: 'Antes del fuerte',
      icono: 'earth-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'Los pehuenches llamaban valle de Nelkewe al lugar donde hoy está Santa Bárbara. En 2013 la Universidad de Concepción ratificó la presencia de asentamientos prehispánicos del complejo Pitrén y El Vergel, que por ahora es el más antiguo conocido del valle.',
        },
        {
          titulo: 'Rastros del camino del inca',
          texto:
            'Según estudios en curso, el camino del inca habría pasado por sectores de la comuna, como Quillaileo y Lo Nieve, donde quedan restos arqueológicos llamados pircas.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Figura de piedra del complejo Pitrén y El Vergel',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-02',
      grupo: 'historia',
      titulo: 'Los pehuenches',
      subtitulo: 'Gente del piñón',
      icono: 'people-outline',
      secciones: [
        {
          titulo: 'Quiénes eran',
          texto:
            'Los pehuenches son un grupo montañés del pueblo mapuche que vive a ambos lados de la cordillera de los Andes, en el centro sur de Chile y el sudoeste de Argentina.',
        },
        {
          titulo: 'Cómo vivían',
          texto:
            'Con el piñón hacían harina y una bebida fermentada, y lo guardaban en bodegas bajo tierra. Cazaban ñandúes, guanacos y venados con arco y flecha y con boleadoras.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Bosque de araucarias en la Reserva Nacional Altos de Pemehue',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-03',
      grupo: 'historia',
      titulo: 'El fuerte y el pueblo',
      subtitulo: '1756 y 1758',
      icono: 'flag-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'Manuel de Amat y Junyent fundó primero el Fuerte de Santa Bárbara, en 1756, con una gran empalizada para proteger la frontera. El pueblo se erigió el 4 de julio de 1758.',
        },
        {
          titulo: 'Por qué importa',
          texto:
            'Fue la última ciudad fundada por los españoles en la precordillera. Bajo el gobierno de Ambrosio O’Higgins, el fuerte y la ciudad se mejoraron y se convirtieron en una plaza importante de la frontera.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Plaza de Armas de Santa Bárbara, con su gazebo amarillo entre árboles',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-04',
      grupo: 'historia',
      titulo: 'Despoblada y repoblada',
      subtitulo: 'De 1819 a 1891',
      icono: 'refresh-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'En enero de 1819 Santa Bárbara quedó despoblada y en 1821 fue incendiada por los realistas. Permaneció en ruinas hasta 1833, cuando comenzó a repoblarse bajo la dirección del comandante Domingo Salvo.',
        },
        {
          titulo: 'Cómo se reconoció',
          texto: 'Volvió a ser villa el 2 de enero de 1871 y en 1891 fue decretada comuna.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Edificio de la Municipalidad de Santa Bárbara',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-05',
      grupo: 'comuna',
      titulo: 'El territorio',
      subtitulo: 'Del valle a la cordillera',
      icono: 'map-outline',
      secciones: [
        {
          titulo: 'Dónde está',
          texto:
            'La ciudad está en la ribera norte del río Biobío, a 225 metros sobre el nivel del mar y a 42 kilómetros al sureste de Los Ángeles. La comuna abarca 1.255 km² y limita al sur con Quilaco.',
        },
        {
          titulo: 'Ríos y montañas',
          texto:
            'Está en la cuenca del Biobío, con ríos como el Duqueco, el Huequecura y el Quillaileo, y lagunas como Agua Blanca, Canicura y Huequecura. Su cumbre más alta, la Sierra Velluda, llega a 3.585 metros y es la más alta de la región.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Volcán Callaqui nevado visto desde Pitril, en la precordillera',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-06',
      grupo: 'comuna',
      titulo: 'Capital Nacional de la Miel',
      subtitulo: 'Abejas y flora nativa',
      icono: 'flower-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Santa Bárbara es conocida como la Capital Nacional de la Miel. Desde 2016 la comuna tiene una Oficina Municipal de la Miel, que promueve una apicultura sostenible, que cuida a las abejas y sus hábitats.',
        },
        {
          titulo: 'Por qué se distingue',
          texto:
            'Su miel destaca por sus características únicas, que vienen de la flora nativa y endémica de la zona.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Letrero de Santa Bárbara con abejas grandes y panales, al atardecer',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-07',
      grupo: 'comuna',
      titulo: 'El río y la aventura',
      subtitulo: 'Turismo de naturaleza',
      icono: 'boat-outline',
      secciones: [
        {
          titulo: 'Qué se hace',
          texto:
            'La comuna es conocida por actividades al aire libre como rafting, kayak, trekking, ciclismo y pesca. Entre los campings del valle está el Camping Huequecura, que data de 1965.',
        },
        {
          titulo: 'El río, en primer plano',
          texto:
            'El rafting tuvo su auge antes de la construcción de las centrales Pangue y Ralco. El Festival Bio-Bío Vive es una celebración anual que busca proteger los ríos, con kayak, rafting y actividades culturales y medioambientales.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Río de aguas rápidas entre cerros con bosque en el Alto Biobío',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-08',
      grupo: 'comuna',
      titulo: 'Campo y bosque',
      subtitulo: 'La economía rural',
      icono: 'leaf-outline',
      secciones: [
        {
          titulo: 'Qué hay',
          texto:
            'La economía se basa sobre todo en la agricultura, la apicultura y el turismo, que son sus tres pilares. Hay cereales, forrajes y fruticultura, y en los sectores rurales se crían ovinos, bovinos y equinos.',
        },
        {
          titulo: 'El bosque',
          texto:
            'Más del 50 % del territorio de la comuna se destina a uso forestal, un desarrollo que viene desde la parcelación de tierras tras la Reforma Agraria.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Cordillera nevada y araucarias vistas desde Altos de Pemehue',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-09',
      grupo: 'fiestas',
      titulo: 'Fiesta de Santa Bárbara',
      subtitulo: 'Cada 4 de diciembre',
      icono: 'sparkles-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Es la fiesta patronal en honor a Santa Bárbara Bendita, que se celebra desde 1756. Tiene lugar cada 4 de diciembre en el único santuario nacional dedicado a la santa.',
        },
        {
          titulo: 'Quiénes llegan',
          texto: 'Atrae a peregrinos de todo el país.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Fachada del Santuario de Santa Bárbara, con su torre metálica a un costado',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-10',
      grupo: 'fiestas',
      titulo: 'Festival de la Miel',
      subtitulo: 'Cada febrero',
      icono: 'musical-notes-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Es un evento con más de 45 años de tradición, que se celebra en febrero y reúne a artistas nacionales e internacionales.',
        },
        {
          titulo: 'Qué se ve',
          texto:
            'Hay música en vivo, competencias musicales y muestras de danza tradicional, como las del Ballet Folclórico Municipal.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Hilera de colmenas de colores en un campo',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-11',
      grupo: 'fiestas',
      titulo: 'Otras fiestas del año',
      subtitulo: 'Un calendario completo',
      icono: 'calendar-outline',
      secciones: [
        {
          titulo: 'Verano',
          texto:
            'En enero se celebran el Festival de la Bandurria, en el sector rural de Quillaileo, con música y canto tradicional, y el Festival de Rock Open Air, de dos días. El Rodeo Oficial se realiza en la Media Luna Sergio Rikli Schulz.',
        },
        {
          titulo: 'Septiembre a noviembre',
          texto:
            'El 18 de septiembre hay Fiesta de la Chilenidad, con campeonato comunal de cueca, desfiles y esquinazos. El 9 de octubre es el aniversario de la comuna, con un desfile oficial, y en noviembre la Fiesta de la Primavera trae desfiles de carros alegóricos hechos por los barrios.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Parejas bailando cueca en una celebración de Fiestas Patrias',
      fuentes: ['wpsb'],
    },
    {
      codigo: 'SB-12',
      grupo: 'fiestas',
      titulo: 'Ül, cantos pewenche',
      subtitulo: 'Estudiantes que cantan su herencia',
      icono: 'mic-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Ül es un repertorio de ocho cantos pewenche que transmiten saberes ancestrales, interpretados por estudiantes de Santa Bárbara. Se presentó en diciembre de 2024.',
        },
        {
          titulo: 'Cómo nació',
          texto:
            'Lo lideró la Red de Educadores Tradicionales con la Seremi de las Culturas del Biobío y el municipio, y fue el primer repertorio indígena del Plan de la Lectura Regional.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Kultrún, tambor ceremonial mapuche, en una vitrina de museo',
      fuentes: ['ul'],
    },
  ],
  fuentes: [
    {
      id: 'wpsb',
      titulo: 'Wikipedia: «Santa Bárbara (Chile)» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Santa_B%C3%A1rbara_(Chile)',
    },
    {
      id: 'ul',
      titulo:
        'Ministerio de las Culturas: «Fomento lector en Santa Bárbara culminó con el lanzamiento de Ül, repertorio de cantos pewenche» (09/12/2024)',
      url: 'https://www.cultura.gob.cl/plan-lectura/fomento-lector-en-santa-barbara-culmino-con-el-lanzamiento-de-ul-repertorio-de-cantos-pewenche/',
    },
  ],
  notaPie:
    'Fotos: Wikimedia Commons, con su autor y licencia en cada ficha. Los textos se basan en Wikipedia (fuente secundaria) y en una nota del Ministerio de las Culturas.',
};
