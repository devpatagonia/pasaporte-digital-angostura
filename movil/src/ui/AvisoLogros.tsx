import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { Hexagono } from './Hexagono';
import { Texto } from './Texto';

/** Lo obtenido con una acción: `sello` true → «¡Sello obtenido!»; una línea por insignia nueva. */
export type AvisoLogrosDatos = { sello: boolean; insignias: string[] };

export type PropsAvisoLogros = {
  aviso: AvisoLogrosDatos;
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
export function AvisoLogros({ aviso, testID = 'aviso-logros' }: PropsAvisoLogros) {
  const lineas = [
    ...(aviso.sello ? [TEXTO_SELLO_OBTENIDO] : []),
    ...aviso.insignias.map(textoNuevaInsignia),
  ];
  const anuncio = lineas.join('. ');

  // iOS no tiene regiones vivas: se anuncia explícitamente.
  useEffect(() => {
    if (anuncio !== '') AccessibilityInfo.announceForAccessibility(anuncio);
  }, [anuncio]);

  if (lineas.length === 0) return null;
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={anuncio}
      style={estilos.aviso}
    >
      {aviso.sello ? (
        <View style={estilos.fila}>
          <MarcaLogro icono="checkmark" />
          <Texto variante="subtitulo" style={estilos.flexible}>
            {TEXTO_SELLO_OBTENIDO}
          </Texto>
        </View>
      ) : null}
      {aviso.insignias.map((nombre) => (
        <View key={nombre} style={estilos.fila}>
          <MarcaLogro icono="ribbon" />
          <Texto variante="subtitulo" style={estilos.flexible}>
            {textoNuevaInsignia(nombre)}
          </Texto>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: {
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.lg,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.acento,
    backgroundColor: colores.fondo,
  },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  flexible: { flex: 1 },
});
