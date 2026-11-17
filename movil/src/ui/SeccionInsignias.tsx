import { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type HostInstance,
} from 'react-native';
import { duracion, escalaTextoUnaColumna, espaciado } from '@/tema';
import { ModalInsignia } from './ModalInsignia';
import { TarjetaInsignia, type InsigniaTarjetaVista } from './TarjetaInsignia';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

/** «Insignias · 1 de 4» (obtenidas de las de la versión; nunca un total fijo). */
export function tituloInsignias(obtenidas: number, total: number): string {
  return `Insignias · ${obtenidas} de ${total}`;
}

export type PropsSeccionInsignias = {
  /** Insignias de la versión, en el orden del contenido. */
  insignias: InsigniaTarjetaVista[];
  testID?: string;
};

/**
 * Insignias del Pasaporte (HU10, RN07): título con «N de M», tarjetas en un carrusel horizontal (con
 * letra ≥ `escalaTextoUnaColumna`, una lista vertical) y el detalle en un modal. Al cerrar el modal el
 * foco del lector vuelve a la tarjeta que lo abrió. Sin rankings ni comparación con otros visitantes.
 */
export function SeccionInsignias({
  insignias,
  testID = 'pasaporte-insignias',
}: PropsSeccionInsignias) {
  const { fontScale } = useWindowDimensions();
  const enLista = (fontScale || 1) >= escalaTextoUnaColumna;
  const [abierta, setAbierta] = useState<number | null>(null);
  // Última insignia abierta: al cerrar, su tarjeta recupera el foco del lector.
  const [devolverFocoA, setDevolverFocoA] = useState<number | null>(null);
  const tarjetas = useRef(new Map<number, HostInstance>());

  const obtenidas = insignias.filter((i) => i.obtenida).length;
  const posicion = abierta === null ? 0 : insignias.findIndex((i) => i.id === abierta);
  const insigniaAbierta = posicion >= 0 && abierta !== null ? insignias[posicion] : null;

  useEffect(() => {
    if (abierta !== null || devolverFocoA === null) return undefined;
    // Se espera a que el modal deje la pantalla; si no, el lector vuelve a su propio elemento.
    const espera = setTimeout(() => {
      const tarjeta = tarjetas.current.get(devolverFocoA);
      if (tarjeta) AccessibilityInfo.sendAccessibilityEvent(tarjeta, 'focus');
      setDevolverFocoA(null);
    }, duracion.media);
    return () => clearTimeout(espera);
  }, [abierta, devolverFocoA]);

  const cerrar = () => {
    setDevolverFocoA(abierta);
    setAbierta(null);
  };

  const tarjetasVista = insignias.map((insignia, i) => (
    <TarjetaInsignia
      key={insignia.id}
      ref={(vista: HostInstance | null) => {
        if (vista) tarjetas.current.set(insignia.id, vista);
        else tarjetas.current.delete(insignia.id);
      }}
      testID={`insignia-${insignia.id}`}
      insignia={insignia}
      posicion={i + 1}
      disposicion={enLista ? 'lista' : 'carrusel'}
      onPress={() => setAbierta(insignia.id)}
    />
  ));

  return (
    <View testID={testID} style={estilos.seccion}>
      <Titulo>{tituloInsignias(obtenidas, insignias.length)}</Titulo>
      {insignias.length === 0 ? (
        <Texto tono="suave">Este recorrido no tiene insignias.</Texto>
      ) : enLista ? (
        <View testID={`${testID}-lista`} style={estilos.lista}>
          {tarjetasVista}
        </View>
      ) : (
        <ScrollView
          testID={`${testID}-carrusel`}
          horizontal
          showsHorizontalScrollIndicator
          // Sangra hasta el borde de la pantalla: las tarjetas se ven pasar por debajo del margen.
          style={estilos.carrusel}
          contentContainerStyle={estilos.carruselContenido}
        >
          {tarjetasVista}
        </ScrollView>
      )}
      <ModalInsignia insignia={insigniaAbierta} posicion={posicion + 1} onCerrar={cerrar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  seccion: { gap: espaciado.sm },
  lista: { gap: espaciado.sm },
  carrusel: { marginHorizontal: -espaciado.md },
  // Espacio abajo para que la sombra de las tarjetas no se recorte.
  carruselContenido: {
    gap: espaciado.sm,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.xs,
    alignItems: 'stretch',
  },
});
