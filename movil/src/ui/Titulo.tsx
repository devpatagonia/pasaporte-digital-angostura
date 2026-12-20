import type { ReactNode, Ref } from 'react';
import { useTextoTraducido, useTraduccion } from '@/idiomas/Idioma';
import {
  Text,
  useWindowDimensions,
  type HostInstance,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { colores, escalaMaximaDisplay, holguraDisplay, tipografia } from '@/tema';
import { useEscalaTextoImagen } from './textoImagen';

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
  /** Para mover el foco del lector al título (p. ej. al abrir un modal). */
  ref?: Ref<HostInstance>;
};

/**
 * Holgura vertical de un título Oswald: crece con la escala de texto del sistema igual que el
 * interlineado, para que tildes y descendentes no se recorten al 200 %.
 */
export function useHolguraDisplay(tamano: TamanoDisplay | undefined): TextStyle | null {
  const { fontScale } = useWindowDimensions();
  // En una copia para imagen el título no pasa de `escalaTextoImagen`; la holgura lo sigue.
  const escalaImagen = useEscalaTextoImagen();
  if (!tamano) return null;
  const holgura = Math.ceil(
    tipografia.display[tamano].fontSize *
      holguraDisplay *
      Math.min(fontScale || 1, escalaImagen ?? escalaMaximaDisplay),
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
  ref,
}: PropsTitulo) {
  const traducir = useTraduccion();
  const holgura = useHolguraDisplay(display);
  const contenido = useTextoTraducido(children);
  const escalaImagen = useEscalaTextoImagen();
  return (
    <Text
      ref={ref}
      accessibilityRole={encabezado ? 'header' : undefined}
      accessibilityLabel={traducir(accessibilityLabel)}
      maxFontSizeMultiplier={escalaImagen ?? (display ? escalaMaximaDisplay : undefined)}
      style={[
        display ? tipografia.display[display] : tipografia.titulo,
        holgura,
        { color: colores.texto },
        centrado && { textAlign: 'center' },
        style,
      ]}
    >
      {contenido}
    </Text>
  );
}
