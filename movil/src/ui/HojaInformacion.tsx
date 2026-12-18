import { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { anchoMaximoContenido, colores, duracion, espaciado, opacidad, radio } from '@/tema';
import type { FichaInformacion } from '@/dominio/puntosMapa';
import { Boton } from './Boton';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { useReducirMovimiento } from './useReducirMovimiento';

export type PropsHojaInformacion = {
  /** Ficha abierta; null = hoja cerrada. */
  ficha: FichaInformacion | null;
  /** Botón «Cerrar», toque en el velo y botón atrás de Android. */
  onCerrar: () => void;
};

/**
 * Hoja inferior con la información de un atractivo o de un servicio del plano. El título recibe el foco del
 * lector al abrir; el contenido se desplaza con letra grande y «Cerrar» queda siempre visible. Sin animación
 * si el visitante pidió reducir movimiento.
 */
export function HojaInformacion({ ficha, onCerrar }: PropsHojaInformacion) {
  const titulo = useRef<HostInstance>(null);
  const reducir = useReducirMovimiento();
  const abierta = ficha !== null;

  useEffect(() => {
    if (!abierta) return undefined;
    const espera = setTimeout(() => {
      if (titulo.current) AccessibilityInfo.sendAccessibilityEvent(titulo.current, 'focus');
    }, duracion.media);
    return () => clearTimeout(espera);
  }, [abierta, ficha?.id]);

  return (
    <Modal
      testID="hoja-informacion"
      visible={abierta}
      transparent
      animationType={reducir === false ? 'slide' : 'none'}
      onRequestClose={onCerrar}
      statusBarTranslucent
    >
      <View style={estilos.fondo}>
        <Pressable
          testID="hoja-informacion-velo"
          accessible={false}
          importantForAccessibility="no"
          onPress={onCerrar}
          style={[StyleSheet.absoluteFill, estilos.velo]}
        />
        {ficha ? (
          <SafeAreaView
            testID="hoja-informacion-tarjeta"
            edges={['bottom']}
            accessibilityViewIsModal
            style={estilos.hoja}
          >
            <ScrollView style={estilos.desplazable} contentContainerStyle={estilos.contenido}>
              <Texto variante="etiqueta" tono="suave">
                {ficha.etiqueta}
              </Texto>
              <Titulo ref={titulo}>{ficha.titulo}</Titulo>
              <Texto>{ficha.descripcion}</Texto>
              {ficha.datos.map((dato) => (
                <View key={dato} style={estilos.dato}>
                  <View accessible={false} importantForAccessibility="no-hide-descendants">
                    <Texto>•</Texto>
                  </View>
                  <Texto style={estilos.textoDato}>{dato}</Texto>
                </View>
              ))}
              <Texto variante="pequeno" tono="suave">
                {`Fuente: ${ficha.fuente}`}
              </Texto>
            </ScrollView>
            <View style={estilos.pie}>
              <Boton testID="hoja-informacion-cerrar" titulo="Cerrar" onPress={onCerrar} />
            </View>
          </SafeAreaView>
        ) : null}
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fondo: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  velo: { backgroundColor: colores.sombra, opacity: opacidad.velo },
  hoja: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    maxHeight: '85%',
    backgroundColor: colores.fondo,
    borderTopLeftRadius: radio.lg,
    borderTopRightRadius: radio.lg,
    paddingTop: espaciado.lg,
  },
  desplazable: { flexGrow: 0 },
  contenido: { paddingHorizontal: espaciado.lg, paddingBottom: espaciado.md, gap: espaciado.sm },
  dato: { flexDirection: 'row', gap: espaciado.sm },
  textoDato: { flexShrink: 1 },
  pie: { padding: espaciado.lg, paddingTop: espaciado.sm },
});
