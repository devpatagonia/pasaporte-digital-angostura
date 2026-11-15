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
 * `accessibilityValue`. Los segmentos llenos van en naranja macizo y los vacíos con contorno gris: se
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
  const maximo = Math.max(0, Math.floor(total));
  const llenos = Math.min(maximo, Math.max(0, Math.floor(valor)));
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: maximo, now: llenos, text: textoValor }}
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
  lleno: { backgroundColor: colores.acento, borderColor: colores.acento },
  vacio: { backgroundColor: colores.fondo, borderColor: colores.pendiente },
});
