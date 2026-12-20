import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path, Polygon } from 'react-native-svg';
import {
  altoBoton,
  anchoMaximoContenido,
  colores,
  espaciado,
  fraccionAnchoMarcoEscaner,
  grosorBorde,
  hexagono,
  opacidad,
  proporcionHexagono,
  radio,
  tamanoIcono,
} from '@/tema';
import { Boton } from './Boton';
import { Hexagono } from './Hexagono';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type EstadoEscaner = 'buscando' | 'reconocido' | 'no_reconocido';
export type PermisoEscaner = 'explicacion' | 'concedido' | 'denegado';

export type PropsVistaEscaner = {
  /** Estado del lector, siempre con ícono Y texto: «Buscando código…», «Código reconocido», «Código no reconocido». */
  estado: EstadoEscaner;
  /**
   * 'concedido': la cámara ocupa todo el alto libre, con la ventana hexagonal y los avisos superpuestos.
   * 'explicacion' / 'denegado': sin cámara; explicación, «Ingresar código» como acción principal y
   * «Permitir cámara» (onPedirPermiso) o «Abrir ajustes» (onAbrirAjustes) como secundaria.
   */
  permiso: PermisoEscaner;
  /** Slot donde la pantalla monta CameraView (o null). Llena la zona de cámara; el velo y el marco van encima. */
  camara: ReactNode;
  onPedirPermiso: () => void;
  onAbrirAjustes: () => void;
  /** Si se entrega, muestra el interruptor de la linterna (ícono + texto del estado). */
  linterna?: { activa: boolean; onAlternar: () => void };
  /** Abre la pantalla para escribir el código del panel (el ingreso manual ya no vive en esta vista). */
  onIngresarCodigo: () => void;
  /** Mensaje del último QR no reconocido (superpuesto en el visor) o null. */
  error: string | null;
  testID?: string;
};

type DefinicionEstado = {
  texto: string;
  icono: keyof typeof Ionicons.glyphMap;
  /** Color del ícono sobre el chip blanco (≥ 3:1). */
  colorIcono: string;
  /** Color del marco hexagonal sobre la cámara. */
  colorMarco: string;
  /** Marco punteado: el error se distingue también por forma, no solo por color. */
  punteado: boolean;
};

export const ESTADO_ESCANER = {
  buscando: {
    texto: 'Buscando código…',
    icono: 'scan',
    colorIcono: colores.texto,
    colorMarco: colores.acento,
    punteado: false,
  },
  reconocido: {
    texto: 'Código reconocido',
    icono: 'checkmark-circle',
    colorIcono: colores.completada,
    colorMarco: colores.verde,
    punteado: false,
  },
  no_reconocido: {
    texto: 'Código no reconocido',
    icono: 'close-circle',
    colorIcono: colores.error,
    colorMarco: colores.error,
    punteado: true,
  },
} as const satisfies Record<EstadoEscaner, DefinicionEstado>;

const TEXTO_INGRESAR = 'Ingresar código';
const PISTA_INGRESAR = 'Abre una pantalla para escribir el código del panel';

/**
 * Puntos de la ventana hexagonal (punta arriba) dentro de la zona de cámara de `ancho` × `alto`.
 * La ventana se centra en el alto libre sobre los avisos superpuestos (`altoLibre`) y mide
 * `fraccionAnchoMarcoEscaner` del ancho, salvo que el alto no alcance: entonces se achica. Si ni así cabe
 * una ventana razonable (letra muy grande), se centra en toda la zona, por detrás de los avisos.
 */
function puntosVentanaEscaner(ancho: number, alto: number, altoLibre: number) {
  const margen = espaciado.md;
  const anchoPara = (altoUtil: number) =>
    Math.min(ancho * fraccionAnchoMarcoEscaner, (altoUtil - margen * 2) / proporcionHexagono);
  let anchoHex = anchoPara(altoLibre);
  let centroY = altoLibre / 2;
  if (anchoHex < hexagono.mediano) {
    anchoHex = anchoPara(alto);
    centroY = alto / 2;
  }
  if (anchoHex <= 0) return [];
  const altoHex = anchoHex * proporcionHexagono;
  const cx = ancho / 2;
  const arriba = centroY - altoHex / 2;
  return [
    [cx, arriba],
    [cx + anchoHex / 2, arriba + altoHex / 4],
    [cx + anchoHex / 2, arriba + (altoHex * 3) / 4],
    [cx, arriba + altoHex],
    [cx - anchoHex / 2, arriba + (altoHex * 3) / 4],
    [cx - anchoHex / 2, arriba + altoHex / 4],
  ];
}

