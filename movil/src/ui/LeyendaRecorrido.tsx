import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, View } from 'react-native';
import { espaciado } from '@/tema';
import { SelloMapa } from './SelloMapa';
import { Texto } from './Texto';
import { TEXTO_ESTADO_MAPA, type EstadoMapa } from './estadoMapa';

const ORDEN: readonly EstadoMapa[] = ['sellada', 'siguiente', 'pendiente'];

export type PropsLeyendaRecorrido = {
  testID?: string;
};

/**
 * Leyenda del mapa: cada estado con su forma (sello mini) y su texto, los mismos del plano y la lista.
 * Se envuelve en varias líneas si el texto crece.
 */
export function LeyendaRecorrido({ testID }: PropsLeyendaRecorrido) {
  const traducir = useTraduccion();
  const textos = ORDEN.map((estado) => TEXTO_ESTADO_MAPA[estado]);
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={traducir(`Leyenda: ${textos.join(', ')}`)}
      style={estilos.leyenda}
    >
      {ORDEN.map((estado) => (
        <View key={estado} style={estilos.item}>
          <SelloMapa estado={estado} tamano="mini" />
          <Texto variante="etiqueta" style={estilos.texto}>
            {TEXTO_ESTADO_MAPA[estado]}
          </Texto>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  leyenda: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: espaciado.md,
    rowGap: espaciado.sm,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.xs,
    flexShrink: 1,
  },
  texto: { flexShrink: 1 },
});
