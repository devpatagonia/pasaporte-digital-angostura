import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, tamanoIcono } from '@/tema';
import { Boton } from './Boton';
import { Hexagono } from './Hexagono';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { TEXTO_VER_DIPLOMA } from './VistaDiploma';

export const TITULO_TARJETA_DIPLOMA = '¡Completaste el recorrido!';
export const TEXTO_TARJETA_DIPLOMA = 'Tu diploma está listo para ver y compartir.';

export type PropsTarjetaVerDiploma = {
  onVerDiploma: () => void;
  testID?: string;
};

/**
 * Tarjeta del Pasaporte con el recorrido completo (Fase 4b, M2): trofeo en hexágono naranja con ícono
 * oscuro, título, una línea y `Boton` primario «Ver mi diploma» (texto blanco sobre azul). Borde naranja
 * grueso para destacarla (gráfico; el texto va sobre blanco). Solo el botón es tocable.
 */
export function TarjetaVerDiploma({ onVerDiploma, testID }: PropsTarjetaVerDiploma) {
  return (
    <Tarjeta testID={testID} style={estilos.tarjeta}>
      <View style={estilos.fila}>
        <Hexagono tamano="pequeno" relleno="acento">
          <Ionicons
            name="trophy"
            size={tamanoIcono.normal}
            color={colores.texto}
            accessible={false}
          />
        </Hexagono>
        <View style={estilos.textos}>
          <Titulo>{TITULO_TARJETA_DIPLOMA}</Titulo>
          <Texto>{TEXTO_TARJETA_DIPLOMA}</Texto>
        </View>
      </View>
      <Boton
        testID={testID ? `${testID}-boton` : undefined}
        titulo={TEXTO_VER_DIPLOMA}
        icono="ribbon"
        accessibilityHint="Abre tu diploma del recorrido"
        onPress={onVerDiploma}
      />
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: espaciado.md, borderWidth: grosorBorde.grueso, borderColor: colores.acento },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  textos: { flex: 1, gap: espaciado.xs },
});
