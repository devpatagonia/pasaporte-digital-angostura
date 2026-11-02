import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { colores, tipografia } from '@/tema';

export type PropsTitulo = {
  children: ReactNode;
  centrado?: boolean;
  style?: StyleProp<TextStyle>;
};

export function Titulo({ children, centrado = false, style }: PropsTitulo) {
  return (
    <Text
      accessibilityRole="header"
      style={[
        tipografia.titulo,
        { color: colores.texto },
        centrado && { textAlign: 'center' },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
