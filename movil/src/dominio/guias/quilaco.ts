// Guía de la comuna de Quilaco (estación 5; 20/12/2026). Contenido local de consulta: no cuenta para el pasaporte. Fuentes en docs/fuentes/README.md, «Guías de estación».
// Datos generados con contenido/guias/componer.py desde contenido/guias/fuentes_guias/quilaco.json.
import type { GuiaEstacion } from '../guiasEstacion';

export const GUIA_QUILACO: GuiaEstacion = {
  id: 'quilaco',
  estacion: 'EST-05',
  titulo: 'GUÍA DE QUILACO',
  boton: 'Guía de Quilaco',
  indicacion: 'Abre la historia, las localidades y las fiestas de la comuna de Quilaco',
  introduccion:
    'Recorre la historia de Quilaco, desde los primeros alfareros hasta la misión de 1760, y conoce sus localidades, sus oficios y sus fiestas rurales.',
  grupos: [
    {
      id: 'historia',
      nombre: 'Historia de Quilaco',
      descripcion: 'Cuatro hitos, de los primeros pueblos a la formación del poblado.',
      secuencial: true,
      unidad: 'Hito',
    },
    {
      id: 'comuna',
      nombre: 'La comuna y su gente',
    },
    {
      id: 'fiestas',
      nombre: 'Fiestas y tradiciones',
    },
  ],
  entradas: [
    {
      codigo: 'QUILACO-01',
      grupo: 'historia',
      titulo: 'Los primeros alfareros',
      subtitulo: 'Pitrén y El Vergel',
      icono: 'color-palette-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'Antes de la llegada de los españoles vivieron en la zona grupos de alfareros que los arqueólogos llaman complejo Pitrén y, más tarde, complejo El Vergel. La cerámica Pitrén se encuentra desde los ríos Huequecura, Biobío y Duqueco hasta el lago Llanquihue.',
        },
        {
          titulo: 'Por qué importa',
          texto:
            'El pueblo mapuche y el pehuenche consideran a estos primeros ceramistas como sus ancestros. En 2013 la Universidad de Concepción ratificó asentamientos prehispánicos de este tipo en el valle de Santa Bárbara.',
          destacada: true,
        },
      ],
      textoAlternativo:
        'Jarro de cerámica del complejo Pitrén con bandas en zigzag, en una vitrina',
      fuentes: ['wpq'],
    },
    {
      codigo: 'QUILACO-02',
      grupo: 'historia',
      titulo: 'El nombre Quilaco',
      subtitulo: 'Un lugar de aguas',
      icono: 'water-outline',
      secciones: [
        {
          titulo: 'Qué significa',
          texto:
            'Hay dos teorías. Una dice que viene del mapudungun y describe la unión de tres ríos (quila, «tres»; ko, «agua»): Quilaco está rodeada por los ríos Biobío, Quilmes y Lirquén. La otra lo explica como küla (la quila, una caña nativa) y ko: «agua de quila».',
        },
        {
          titulo: 'Un lugar sagrado',
          texto:
            'Quilaco se identificaba con muchas fuentes de agua que servían para sanar el kutran (la enfermedad) de los mapuche, y era un lugar sacralizado.',
          destacada: true,
        },
      ],
      textoAlternativo: 'El río Biobío visto desde el puente de Quilaco, con sus riberas y cerros',
      fuentes: ['wpq', 'pmc'],
    },
    {
      codigo: 'QUILACO-03',
      grupo: 'historia',
      titulo: 'La misión de 1760',
      subtitulo: 'El 13 de diciembre',
      icono: 'home-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'El 13 de diciembre de 1760 el misionero franciscano Fray Juan Matud creó una casa misional que llamó «Purísima Concepción de Quilaco». Las tierras eran dirigidas entonces por el lonco Mallacán.',
        },
        {
          titulo: 'Antecedentes',
          texto:
            'Los misioneros del Colegio de San Ildefonso de Chillán entraron al territorio pehuenche después de que, en 1756, los loncos acordaran su ingreso con el gobernador en el Parlamento General del Salto de la Laja. Alrededor de la misión empezó a formarse el pueblo.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Plaza de armas de Quilaco, con árboles y un sendero',
      fuentes: ['wpq', 'pmc'],
    },
    {
      codigo: 'QUILACO-04',
      grupo: 'historia',
      titulo: 'El canal y el poblamiento',
      subtitulo: 'Cómo creció la comuna',
      icono: 'trail-sign-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'El poblamiento de Quilaco y de sus localidades se completó con el tiempo por varios caminos: los «enganches» que buscaban trabajadores agrícolas, la construcción del Canal Biobío Sur, los proyectos de la Caja de Colonización, la Reforma Agraria y la parcelación de algunos fundos.',
        },
        {
          titulo: 'El Canal Biobío Sur',
          texto:
            'Según el Plan Municipal de Cultura, se construyó sin maquinaria, solo con fuerza humana y animal, y lleva agua desde las comunas cordilleranas del Biobío hasta La Araucanía.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Canal de regadío entre cerros en el campo chileno',
      fuentes: ['wpq', 'pmc'],
    },
    {
      codigo: 'QUILACO-05',
      grupo: 'comuna',
      titulo: 'Las localidades',
      subtitulo: 'Cada sector tiene su identidad',
      icono: 'location-outline',
      secciones: [
        {
          titulo: 'Cuáles son',
          texto:
            'Quilaco, Campamento, Loncopangue y Rucalhue son las localidades más representativas de la comuna por su infraestructura, conectividad y población. También hay sectores como Piñiquihue, Vaitea y Bellavista.',
        },
        {
          titulo: 'Una identidad por sector',
          texto:
            'Su poblamiento diverso refleja un arraigo local más que una identidad común de la comuna: no hay tradiciones ni celebraciones compartidas por todos los sectores, aunque se mantienen costumbres típicas del centro sur y sur de Chile.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Letrero con el escudo de Quilaco, en madera y colores',
      fuentes: ['wpq', 'pmc'],
    },
    {
      codigo: 'QUILACO-06',
      grupo: 'comuna',
      titulo: 'Artesanía y miel',
      subtitulo: 'Oficios de la comuna',
      icono: 'hand-left-outline',
      secciones: [
        {
          titulo: 'Qué se hace',
          texto:
            'En Quilaco se desarrolla sobre todo la artesanía y la producción de miel y de otros productos naturales. En el sector de Bellavista hay telar, mantas y crochet, además de miel y cordero.',
        },
        {
          titulo: 'Para el visitante',
          texto:
            'El plan de cultura propone que estos productos formen parte de una experiencia turística más amplia, en que los visitantes conozcan la elaboración de la miel, de la madera, de la lana y de los productos de la ganadería.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Panal con abejas dentro de una colmena de observación',
      fuentes: ['pmc'],
    },
    {
      codigo: 'QUILACO-07',
      grupo: 'comuna',
      titulo: 'Campamento y la ganadería',
      subtitulo: 'Un sector nacido del canal',
      icono: 'paw-outline',
      secciones: [
        {
          titulo: 'Qué ocurrió',
          texto:
            'El sector Campamento nació por la migración durante la construcción del Canal Biobío Sur. Junto al estero Pile y al río Biobío se desarrollan el fútbol, las fiestas costumbristas y tradiciones ganaderas como la crianza de bovinos y la domadura de equinos.',
        },
        {
          titulo: 'Un detalle',
          texto:
            'El sector queda en dirección a Mulchén, donde grandes portones recibían antes al viajero.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Rebaño de cabras en un camino de cordillera',
      fuentes: ['pmc'],
    },
    {
      codigo: 'QUILACO-08',
      grupo: 'fiestas',
      titulo: 'Fiesta de la Cereza',
      subtitulo: 'Loncopangue',
      icono: 'nutrition-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'La Feria Costumbrista de la Cereza se celebra en Loncopangue, una de las localidades principales de la comuna. En las reuniones del Plan Municipal de Cultura se destacó la organización y la producción de la Fiesta de la Cereza por parte de la comunidad.',
        },
        {
          titulo: 'El lugar',
          texto: 'Loncopangue está junto al río Biobío, rodeado de cerros y bosque.',
          destacada: true,
        },
      ],
      textoAlternativo: 'El río Biobío con rápidos cerca de Loncopangue, entre cerros y bosque',
      fuentes: ['pmc'],
    },
    {
      codigo: 'QUILACO-09',
      grupo: 'fiestas',
      titulo: 'Fiesta del Chivo',
      subtitulo: 'Piñiquihue',
      icono: 'restaurant-outline',
      secciones: [
        {
          titulo: 'Qué es',
          texto:
            'Piñiquihue, el Rincón, es un sector rural de naturaleza, árboles nativos y tradiciones campesinas. De su ganadería nace la Fiesta del Chivo, que cada año crece en participantes y reúne gastronomía y artesanos del sector.',
        },
        {
          titulo: 'Por qué importa',
          texto: 'Los vecinos la reconocen como el mayor hito cultural de la localidad.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Dos chivos blancos de cuernos largos',
      fuentes: ['pmc'],
    },
    {
      codigo: 'QUILACO-10',
      grupo: 'fiestas',
      titulo: 'Otras celebraciones',
      subtitulo: 'Un calendario rural',
      icono: 'calendar-outline',
      secciones: [
        {
          titulo: 'Cuáles son',
          texto:
            'El Plan Municipal de Cultura destaca la Feria Costumbrista de Rucalhue, la Feria Sabor Campesino de Campamento, el Festival Quilaco Canta Entre Ríos, la Fiesta Tradicional San Francisco, San Ramón, la Feria Costumbrista de Quilaco y la Cruz de Mayo.',
        },
        {
          titulo: 'Tradiciones por rescatar',
          texto:
            'En las reuniones con vecinos se pidió retomar tradiciones como la Cruz de Mayo y el Mes de María, y rescatar a cultores campesinos como yerbateros, carboneros, herreros y curadores de semillas.',
          destacada: true,
        },
      ],
      textoAlternativo: 'Plaza de armas de Quilaco, con árboles y senderos',
      fuentes: ['pmc'],
    },
  ],
  fuentes: [
    {
      id: 'wpq',
      titulo: 'Wikipedia: «Quilaco» (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Quilaco',
    },
    {
      id: 'pmc',
      titulo: 'Plan Municipal de Cultura de Quilaco 2026-2030 (Ministerio de las Culturas)',
      url: 'https://www.cultura.gob.cl/redcultura/wp-content/uploads/sites/69/2026/10/pmc-quilaco-2026-2030.pdf',
    },
  ],
  notaPie:
    'Fotos: Wikimedia Commons, con su autor y licencia en cada ficha. Los textos se basan en Wikipedia y en el Plan Municipal de Cultura de Quilaco 2026-2030, que además señala que la comuna no tiene una celebración común a todas sus localidades.',
};
