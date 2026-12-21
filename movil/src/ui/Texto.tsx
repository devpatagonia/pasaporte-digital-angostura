import type { ReactNode } from 'react';
import { useTextoTraducido, useTraduccion } from '@/idiomas/Idioma';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { colores, tipografia } from '@/tema';
import { useEscalaTextoImagen } from './textoImagen';

const ESCALA_MINIMA_AJUSTE = 0.8;

export type VarianteTexto =
  'cuerpo' | 'pequeno' | 'etiqueta' | 'cifra' | 'subtitulo' | 'boton' | 'chip' | 'chipSeleccionado';
export type TonoTexto = 'normal' | 'suave' | 'error' | 'primario' | 'sobrePrimario' | 'sobreOscuro';

const colorPorTono = {
  normal: colores.texto,
  suave: colores.textoSuave,
  error: colores.error,
  primario: colores.primario,
  sobrePrimario: colores.primarioTexto,
  // Blanco sobre `oscuroEscaner` (17:1) en el escáner, o sobre el velo oscuro de la portada con foto de Estación.
  sobreOscuro: colores.primarioTexto,
} as const;

export type PropsTexto = {
  children: ReactNode;
  literal?: boolean;
  variante?: VarianteTexto;
  tono?: TonoTexto;
  centrado?: boolean;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  /** Encoge el texto (hasta 80 %) para que quepa en una línea; para etiquetas de barras. */
  ajustarAlAncho?: boolean;
  /** Tope de ampliación del texto del sistema; solo para barras con poco espacio. */
  escalaMaxima?: number;
  accessibilityLabel?: string;
};

export function Texto({
  children,
  literal,
  variante = 'cuerpo',
  tono = 'normal',
  centrado = false,
  style,
  numberOfLines,
  ajustarAlAncho = false,
  escalaMaxima,
  accessibilityLabel,
}: PropsTexto) {
  const traducir = useTraduccion();
  // Solo en una copia para imagen (ContextoTextoImagen); en pantalla, undefined.
  const escalaImagen = useEscalaTextoImagen();
  const contenido = useTextoTraducido(children, literal);
  return (
    <Text
      accessibilityLabel={traducir(accessibilityLabel)}
      numberOfLines={numberOfLines}
      adjustsFontSizeToFit={ajustarAlAncho || undefined}
      minimumFontScale={ajustarAlAncho ? ESCALA_MINIMA_AJUSTE : undefined}
      maxFontSizeMultiplier={escalaImagen ?? escalaMaxima}
      style={[
        tipografia[variante],
        { color: colorPorTono[tono] },
        centrado && { textAlign: 'center' },
        style,
      ]}
    >
      {contenido}
    </Text>
  );
}
