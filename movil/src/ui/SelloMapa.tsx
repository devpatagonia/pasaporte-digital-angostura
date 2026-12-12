import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  colores,
  escalaMaximaCifraSelloPequeno,
  escalaMaximaDisplay,
  espaciado,
  grosorBorde,
  hexagono,
  proporcionHexagono,
  radio,
  tamanoIcono,
  tipografia,
  type NombreColor,
} from '@/tema';
import { Hexagono, type TamanoHexagono } from './Hexagono';
import type { EstadoMapa } from './estadoMapa';

type Apariencia = {
  relleno: NombreColor;
  borde: NombreColor;
  grosor: keyof typeof grosorBorde;
  punteado: boolean;
  /** Ícono de estado (insignia en la esquina o, sin número, al centro). Pendiente no lleva. */
  icono: { nombre: keyof typeof Ionicons.glyphMap; color: NombreColor; fondo: NombreColor } | null;
};

// Cada estado se distingue por FORMA además de color: relleno lleno + ✓, borde grueso continuo + huellas,
// o borde punteado sin ícono. Números e íconos siempre oscuros sobre naranja o blanco (04_marca.md).
const APARIENCIA: Record<EstadoMapa, Apariencia> = {
  // Borde blanco: separa el naranja del verde del plano (tienen luminancia parecida).
  sellada: {
    relleno: 'acento',
    borde: 'fondo',
    grosor: 'grueso',
    punteado: false,
    icono: { nombre: 'checkmark', color: 'visitada', fondo: 'fondo' },
  },
  siguiente: {
    relleno: 'fondo',
    borde: 'acento',
    grosor: 'destacado',
    punteado: false,
    icono: { nombre: 'footsteps', color: 'texto', fondo: 'acento' },
  },
  pendiente: {
    relleno: 'fondo',
    borde: 'pendiente',
    grosor: 'grueso',
    punteado: true,
    icono: null,
  },
};

export type PropsSelloMapa = {
  estado: EstadoMapa;
  /** Número de la estación. Sin número (leyenda), el ícono de estado va al centro. */
  numero?: number;
  /** Estación completada (RN03): la marca de la esquina es ★ en vez de ✓, igual que en el Pasaporte. */
  completada?: boolean;
  tamano?: TamanoHexagono;
  /** Si se entrega, el sello es tocable (rol botón; área ≥ 44 × 44 desde `pequeno`). */
  onPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Sello de una estación en el mapa: hexágono con número y estado por forma + ícono (la etiqueta lo dice). */
export function SelloMapa({
  estado,
  numero,
  completada = false,
  tamano = 'pequeno',
  onPress,
  accessibilityLabel,
  accessibilityHint,
  style,
  testID,
}: PropsSelloMapa) {
  const apariencia = APARIENCIA[estado];
  const icono =
    completada && estado === 'sellada'
      ? ({ nombre: 'star', color: 'completada', fondo: 'fondo' } as const)
      : apariencia.icono;
  const ancho = hexagono[tamano];
  const alto = ancho * proporcionHexagono;
  // En la leyenda (mini) el borde destacado taparía la forma: se usa el grueso.
  const grosor = tamano === 'mini' ? 'grueso' : apariencia.grosor;
  const conNumero = numero !== undefined;

  return (
    <View
      testID={testID}
      accessible={onPress ? undefined : false}
      accessibilityElementsHidden={!onPress}
      importantForAccessibility={onPress ? undefined : 'no-hide-descendants'}
      style={[{ width: ancho, height: alto }, style]}
    >
      <Hexagono
        testID={testID ? `${testID}-hex` : undefined}
        tamano={tamano}
        relleno={apariencia.relleno}
        borde={apariencia.borde}
        grosor={grosor}
        punteado={apariencia.punteado}
        elevado={tamano !== 'mini'}
        onPress={onPress}
        accessibilityLabel={onPress ? accessibilityLabel : undefined}
        accessibilityHint={onPress ? accessibilityHint : undefined}
      >
        {conNumero ? (
          // Cifra en Oswald; crece con el texto del sistema hasta el tope de los títulos display, que
          // aún cabe en el hexágono. La lista accesible de abajo crece sin tope.
          <Text
            accessible={false}
            maxFontSizeMultiplier={
              tamano === 'mediano' || tamano === 'grande'
                ? escalaMaximaDisplay
                : escalaMaximaCifraSelloPequeno
            }
            style={[
              tamano === 'mediano' || tamano === 'grande'
                ? tipografia.display.mediano
                : tipografia.display.pequeno,
              estilos.numero,
            ]}
          >
            {numero}
          </Text>
        ) : icono ? (
          <Ionicons
            name={icono.nombre}
            size={tamanoIcono.pequeno}
            color={colores[icono.color]}
            accessible={false}
          />
        ) : null}
      </Hexagono>
      {conNumero && icono ? (
        <View
          testID={testID ? `${testID}-insignia` : undefined}
          pointerEvents="none"
          accessible={false}
          style={[estilos.insignia, { backgroundColor: colores[icono.fondo] }]}
        >
          <Ionicons
            name={icono.nombre}
            size={tamanoIcono.pequeno}
            color={colores[icono.color]}
            accessible={false}
          />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  numero: { color: colores.texto, textAlign: 'center' },
  // Insignia de estado en la esquina superior derecha, sobre el borde del hexágono.
  insignia: {
    position: 'absolute',
    top: -espaciado.xs,
    right: -espaciado.xs,
    width: tamanoIcono.normal,
    height: tamanoIcono.normal,
    borderRadius: radio.completo,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
