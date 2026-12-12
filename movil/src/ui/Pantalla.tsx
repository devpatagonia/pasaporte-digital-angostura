import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { anchoMaximoContenido, colores, espaciado, grosorBorde, opacidad } from '@/tema';

// Margen de redondeo entre el alto del contenido y el del visor (medidas en punto flotante).
const TOLERANCIA_MEDIDA = 1;

export type PropsPantalla = {
  children: ReactNode;
  /** Si es true (por defecto) el contenido se desplaza, para que crezca con el texto al 200 %. */
  desplazable?: boolean;
  /**
   * Con true, el desplazamiento solo se activa cuando el contenido no cabe en el visor (letra grande o
   * pantalla pequeña). Úsalo en pantallas sin campos de texto: en iOS el teclado no cambia la medida del
   * visor y un campo podría quedar tapado sin poder desplazar.
   */
  desplazarSoloSiDesborda?: boolean;
  /** Elementos fijos al pie, fuera del área desplazable (p. ej. la acción principal): siempre visibles. */
  pie?: ReactNode;
  /** Con true, oscurece el contenido detrás del pie (no bloquea toques) para separar un panel abierto. */
  velo?: boolean;
  /** Fondo de sección (`superficie`) en lugar de blanco. */
  fondoSuave?: boolean;
  /**
   * Fondo decorativo a pantalla completa, también bajo las áreas seguras (p. ej. `FondoPaisaje`). Queda
   * detrás del contenido, oculto al lector y sin toques. Ningún texto puede ir directo sobre él: el texto va
   * en superficies de la paleta (tarjeta blanca, píldora). El pie es transparente mientras no haya contenido
   * desplazándose detrás; si lo hay, toma fondo blanco y borde, como sin fondo.
   */
  fondo?: ReactNode;
  contenidoStyle?: StyleProp<ViewStyle>;
  /**
   * Al cambiar este valor el desplazamiento vuelve arriba sin animación (p. ej. el número de pregunta del
   * Quiz: la vista sigue montada, así no se vuelve a montar el área segura ni a medir lo que ya estaba).
   */
  claveDesplazamiento?: string | number;
  testID?: string;
};

export function Pantalla({
  children,
  desplazable = true,
  desplazarSoloSiDesborda = false,
  pie,
  velo = false,
  fondoSuave = false,
  fondo,
  contenidoStyle,
  claveDesplazamiento,
  testID,
}: PropsPantalla) {
  const [altoVisor, setAltoVisor] = useState(0);
  const desplazamiento = useRef<ScrollViewInstance>(null);
  useEffect(() => {
    if (claveDesplazamiento !== undefined) {
      desplazamiento.current?.scrollTo({ y: 0, animated: false });
    }
  }, [claveDesplazamiento]);
  const [altoContenido, setAltoContenido] = useState(0);
  const conFondo = fondo !== undefined;
  const colorSolido = fondoSuave ? colores.superficie : colores.fondo;
  const interior = <View style={[estilos.columna, contenidoStyle]}>{children}</View>;

  // Sin medir el visor se asume que desborda: es preferible poder desplazar a dejar contenido atrapado.
  const desborda = altoVisor === 0 || altoContenido > altoVisor + TOLERANCIA_MEDIDA;
  const desplazamientoActivo = !desplazarSoloSiDesborda || desborda;
  // Con fondo, el pie solo se vuelve sólido cuando ya se midió que hay contenido detrás (sin destello
  // blanco en el primer cuadro).
  const desbordaMedido = altoVisor > 0 && altoContenido > altoVisor + TOLERANCIA_MEDIDA;
  const colorPie =
    conFondo && !(desplazable && desbordaMedido) ? colores.transparente : colorSolido;

  const pantalla = (
    <SafeAreaView
      testID={conFondo ? undefined : testID}
      style={[estilos.raiz, { backgroundColor: conFondo ? colores.transparente : colorSolido }]}
    >
      <View style={estilos.visor}>
        {desplazable ? (
          <ScrollView
            ref={desplazamiento}
            testID="pantalla-desplazable"
            style={estilos.visor}
            contentContainerStyle={estilos.scroll}
            keyboardShouldPersistTaps="handled"
            scrollEnabled={desplazamientoActivo}
            onLayout={(e: LayoutChangeEvent) => setAltoVisor(e.nativeEvent.layout.height)}
            onContentSizeChange={(_ancho: number, alto: number) => setAltoContenido(alto)}
          >
            {interior}
          </ScrollView>
        ) : (
          <View style={[estilos.visor, estilos.scroll]}>{interior}</View>
        )}
        {velo ? (
          <View
            testID="pantalla-velo"
            pointerEvents="none"
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: colores.texto, opacity: opacidad.veloPanel },
            ]}
          />
        ) : null}
      </View>
      {pie !== undefined ? (
        // El borde superior solo se ve cuando hay más contenido detrás del pie (siempre ocupa su grosor,
        // para que el pie no salte al aparecer).
        <View
          testID="pantalla-pie"
          style={[
            estilos.pie,
            { backgroundColor: colorPie },
            {
              borderTopColor:
                desplazable && (conFondo ? desbordaMedido : desborda)
                  ? colores.borde
                  : colores.transparente,
            },
          ]}
        >
          <View style={estilos.columnaPie}>{pie}</View>
        </View>
      ) : null}
    </SafeAreaView>
  );

  if (!conFondo) return pantalla;
  return (
    <View testID={testID} style={estilos.raiz}>
      <View
        testID="pantalla-fondo"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      >
        {fondo}
      </View>
      {pantalla}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  visor: { flex: 1 },
  scroll: {
    flexGrow: 1,
    alignItems: 'center',
  },
  columna: {
    flexGrow: 1,
    width: '100%',
    maxWidth: anchoMaximoContenido,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.md,
  },
  pie: {
    alignItems: 'center',
    borderTopWidth: grosorBorde.fino,
  },
  columnaPie: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    gap: espaciado.sm,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
  },
});
