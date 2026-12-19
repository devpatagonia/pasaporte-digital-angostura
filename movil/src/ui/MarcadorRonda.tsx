import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { etiquetaGotas, RACHA_CORRIENTE } from '@/dominio/ronda';
import { colores, espaciado, opacidad, tamanoIcono } from '@/tema';
import { Texto } from './Texto';

export type PropsMarcadorRonda = {
  /** Gotas en medias (2 = una gota). */
  medias: number;
  mediasMaximas: number;
  /** Aciertos seguidos. */
  racha: number;
  /** Tras quedarse sin gotas: se juega como práctica, sin gotas. */
  practica: boolean;
  testID?: string;
};

/** «Corriente: 2 de 3» hacia la próxima gota. */
export function textoCorriente(racha: number): string {
  return `Corriente: ${racha % RACHA_CORRIENTE} de ${RACHA_CORRIENTE}`;
}

/**
 * Marcador de la ronda sobre la banda celeste: gotas (llenas, media o vacías) con su texto, y la corriente
 * hacia la próxima gota. Todo en texto oscuro (nunca blanco sobre celeste) y nunca solo con íconos (RNF06).
 */
export function MarcadorRonda({
  medias,
  mediasMaximas,
  racha,
  practica,
  testID = 'ronda-marcador',
}: PropsMarcadorRonda) {
  if (practica) {
    return (
      <View testID={testID} accessible style={estilos.fila}>
        <Ionicons
          name="school-outline"
          size={tamanoIcono.normal}
          color={colores.texto}
          accessible={false}
        />
        <Texto variante="etiqueta">Práctica: sin gotas ni plumas</Texto>
      </View>
    );
  }
  const total = mediasMaximas / 2;
  const etiqueta = etiquetaGotas(medias, mediasMaximas);
  return (
    <View testID={testID} style={estilos.fila}>
      <View
        testID="ronda-gotas"
        accessible
        accessibilityLabel={etiqueta}
        accessibilityLiveRegion="polite"
        style={estilos.gotas}
      >
        {Array.from({ length: total }, (_, i) => {
          const llena = medias >= (i + 1) * 2;
          const media = !llena && medias === i * 2 + 1;
          return (
            <Ionicons
              key={i}
              name={llena || media ? 'water' : 'water-outline'}
              size={tamanoIcono.normal}
              color={colores.texto}
              style={media ? { opacity: opacidad.deshabilitado } : undefined}
              accessible={false}
            />
          );
        })}
        <Texto variante="etiqueta">{etiqueta.replace('Gotas: ', '')}</Texto>
      </View>
      <View testID="ronda-corriente" accessible style={estilos.corriente}>
        <Ionicons name="pulse" size={tamanoIcono.normal} color={colores.texto} accessible={false} />
        <Texto variante="etiqueta">{textoCorriente(racha)}</Texto>
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  fila: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaciado.sm,
  },
  gotas: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
  corriente: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
});
