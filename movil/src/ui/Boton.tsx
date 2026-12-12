import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  altoBoton,
  colores,
  escalaPresionado,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tamanoIcono,
} from '@/tema';
import { Texto } from './Texto';

/** `acento`: naranja con texto oscuro (nunca blanco sobre naranja); para la acción de un formulario. */
export type VarianteBoton = 'primario' | 'secundario' | 'texto' | 'acento';

export type PropsBoton = {
  titulo: string;
  onPress: () => void;
  variante?: VarianteBoton;
  deshabilitado?: boolean;
  cargando?: boolean;
  icono?: keyof typeof Ionicons.glyphMap;
  /** Si se omite, se usa el título. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

export function Boton({
  titulo,
  onPress,
  variante = 'primario',
  deshabilitado = false,
  cargando = false,
  icono,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: PropsBoton) {
  const inactivo = deshabilitado || cargando;
  const sobrePrimario = variante === 'primario';
  const sobreAcento = variante === 'acento';
  const colorTexto = sobrePrimario
    ? colores.primarioTexto
    : sobreAcento
      ? colores.texto
      : colores.primario;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? titulo}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactivo, busy: cargando }}
      disabled={inactivo}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.base,
        variante === 'primario' && estilos.primario,
        variante === 'secundario' && estilos.secundario,
        sobreAcento && estilos.acento,
        deshabilitado && { opacity: opacidad.deshabilitado },
        // Al presionar: un poco más tenue y más chico (cambio instantáneo, sin animación).
        pressed && !inactivo && estilos.presionado,
      ]}
    >
      <View style={estilos.contenido}>
        {cargando ? (
          <ActivityIndicator color={colorTexto} />
        ) : icono ? (
          <Ionicons name={icono} size={tamanoIcono.normal} color={colorTexto} accessible={false} />
        ) : null}
        <Texto
          variante="boton"
          tono={sobrePrimario ? 'sobrePrimario' : sobreAcento ? 'normal' : 'primario'}
          centrado
          style={estilos.texto}
        >
          {cargando ? `${titulo}…` : titulo}
        </Texto>
      </View>
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  base: {
    minHeight: altoBoton,
    borderRadius: radio.md,
    paddingHorizontal: espaciado.lg,
    paddingVertical: espaciado.sm,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: grosorBorde.grueso,
    borderColor: colores.transparente,
  },
  primario: { backgroundColor: colores.primario },
  secundario: { backgroundColor: colores.fondo, borderColor: colores.primario },
  acento: { backgroundColor: colores.acento },
  presionado: { opacity: opacidad.presionado, transform: [{ scale: escalaPresionado }] },
  texto: { flexShrink: 1 },
  contenido: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaciado.sm,
  },
});
