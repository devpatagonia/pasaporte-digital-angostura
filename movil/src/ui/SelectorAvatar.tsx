import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fotoAvatar } from '@/avatar/fotosAvatar';
import { ICONOS_AVATAR, NOMBRES_ICONO_AVATAR, type IconoAvatar } from '@/dominio/avatar';
import {
  anchoMaximoContenido,
  colores,
  escalaTextoUnaColumna,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tamanoFotoAvatar,
  tamanoIcono,
} from '@/tema';
import { FotoAvatar } from './FotoAvatar';
import { Texto } from './Texto';

export const TEXTO_ELEGIDA = 'Elegida';

export type PropsSelectorAvatar = {
  elegido: IconoAvatar | null;
  onElegir: (icono: IconoAvatar) => void;
  testID?: string;
};

/**
 * Grilla para elegir el ave del avatar (grupo de radio): foto, nombre visible y, en la elegida, borde azul
 * grueso, fondo suave y «✓ Elegida» (estado con ícono y texto, no solo color). 3 columnas; 2 con letra
 * grande. Cada opción mide más de 44 × 44 pt y crece con el texto.
 */
export function SelectorAvatar({
  elegido,
  onElegir,
  testID = 'selector-avatar',
}: PropsSelectorAvatar) {
  const traducir = useTraduccion();
  const { width, fontScale } = useWindowDimensions();
  const columnas = (fontScale || 1) >= escalaTextoUnaColumna ? 2 : 3;
  // Ancho útil de la columna de contenido (Pantalla deja espaciado.md a cada lado).
  const ancho = Math.min(width, anchoMaximoContenido) - 2 * espaciado.md;
  const anchoCelda = Math.floor((ancho - (columnas - 1) * espaciado.sm) / columnas);

  return (
    <View
      testID={testID}
      accessibilityRole="radiogroup"
      accessibilityLabel={traducir('Elige tu ave')}
      style={estilos.grilla}
    >
      {ICONOS_AVATAR.map((icono) => {
        const elegida = icono === elegido;
        const nombre = NOMBRES_ICONO_AVATAR[icono];
        return (
          <Pressable
            key={icono}
            testID={`${testID}-${icono}`}
            accessibilityRole="radio"
            accessibilityLabel={traducir(nombre)}
            accessibilityState={{ checked: elegida, selected: elegida }}
            onPress={() => onElegir(icono)}
            style={({ pressed }) => [
              estilos.celda,
              { width: anchoCelda },
              elegida && estilos.celdaElegida,
              pressed && { opacity: opacidad.presionado },
            ]}
          >
            <FotoAvatar
              fuente={fotoAvatar(icono)}
              tamano={tamanoFotoAvatar.mediano}
              elegida={elegida}
              testID={`${testID}-${icono}-foto`}
            />
            <Texto variante="subtitulo" centrado>
              {nombre}
            </Texto>
            {elegida ? (
              <View style={estilos.marca}>
                <Ionicons
                  name="checkmark-circle"
                  size={tamanoIcono.pequeno}
                  color={colores.primario}
                  accessible={false}
                />
                <Texto variante="etiqueta" tono="primario">
                  {TEXTO_ELEGIDA}
                </Texto>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  grilla: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.sm },
  celda: {
    alignItems: 'center',
    gap: espaciado.xs,
    padding: espaciado.sm,
    borderRadius: radio.md,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.borde,
    backgroundColor: colores.fondo,
  },
  celdaElegida: { borderColor: colores.primario, backgroundColor: colores.superficie },
  marca: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
});
