import { View } from 'react-native';
import { espaciado, hexagono, proporcionHexagono } from '@/tema';
import { etiquetaSello, pistaSello, SelloPasaporte, type SelloVista } from './SelloPasaporte';

/** El panal alterna filas de 3 y de 2 sellos (3-2-3 con 8 estaciones). */
export const COLUMNAS_PANAL = 3;
/** Separación entre sellos vecinos del panal. */
export const SEPARACION_PANAL = espaciado.xs;

/**
 * Ancho de cada hexágono para que una fila de 3 quepa en `anchoDisponible`, acotado a `hexagono.grande`.
 * Devuelve null si no alcanza `hexagono.mediano` (pantalla muy angosta): entonces se usa la lista.
 */
export function anchoHexagonoPanal(anchoDisponible: number): number | null {
  const reparto = Math.floor(
    (anchoDisponible - (COLUMNAS_PANAL - 1) * SEPARACION_PANAL) / COLUMNAS_PANAL,
  );
  const ancho = Math.min(hexagono.grande, reparto);
  return ancho >= hexagono.mediano ? ancho : null;
}

export type DisposicionPanal = {
  posiciones: { left: number; top: number }[];
  ancho: number;
  alto: number;
};

/**
 * Posiciones de `cantidad` hexágonos de punta arriba en panal: filas pares de 3 (huecos 0, 1, 2) y filas
 * impares de 2 desplazadas medio paso (encajan entre los de arriba). Una fila incompleta ocupa sus
 * primeros huecos, así dos filas nunca se superponen. Paso vertical = ¾ del alto + la separación
 * medida en perpendicular a los lados inclinados.
 */
export function disposicionPanal(
  cantidad: number,
  anchoHex: number,
  separacion = SEPARACION_PANAL,
): DisposicionPanal {
  const altoHex = anchoHex * proporcionHexagono;
  const pasoX = anchoHex + separacion;
  const pasoY = (altoHex * 3) / 4 + (separacion * Math.sqrt(3)) / 2;
  const posiciones: { left: number; top: number }[] = [];
  let fila = 0;
  while (posiciones.length < cantidad) {
    const par = fila % 2 === 0;
    const largo = par ? COLUMNAS_PANAL : COLUMNAS_PANAL - 1;
    for (let i = 0; i < largo && posiciones.length < cantidad; i++) {
      posiciones.push({ left: (par ? 0 : pasoX / 2) + i * pasoX, top: fila * pasoY });
    }
    fila++;
  }
  return {
    posiciones,
    ancho: COLUMNAS_PANAL * anchoHex + (COLUMNAS_PANAL - 1) * separacion,
    alto: fila === 0 ? 0 : altoHex + (fila - 1) * pasoY,
  };
}

export type PropsPanalSellos = {
  /** Sellos en orden del recorrido (el orden de lectura del lector de pantalla). */
  sellos: SelloVista[];
  /** Ancho de cada hexágono (de `anchoHexagonoPanal`). */
  anchoHexagono: number;
  /** Códigos de los sellos que hacen el «estampado» (recién obtenidos y aún no vistos). */
  estampar?: readonly string[];
  onTocar: (sello: SelloVista) => void;
  testID?: string;
};

/**
 * Panal de sellos del Pasaporte (06): hexágonos con número y estado en texto. Todos son botones: con
 * sello abren la estación; sin sello, la pantalla explica cómo obtenerlo (como el mapa). Las medidas
 * salen de la geometría del hexágono (sin texto que crezca fuera de él: con letra ≥ 1,25 la pantalla
 * usa la lista).
 */
export function PanalSellos({
  sellos,
  anchoHexagono,
  estampar = [],
  onTocar,
  testID,
}: PropsPanalSellos) {
  const { posiciones, ancho, alto } = disposicionPanal(sellos.length, anchoHexagono);
  return (
    <View testID={testID} style={{ width: ancho, height: alto, alignSelf: 'center' }}>
      {sellos.map((sello, i) => (
        <View key={sello.codigo} style={{ position: 'absolute', ...posiciones[i] }}>
          <SelloPasaporte
            testID={`sello-${sello.codigo}`}
            numero={sello.numero}
            estado={sello.estado}
            ancho={anchoHexagono}
            conTexto
            estampar={estampar.includes(sello.codigo)}
            onPress={() => onTocar(sello)}
            accessibilityLabel={etiquetaSello(sello)}
            accessibilityHint={pistaSello(sello.estado)}
          />
        </View>
      ))}
    </View>
  );
}
