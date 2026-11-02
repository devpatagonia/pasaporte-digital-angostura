import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { colores, tipografia } from '@/tema';

export type VarianteTexto = 'cuerpo' | 'pequeno' | 'etiqueta' | 'cifra' | 'subtitulo' | 'boton';
export type TonoTexto = 'normal' | 'suave' | 'error' | 'primario' | 'sobrePrimario';

const colorPorTono = {
  normal: colores.texto,
  suave: colores.textoSuave,
  error: colores.error,
  primario: colores.primario,
  sobrePrimario: colores.primarioTexto,
} as const;

export type PropsTexto = {
  children: ReactNode;
  variante?: VarianteTexto;
  tono?: TonoTexto;
  centrado?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  accessibilityLabel?: string;
};

export function Texto({
  children,
  variante = 'cuerpo',
  tono = 'normal',
  centrado = false,
  style,
  numberOfLines,
  accessibilityLabel,
}: PropsTexto) {
  return (
    <Text
      accessibilityLabel={accessibilityLabel}
      numberOfLines={numberOfLines}
      style={[
        tipografia[variante],
        { color: colorPorTono[tono] },
        centrado && { textAlign: 'center' },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
