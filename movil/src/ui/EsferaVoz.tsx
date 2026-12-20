import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  colores,
  duracion,
  elevacion,
  espaciado,
  grosorBorde,
  hexagono,
  opacidad,
  radio,
  tamanoIcono,
} from '@/tema';
import type { EstadoVoz } from '@/voz/tipos';
import { useReducirMovimiento } from './useReducirMovimiento';

// Tamaños derivados de los tokens del tema (sin valores sueltos).
const DIAMETRO_NUCLEO = hexagono.grande;
const DIAMETRO_HALO = hexagono.grande + espaciado.xl;
const DIAMETRO_CONTENEDOR = hexagono.grande + espaciado.xxl * 2;

export type AparienciaEsfera = {
  nucleo: string;
  halo: string;
  borde: string;
  colorIcono: string;
  icono: keyof typeof Ionicons.glyphMap;
};

/** Colores (solo de `src/tema/`) e ícono de la esfera según el estado de la conversación. */
export function aparienciaEsfera(estado: EstadoVoz): AparienciaEsfera {
  switch (estado) {
    case 'escuchando':
      return {
        nucleo: colores.primario,
        halo: colores.agua,
        borde: colores.primario,
        colorIcono: colores.primarioTexto,
        icono: 'mic',
      };
    case 'procesando':
      return {
        nucleo: colores.agua,
        halo: colores.cielo,
        borde: colores.primario,
        colorIcono: colores.texto,
        icono: 'ellipsis-horizontal',
      };
    case 'hablando':
      return {
        nucleo: colores.completada,
        halo: colores.verde,
        borde: colores.completada,
        colorIcono: colores.texto,
        icono: 'volume-high',
      };
    case 'silenciado':
      return {
        nucleo: colores.superficie,
        halo: colores.cieloClaro,
        borde: colores.pendiente,
        colorIcono: colores.texto,
        icono: 'mic-off',
      };
    case 'en_pausa':
      return {
        nucleo: colores.superficie,
        halo: colores.cieloClaro,
        borde: colores.pendiente,
        colorIcono: colores.texto,
        icono: 'pause',
      };
    case 'error':
      return {
        nucleo: colores.error,
        halo: colores.superficie,
        borde: colores.error,
        colorIcono: colores.primarioTexto,
        icono: 'alert-circle',
      };
    case 'sin_permiso':
      return {
        nucleo: colores.acento,
        halo: colores.cieloClaro,
        borde: colores.texto,
        colorIcono: colores.texto,
        icono: 'mic-off-outline',
      };
    case 'pidiendo_permiso':
      return {
        nucleo: colores.cieloClaro,
        halo: colores.cielo,
        borde: colores.primario,
        colorIcono: colores.texto,
        icono: 'key-outline',
      };
    case 'inactivo':
      return {
        nucleo: colores.cieloClaro,
        halo: colores.cielo,
        borde: colores.primario,
        colorIcono: colores.texto,
        icono: 'mic-outline',
      };
  }
}

/** Acota el nivel del micrófono al rango [0, 1] (0 si no es un número finito). */
export function normalizarNivel(nivel: number): number {
  if (!Number.isFinite(nivel)) return 0;
  return Math.max(0, Math.min(1, nivel));
}

export type PropsEsferaVoz = {
  estado: EstadoVoz;
  /** Nivel del micrófono normalizado de 0 a 1 (0 cuando no escucha). */
  nivel: number;
  /** «Reducir movimiento» ya consultado por la pantalla; si se omite, lo consulta el componente. */
  reducirMovimiento?: boolean | null;
  testID?: string;
};

/**
 * Esfera animada con Reanimated para el modo voz del asistente (10_voz.md). Reacciona a `nivel` mientras
 * escucha, respira suavemente al procesar o hablar y queda quieta si «reducir movimiento» está activo (o
 * mientras se consulta). Es decorativa: el estado se anuncia aparte con texto e ícono (RNF06).
 */
