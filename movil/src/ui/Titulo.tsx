import type { ReactNode } from 'react';
import { Text, useWindowDimensions, type StyleProp, type TextStyle } from 'react-native';
import { colores, escalaMaximaDisplay, holguraDisplay, tipografia } from '@/tema';

export type TamanoDisplay = keyof typeof tipografia.display;

export type PropsTitulo = {
  children: ReactNode;
  centrado?: boolean;
  /** Oswald para títulos cortos y cifras (07_diseno_ui.md §3); sin esta prop, fuente del sistema. */
  display?: TamanoDisplay;
  /**
   * Por defecto el título se anuncia como encabezado. Con `false` no lleva rol propio: para líneas de un
   * título compuesto cuyo contenedor ya es el encabezado (p. ej. Bienvenida).
   */
  encabezado?: boolean;
  /** Lectura para el lector de pantalla cuando el texto visible se lee mal (p. ej. «ESTACIÓN 03»). */
  accessibilityLabel?: string;
  style?: StyleProp<TextStyle>;
};

/**
 * Holgura vertical de un título Oswald: crece con la escala de texto del sistema igual que el
 * interlineado, para que tildes y descendentes no se recorten al 200 %.
 */
export function useHolguraDisplay(tamano: TamanoDisplay | undefined): TextStyle | null {
  const { fontScale } = useWindowDimensions();
  if (!tamano) return null;
  const holgura = Math.ceil(
    tipografia.display[tamano].fontSize *
      holguraDisplay *
      Math.min(fontScale || 1, escalaMaximaDisplay),
  );
  return { paddingTop: holgura, paddingBottom: holgura };
}

export function Titulo({
  children,
  centrado = false,
  display,
  encabezado = true,
  accessibilityLabel,
  style,
}: PropsTitulo) {
  const holgura = useHolguraDisplay(display);
  return (
    <Text
      accessibilityRole={encabezado ? 'header' : undefined}
      accessibilityLabel={accessibilityLabel}
      maxFontSizeMultiplier={display ? escalaMaximaDisplay : undefined}
      style={[
        display ? tipografia.display[display] : tipografia.titulo,
        holgura,
        { color: colores.texto },
        centrado && { textAlign: 'center' },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
