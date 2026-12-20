import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, View } from 'react-native';
import { altoBarraProgreso, colores, espaciado, grosorBorde, radio } from '@/tema';

export type PropsBarraProgreso = {
  /** Segmentos llenos (p. ej. sellos obtenidos). Se acota entre 0 y `total`. */
  valor: number;
  /** Número de segmentos (p. ej. estaciones de la versión): sale del contenido, no es fijo. */
  total: number;
  /** Qué mide la barra («Avance del pasaporte»). */
  accessibilityLabel: string;
  /** Lectura del valor («3 de 8 sellos»); si falta, el lector usa `now` de `max`. */
  textoValor?: string;
  testID?: string;
};

/**
 * Barra de progreso segmentada: un segmento por unidad (un sello = un segmento). Rol `progressbar` con
 * `accessibilityValue`. Los segmentos llenos van en naranja macizo con borde oscuro y los vacíos con contorno gris oscuro: se
 * distinguen por forma (lleno / contorno), no solo por color. Nunca va sola: el avance también se
 * escribe en texto al lado (RNF06).
 */
export function BarraProgreso({
  valor,
  total,
  accessibilityLabel,
  textoValor,
  testID,
}: PropsBarraProgreso) {
  const traducir = useTraduccion();
  const maximo = Math.max(0, Math.floor(total));
  const llenos = Math.min(maximo, Math.max(0, Math.floor(valor)));
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={traducir(accessibilityLabel)}
      accessibilityValue={{ min: 0, max: maximo, now: llenos, text: traducir(textoValor) }}
      style={estilos.barra}
    >
      {Array.from({ length: maximo }, (_, i) => (
        <View
          key={i}
          testID={testID ? `${testID}-segmento` : undefined}
          accessible={false}
          importantForAccessibility="no"
          style={[estilos.segmento, i < llenos ? estilos.lleno : estilos.vacio]}
        />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { flexDirection: 'row', gap: espaciado.xs },
  segmento: {
    flex: 1,
    height: altoBarraProgreso,
    borderRadius: radio.completo,
    borderWidth: grosorBorde.fino,
  },
  // WCAG 1.4.11 (3:1 para gráficos): el naranja solo da 2,36:1 contra blanco, así que el borde oscuro
  // (17,4:1) es el que delimita el segmento; el vacío usa `pendiente` (#505259, 7,8:1), no `borde` (1,5:1).
  lleno: { backgroundColor: colores.acento, borderColor: colores.texto },
  vacio: { backgroundColor: colores.fondo, borderColor: colores.pendiente },
});
