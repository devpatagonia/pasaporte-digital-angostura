// Guía de animales del entorno del embalse (estación 3, «Fauna local»; 20/12/2026). Contenido local de consulta: no se colecciona ni cuenta para el pasaporte. Fuentes en docs/fuentes/README.md, «Guías de estación». Las aves tienen su propia guía (Guía de aves del embalse).
// Datos generados con contenido/guias/componer.py desde contenido/guias/fuentes_guias/fauna.json.
import type { GuiaEstacion } from '../guiasEstacion';

export const GUIA_FAUNA: GuiaEstacion = {
  id: 'fauna',
  estacion: 'EST-03',
  titulo: 'ANIMALES DEL ENTORNO',
  boton: 'Guía de animales del entorno',
  indicacion:
    'Abre la guía con mamíferos, reptiles y un crustáceo que viven cerca del embalse, con foto y ficha',
  introduccion:
    'Además de las aves, en la comuna de Santa Bárbara y sus ríos viven mamíferos, reptiles y crustáceos. Aquí están los que cita su descripción de fauna: toca uno para ver cómo es. Las aves tienen su propia guía, arriba, en esta misma estación.',
  grupos: [
    {
      id: 'mamiferos',
      nombre: 'Mamíferos',
      descripcion: 'Del bosque y la precordillera.',
    },
    {
      id: 'reptiles',
      nombre: 'Reptiles y crustáceos',
      descripcion: 'De los pastizales, los bosques y los ríos.',
    },
  ],
  entradas: [
    {
      codigo: 'FAUNA-01',
      grupo: 'mamiferos',
      titulo: 'Puma',
      subtitulo: 'El gran felino de los Andes',
      icono: 'paw-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Felino carnívoro que vive en más lugares que cualquier otro mamífero silvestre terrestre de América: desde el Yukón, en Canadá, hasta el sur de los Andes y la Patagonia. Es territorial y hay pocos ejemplares por territorio.',
        },
        {
          titulo: 'En la zona',
          texto:
            'La comuna de Santa Bárbara lo cita entre sus mamíferos y dice que suele verse ocasionalmente en invierno. Si lo ves, mantén la distancia.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Felidae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Preocupación menor (LC)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Puma concolor',
        },
      ],
      etiquetas: ['Nativo'],
      textoAlternativo: 'Puma de pelaje pardo caminando',
      fuentes: ['wp-fauna-01', 'wikisb'],
    },
    {
      codigo: 'FAUNA-02',
      grupo: 'mamiferos',
      titulo: 'Chingue',
      subtitulo: 'Negro con una franja blanca',
      icono: 'paw-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Mofeta de cuerpo delgado, cola larga y frondosa y pelaje negro con una gran franja blanca en el lomo. Para defenderse lanza un líquido de olor muy fuerte. Come sobre todo invertebrados, y también pequeños vertebrados, huevos y algunos vegetales.',
        },
        {
          titulo: 'En la zona',
          texto:
            'En Chile frecuenta bosques y matorrales, desde la Región de Coquimbo hasta Osorno. La comuna de Santa Bárbara lo cita entre sus mamíferos.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Mephitidae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Preocupación menor (LC)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Conepatus chinga',
        },
      ],
      etiquetas: ['Nativo'],
      textoAlternativo: 'Chingue de pelaje negro y franja blanca sobre el lomo',
      fuentes: ['wp-fauna-02', 'wikisb'],
    },
    {
      codigo: 'FAUNA-03',
      grupo: 'mamiferos',
      titulo: 'Pudú',
      subtitulo: 'El ciervo más pequeño de la zona',
      icono: 'paw-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Es el segundo cérvido más pequeño del mundo: mide entre 36 y 41 centímetros de alto y pesa de 7 a 10 kilos. Tiene el pelaje áspero y espeso, de color pardo oscuro, y el macho lleva cuernos cortos. Su nombre viene del mapudungun «püdü».',
        },
        {
          titulo: 'En la zona',
          texto:
            'Es endémico de los bosques de Chile y Argentina. La comuna de Santa Bárbara lo cita entre sus mamíferos.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Cervidae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Casi amenazada (NT)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Pudu puda',
        },
      ],
      etiquetas: ['Nativo'],
      textoAlternativo: 'Pudú de pelaje pardo parado en un prado, junto a una cerca',
      fuentes: ['wp-fauna-03', 'wikisb'],
    },
    {
      codigo: 'FAUNA-04',
      grupo: 'reptiles',
      titulo: 'Lagartija tenue',
      subtitulo: 'Un pequeño lagarto de colores',
      icono: 'bug-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Pequeño lagarto de unos 14 centímetros, con una cola larga. El macho es muy territorial y tiene el lomo verde oscuro con manchas amarillo verdosas y azules. La hembra es más apagada, grisácea.',
        },
        {
          titulo: 'En la zona',
          texto:
            'Se distribuye ampliamente en Chile. La comuna de Santa Bárbara la cita entre sus reptiles.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Liolaemidae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Preocupación menor (LC)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Liolaemus tenuis',
        },
      ],
      etiquetas: ['Nativa'],
      textoAlternativo: 'Lagartija tenue de lomo verde moteado y cola celeste sobre una piedra',
      fuentes: ['wp-fauna-04', 'wikisb'],
    },
    {
      codigo: 'FAUNA-05',
      grupo: 'reptiles',
      titulo: 'Culebra de cola larga',
      subtitulo: 'La serpiente más grande de Chile',
      icono: 'bug-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Es la serpiente más grande de Chile: mide unos 140 centímetros y puede llegar a 220. Su cola, muy larga, es cerca de un tercio de su largo total. Vive en el suelo, pero también trepa árboles y nada en aguas lentas. Es venenosa, pero no se conocen casos fatales en personas.',
        },
        {
          titulo: 'En la zona',
          texto:
            'La comuna de Santa Bárbara la cita entre su fauna endémica. No la toques ni la molestes: si la ves, déjala seguir su camino.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Colubridae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Preocupación menor (LC)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Philodryas chamissonis',
        },
      ],
      etiquetas: ['Endémica de Chile'],
      textoAlternativo: 'Culebra de cola larga entre piedras y ramas',
      fuentes: ['wp-fauna-05', 'wikisb'],
    },
    {
      codigo: 'FAUNA-06',
      grupo: 'reptiles',
      titulo: 'Culebra de cola corta',
      subtitulo: 'Cazadora de anfibios',
      icono: 'bug-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Mide hasta 70 centímetros y tiene el cuerpo pardo grisáceo, el vientre amarillento y la cola corta. Caza de día y se alimenta sobre todo de anfibios. Su mordedura es venenosa, pero no es mortal para las personas.',
        },
        {
          titulo: 'En la zona',
          texto:
            'Vive en zonas boscosas altas y en pastizales de Chile y Argentina. La comuna de Santa Bárbara la cita entre su fauna endémica.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Colubridae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Casi amenazada (NT)',
        },
        {
          etiqueta: 'Antes llamada',
          valor: 'Tachymenis chilensis',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Galvarinus chilensis',
        },
      ],
      etiquetas: ['Endémica de Chile'],
      textoAlternativo: 'Culebra de cola corta de cuerpo pardo grisáceo sobre la tierra',
      fuentes: ['wp-fauna-06', 'wikisb'],
    },
    {
      codigo: 'FAUNA-07',
      grupo: 'reptiles',
      titulo: 'Pancora de río',
      subtitulo: 'Un cangrejo de agua dulce',
      icono: 'water-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Crustáceo de agua dulce parecido a un langostino, con el abdomen parcialmente escondido bajo el tórax. Vive en arroyos, ríos, lagos y lagunas del centro y sur de Sudamérica. También se le llama cangrejo pancora.',
        },
        {
          titulo: 'En la zona',
          texto:
            'La comuna de Santa Bárbara cita la pancora de río entre los crustáceos de sus aguas.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Aeglidae',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Aegla',
        },
      ],
      etiquetas: ['Nativa'],
      textoAlternativo:
        'Pancora de río vista desde arriba, un crustáceo de caparazón pardo anaranjado',
      fuentes: ['wp-fauna-07', 'wikisb'],
    },
  ],
  fuentes: [
    {
      id: 'wikisb',
      titulo: 'Wikipedia: «Santa Bárbara (Chile)», flora y fauna (CC BY-SA 4.0)',
      url: 'https://es.wikipedia.org/wiki/Santa_B%C3%A1rbara_(Chile)',
    },
    {
      id: 'wp-fauna-01',
      url: 'https://es.wikipedia.org/wiki/Puma_concolor',
      titulo: 'Wikipedia: «Puma concolor» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-fauna-02',
      url: 'https://es.wikipedia.org/wiki/Conepatus_chinga',
      titulo: 'Wikipedia: «Conepatus chinga» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-fauna-03',
      url: 'https://es.wikipedia.org/wiki/Pudu_puda',
      titulo: 'Wikipedia: «Pudu puda» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-fauna-04',
      url: 'https://es.wikipedia.org/wiki/Liolaemus_tenuis',
      titulo: 'Wikipedia: «Liolaemus tenuis» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-fauna-05',
      url: 'https://es.wikipedia.org/wiki/Philodryas_chamissonis',
      titulo: 'Wikipedia: «Philodryas chamissonis» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-fauna-06',
      url: 'https://es.wikipedia.org/wiki/Galvarinus_chilensis',
      titulo: 'Wikipedia: «Galvarinus chilensis» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-fauna-07',
      url: 'https://es.wikipedia.org/wiki/Aegla',
      titulo: 'Wikipedia: «Aegla» (CC BY-SA 4.0)',
    },
  ],
  notaPie:
    'Fotos: Wikimedia Commons, con su autor y licencia en cada ficha. El estado de conservación (UICN) viene de Wikidata. Que un animal esté en la lista no significa que lo veas hoy: observa en silencio, a distancia y sin alimentarlos.',
};
