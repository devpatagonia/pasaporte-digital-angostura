import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { altoBoton, colores, espaciado, opacidad, radio, tamanoIcono } from '@/tema';
import { BotonHex } from './BotonHex';
import { Texto } from './Texto';

export const TITULO_AVISO_PENDIENTE = 'Escanea el código de esta estación';

export type PropsAvisoEstacionPendiente = {
  numero: number;
  nombre: string;
  onEscanear: () => void;
  onCerrar: () => void;
  testID?: string;
};

/**
 * Mensaje en pantalla (no un Alert) al tocar una estación sin sello: no se abre; se explica que hay que
 * escanear su código y se ofrece ir a Escanear o cerrar. Se anuncia al lector de pantalla (región viva en
 * Android y anuncio explícito en iOS, que no tiene regiones vivas).
 */
export function AvisoEstacionPendiente({
  numero,
  nombre,
  onEscanear,
  onCerrar,
  testID,
}: PropsAvisoEstacionPendiente) {
  const traducir = useTraduccion();
  const detalle = `Estación ${numero} · ${nombre}. Al escanear su código obtienes el sello y se abre.`;

  // Solo en iOS: en Android ya lo lee la región viva y TalkBack lo diría dos veces.
  useEffect(() => {
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(traducir(`${TITULO_AVISO_PENDIENTE}. ${detalle}`));
    }
  }, [traducir, detalle]);

  return (
    <View testID={testID} accessibilityLiveRegion="polite" style={estilos.aviso}>
      <View style={estilos.fila}>
        <Ionicons
          name="qr-code-outline"
          size={tamanoIcono.normal}
          color={colores.primario}
          accessible={false}
        />
        <View accessible style={estilos.textos}>
          <Texto variante="subtitulo">{TITULO_AVISO_PENDIENTE}</Texto>
          <Texto>{detalle}</Texto>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={traducir('Cerrar mensaje')}
          onPress={onCerrar}
          style={({ pressed }) => [estilos.cerrar, pressed && { opacity: opacidad.presionado }]}
        >
          <Ionicons
            name="close"
            size={tamanoIcono.normal}
            color={colores.texto}
            accessible={false}
          />
        </Pressable>
      </View>
      <BotonHex titulo="Ir a Escanear" icono="qr-code-outline" onPress={onEscanear} />
    </View>
  );
}

const estilos = StyleSheet.create({
  aviso: { gap: espaciado.sm },
  fila: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.sm },
  textos: { flex: 1, gap: espaciado.xs },
  cerrar: {
    width: altoBoton,
    height: altoBoton,
    borderRadius: radio.completo,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
