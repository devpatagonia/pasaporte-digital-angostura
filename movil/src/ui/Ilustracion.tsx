import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { colores, espaciado, radio } from '@/tema';
import { Texto } from './Texto';

export type VarianteIlustracion =
  'bienvenida' | 'aviso' | 'mapa' | 'estacion' | 'pasaporte' | 'especie';

type Config = {
  ancho: number;
  alto: number;
  sol: boolean;
  nubes: boolean;
  embalse: boolean;
  /** Plano visto desde arriba (Mapa): franja de cielo, terreno y embalse al centro. */
  plano?: boolean;
};

// Geometría del dibujo (viewBox) por variante; no son medidas de interfaz. La ilustración es una banda
// sin texto encima (salvo su etiqueta): el alto es la proporción de esa banda.
const CONFIG: Record<VarianteIlustracion, Config> = {
  bienvenida: { ancho: 400, alto: 240, sol: true, nubes: true, embalse: true },
  aviso: { ancho: 400, alto: 220, sol: false, nubes: false, embalse: true },
  // Cuadrado: las estaciones se ubican encima con pos_x / pos_y (% del ancho y del alto).
  mapa: { ancho: 400, alto: 400, sol: true, nubes: false, embalse: true, plano: true },
  estacion: { ancho: 400, alto: 220, sol: true, nubes: true, embalse: true },
  pasaporte: { ancho: 400, alto: 220, sol: true, nubes: true, embalse: false },
  especie: { ancho: 400, alto: 220, sol: false, nubes: true, embalse: false },
};

/** Proporción alto ÷ ancho del dibujo de una variante (alto natural de la banda para un ancho dado). */
export function proporcionIlustracion(variante: VarianteIlustracion): number {
  return CONFIG[variante].alto / CONFIG[variante].ancho;
}

// Reflejos del agua (fracciones del dibujo): a la izquierda y a la derecha, en la franja visible.
const REFLEJOS = [
  { x: 0.08, y: 0.75, ancho: 0.2 },
  { x: 0.6, y: 0.77, ancho: 0.24 },
] as const;
const GROSOR_REFLEJO = 0.012;

// Plano del Mapa (fracciones del dibujo). El embalse queda al centro y las 8 estaciones del contenido de
// prueba lo rodean en anillo (03-mapa.png); los árboles van donde no hay estaciones.
const EMBALSE_PLANO = { cx: 0.5, cy: 0.45, rx: 0.3, ry: 0.16 } as const;
const BRAZO_EMBALSE = { cx: 0.6, cy: 0.52, rx: 0.14, ry: 0.07 } as const;
const REFLEJOS_PLANO = [
  { x: 0.3, y: 0.42, ancho: 0.18 },
  { x: 0.5, y: 0.5, ancho: 0.2 },
] as const;
const ARBOLES_PLANO = [
  { x: 0.05, y: 0.5, r: 0.03 },
  { x: 0.96, y: 0.44, r: 0.025 },
  { x: 0.07, y: 0.88, r: 0.035 },
  { x: 0.5, y: 0.77, r: 0.025 },
  { x: 0.9, y: 0.84, r: 0.035 },
] as const;

/** Plano del Mapa: cielo arriba, terreno con lomas y el embalse al centro. */
function DibujoPlano({ w, h }: { w: number; h: number }) {
  return (
    <>
      <Rect x={0} y={0} width={w} height={h} fill={colores.cielo} />
      <Rect x={0} y={0} width={w} height={h * 0.07} fill={colores.cieloClaro} />
      <Circle cx={w * 0.86} cy={h * 0.08} r={h * 0.045} fill={colores.amarillo} />
      <Path
        d={`M0 ${h * 0.2} Q${w * 0.3} ${h * 0.06} ${w * 0.62} ${h * 0.15} Q${w * 0.85} ${h * 0.21} ${w} ${h * 0.11} L${w} ${h} L0 ${h} Z`}
        fill={colores.cerro2}
      />
      <Path
        d={`M0 ${h * 0.25} Q${w * 0.5} ${h * 0.13} ${w} ${h * 0.24} L${w} ${h} L0 ${h} Z`}
        fill={colores.verde}
      />
      <Ellipse
        testID="ilustracion-agua"
        cx={w * EMBALSE_PLANO.cx}
        cy={h * EMBALSE_PLANO.cy}
        rx={w * EMBALSE_PLANO.rx}
        ry={h * EMBALSE_PLANO.ry}
        fill={colores.agua}
      />
      <Ellipse
        cx={w * BRAZO_EMBALSE.cx}
        cy={h * BRAZO_EMBALSE.cy}
        rx={w * BRAZO_EMBALSE.rx}
        ry={h * BRAZO_EMBALSE.ry}
        fill={colores.agua}
      />
      {REFLEJOS_PLANO.map((r) => (
        <Rect
          key={r.x}
          testID="ilustracion-reflejo"
          x={w * r.x}
          y={h * r.y}
          width={w * r.ancho}
          height={h * GROSOR_REFLEJO}
          rx={(h * GROSOR_REFLEJO) / 2}
          fill={colores.cieloClaro}
        />
      ))}
      <Path
        d={`M0 ${h} L0 ${h * 0.9} Q${w * 0.5} ${h * 0.8} ${w} ${h * 0.92} L${w} ${h} Z`}
        fill={colores.cerro2}
      />
      {ARBOLES_PLANO.map((a) => (
        <Circle key={a.x} cx={w * a.x} cy={h * a.y} r={w * a.r} fill={colores.verdeComp} />
      ))}
    </>
  );
}

