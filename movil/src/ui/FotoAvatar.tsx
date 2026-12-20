import { View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { colores, grosorBorde } from '@/tema';

export type PropsFotoAvatar = {
  /** Foto empaquetada del ave del avatar; sin ella se muestra un ícono de respaldo. */
  fuente: number | undefined;
  /** Diámetro en puntos. */
  tamano: number;
  /** Nombre accesible (p. ej. el apodo); si se omite, es decorativa. */
  accessibilityLabel?: string;
  /** Marca de elegida (borde grueso azul). */
  elegida?: boolean;
  testID?: string;
};

/** Foto circular del ave del avatar, con borde; elegida = borde azul grueso (además del texto del control). */
export function FotoAvatar({
  fuente,
  tamano,
  accessibilityLabel,
  elegida = false,
  testID = 'foto-avatar',
}: PropsFotoAvatar) {
  return (
    <View
      testID={testID}
      accessible={accessibilityLabel !== undefined}
      accessibilityRole={accessibilityLabel !== undefined ? 'image' : undefined}
      accessibilityLabel={accessibilityLabel}
      importantForAccessibility={accessibilityLabel !== undefined ? 'yes' : 'no-hide-descendants'}
      style={{
        width: tamano,
        height: tamano,
        borderRadius: tamano / 2,
        overflow: 'hidden',
        borderWidth: elegida ? grosorBorde.grueso * 2 : grosorBorde.fino,
        borderColor: elegida ? colores.primario : colores.borde,
        backgroundColor: colores.superficie,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {fuente !== undefined ? (
        <Image source={fuente} style={{ width: '100%', height: '100%' }} contentFit="cover" />
      ) : (
        <Ionicons name="person-circle-outline" size={tamano * 0.6} color={colores.textoSuave} />
      )}
    </View>
  );
}
