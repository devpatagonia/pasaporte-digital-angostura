import { useEffect } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, radio, tactilMinimo, tamanoIcono } from '@/tema';
import { Hexagono } from './Hexagono';
import { Texto } from './Texto';

/** Lo obtenido con una acción: `sello` true → «¡Sello obtenido!»; una línea por insignia nueva. */
export type AvisoLogrosDatos = { sello: boolean; insignias: string[] };

export type PropsAvisoLogros = {
  aviso: AvisoLogrosDatos;
  /** Si se pasa, muestra un botón ✕ «Cerrar aviso» que lo descarta. */
  onCerrar?: () => void;
  testID?: string;
};

export const TEXTO_SELLO_OBTENIDO = '¡Sello obtenido!';

/** «Nueva insignia: Explorador». */
export function textoNuevaInsignia(nombre: string): string {
  return `Nueva insignia: ${nombre}`;
}

/**
 * Hexágono naranja con ícono oscuro. La celebración animada (§6) queda para el `Sello` del pasaporte:
 * Reanimated aún no tiene configuración en Jest y cualquier import suyo en `src/ui` rompe las pruebas.
 */
function MarcaLogro({ icono }: { icono: keyof typeof Ionicons.glyphMap }) {
  return (
    <Hexagono tamano="pequeno" relleno="acento">
      <Ionicons name={icono} size={tamanoIcono.normal} color={colores.texto} accessible={false} />
    </Hexagono>
  );
}

/**
 * Aviso de logros (sello nuevo, insignias nuevas): una línea con ícono + texto por logro, rol alert y
 * región viva; en iOS se anuncia explícitamente. Sin logros no muestra nada. Lo usan Estación y Desafío.
 */
export function AvisoLogros({ aviso, onCerrar, testID = 'aviso-logros' }: PropsAvisoLogros) {
  const lineas = [
    ...(aviso.sello ? [TEXTO_SELLO_OBTENIDO] : []),
    ...aviso.insignias.map(textoNuevaInsignia),
  ];
  const anuncio = lineas.join('. ');

  // Android lo lee por la región viva; iOS no la tiene, así que solo ahí se anuncia explícitamente (si no,
  // TalkBack lo leería dos veces).
  useEffect(() => {
    if (anuncio !== '' && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(anuncio);
    }
  }, [anuncio]);

  if (lineas.length === 0) return null;
  return (
    <View style={estilos.aviso}>
      <View
        testID={testID}
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={anuncio}
        style={estilos.lineas}
      >
        {aviso.sello ? (
          <View style={estilos.fila}>
            <MarcaLogro icono="checkmark" />
            <Texto variante="subtitulo" style={estilos.flexible}>
              {TEXTO_SELLO_OBTENIDO}
            </Texto>
          </View>
        ) : null}
        {aviso.insignias.map((nombre, i) => (
          <View key={`${i}-${nombre}`} style={estilos.fila}>
            <MarcaLogro icono="ribbon" />
            <Texto variante="subtitulo" style={estilos.flexible}>
              {textoNuevaInsignia(nombre)}
            </Texto>
          </View>
        ))}
      </View>
      {onCerrar ? (
        <Pressable
          testID={`${testID}-cerrar`}
          accessibilityRole="button"
          accessibilityLabel="Cerrar aviso"
          onPress={onCerrar}
          hitSlop={espaciado.xs}
          style={estilos.cerrar}
        >
          <Ionicons
            name="close"
            size={tamanoIcono.normal}
            color={colores.texto}
            accessible={false}
          />
        </Pressable>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.lg,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.acento,
    backgroundColor: colores.fondo,
  },
  lineas: { flex: 1, gap: espaciado.sm },
  cerrar: {
    width: tactilMinimo,
    height: tactilMinimo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  flexible: { flex: 1 },
});