/** Paisaje lateral (cielo, cerros y, si corresponde, la franja del embalse). */
function DibujoPaisaje({
  w,
  h,
  sol,
  nubes,
  embalse,
}: {
  w: number;
  h: number;
  sol: boolean;
  nubes: boolean;
  embalse: boolean;
}) {
  return (
    <>
      <Rect x={0} y={0} width={w} height={h} fill={colores.cielo} />
      <Rect x={0} y={0} width={w} height={h * 0.45} fill={colores.cieloClaro} />
      {sol ? <Circle cx={w * 0.8} cy={h * 0.24} r={h * 0.09} fill={colores.amarillo} /> : null}
      {nubes ? (
        <>
          <Rect
            x={w * 0.1}
            y={h * 0.3}
            width={w * 0.2}
            height={h * 0.06}
            rx={h * 0.03}
            fill={colores.fondo}
          />
          <Rect
            x={w * 0.16}
            y={h * 0.26}
            width={w * 0.09}
            height={h * 0.06}
            rx={h * 0.03}
            fill={colores.fondo}
          />
        </>
      ) : null}
      <Path
        d={`M${w * 0.3} ${h * 0.75} Q${w * 0.62} ${h * 0.2} ${w} ${h * 0.45} L${w} ${h * 0.78} L${w * 0.3} ${h * 0.78} Z`}
        fill={colores.cerro2}
      />
      <Path
        d={`M0 ${h * 0.58} Q${w * 0.28} ${h * 0.4} ${w * 0.6} ${h * 0.78} L0 ${h * 0.78} Z`}
        fill={colores.cerro1}
      />
      {embalse ? (
        <>
          <Rect
            testID="ilustracion-agua"
            x={0}
            y={h * 0.7}
            width={w}
            height={h * 0.2}
            fill={colores.agua}
          />
          {/* Reflejos: dentro de la franja de agua visible (entre 0,70 h y la loma de abajo, que
              empieza en ≥ 0,82 h), lejos de la etiqueta, que va arriba en el cielo. */}
          {REFLEJOS.map((r) => (
            <Rect
              key={r.x}
              testID="ilustracion-reflejo"
              x={w * r.x}
              y={h * r.y}
              width={w * r.ancho}
              height={h * GROSOR_REFLEJO}
              rx={(h * GROSOR_REFLEJO) / 2}
              fill={colores.cieloClaro}
            />
          ))}
        </>
      ) : null}
      <Path
        d={`M0 ${h} L0 ${h * 0.88} Q${w * 0.5} ${h * 0.76} ${w} ${h * 0.9} L${w} ${h} Z`}
        fill={colores.verdeComp}
      />
      <Circle cx={w * 0.1} cy={h * 0.86} r={h * 0.06} fill={colores.verde} />
      <Circle cx={w * 0.15} cy={h * 0.89} r={h * 0.045} fill={colores.verde} />
      <Circle cx={w * 0.88} cy={h * 0.88} r={h * 0.055} fill={colores.verde} />
    </>
  );
}

export type PropsIlustracion = {
  variante: VarianteIlustracion;
  /** Si es true, ocupa todo el contenedor (recortando a los lados) en vez de usar su proporción propia. */
  relleno?: boolean;
  /** Esquinas redondeadas (para usarla como tarjeta). */
  redondeada?: boolean;
  /** Si es false, no dibuja la etiqueta «Ilustración provisional» (quien la usa la muestra aparte, p. ej. como pie). */
  etiqueta?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Paisaje vectorial decorativo (cielo, cerros, embalse). Lleva la etiqueta «ilustración provisional». */
export function Ilustracion({
  variante,
  relleno = false,
  redondeada = false,
  etiqueta: conEtiqueta = true,
  style,
  testID,
}: PropsIlustracion) {
  const { ancho: w, alto: h, sol, nubes, embalse, plano } = CONFIG[variante];
  return (
    <View
      testID={testID}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[
        relleno ? StyleSheet.absoluteFill : { width: '100%', aspectRatio: w / h },
        redondeada && estilos.redondeada,
        style,
      ]}
    >
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="xMidYMax slice"
      >
        {plano ? (
          <DibujoPlano w={w} h={h} />
        ) : (
          <DibujoPaisaje w={w} h={h} sol={sol} nubes={nubes} embalse={embalse} />
        )}
      </Svg>
      {/* Única etiqueta sobre el dibujo: arriba, en el cielo (sin líneas), sobre fondo blanco propio.
          Puede crecer en ancho y alto con el texto al 200 %. */}
      {conEtiqueta ? (
        <View style={estilos.zonaEtiqueta}>
          <View style={estilos.etiqueta}>
            <Texto variante="etiqueta" tono="suave">
              Ilustración provisional
            </Texto>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  redondeada: { borderRadius: radio.lg, overflow: 'hidden' },
  zonaEtiqueta: {
    position: 'absolute',
    top: espaciado.sm,
    left: espaciado.sm,
    right: espaciado.sm,
    alignItems: 'flex-start',
  },
  etiqueta: {
    paddingVertical: espaciado.xs,
    paddingHorizontal: espaciado.sm,
    borderRadius: radio.sm,
    backgroundColor: colores.fondo,
  },
});