/** Velo oscuro sobre toda la cámara con una ventana hexagonal, y el borde de la ventana según el estado. */
function MarcoEscaner({
  estado,
  ancho,
  alto,
  altoLibre,
}: {
  estado: EstadoEscaner;
  ancho: number;
  alto: number;
  altoLibre: number;
}) {
  const definicion: DefinicionEstado = ESTADO_ESCANER[estado];
  const trazo = grosorBorde.destacado;
  const puntos = puntosVentanaEscaner(ancho, alto, altoLibre);
  if (puntos.length === 0) return null;
  const poligono = puntos.map(([x, y]) => `${x},${y}`).join(' ');
  const ventana = puntos.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');
  return (
    <Svg
      width={ancho}
      height={alto}
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Path
        testID="escaner-velo"
        d={`M0 0 H${ancho} V${alto} H0 Z ${ventana} Z`}
        fillRule="evenodd"
        fill={colores.oscuroEscaner}
        fillOpacity={opacidad.velo}
      />
      <Polygon
        testID="escaner-hexagono"
        points={poligono}
        fill="none"
        stroke={definicion.colorMarco}
        strokeWidth={trazo}
        strokeLinejoin="round"
        strokeDasharray={definicion.punteado ? [trazo * 4, trazo * 3] : undefined}
      />
    </Svg>
  );
}

/**
 * Chip blanco con ícono y texto del estado. Un solo mecanismo de anuncio: `announceForAccessibility` (funciona en
 * iOS y Android); sin región viva, para que TalkBack no lo lea dos veces.
 */
function IndicadorEstado({ estado }: { estado: EstadoEscaner }) {
  const traducir = useTraduccion();
  const { texto, icono, colorIcono } = ESTADO_ESCANER[estado];

  // Se anuncia el resultado de una lectura (no «Buscando código…», que es el estado de reposo).
  useEffect(() => {
    if (estado !== 'buscando') AccessibilityInfo.announceForAccessibility(traducir(texto));
  }, [traducir, estado, texto]);

  return (
    <View
      testID="escaner-estado"
      accessible
      accessibilityLabel={traducir(`Lector: ${texto}`)}
      style={estilos.chip}
    >
      <Ionicons name={icono} size={tamanoIcono.normal} color={colorIcono} accessible={false} />
      <Texto variante="boton" style={estilos.textoFlexible}>
        {texto}
      </Texto>
    </View>
  );
}

/** Interruptor de la linterna: ícono + texto visible del estado, y el mismo estado para el lector. */
function BotonLinterna({ activa, onAlternar }: { activa: boolean; onAlternar: () => void }) {
  const traducir = useTraduccion();
  // La etiqueta nombra la acción (lo que pasa al tocar); el estado lo lleva accessibilityState.
  const texto = activa ? 'Apagar linterna' : 'Encender linterna';
  return (
    <Pressable
      testID="escaner-linterna"
      accessibilityRole="switch"
      accessibilityLabel={traducir(texto)}
      accessibilityState={{ checked: activa }}
      onPress={onAlternar}
      style={({ pressed }) => [
        estilos.chip,
        activa && estilos.linternaActiva,
        pressed && { opacity: opacidad.presionado },
      ]}
    >
      <Ionicons
        name={activa ? 'flashlight' : 'flashlight-outline'}
        size={tamanoIcono.normal}
        color={colores.texto}
        accessible={false}
      />
      <Texto variante="boton" style={estilos.textoFlexible}>
        {texto}
      </Texto>
    </Pressable>
  );
}

/** Aviso de QR no reconocido sobre la cámara: rol alert, ícono + texto, anunciado una vez por mensaje. */
function ErrorSuperpuesto({ mensaje }: { mensaje: string }) {
  const traducir = useTraduccion();
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(traducir(mensaje));
  }, [traducir, mensaje]);

  return (
    <View
      testID="escaner-error"
      accessible
      accessibilityRole="alert"
      style={[estilos.chip, estilos.chipError]}
    >
      <Ionicons
        name="alert-circle"
        size={tamanoIcono.normal}
        color={colores.error}
        accessible={false}
      />
      <Texto tono="error" style={estilos.textoFlexible}>
        {mensaje}
      </Texto>
    </View>
  );
}

