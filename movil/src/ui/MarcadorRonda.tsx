import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { etiquetaGotas, RACHA_CORRIENTE } from '@/dominio/ronda';
import {
  colores,
  duracion,
  escalaCorriente,
  espaciado,
  opacidad,
  radio,
  reboteEstampado,
  tamanoIcono,
} from '@/tema';
import { Texto } from './Texto';
import { useReducirMovimiento } from './useReducirMovimiento';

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

/** Lo que dice el marcador justo después de que la corriente devolvió una gota. */
export const TEXTO_CORRIENTE_GANADA = '¡Corriente! +1 gota';

/**
 * Detecta que la corriente devolvió una gota (más gotas y la racha llegó a un múltiplo de 3) y anima el
 * marcador una sola vez: las gotas y la corriente crecen y vuelven con rebote. Con «reducir movimiento»
 * (o mientras se consulta) no hay movimiento: queda solo el destello fijo y el texto. El destello dura
 * hasta la próxima respuesta.
 */
function useOleaje(medias: number, racha: number) {
  const reducir = useReducirMovimiento();
  const [escala] = useState(() => new Animated.Value(1));
  const [destello, setDestello] = useState(false);
  const anterior = useRef({ medias, racha });

  useEffect(() => {
    const previo = anterior.current;
    if (previo.medias === medias && previo.racha === racha) return;
    anterior.current = { medias, racha };
    const ganada = medias > previo.medias && racha > previo.racha && racha % RACHA_CORRIENTE === 0;
    setDestello(ganada);
    if (!ganada || reducir !== false) return;
    escala.setValue(escalaCorriente);
    const animacion = Animated.timing(escala, {
      toValue: 1,
      duration: duracion.celebracion,
      easing: Easing.out(Easing.back(reboteEstampado)),
      useNativeDriver: true,
    });
    animacion.start();
    return () => animacion.stop();
  }, [medias, racha, reducir, escala]);

  return { escala, destello };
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
  const traducir = useTraduccion();
  const { escala, destello } = useOleaje(medias, racha);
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
      <Animated.View
        testID="ronda-gotas"
        accessible
        accessibilityLabel={traducir(etiqueta)}
        accessibilityLiveRegion="polite"
        style={[estilos.gotas, destello && estilos.destello, { transform: [{ scale: escala }] }]}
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
      </Animated.View>
      <Animated.View
        testID="ronda-corriente"
        accessible
        style={[
          estilos.corriente,
          destello && estilos.destello,
          { transform: [{ scale: escala }] },
        ]}
      >
        <Ionicons
          name={destello ? 'water' : 'pulse'}
          size={tamanoIcono.normal}
          color={colores.texto}
          accessible={false}
        />
        <Texto variante="etiqueta">
          {destello ? TEXTO_CORRIENTE_GANADA : textoCorriente(racha)}
        </Texto>
      </Animated.View>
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
  gotas: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.xs,
    paddingHorizontal: espaciado.xs,
    borderRadius: radio.completo,
  },
  corriente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.xs,
    paddingHorizontal: espaciado.xs,
    borderRadius: radio.completo,
  },
  // Destello de la corriente: píldora blanca con texto oscuro sobre la banda celeste (contraste alto).
  destello: { backgroundColor: colores.fondo },
});
