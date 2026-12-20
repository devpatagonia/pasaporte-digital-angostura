import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { textoComodines } from '@/dominio/ronda';
import { colores, espaciado, radio, tamanoIcono } from '@/tema';
import { Boton } from './Boton';
import { Texto } from './Texto';

export const TEXTO_BINOCULARES = 'Binoculares';
export const TEXTO_PISTA_GUIA = 'Pista del guía';
export const TEXTO_PISTA_CORTO = 'Pista';

/**
 * «Comodines: 2» con ícono, junto a «Pregunta N de M» en la banda (no ocupa una línea propia). El lector
 * anuncia «Comodines: 2 comodines».
 */
export function ContadorComodines({ comodines }: { comodines: number }) {
  const traducir = useTraduccion();
  return (
    <View
      testID="ronda-comodines-quedan"
      accessible
      accessibilityLabel={traducir(`Comodines: ${textoComodines(comodines)}`)}
      style={estilos.contador}
    >
      <Ionicons
        name="gift-outline"
        size={tamanoIcono.normal}
        color={colores.texto}
        accessible={false}
      />
      <Texto variante="etiqueta">{`Comodines: ${comodines}`}</Texto>
    </View>
  );
}

export type PropsBarraComodines = {
  /** Comodines que quedan en la ronda (el contador va en el marcador de la banda). */
  comodines: number;
  /** El modo trae comodines (Experto no) y no es práctica. */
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
 * pista de la pregunta. Los dos botones van en una fila y desaparecen al acabarse los comodines o al
 * responder, para que la pregunta quepa en la pantalla; cuántos quedan lo dice el marcador con texto.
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
  const conBotones = conComodines && !respondida && comodines > 0;
  if (!conBotones && pista === null) return null;
  return (
    <View testID={testID} style={estilos.raiz}>
      {conBotones ? (
        <View style={estilos.botones}>
          <View style={estilos.boton}>
            <Boton
              testID="ronda-binoculares"
              titulo={TEXTO_BINOCULARES}
              icono="eye-outline"
              variante="secundario"
              compacto
              deshabilitado={!puedeBinoculares}
              accessibilityHint="Descarta una opción incorrecta; gasta un comodín"
              onPress={onBinoculares}
            />
          </View>
          <View style={estilos.boton}>
            <Boton
              testID="ronda-pista"
              titulo={TEXTO_PISTA_CORTO}
              icono="compass-outline"
              variante="secundario"
              compacto
              deshabilitado={!puedePista}
              accessibilityLabel={TEXTO_PISTA_GUIA}
              accessibilityHint="Muestra una pista de la pregunta; gasta un comodín"
              onPress={onPista}
            />
          </View>
        </View>
      ) : null}
      {pista !== null ? (
        <View testID="ronda-pista-texto" accessible style={estilos.pista}>
          <Ionicons
            name="compass"
            size={tamanoIcono.pequeno}
            color={colores.texto}
            accessible={false}
          />
          <Texto variante="pequeno" style={estilos.flexible}>
            {`${TEXTO_PISTA_GUIA}: ${pista}`}
          </Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaciado.sm },
  contador: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
  // Cada botón mide lo que su texto (nunca parte una palabra) y reparte el espacio que sobra; si con letra
  // ampliada no caben los dos, la fila pasa a dos líneas.
  botones: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.sm },
  boton: { flexGrow: 1, flexShrink: 0 },
  pista: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: espaciado.sm,
    paddingVertical: espaciado.xs,
    paddingHorizontal: espaciado.md,
    borderRadius: radio.md,
    backgroundColor: colores.cieloClaro,
    borderWidth: 1,
    borderColor: colores.borde,
  },
  flexible: { flex: 1 },
});