/**
 * Zona de cámara: ocupa todo el alto libre de la pantalla. Encima, el velo con la ventana hexagonal y, abajo,
 * los avisos (estado, linterna, error). Con letra grande la zona cede alto y la ventana se achica; nunca hay
 * desplazamiento.
 */
function VisorCamara({
  estado,
  camara,
  linterna,
  error,
}: Pick<PropsVistaEscaner, 'estado' | 'camara' | 'linterna' | 'error'>) {
  const [zona, setZona] = useState({ ancho: 0, alto: 0 });
  const [arribaAvisos, setArribaAvisos] = useState<number | null>(null);
  const alMedirZona = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setZona({ ancho: width, alto: height });
  };
  const alMedirAvisos = (e: LayoutChangeEvent) => setArribaAvisos(e.nativeEvent.layout.y);

  return (
    <View testID="escaner-marco" onLayout={alMedirZona} style={estilos.zonaCamara}>
      <View style={StyleSheet.absoluteFill}>{camara}</View>
      {zona.ancho > 0 && zona.alto > 0 ? (
        <MarcoEscaner
          estado={estado}
          ancho={zona.ancho}
          alto={zona.alto}
          altoLibre={arribaAvisos ?? zona.alto}
        />
      ) : null}
      <View
        testID="escaner-avisos"
        onLayout={alMedirAvisos}
        pointerEvents="box-none"
        style={estilos.avisos}
      >
        <View testID="escaner-fila-avisos" style={estilos.filaAvisos}>
          <IndicadorEstado estado={estado} />
          {linterna ? <BotonLinterna {...linterna} /> : null}
        </View>
        {error !== null ? <ErrorSuperpuesto mensaje={error} /> : null}
      </View>
    </View>
  );
}

/** Hexágono decorativo que se achica u oculta según el alto libre: es lo único que cede sin permiso de cámara. */
function HexagonoElastico({ icono }: { icono: keyof typeof Ionicons.glyphMap }) {
  const [alto, setAlto] = useState(0);
  const tamano =
    alto >= hexagono.grande * proporcionHexagono
      ? 'grande'
      : alto >= hexagono.mediano * proporcionHexagono
        ? 'mediano'
        : null;
  return (
    <View
      testID="escaner-hexagono-decorativo"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e: LayoutChangeEvent) => setAlto(e.nativeEvent.layout.height)}
      style={estilos.hexagonoElastico}
    >
      {tamano !== null ? (
        <Hexagono tamano={tamano} relleno="gris" testID="escaner-hexagono-icono">
          <Ionicons
            name={icono}
            size={tamano === 'grande' ? tamanoIcono.grande : tamanoIcono.normal}
            color={colores.primarioTexto}
            accessible={false}
          />
        </Hexagono>
      ) : null}
    </View>
  );
}

/** Sin cámara: explicación previa al permiso del sistema, o aviso de que se puede escribir el código. */
function SinCamara({
  permiso,
  onPedirPermiso,
  onAbrirAjustes,
  onIngresarCodigo,
}: {
  permiso: 'explicacion' | 'denegado';
  onPedirPermiso: () => void;
  onAbrirAjustes: () => void;
  onIngresarCodigo: () => void;
}) {
  const explicacion = permiso === 'explicacion';
  return (
    // Sin cámara no hay nada que se corte al desplazar: con letra enorme, el contenido se desplaza en vez de
    // recortarse (el hexágono decorativo sigue siendo lo primero que cede).
    <ScrollView
      testID={`escaner-${permiso}`}
      style={estilos.sinCamaraScroll}
      contentContainerStyle={estilos.sinCamara}
    >
      <HexagonoElastico icono={explicacion ? 'camera-outline' : 'keypad-outline'} />
      <View accessible style={estilos.textosSinCamara}>
        <Texto variante="subtitulo" tono="sobreOscuro" centrado>
          {explicacion ? 'Usa la cámara para leer el código' : 'La cámara no tiene permiso'}
        </Texto>
        <Texto tono="sobreOscuro" centrado>
          {explicacion
            ? 'La app usa la cámara solo para leer el código QR del panel. No toma ni guarda fotos.'
            : 'Puedes escribir el código del panel con «Ingresar código». Para escanear, activa la cámara en los ajustes del teléfono.'}
        </Texto>
      </View>
      <View style={estilos.acciones}>
        <Boton
          testID="escaner-ingresar"
          titulo={TEXTO_INGRESAR}
          variante="acento"
          icono="keypad-outline"
          accessibilityHint={PISTA_INGRESAR}
          onPress={onIngresarCodigo}
        />
        {explicacion ? (
          <Boton
            titulo="Permitir cámara"
            variante="secundario"
            icono="camera-outline"
            accessibilityHint="Abre la pregunta del sistema para usar la cámara"
            onPress={onPedirPermiso}
          />
        ) : (
          <Boton
            titulo="Abrir ajustes"
            variante="secundario"
            icono="settings-outline"
            accessibilityHint="Abre los ajustes del teléfono para activar la cámara"
            onPress={onAbrirAjustes}
          />
        )}
      </View>
    </ScrollView>
  );
}

