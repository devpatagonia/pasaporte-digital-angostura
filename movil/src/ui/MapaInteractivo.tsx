import { useTraduccion } from '@/idiomas/Idioma';
import { useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ALTO_PLANO, ANCHO_PLANO, type PuntoMapa } from '@/dominio/puntosMapa';
import {
  anchoMaximoContenido,
  colores,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
} from '@/tema';
import { Texto } from './Texto';

/** Aumentos del plano; el primero lo muestra completo. */
export const NIVELES_ZOOM = [1, 1.8, 2.8, 4] as const;

const IMAGEN = require('../../assets/mapa/plano-angostura.jpg') as number;

export type PropsMapaInteractivo = {
  puntos: readonly PuntoMapa[];
  /** Id del punto abierto en la hoja de información (queda resaltado). */
  seleccionadoId?: string | null;
  onSeleccionar: (punto: PuntoMapa) => void;
  testID?: string;
};

/** Etiqueta que lee el lector de pantalla: «Santa Bárbara, atractivo 3: Parque Apícola». */
export function etiquetaPunto(punto: PuntoMapa): string {
  return `${punto.comuna}, atractivo ${punto.numero}: ${punto.nombre}`;
}

/**
 * Plano ilustrado oficial del destino con los puntos numerados tocables. Se acerca con los botones «+» y «−»
 * y se recorre arrastrando (sin gestos de pellizco: así funciona igual con lector de pantalla y en Expo Go).
 * Cada punto es un botón sobre su número; las mismas fichas están en la lista de abajo (GuiaDestino), que es
 * la vía accesible principal. Funciona sin conexión: la imagen va dentro de la app.
 */
export function MapaInteractivo({
  puntos,
  seleccionadoId = null,
  onSeleccionar,
  testID,
}: PropsMapaInteractivo) {
  const traducir = useTraduccion();
  const { width: anchoPantalla } = useWindowDimensions();
  const [anchoMedido, setAnchoMedido] = useState(0);
  const [nivel, setNivel] = useState(0);

  const anchoBase =
    anchoMedido > 0
      ? anchoMedido
      : Math.min(anchoPantalla - 2 * espaciado.md, anchoMaximoContenido);
  const zoom = NIVELES_ZOOM[nivel] ?? 1;
  const ancho = Math.round(anchoBase * zoom);
  const alto = Math.round((ancho * ALTO_PLANO) / ANCHO_PLANO);
  const altoVista = nivel === 0 ? alto : Math.round(anchoBase);
  const escala = ancho / ANCHO_PLANO;
  // Anillo de cada número: sigue al tamaño del dibujo y deja ver el número. La zona tocable es mayor (hitSlop):
  // con zoom llega a 44 pt; con el plano completo los números están muy juntos y se deja un margen menor.
  const diametro = Math.max(18, Math.round(26 * escala));
  const holgura = nivel >= 2 ? Math.max(0, (tactilMinimo - diametro) / 2) : 4;

  const alMedir = (e: LayoutChangeEvent) => {
    const nuevo = Math.floor(e.nativeEvent.layout.width);
    if (nuevo > 0 && nuevo !== anchoMedido) setAnchoMedido(nuevo);
  };

  return (
    <View testID={testID} onLayout={alMedir} style={estilos.contenedor}>
      <View testID="plano-vista" style={[estilos.vista, { height: altoVista }]}>
        <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={nivel > 0}>
          <ScrollView nestedScrollEnabled showsVerticalScrollIndicator={nivel > 0}>
            <View testID="plano-lienzo" style={{ width: ancho, height: alto }}>
              <Image
                source={IMAGEN}
                accessible={false}
                accessibilityIgnoresInvertColors
                style={{ width: ancho, height: alto }}
              />
              {puntos.map((punto) => {
                const activo = punto.id === seleccionadoId;
                return (
                  <Pressable
                    key={punto.id}
                    testID={`punto-${punto.id}`}
                    accessibilityRole="button"
                    accessibilityLabel={traducir(etiquetaPunto(punto))}
                    accessibilityHint={traducir('Abre la información del lugar')}
                    accessibilityState={{ selected: activo }}
                    hitSlop={holgura}
                    onPress={() => onSeleccionar(punto)}
                    style={({ pressed }) => [
                      estilos.punto,
                      activo && estilos.puntoActivo,
                      pressed && estilos.puntoPresionado,
                      {
                        width: diametro,
                        height: diametro,
                        left: punto.x * escala - diametro / 2,
                        top: punto.y * escala - diametro / 2,
                      },
                    ]}
                  />
                );
              })}
            </View>
          </ScrollView>
        </ScrollView>
      </View>

      <View style={estilos.controles}>
        <Texto variante="pequeno" tono="suave" style={estilos.indicacion}>
          Toca un número para ver su información. Acerca el plano con «+».
        </Texto>
        <BotonZoom
          testID="plano-alejar"
          icono="remove"
          etiqueta="Alejar el plano"
          deshabilitado={nivel === 0}
          onPress={() => setNivel((n) => Math.max(0, n - 1))}
        />
        <BotonZoom
          testID="plano-acercar"
          icono="add"
          etiqueta="Acercar el plano"
          deshabilitado={nivel === NIVELES_ZOOM.length - 1}
          onPress={() => setNivel((n) => Math.min(NIVELES_ZOOM.length - 1, n + 1))}
        />
      </View>
    </View>
  );
}

type PropsBotonZoom = {
  testID: string;
  icono: 'add' | 'remove';
  etiqueta: string;
  deshabilitado: boolean;
  onPress: () => void;
};

function BotonZoom({ testID, icono, etiqueta, deshabilitado, onPress }: PropsBotonZoom) {
  const traducir = useTraduccion();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={traducir(etiqueta)}
      accessibilityState={{ disabled: deshabilitado }}
      disabled={deshabilitado}
      onPress={onPress}
      style={[estilos.zoom, deshabilitado && estilos.zoomInactivo]}
    >
      <Ionicons name={icono} size={tamanoIcono.normal} color={colores.primario} />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  contenedor: { gap: espaciado.sm },
  vista: {
    borderRadius: radio.md,
    overflow: 'hidden',
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    backgroundColor: colores.cieloClaro,
  },
  // Anillo sobre cada número: azul con filo blanco para que se vea sobre cualquier parte del dibujo.
  punto: {
    position: 'absolute',
    borderRadius: radio.completo,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.primario,
    outlineWidth: 2,
    outlineColor: colores.fondo,
  },
  puntoActivo: { borderColor: colores.naranja, borderWidth: grosorBorde.destacado },
  puntoPresionado: { opacity: opacidad.presionado },
  controles: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  indicacion: { flex: 1 },
  zoom: {
    width: tactilMinimo,
    height: tactilMinimo,
    borderRadius: radio.completo,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.primario,
    backgroundColor: colores.fondo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomInactivo: { opacity: opacidad.deshabilitado },
});
