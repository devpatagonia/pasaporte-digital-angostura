import { useLayoutEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  colores,
  duracion,
  escalaEstampado,
  escalaMaximaCifraSelloPequeno,
  escalaMaximaDisplay,
  espaciado,
  grosorBorde,
  hexagono,
  radio,
  tamanoIcono,
  tipografia,
  type NombreColor,
} from '@/tema';
import type { EstadoChip } from './ChipEstado';
import { Hexagono } from './Hexagono';
import { Texto, type TonoTexto } from './Texto';
import { etiquetaEstacion, pistaEstacion, type EstadoMapa } from './estadoMapa';

/**
 * Estado de un sello del pasaporte, tal como lo entrega `pasaporteSesion`: visitada y completada tienen
 * sello; «siguiente» es la pendiente de menor `orden` (sugerencia, el orden es libre).
 */
export type EstadoSelloVista = EstadoChip;

/** Un sello del pasaporte tal como lo muestra la vista. */
export type SelloVista = {
  numero: number;
  codigo: string;
  nombre: string;
  estado: EstadoSelloVista;
};

/** Texto del estado dentro del hexágono (se muestra en mayúsculas). */
export const TEXTO_SELLO: Record<EstadoSelloVista, string> = {
  visitada: 'Obtenido',
  completada: 'Completada',
  siguiente: 'Siguiente',
  pendiente: 'Pendiente',
};

export function tieneSello(estado: EstadoSelloVista): boolean {
  return estado === 'visitada' || estado === 'completada';
}

/** El mismo estado en los términos del mapa (tres estados; «Completada» va aparte). */
export function estadoMapaDeSello(estado: EstadoSelloVista): EstadoMapa {
  if (tieneSello(estado)) return 'sellada';
  return estado === 'siguiente' ? 'siguiente' : 'pendiente';
}

/** «Estación 3, Fauna local, Sello obtenido» (o «Sello obtenido y completada», «Siguiente», «Pendiente»). */
export function etiquetaSello({ numero, nombre, estado }: SelloVista): string {
  return etiquetaEstacion(numero, nombre, estadoMapaDeSello(estado), estado === 'completada');
}

/** «Abre la estación» si tiene sello; si no, «Explica cómo obtener su sello» (como el mapa). */
export function pistaSello(estado: EstadoSelloVista): string {
  return pistaEstacion(estadoMapaDeSello(estado));
}

type ColorSello = { relleno: NombreColor; texto: NombreColor; tono: TonoTexto };

// Sellos obtenidos con colores de la paleta de Colbún (07 §2): número blanco solo sobre azul; sobre
// verde, verde complementario, celeste y naranja, número oscuro. El orden evita que dos sellos vecinos
// del panal (filas de 3 y 2) repitan color.
const PALETA_SELLOS: readonly ColorSello[] = [
  { relleno: 'azul', texto: 'primarioTexto', tono: 'sobrePrimario' },
  { relleno: 'verdeComp', texto: 'texto', tono: 'normal' },
  { relleno: 'celeste', texto: 'texto', tono: 'normal' },
  { relleno: 'verde', texto: 'texto', tono: 'normal' },
  { relleno: 'acento', texto: 'texto', tono: 'normal' },
];

/** Color de un sello obtenido según su número (estable: la misma estación siempre igual). */
export function colorSello(numero: number): ColorSello {
  const n = PALETA_SELLOS.length;
  return PALETA_SELLOS[(((Math.trunc(numero) - 1) % n) + n) % n];
}

type Marca = { icono: keyof typeof Ionicons.glyphMap; color: NombreColor; fondo: NombreColor };

// Marca de estado en la esquina (refuerzo de forma, además del texto). Pendiente no lleva.
const MARCA: Record<EstadoSelloVista, Marca | null> = {
  visitada: { icono: 'checkmark', color: 'visitada', fondo: 'fondo' },
  completada: { icono: 'star', color: 'completada', fondo: 'fondo' },
  siguiente: { icono: 'footsteps', color: 'texto', fondo: 'acento' },
  pendiente: null,
};

/**
 * «Estampado» de un sello nuevo (07 §5, punto 06): escala `escalaEstampado` → 1 y opacidad 0 → 1 en
 * `duracion.estampado`, con el driver nativo. Corre cada vez que `activo` pasa a true (quien lo activa
 * decide que sea una sola vez por sello y que no haya animación con «reducir movimiento»). Solo cambia
 * transform y opacidad: los toques siguen llegando al sello durante la animación.
 */
export function useEstampado(activo: boolean) {
  const [escala] = useState(() => new Animated.Value(1));
  const [visibilidad] = useState(() => new Animated.Value(1));
  // Antes de pintar: el sello aparece ya en su estado inicial, sin un cuadro visible antes de animar.
  useLayoutEffect(() => {
    if (!activo) return undefined;
    escala.setValue(escalaEstampado);
    visibilidad.setValue(0);
    const configuracion = { duration: duracion.estampado, useNativeDriver: true } as const;
    const animacion = Animated.parallel([
      Animated.timing(escala, { ...configuracion, toValue: 1, easing: Easing.out(Easing.cubic) }),
      Animated.timing(visibilidad, {
        ...configuracion,
        toValue: 1,
        easing: Easing.out(Easing.quad),
      }),
    ]);
    animacion.start();
    return () => {
      // Si se interrumpe (sale de la pantalla, se relee), el sello queda en su estado final.
      animacion.stop();
      escala.setValue(1);
      visibilidad.setValue(1);
    };
  }, [activo, escala, visibilidad]);
  return { opacity: visibilidad, transform: [{ scale: escala }] };
}