/**
 * Escanear (04): fondo oscuro y diseño FIJO, sin desplazamiento (en Android la vista de cámara se corta al
 * desplazar). Con permiso, la cámara llena el alto libre con la ventana hexagonal y los avisos superpuestos;
 * al pie, «Ingresar código» abre la pantalla de ingreso manual (CP-04). Presentacional: la pantalla entrega
 * la cámara, el permiso y las acciones.
 */
export function VistaEscaner({
  estado,
  permiso,
  camara,
  onPedirPermiso,
  onAbrirAjustes,
  linterna,
  onIngresarCodigo,
  error,
  testID,
}: PropsVistaEscaner) {
  return (
    <SafeAreaView testID={testID} edges={['top', 'left', 'right']} style={estilos.raiz}>
      <View style={estilos.columna}>
        <Titulo display="mediano" centrado style={estilos.titulo}>
          ESCANEAR
        </Titulo>

        {permiso === 'concedido' ? (
          <>
            <Texto tono="sobreOscuro" centrado>
              Apunta al código QR del panel
            </Texto>
            <VisorCamara estado={estado} camara={camara} linterna={linterna} error={error} />
            <Boton
              testID="escaner-ingresar"
              titulo={TEXTO_INGRESAR}
              variante="secundario"
              icono="keypad-outline"
              accessibilityHint={PISTA_INGRESAR}
              onPress={onIngresarCodigo}
            />
          </>
        ) : (
          <SinCamara
            permiso={permiso}
            onPedirPermiso={onPedirPermiso}
            onAbrirAjustes={onAbrirAjustes}
            onIngresarCodigo={onIngresarCodigo}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colores.oscuroEscaner },
  columna: {
    flex: 1,
    width: '100%',
    maxWidth: anchoMaximoContenido,
    alignSelf: 'center',
    padding: espaciado.md,
    gap: espaciado.md,
  },
  titulo: { color: colores.primarioTexto },
  // Toma todo el alto que dejan título, ayuda y botón; su alto base es el de los avisos (en el flujo, abajo).
  // Si falta espacio cede alto (los avisos se recortan por arriba, el pie nunca).
  zonaCamara: {
    flexGrow: 1,
    flexShrink: 1,
    minHeight: 0,
    justifyContent: 'flex-end',
    borderRadius: radio.lg,
    overflow: 'hidden',
    backgroundColor: colores.oscuroEscaner,
  },
  avisos: { padding: espaciado.sm, gap: espaciado.sm, alignItems: 'center' },
  // Con letra grande el estado y la linterna se parten en dos filas. «wrap-reverse» deja el estado (el primero)
  // en la fila de abajo, junto al error, y la linterna arriba: si los avisos no caben, lo que se recorta por
  // arriba es la linterna, nunca «Código no reconocido». En una sola fila no cambia nada.
  filaAvisos: {
    flexDirection: 'row',
    flexWrap: 'wrap-reverse',
    justifyContent: 'center',
    gap: espaciado.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    maxWidth: '100%',
    minHeight: altoBoton,
    paddingVertical: espaciado.xs,
    paddingHorizontal: espaciado.md,
    borderRadius: radio.completo,
    backgroundColor: colores.fondo,
  },
  // El mensaje puede ocupar varias líneas: esquinas de tarjeta en vez de píldora.
  chipError: { borderRadius: radio.md, paddingVertical: espaciado.sm },
  linternaActiva: { backgroundColor: colores.acento },
  textoFlexible: { flexShrink: 1 },
  sinCamaraScroll: { flex: 1 },
  sinCamara: { flexGrow: 1, gap: espaciado.md },
  // Base 0: solo toma el alto que sobra; con letra grande queda en 0 y el hexágono desaparece.
  hexagonoElastico: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  textosSinCamara: { gap: espaciado.sm },
  acciones: { gap: espaciado.sm },
});
