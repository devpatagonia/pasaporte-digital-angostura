import { create } from 'qrcode';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { colores } from '@/tema';

export type PropsCodigoQr = {
  /** Texto que codifica el QR (p. ej. el código de recuperación del avatar). */
  valor: string;
  /** Lado en puntos; el QR es cuadrado. */
  tamano: number;
  /** Nombre accesible; el QR es una imagen. */
  accessibilityLabel: string;
  testID?: string;
};

/** Margen de 4 módulos alrededor, como pide la norma del QR para que la cámara lo lea. */
const MARGEN = 4;

/** Una sola ruta SVG con un cuadrado por módulo oscuro (más liviano que un Rect por módulo). */
export function rutaQr(valor: string): { ruta: string; modulos: number } {
  const { modules } = create(valor, { errorCorrectionLevel: 'M' });
  const n = modules.size;
  const partes: string[] = [];
  for (let fila = 0; fila < n; fila++) {
    for (let columna = 0; columna < n; columna++) {
      if (modules.get(fila, columna)) {
        partes.push(`M${columna + MARGEN} ${fila + MARGEN}h1v1h-1z`);
      }
    }
  }
  return { ruta: partes.join(''), modulos: n + 2 * MARGEN };
}

/** QR en negro sobre blanco (máximo contraste), dibujado con react-native-svg; funciona sin conexión. */
export function CodigoQr({
  valor,
  tamano,
  accessibilityLabel,
  testID = 'codigo-qr',
}: PropsCodigoQr) {
  const { ruta, modulos } = rutaQr(valor);
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{ width: tamano, height: tamano }}
    >
      <Svg width={tamano} height={tamano} viewBox={`0 0 ${modulos} ${modulos}`}>
        <Rect x={0} y={0} width={modulos} height={modulos} fill={colores.fondo} />
        <Path d={ruta} fill={colores.texto} />
      </Svg>
    </View>
  );
}