export type PropsSelloPasaporte = {
  numero: number;
  estado: EstadoSelloVista;
  /** Ancho del hexágono (lo calcula el panal desde el ancho de pantalla, o `hexagono.pequeno` en la lista). */
  ancho: number;
  /** Con true (panal) muestra el estado en texto dentro del hexágono; en la lista lo dice la fila. */
  conTexto?: boolean;
  /** Con true hace el «estampado» (sello recién obtenido que el visitante aún no veía). */
  estampar?: boolean;
  /** Si se entrega, el sello es tocable (rol botón). */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
};

/**
 * Sello de una estación en el Pasaporte (06). Cada estado se distingue por forma y texto, no solo por
 * color: obtenido = relleno de la paleta + ✓; completada = además ★ y «COMPLETADA»; siguiente = borde
 * naranja grueso + huellas y «SIGUIENTE»; pendiente = blanco con borde punteado y «PENDIENTE».
 */
export function SelloPasaporte({
  numero,
  estado,
  ancho,
  conTexto = false,
  estampar = false,
  onPress,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: PropsSelloPasaporte) {
  const obtenido = tieneSello(estado);
  const color = colorSello(numero);
  const marca = MARCA[estado];
  const colorNumero: NombreColor = obtenido
    ? color.texto
    : estado === 'pendiente'
      ? 'textoSuave'
      : 'texto';
  const tonoEtiqueta: TonoTexto = obtenido
    ? color.tono
    : estado === 'pendiente'
      ? 'suave'
      : 'normal';
  const cifra = ancho >= hexagono.grande ? tipografia.display.mediano : tipografia.display.pequeno;
  const estampado = useEstampado(estampar);

  const numeroVisible = (
    // Cifra en Oswald hasta el tope de los títulos display (cabe en el hexágono).
    <Text
      testID={testID ? `${testID}-numero` : undefined}
      accessible={false}
      maxFontSizeMultiplier={
        ancho >= hexagono.mediano ? escalaMaximaDisplay : escalaMaximaCifraSelloPequeno
      }
      style={[cifra, estilos.numero, { color: colores[colorNumero] }]}
    >
      {/* «03» en el panal, como un pasaporte; en la lista, «3» como la lista del mapa (cabe en 48). */}
      {conTexto ? String(numero).padStart(2, '0') : String(numero)}
    </Text>
  );
  const marcaVisible = marca ? (
    <View
      testID={testID ? `${testID}-marca` : undefined}
      pointerEvents="none"
      accessible={false}
      style={[
        estilos.marca,
        conTexto ? null : estilos.marcaEsquina,
        { backgroundColor: colores[marca.fondo] },
      ]}
    >
      <Ionicons
        name={marca.icono}
        size={tamanoIcono.pequeno}
        color={colores[marca.color]}
        accessible={false}
      />
    </View>
  ) : null;

  return (
    <Animated.View
      testID={testID ? `${testID}-estampado` : undefined}
      style={estampado}
      // Solo transform y opacidad: el envoltorio no capta toques propios (los recibe el sello).
      pointerEvents="box-none"
    >
      <Hexagono
        testID={testID}
        ancho={ancho}
        relleno={obtenido ? color.relleno : 'fondo'}
        borde={obtenido ? 'fondo' : estado === 'siguiente' ? 'acento' : 'pendiente'}
        grosor={estado === 'siguiente' && conTexto ? 'destacado' : 'grueso'}
        punteado={estado === 'pendiente'}
        elevado={obtenido}
        onPress={onPress}
        accessibilityLabel={onPress ? accessibilityLabel : undefined}
        accessibilityHint={onPress ? accessibilityHint : undefined}
      >
        {conTexto ? (
          <>
            {/* Panal: la marca va junto al número, DENTRO del hexágono. En la esquina de la caja caía
              sobre la punta del sello de la fila de arriba (el ✓ del 04 sobre el 02), porque en un
              panal esa esquina la ocupa el vecino de arriba a la derecha. */}
            <View testID={testID ? `${testID}-fila-numero` : undefined} style={estilos.filaNumero}>
              {numeroVisible}
              {marcaVisible}
            </View>
            {/* Una línea que se encoge si no cabe (el panal solo se usa con letra < 1,25; con letra
              grande la pantalla pasa a una lista donde el estado crece sin tope). */}
            <View accessible={false} style={{ maxWidth: ancho - 2 * espaciado.sm }}>
              <Texto
                variante="etiqueta"
                tono={tonoEtiqueta}
                centrado
                numberOfLines={1}
                ajustarAlAncho
              >
                {TEXTO_SELLO[estado].toUpperCase()}
              </Texto>
            </View>
          </>
        ) : (
          // Lista: solo la cifra; la marca se dibuja después, fuera de la forma.
          numeroVisible
        )}
      </Hexagono>
      {/* Lista: el sello va solo en su fila (sin vecinos), así que la marca va en la esquina, por fuera
        del hexágono como la insignia de SelloMapa; dentro tapaba la cifra con letra al 200 %. */}
      {conTexto ? null : marcaVisible}
    </Animated.View>
  );
}

const estilos = StyleSheet.create({
  numero: { textAlign: 'center' },
  // Número y marca en una fila centrada: la marca queda a la derecha del número, dentro de la forma.
  filaNumero: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
  // Marca de estado: círculo con ícono (refuerzo de forma, además del texto).
  marca: {
    width: tamanoIcono.normal,
    height: tamanoIcono.normal,
    borderRadius: radio.completo,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Lista: esquina superior derecha de la caja (fuera de la forma; la fila no tiene vecinos).
  marcaEsquina: { position: 'absolute', top: -espaciado.xs, right: -espaciado.xs },
});
