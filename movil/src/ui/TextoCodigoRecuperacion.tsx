import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, Text, View } from 'react-native';
import { colores, espaciado, grosorBorde, radio, tipografia } from '@/tema';
import { codigoDeletreado } from './textosAvatar';

export type PropsTextoCodigoRecuperacion = {
  /** Código canónico XXXX-XXXX-XXXX-XXXX. */
  codigo: string;
  testID?: string;
};

/**
 * Código de recuperación en letra grande monoespaciada, en una caja con borde. Se puede seleccionar
 * (mantener presionado → Copiar, del sistema). El lector lo deletrea por grupos («A B C D, E F G H…»).
 * Sin alto fijo: con letra grande los grupos bajan de línea en el guion.
 */
export function TextoCodigoRecuperacion({
  codigo,
  testID = 'codigo-recuperacion',
}: PropsTextoCodigoRecuperacion) {
  const traducir = useTraduccion();
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={traducir(`Código de recuperación: ${codigoDeletreado(codigo)}`)}
      style={estilos.caja}
    >
      <Text selectable style={estilos.codigo}>
        {codigo}
      </Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: {
    alignItems: 'center',
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.md,
    borderRadius: radio.md,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.primario,
    backgroundColor: colores.fondo,
  },
  codigo: { ...tipografia.codigo, color: colores.texto, textAlign: 'center' },
});
