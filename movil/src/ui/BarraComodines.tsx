import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { textoComodines } from '@/dominio/ronda';
import { colores, espaciado, radio, tamanoIcono } from '@/tema';
import { Boton } from './Boton';
import { Texto } from './Texto';

export const TEXTO_BINOCULARES = 'Binoculares';
export const TEXTO_PISTA_GUIA = 'Pista del guía';

export type PropsBarraComodines = {
  /** Comodines que quedan en la ronda. */
  comodines: number;
  /** El modo trae comodines (Experto no): si no, la barra no se muestra salvo que haya una pista a la vista. */
  conComodines: boolean;
  puedeBinoculares: boolean;
  puedePista: boolean;
  /** Pista a la vista (tras usar el comodín); null si no. */
  pista: string | null;
  /** Ya se respondió: no se ofrecen comodines, pero la pista usada sigue a la vista. */
  respondida: boolean;
  onBinoculares: () => void;
  onPista: () => void;
  testID?: string;
};

/**
 * Comodines del parque (Fase B): «Binoculares» descarta una opción incorrecta y «Pista del guía» muestra una
 * pista de la pregunta. Dice cuántos quedan con texto («Comodines: 1 comodín»), nunca solo con íconos.
 */
export function BarraComodines({
  comodines,
  conComodines,
  puedeBinoculares,
  puedePista,
  pista,
  respondida,
  onBinoculares,
  onPista,
  testID = 'ronda-comodines',
}: PropsBarraComodines) {
  if (!conComodines && pista === null) return null;
  return (
    <View testID={testID} style={estilos.raiz}>
      {conComodines && !respondida ? (
        <>
          <View testID={`${testID}-quedan`}>
            <Texto variante="etiqueta">{`Comodines: ${textoComodines(comodines)}`}</Texto>
          </View>
          <View style={estilos.botones}>
            <Boton
              testID="ronda-binoculares"
              titulo={TEXTO_BINOCULARES}
              icono="eye-outline"
              variante="secundario"
              deshabilitado={!puedeBinoculares}
              accessibilityHint="Descarta una opción incorrecta; gasta un comodín"
              onPress={onBinoculares}
            />
            <Boton
              testID="ronda-pista"
              titulo={TEXTO_PISTA_GUIA}
              icono="compass-outline"
              variante="secundario"
              deshabilitado={!puedePista}
              accessibilityHint="Muestra una pista de la pregunta; gasta un comodín"
              onPress={onPista}
            />
          </View>
        </>
      ) : null}
      {pista !== null ? (
        <View testID="ronda-pista-texto" accessible style={estilos.pista}>
          <Ionicons
            name="compass"
            size={tamanoIcono.normal}
            color={colores.texto}
            accessible={false}
          />
          <Texto style={estilos.flexible}>{`${TEXTO_PISTA_GUIA}: ${pista}`}</Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaciado.sm },
  botones: { gap: espaciado.sm },
  pista: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.md,
    backgroundColor: colores.cieloClaro,
    borderWidth: 1,
    borderColor: colores.borde,
  },
  flexible: { flex: 1 },
});
