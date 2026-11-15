import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, tamanoIcono } from '@/tema';
import { ChipEstado } from './ChipEstado';
import { SelloMapa } from './SelloMapa';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { CHIP_ESTADO_MAPA, etiquetaEstacion, pistaEstacion, type EstadoMapa } from './estadoMapa';

export type PropsFilaEstacion = {
  numero: number;
  nombre: string;
  estado: EstadoMapa;
  /** Estación con sello y desafío respondido (o sin desafío): agrega «★ Completada» junto al sello. */
  completada?: boolean;
  onPress: () => void;
  testID?: string;
};

/**
 * Fila de la lista accesible del mapa: número, nombre y estado en texto. Toda la fila es un botón con la
 * misma acción que el sello del plano. Crece en alto con el texto al 200 % (sin alturas fijas). Una
 * estación completada dice «Sello obtenido · Completada» (dos chips con ícono + texto).
 */
export function FilaEstacion({
  numero,
  nombre,
  estado,
  completada = false,
  onPress,
  testID,
}: PropsFilaEstacion) {
  const mostrarCompletada = completada && estado === 'sellada';
  return (
    <Tarjeta
      testID={testID}
      onPress={onPress}
      accessibilityLabel={etiquetaEstacion(numero, nombre, estado, mostrarCompletada)}
      accessibilityHint={pistaEstacion(estado)}
      style={estilos.tarjeta}
    >
      <View style={estilos.fila}>
        <SelloMapa estado={estado} numero={numero} tamano="pequeno" />
        <View style={estilos.textos}>
          <Texto variante="pequeno" tono="suave">
            {`Estación ${numero}`}
          </Texto>
          <Texto>{nombre}</Texto>
          <View style={estilos.chips}>
            <ChipEstado estado={CHIP_ESTADO_MAPA[estado]} />
            {mostrarCompletada ? <ChipEstado estado="completada" /> : null}
          </View>
        </View>
        <Ionicons
          name="chevron-forward"
          size={tamanoIcono.normal}
          color={colores.textoSuave}
          accessible={false}
        />
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { paddingVertical: espaciado.sm },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.md,
  },
  textos: { flex: 1, gap: espaciado.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.xs },
});
