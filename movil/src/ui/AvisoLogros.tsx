import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Polygon } from 'react-native-svg';
import {
  colores,
  duracion,
  escalaBrillo,
  espaciado,
  grosorBorde,
  hexagono,
  proporcionHexagono,
  radio,
  tactilMinimo,
  tamanoIcono,
} from '@/tema';
import { Confeti, puntosHexagono } from './Confeti';
import { Hexagono } from './Hexagono';
import { vibrar } from './hapticos';
import { Texto } from './Texto';
import { useEstampado } from './useEstampado';
import { useReducirMovimiento } from './useReducirMovimiento';

/** Lo obtenido con una acción: `sello` true → «¡Sello obtenido!»; una línea por insignia nueva. */
export type AvisoLogrosDatos = { sello: boolean; insignias: string[] };

export type PropsAvisoLogros = {
  aviso: AvisoLogrosDatos;
  /** Si se pasa, muestra un botón ✕ «Cerrar aviso» que lo descarta. */
  onCerrar?: () => void;
  /**
   * Con true celebra al montarse (Fase 4b, M3): vibra (`sello`; `insignia` tras `duracion.celebracion`),
   * el hexágono del sello se «estampa» y el de cada insignia brilla con confeti. Quien lo usa lo pasa una
   * sola vez por logro (al reabrir una hoja no se repite). Sin él, el aviso es estático como antes.
   */
  celebrar?: boolean;
  /** «Reducir movimiento» ya consultado por la pantalla; si se omite, lo consulta el aviso. */
  reducirMovimiento?: boolean | null;
  testID?: string;
};

export const TEXTO_SELLO_OBTENIDO = '¡Sello obtenido!';

/** «Nueva insignia: Explorador». */
export function textoNuevaInsignia(nombre: string): string {
  return `Nueva insignia: ${nombre}`;
}

/** Hexágono naranja con ícono oscuro (texto e íconos oscuros sobre naranja, nunca blancos). */
function MarcaLogro({ icono }: { icono: keyof typeof Ionicons.glyphMap }) {
  return (
    <Hexagono tamano="pequeno" relleno="acento">
      <Ionicons name={icono} size={tamanoIcono.normal} color={colores.texto} accessible={false} />
    </Hexagono>
  );
}

/** Marca del sello que se «estampa» (escala, giro leve y rebote) si `estampar`. */
function MarcaSello({ estampar, testID }: { estampar: boolean; testID: string }) {
  const estampado = useEstampado(estampar);
  return (
    <Animated.View testID={testID} style={estampado}>
      <MarcaLogro icono="checkmark" />
    </Animated.View>
  );
}

/**
 * Marca de una insignia nueva; si `brillar`, un halo amarillo (decorativo) se expande y se apaga detrás
 * del hexágono y sale una ráfaga de confeti, tras `retraso`. Todo con el driver nativo y una sola vez.
 */
function MarcaInsignia({
  brillar,
  retraso,
  testID,
}: {
  brillar: boolean;
  retraso: number;
  testID: string;
}) {
  const [halo] = useState(() => new Animated.Value(0));
  // El halo se desmonta al apagarse: no queda nada decorativo encima de la marca.
  const [apagado, setApagado] = useState(false);
  useEffect(() => {
    if (!brillar) return undefined;
    halo.setValue(0);
    const animacion = Animated.sequence([
      Animated.delay(retraso),
      Animated.timing(halo, {
        toValue: 1,
        duration: duracion.celebracion,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    animacion.start(({ finished }) => {
      if (finished) setApagado(true);
    });
    return () => {
      animacion.stop();
      halo.setValue(0);
    };
    // Una vez por montaje.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brillar]);
  return (
    <View testID={testID}>
      {brillar && !apagado ? (
        <Animated.View
          testID={`${testID}-brillo`}
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: halo.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.7, 0] }),
              transform: [
                { scale: halo.interpolate({ inputRange: [0, 1], outputRange: [1, escalaBrillo] }) },
              ],
            },
          ]}
        >
          <Svg width={hexagono.pequeno} height={hexagono.pequeno * proporcionHexagono}>
            <Polygon points={puntosHexagono(hexagono.pequeno)} fill={colores.amarillo} />
          </Svg>
        </Animated.View>
      ) : null}
      <MarcaLogro icono="ribbon" />
      <Confeti testID={`${testID}-confeti`} activo={brillar} retraso={retraso} />
    </View>
  );
}

/**
 * Aviso de logros (sello nuevo, insignias nuevas): una línea con ícono + texto por logro, rol alert y
 * región viva; en iOS se anuncia explícitamente. Sin logros no muestra nada. Lo usan Estación y Desafío.
 */
export function AvisoLogros({
  aviso,
  onCerrar,
  celebrar = false,
  reducirMovimiento,
  testID = 'aviso-logros',
}: PropsAvisoLogros) {
  const traducir = useTraduccion();
  const reducirPropio = useReducirMovimiento();
  const reducir = reducirMovimiento !== undefined ? reducirMovimiento : reducirPropio;
  // Movimiento solo si se sabe que el visitante no pidió reducirlo (null = aún no se sabe = no animar).
  const animar = celebrar && reducir === false;
  const conInsignias = aviso.insignias.length > 0;

  // Vibración al montarse: no es movimiento, así que vale también con «reducir movimiento». La de la
  // insignia espera `duracion.celebracion`, como su brillo: así no se mezcla con la del sello (Estación) ni
  // con la de la respuesta (Desafío).
  useEffect(() => {
    if (!celebrar) return undefined;
    if (aviso.sello) vibrar('sello');
    if (!conInsignias) return undefined;
    const espera = setTimeout(() => vibrar('insignia'), duracion.celebracion);
    return () => clearTimeout(espera);
    // Una vez por montaje: el aviso de un logro no cambia mientras está a la vista.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lineas = [
    ...(aviso.sello ? [TEXTO_SELLO_OBTENIDO] : []),
    ...aviso.insignias.map(textoNuevaInsignia),
  ];
  const anuncio = lineas.join('. ');

  // Android lo lee por la región viva; iOS no la tiene, así que solo ahí se anuncia explícitamente (si no,
  // TalkBack lo leería dos veces).
  useEffect(() => {
    if (anuncio !== '' && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(traducir(anuncio));
    }
  }, [traducir, anuncio]);

  if (lineas.length === 0) return null;
  return (
    <View style={estilos.aviso}>
      <View
        testID={testID}
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={traducir(anuncio)}
        style={estilos.lineas}
      >
        {aviso.sello ? (
          <View style={estilos.fila}>
            <MarcaSello estampar={animar} testID={`${testID}-sello`} />
            <Texto variante="subtitulo" style={estilos.flexible}>
              {TEXTO_SELLO_OBTENIDO}
            </Texto>
          </View>
        ) : null}
        {aviso.insignias.map((nombre, i) => (
          <View key={`${i}-${nombre}`} style={estilos.fila}>
            <MarcaInsignia
              brillar={animar}
              // Después del estampado del sello (Estación) o de la vibración de la respuesta (Desafío),
              // junto con la vibración de la insignia.
              retraso={duracion.celebracion}
              testID={`${testID}-insignia-${i}`}
            />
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
          accessibilityLabel={traducir('Cerrar aviso')}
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
