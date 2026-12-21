// Foto del encabezado de cada estación (21/12/2026, pedido del usuario: reemplaza el dibujo por una imagen del
// tema). Todas son de Wikimedia Commons con licencia libre: siete se reutilizan de las guías de estación (mismo
// crédito y texto alternativo) y la de la estación 7 está en assets/estaciones. Créditos en docs/fuentes/README.md.
import { creditoFoto, buscarEntrada } from '@/dominio/guiasEstacion';
import { GUIAS_ESTACION } from '@/dominio/guias/todas';
import { IMAGENES_GUIAS } from './imagenesGuias.generado';

export type FotoEncabezado = {
  fuente: number;
  textoAlternativo: string;
  origen: string;
  licencia: string;
};

/** Foto de guía (código de su ficha) que va de fondo en cada estación. */
const DESDE_GUIA: Readonly<Record<string, string>> = {
  'EST-01': 'CICLO-08', // lago con nubes y cerros: el ciclo del agua
  'EST-02': 'CICLO-07', // bosque de robles
  'EST-03': 'FAUNA-03', // pudú
  'EST-04': 'HIDRO-02', // rodete de una turbina Francis
  'EST-05': 'QUILACO-08', // el Biobío en Loncopangue, Quilaco
  'EST-06': 'SB-06', // letrero de la Capital Nacional de la Miel
  'EST-08': 'HIDRO-09', // la presa Angostura durante el montaje
};

const EST_07: FotoEncabezado = {
  fuente: require('../../assets/estaciones/EST-07.jpg') as number,
  textoAlternativo:
    'Playa de un camping cerca de Quilaco, con quitasoles de paja y cordillera al fondo',
  origen: 'Bastet&Anubis / Wikimedia Commons',
  licencia: 'CC BY-SA 4.0',
};

function desdeGuia(codigoFicha: string): FotoEncabezado | null {
  const fuente = IMAGENES_GUIAS[codigoFicha];
  const credito = creditoFoto(codigoFicha);
  const entrada = GUIAS_ESTACION.map((g) => buscarEntrada(g, codigoFicha)).find((e) => e != null);
  if (fuente === undefined || credito === null || !entrada?.textoAlternativo) return null;
  return { fuente, textoAlternativo: entrada.textoAlternativo, ...credito };
}

/** Foto de portada de «Mi pasaporte»: el río Biobío en Loncopangue, Quilaco (la misma de la estación 5). */
export function fondoPasaporte(): FotoEncabezado | null {
  return desdeGuia('QUILACO-08');
}

/** Foto de fondo del encabezado de una estación, o null si no tiene (se dibuja la ilustración). */
export function fondoDeEstacion(codigoEstacion: string): FotoEncabezado | null {
  const codigo = codigoEstacion.toUpperCase();
  if (codigo === 'EST-07') return EST_07;
  const ficha = DESDE_GUIA[codigo];
  return ficha === undefined ? null : desdeGuia(ficha);
}
