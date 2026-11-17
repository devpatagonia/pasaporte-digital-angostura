import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, tamanoIcono } from '@/tema';
import { BotonHex } from './BotonHex';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

type Icono = keyof typeof Ionicons.glyphMap;

export type AccionEstadoVacio = {
  titulo: string;
  onPress: () => void;
  icono?: Icono;
  accessibilityHint?: string;
};

export type PropsEstadoVacio = {
  icono: Icono;
  titulo: string;
  /** Qué hacer para salir del estado vacío, en una o dos frases cortas. */
  mensaje: string;
  /** La acción principal (BotonHex). */
  accion?: AccionEstadoVacio;
  testID?: string;
};

/** Estado vacío: ícono grande, título, mensaje y una acción (colección vacía, pasaporte sin sellos…). */
export function EstadoVacio({ icono, titulo, mensaje, accion, testID }: PropsEstadoVacio) {
  return (
    <Tarjeta testID={testID} style={estilos.caja}>
      <Ionicons
        name={icono}
        size={tamanoIcono.grande}
        color={colores.primario}
        accessible={false}
      />
      <View style={estilos.textos}>
        <Titulo centrado>{titulo}</Titulo>
        <Texto centrado>{mensaje}</Texto>
      </View>
      {accion ? (
        <View style={estilos.accion}>
          <BotonHex
            titulo={accion.titulo}
            icono={accion.icono}
            accessibilityHint={accion.accessibilityHint}
            onPress={accion.onPress}
          />
        </View>
      ) : null}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  caja: { alignItems: 'center', gap: espaciado.md, padding: espaciado.lg },
  textos: { gap: espaciado.sm, alignSelf: 'stretch' },
  accion: { alignSelf: 'stretch' },
});