export function EsferaVoz({
  estado,
  nivel,
  reducirMovimiento,
  testID = 'esfera-voz',
}: PropsEsferaVoz) {
  const reducirPropio = useReducirMovimiento();
  const reducir = reducirMovimiento !== undefined ? reducirMovimiento : reducirPropio;
  const animar = reducir === false;
  const nivelSeguro = normalizarNivel(nivel);
  const apariencia = aparienciaEsfera(estado);

  const escalaNucleo = useSharedValue(1);
  const escalaHalo = useSharedValue(1);
  const opacidadHalo = useSharedValue(0);

  useEffect(() => {
    const activo = estado === 'escuchando' || estado === 'hablando' || estado === 'procesando';

    if (!animar) {
      cancelAnimation(escalaNucleo);
      cancelAnimation(escalaHalo);
      cancelAnimation(opacidadHalo);
      escalaNucleo.value = 1;
      escalaHalo.value = 1;
      opacidadHalo.value = activo ? opacidad.veloPanel : 0;
      return;
    }

    if (estado === 'escuchando') {
      cancelAnimation(escalaNucleo);
      cancelAnimation(escalaHalo);
      cancelAnimation(opacidadHalo);
      const easing = Easing.out(Easing.quad);
      escalaNucleo.value = withTiming(1 + nivelSeguro * 0.25, {
        duration: duracion.rapida,
        easing,
      });
      escalaHalo.value = withTiming(1.06 + nivelSeguro * 0.42, {
        duration: duracion.rapida,
        easing,
      });
      opacidadHalo.value = withTiming(0.2 + nivelSeguro * 0.45, {
        duration: duracion.rapida,
        easing,
      });
      return;
    }

    if (estado === 'hablando' || estado === 'procesando') {
      const escalaMaxNucleo = estado === 'hablando' ? 1.1 : 1.05;
      const escalaMaxHalo = estado === 'hablando' ? 1.32 : 1.2;
      const easing = Easing.inOut(Easing.ease);
      escalaNucleo.value = withRepeat(
        withSequence(
          withTiming(escalaMaxNucleo, { duration: duracion.celebracion, easing }),
          withTiming(1, { duration: duracion.celebracion, easing }),
        ),
        -1,
        true,
      );
      escalaHalo.value = withRepeat(
        withSequence(
          withTiming(escalaMaxHalo, { duration: duracion.celebracion, easing }),
          withTiming(1.06, { duration: duracion.celebracion, easing }),
        ),
        -1,
        true,
      );
      opacidadHalo.value = withRepeat(
        withSequence(
          withTiming(opacidad.veloPanel, { duration: duracion.celebracion, easing }),
          withTiming(0.15, { duration: duracion.celebracion, easing }),
        ),
        -1,
        true,
      );
      return () => {
        cancelAnimation(escalaNucleo);
        cancelAnimation(escalaHalo);
        cancelAnimation(opacidadHalo);
      };
    }

    cancelAnimation(escalaNucleo);
    cancelAnimation(escalaHalo);
    cancelAnimation(opacidadHalo);
    escalaNucleo.value = withTiming(1, { duration: duracion.media });
    escalaHalo.value = withTiming(1, { duration: duracion.media });
    opacidadHalo.value = withTiming(0, { duration: duracion.media });
    return undefined;
  }, [animar, estado, nivelSeguro, escalaNucleo, escalaHalo, opacidadHalo]);

  const estiloNucleo = useAnimatedStyle(() => ({
    transform: [{ scale: escalaNucleo.value }],
  }));

  const estiloHalo = useAnimatedStyle(() => ({
    opacity: opacidadHalo.value,
    transform: [{ scale: escalaHalo.value }],
  }));

  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={estilos.contenedor}
    >
      <Animated.View
        testID={`${testID}-halo`}
        style={[estilos.halo, { backgroundColor: apariencia.halo }, estiloHalo]}
      />
      <Animated.View
        testID={`${testID}-nucleo`}
        style={[
          estilos.nucleo,
          { backgroundColor: apariencia.nucleo, borderColor: apariencia.borde },
          estiloNucleo,
        ]}
      >
        <Ionicons
          testID={`${testID}-icono`}
          name={apariencia.icono}
          size={tamanoIcono.grande}
          color={apariencia.colorIcono}
          accessible={false}
        />
      </Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  contenedor: {
    width: DIAMETRO_CONTENEDOR,
    height: DIAMETRO_CONTENEDOR,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    width: DIAMETRO_HALO,
    height: DIAMETRO_HALO,
    borderRadius: radio.completo,
  },
  nucleo: {
    width: DIAMETRO_NUCLEO,
    height: DIAMETRO_NUCLEO,
    borderRadius: radio.completo,
    borderWidth: grosorBorde.grueso,
    alignItems: 'center',
    justifyContent: 'center',
    ...elevacion.flotante,
  },
});
