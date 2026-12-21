// Guía de árboles nativos del Arboretum (estación 2, «Flora local»; 20/12/2026). Contenido local de consulta: no se colecciona ni cuenta para el pasaporte. Fuentes en docs/fuentes/README.md, «Guías de estación».
// Datos generados con contenido/guias/componer.py desde contenido/guias/fuentes_guias/flora.json.
import type { GuiaEstacion } from '../guiasEstacion';

export const GUIA_FLORA: GuiaEstacion = {
  id: 'flora',
  estacion: 'EST-02',
  titulo: 'ÁRBOLES NATIVOS DEL ARBORETUM',
  boton: 'Guía de árboles nativos',
  indicacion:
    'Abre la guía con los árboles nativos del Arboretum del Parque Angostura, con foto y ficha',
  introduccion:
    'El Arboretum del Parque Angostura tiene 4,2 hectáreas y cerca de 2.000 árboles nativos plantados. Aquí están las siete especies que menciona su inauguración: toca una para ver cómo es y de dónde viene.',
  grupos: [
    {
      id: 'arboles',
      nombre: 'Árboles del sendero interpretativo',
      descripcion: 'Siete especies nativas que puedes reconocer en el sendero de 350 metros.',
    },
  ],
  entradas: [
    {
      codigo: 'FLORA-01',
      grupo: 'arboles',
      titulo: 'Roble',
      subtitulo: 'Árbol de hoja caduca de los bosques templados',
      icono: 'leaf-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Árbol caducifolio que puede llegar a 50 metros de altura y 2 metros de diámetro. Su fruto es una cúpula que se abre en cuatro partes y guarda tres nueces con alas. También se le llama hualle o pellín.',
        },
        {
          titulo: 'En el Arboretum',
          texto:
            'En Chile crece desde la Región de Valparaíso hasta la de Los Lagos. Es una de las especies nativas plantadas en el Arboretum del Parque Angostura, en la ribera sur del Biobío.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Nothofagaceae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Preocupación menor (LC)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Nothofagus obliqua',
        },
      ],
      etiquetas: ['Nativo'],
      textoAlternativo: 'Ramas de roble con hojas verdes y frutos colgantes',
      fuentes: ['wp-flora-01', 'arboretum'],
    },
    {
      codigo: 'FLORA-02',
      grupo: 'arboles',
      titulo: 'Raulí',
      subtitulo: 'El árbol del tronco recto',
      icono: 'leaf-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Árbol caducifolio de hasta 45 metros, con el tronco recto y cilíndrico y la corteza grisácea y agrietada. Vive en los bosques subantárticos de Chile y Argentina. En el pasado se explotó mucho por la calidad de su madera, y eso dejó en situación crítica a varias de sus poblaciones.',
        },
        {
          titulo: 'En el Arboretum',
          texto:
            'El Arboretum está dedicado a conservar la flora local, y el raulí es una de sus especies. Lo puedes buscar en el sendero interpretativo de 350 metros.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Nothofagaceae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Preocupación menor (LC)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Nothofagus alpina',
        },
      ],
      etiquetas: ['Nativo'],
      textoAlternativo:
        'Tronco de raulí visto desde abajo, con sus ramas y el cielo entre las hojas',
      fuentes: ['wp-flora-02', 'arboretum'],
    },
    {
      codigo: 'FLORA-03',
      grupo: 'arboles',
      titulo: 'Coihue',
      subtitulo: 'Ramas planas y hojas que no se caen',
      icono: 'leaf-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Árbol frondoso de hojas perennes: no las pierde en invierno. Sus ramas crecen planas y horizontales, lo que le da un aspecto característico. Su nombre viene del mapudungun «koywe».',
        },
        {
          titulo: 'En el Arboretum',
          texto:
            "En Chile se le encuentra entre las regiones de O'Higgins y Aysén, desde el nivel del mar hasta los 1.600 metros de altura en los Andes. Es otra de las especies nativas plantadas en el Arboretum.",
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Nothofagaceae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Preocupación menor (LC)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Nothofagus dombeyi',
        },
      ],
      etiquetas: ['Nativo'],
      textoAlternativo: 'Coihue solitario en un prado, con montañas nevadas al fondo',
      fuentes: ['wp-flora-03', 'arboretum'],
    },
    {
      codigo: 'FLORA-04',
      grupo: 'arboles',
      titulo: 'Ciprés de la cordillera',
      subtitulo: 'La conífera de los Andes',
      icono: 'leaf-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Conífera de la familia de las cupresáceas, también llamada len. En Chile crece en la cordillera de los Andes, desde el río Aconcagua hasta el sur de Palena, en Aysén.',
        },
        {
          titulo: 'En el Arboretum',
          texto:
            'En Chile su estado de conservación es peor que en Argentina, y se hacen esfuerzos para preservarla. El Arboretum está dedicado a conservar la flora local.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Cupressaceae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Casi amenazada (NT)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Austrocedrus chilensis',
        },
      ],
      etiquetas: ['Nativo'],
      textoAlternativo: 'Ramas de ciprés de la cordillera con sus conos pardos',
      fuentes: ['wp-flora-04', 'arboretum'],
    },
    {
      codigo: 'FLORA-05',
      grupo: 'arboles',
      titulo: 'Guindo santo',
      subtitulo: 'Flores blancas al final del verano',
      icono: 'flower-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Arbusto grande o árbol pequeño de hasta 10 metros, con hojas verde oscuro y brillantes que se ponen rojas en otoño. A fines del verano da flores blancas, perfumadas y de cuatro pétalos.',
        },
        {
          titulo: 'En el Arboretum',
          texto:
            'Es endémico de Chile: solo vive aquí, en bosques húmedos de las regiones del Maule, Ñuble, Biobío y La Araucanía. Está entre las especies plantadas en el Arboretum.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Cunoniaceae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'En peligro (EN)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Eucryphia glutinosa',
        },
      ],
      etiquetas: ['Endémico de Chile'],
      textoAlternativo: 'Flores blancas de guindo santo, con sus estambres al centro',
      fuentes: ['wp-flora-05', 'arboretum'],
    },
    {
      codigo: 'FLORA-06',
      grupo: 'arboles',
      titulo: 'Pitra',
      subtitulo: 'El árbol que crece con los pies en el agua',
      icono: 'leaf-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Árbol pequeño y siempreverde, de hasta 20 metros, que se adapta muy bien a los lugares húmedos: crece en pantanos, humedales y terrenos anegados, e incluso dentro del agua. Su fruto es una baya comestible de sabor dulce.',
        },
        {
          titulo: 'En el Arboretum',
          texto:
            'En Chile se le encuentra desde la cuenca del Aconcagua hasta Chiloé continental. Crece junto al Biobío, en el Arboretum del Parque Angostura.',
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
      etiquetas: ['Nativo'],
      textoAlternativo: 'Ramas con hojas verdes y flores blancas de pitra',
      fuentes: ['wp-flora-06', 'arboretum'],
    },
    {
      codigo: 'FLORA-07',
      grupo: 'arboles',
      titulo: 'Corcolén',
      subtitulo: 'Pequeñas flores amarillas y bayas blancoazuladas',
      icono: 'flower-outline',
      secciones: [
        {
          titulo: 'Cómo es',
          texto:
            'Árbol siempreverde que puede llegar a los 10 metros. Sus flores son amarillas y miden solo 5 o 6 milímetros, y su fruto es una baya redonda de color blanco azulado. También se le llama lilén o maquicillo.',
        },
        {
          titulo: 'En el Arboretum',
          texto:
            'Es endémico de Chile y vive desde la Región de Coquimbo hasta la del Biobío. El Arboretum del Parque Angostura es uno de los lugares donde lo puedes conocer.',
          destacada: true,
        },
      ],
      datos: [
        {
          etiqueta: 'Familia',
          valor: 'Salicaceae',
        },
        {
          etiqueta: 'Estado de conservación (UICN)',
          valor: 'Preocupación menor (LC)',
        },
        {
          etiqueta: 'Nombre científico',
          valor: 'Azara petiolaris',
        },
      ],
      etiquetas: ['Endémico de Chile'],
      textoAlternativo: 'Ramas de corcolén con hojas y pequeñas flores amarillas',
      fuentes: ['wp-flora-07', 'arboretum'],
    },
  ],
  fuentes: [
    {
      id: 'arboretum',
      titulo: 'Diario Concepción: «Colbún suma un centro botánico al Parque Angostura» (2017)',
      url: 'https://www.diarioconcepcion.cl/economia-y-negocios/2017/10/26/colbun-suma-un-centro-botanico-al-parque-angostura.html',
    },
    {
      id: 'wp-flora-01',
      url: 'https://es.wikipedia.org/wiki/Nothofagus_obliqua',
      titulo: 'Wikipedia: «Nothofagus obliqua» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-flora-02',
      url: 'https://es.wikipedia.org/wiki/Nothofagus_alpina',
      titulo: 'Wikipedia: «Nothofagus alpina» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-flora-03',
      url: 'https://es.wikipedia.org/wiki/Nothofagus_dombeyi',
      titulo: 'Wikipedia: «Nothofagus dombeyi» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-flora-04',
      url: 'https://es.wikipedia.org/wiki/Austrocedrus_chilensis',
      titulo: 'Wikipedia: «Austrocedrus chilensis» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-flora-05',
      url: 'https://en.wikipedia.org/wiki/Eucryphia_glutinosa',
      titulo: 'Wikipedia (en inglés): «Eucryphia glutinosa» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-flora-06',
      url: 'https://es.wikipedia.org/wiki/Myrceugenia_exsucca',
      titulo: 'Wikipedia: «Myrceugenia exsucca» (CC BY-SA 4.0)',
    },
    {
      id: 'wp-flora-07',
      url: 'https://es.wikipedia.org/wiki/Azara_petiolaris',
      titulo: 'Wikipedia: «Azara petiolaris» (CC BY-SA 4.0)',
    },
  ],
  notaPie:
    'Fotos: Wikimedia Commons, con su autor y licencia en cada ficha. El estado de conservación (UICN) viene de Wikidata. Los árboles se describen en general; no todos los ejemplares del Arboretum tienen la misma edad ni el mismo tamaño.',
};
