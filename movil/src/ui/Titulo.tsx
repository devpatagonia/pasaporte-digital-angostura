import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { colores, tipografia } from '@/tema';

export type PropsTitulo = {
  children: ReactNode;
  centrado?: boolean;
  /** Oswald para títulos cortos y cifras (07_diseno_ui.md §3); sin esta prop, fuente del sistema. */
  display?: keyof typeof tipografia.display;
  style?: StyleProp<TextStyle>;
};

export function Titulo({ children, centrado = false, display, style }: PropsTitulo) {
  return (
    <Text
      accessibilityRole="header"
      style={[
        display ? tipografia.display[display] : tipografia.titulo,
        { color: colores.texto },
        centrado && { textAlign: 'center' },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
