import { useTraduccion } from '@/idiomas/Idioma';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  altoBoton,
  anchoMaximoContenido,
  colores,
  duracion,
  duracionMinimaNotificacion,
  elevacion,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tamanoIcono,
} from '@/tema';
import { Hexagono } from './Hexagono';
import { Texto } from './Texto';
import { useReducirMovimiento } from './useReducirMovimiento';

/** `exito`: algo terminó bien («Datos enviados»). `info`: un aviso neutro que no es error. */
export type TipoNotificacion = 'exito' | 'info';

export type DatosNotificacion = {
  texto: string;
  tipo?: TipoNotificacion;
  /** No se cierra sola: solo al tocarla. */
  persistente?: boolean;
};

export type PropsNotificacion = DatosNotificacion & {
  /** Se llama cuando terminó de cerrarse (al tocarla o al vencer su tiempo). */
  onCerrada: () => void;
  /**
   * «Reducir movimiento» ya consultado por quien la monta (el proveedor vive toda la sesión). Sin él se
   * consulta aquí, pero recién montada aún no se sabe (null) y entonces no se anima.
   */
  reducirMovimiento?: boolean | null;
  testID?: string;
};

export const PISTA_NOTIFICACION = 'Toca para cerrar la notificación';

// Distancia desde la que baja al aparecer (y a la que sube al irse), en pt.
const DESPLAZAMIENTO_ENTRADA = -espaciado.xl;

/**
 * Cuánto queda visible antes de cerrarse sola: `duracion.notificacion`, nunca menos de
 * `duracionMinimaNotificacion`, y en Android lo que pida el ajuste del sistema «Tiempo para actuar»
 * si es mayor. Con un lector de pantalla activo no se cierra sola (se lee a su ritmo); devuelve null.
 */
export async function tiempoVisibleNotificacion(): Promise<number | null> {
  const base = Math.max(duracion.notificacion, duracionMinimaNotificacion);
  const lector = await AccessibilityInfo.isScreenReaderEnabled().catch(() => false);
  if (lector === true) return null;
  if (Platform.OS !== 'android') return base;
  const recomendado = await AccessibilityInfo.getRecommendedTimeoutMillis(base).catch(() => base);
  return typeof recomendado === 'number' && recomendado > base ? recomendado : base;
}

/**
 * Notificación flotante (toast) para **confirmaciones** («Datos enviados», «Borramos los datos…»).
 * Tarjeta blanca con hexágono + ícono y texto oscuro (el estado nunca va solo en el color). Se cierra
 * al tocarla (≥ `altoBoton`); si se cierra sola, nunca antes de 6 s. En iOS se anuncia al aparecer; en
 * Android la lee la región viva del proveedor que la contiene. Baja y se desvanece al entrar; con
 * «reducir movimiento» aparece y se va sin animación. Los errores **no** usan este componente: se
 * quedan junto al campo o botón que falló (07 §4).
 */
export function Notificacion({
  texto,
  tipo = 'exito',
  persistente = false,
  onCerrada,
  reducirMovimiento,
  testID = 'notificacion',
}: PropsNotificacion) {
  const traducir = useTraduccion();
  const reducirPropio = useReducirMovimiento();
  const reducir = reducirMovimiento !== undefined ? reducirMovimiento : reducirPropio;
  const animar = reducir === false;
  // Como en `MascotaAsomada` y `SelloPasaporte`: el valor animado vive en el estado (no en una ref, que
  // no se puede leer al dibujar). Se decide al aparecer si entra animada.
  const [animarAlAparecer] = useState(animar);
  const [avance] = useState(() => new Animated.Value(animarAlAparecer ? 0 : 1));
  const cerrando = useRef(false);
  // Última `onCerrada` (el proveedor pasa una función nueva en cada render); se actualiza fuera del render.
  const alCerrar = useRef(onCerrada);
  useEffect(() => {
    alCerrar.current = onCerrada;
  }, [onCerrada]);

  // Entrada: solo si al aparecer ya se sabía que el visitante no pidió reducir movimiento.
  useEffect(() => {
    if (!animarAlAparecer) return;
    Animated.timing(avance, {
      toValue: 1,
      duration: duracion.media,
      useNativeDriver: true,
    }).start();
  }, [animarAlAparecer, avance]);

  // Salida: con «reducir movimiento» (o sin saberlo) se va sin animación.
  const cerrar = useCallback(() => {
    if (cerrando.current) return;
    cerrando.current = true;
    if (!animar) {
      alCerrar.current();
      return;
    }
    Animated.timing(avance, {
      toValue: 0,
      duration: duracion.rapida,
      useNativeDriver: true,
    }).start(() => alCerrar.current());
  }, [animar, avance]);

  // iOS no tiene regiones vivas: se anuncia una vez al aparecer.
  useEffect(() => {
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(traducir(texto));
  }, [traducir, texto]);

  // Cierre automático (nunca antes de 6 s; nunca con lector de pantalla).
  useEffect(() => {
    if (persistente) return undefined;
    let activo = true;
    let espera: ReturnType<typeof setTimeout> | null = null;
    void tiempoVisibleNotificacion().then((ms) => {
      if (!activo || ms === null) return;
      espera = setTimeout(cerrar, ms);
    });
    return () => {
      activo = false;
      if (espera !== null) clearTimeout(espera);
    };
  }, [persistente, cerrar]);

  const esExito = tipo === 'exito';
  return (
    <Animated.View
      testID={`${testID}-envoltura`}
      style={[
        estilos.envoltura,
        animarAlAparecer && {
          opacity: avance,
          transform: [
            {
              translateY: avance.interpolate({
                inputRange: [0, 1],
                outputRange: [DESPLAZAMIENTO_ENTRADA, 0],
              }),
            },
          ],
        },
      ]}
    >
      <Pressable
        testID={testID}
        accessibilityRole="alert"
        accessibilityLabel={traducir(texto)}
        accessibilityHint={traducir(PISTA_NOTIFICACION)}
        onPress={cerrar}
        style={({ pressed }) => [estilos.tarjeta, pressed && { opacity: opacidad.presionado }]}
      >
        {/* Ícono oscuro sobre verde complementario (5,20:1) o blanco sobre azul (5,29:1). */}
        <Hexagono tamano="mini" relleno={esExito ? 'completada' : 'primario'}>
          <Ionicons
            testID={`${testID}-icono`}
            name={esExito ? 'checkmark' : 'information'}
            size={tamanoIcono.pequeno}
            color={esExito ? colores.texto : colores.primarioTexto}
            accessible={false}
          />
        </Hexagono>
        <View style={estilos.texto}>
          <Texto>{texto}</Texto>
        </View>
        <Ionicons
          name="close"
          size={tamanoIcono.normal}
          color={colores.textoSuave}
          accessible={false}
        />
      </Pressable>
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  envoltura: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    alignSelf: 'center',
    paddingHorizontal: espaciado.md,
    paddingTop: espaciado.sm,
  },
  // Sin alto fijo: crece con la letra; el mínimo es el de un botón (toda la tarjeta cierra).
  tarjeta: {
    minHeight: altoBoton,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    paddingVertical: espaciado.sm,
    paddingHorizontal: espaciado.md,
    borderRadius: radio.lg,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    backgroundColor: colores.fondo,
    ...elevacion.flotante,
  },
  texto: { flex: 1 },
});
