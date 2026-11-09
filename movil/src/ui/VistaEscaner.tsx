import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path, Polygon } from 'react-native-svg';
import {
  altoBoton,
  anchoMaximoContenido,
  anchoMaximoMarcoEscaner,
  anchoMinimoMarcoEscaner,
  fraccionAltoMarcoEscaner,
  colores,
  espaciado,
  grosorBorde,
  opacidad,
  proporcionHexagono,
  radio,
  tamanoIcono,
  tipografia,
} from '@/tema';
import { Boton } from './Boton';
import { Hexagono } from './Hexagono';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type EstadoEscaner = 'buscando' | 'reconocido' | 'no_reconocido';
export type PermisoEscaner = 'explicacion' | 'concedido' | 'denegado';

export type PropsVistaEscaner = {
  /** Estado del lector, siempre con punto/ícono Y texto: «Buscando código…», «Código reconocido», «Código no reconocido». */
  estado: EstadoEscaner;
  /** 'explicacion': breve texto previo al permiso del sistema + botón «Permitir cámara» (onPedirPermiso). 'concedido': muestra `camara` dentro del marco hexagonal. 'denegado': sin cámara, texto que explica que solo se puede ingresar el código a mano + botón «Abrir ajustes» (onAbrirAjustes). */
  permiso: PermisoEscaner;
  /** Slot donde la pantalla monta CameraView (o null). El marco hexagonal y el indicador se dibujan encima/alrededor. */
  camara: ReactNode;
  onPedirPermiso: () => void;
  onAbrirAjustes: () => void;
  /** Si se entrega, muestra el botón de linterna (ícono + etiqueta accesible, estado activa/apagada en el accessibilityState y en el texto de la etiqueta). */
  linterna?: { activa: boolean; onAlternar: () => void };
  valor: string;
  onCambiarValor: (texto: string) => void;
  onAbrir: () => void;
  /** Mensaje de error bajo el campo (rol alert), p. ej. «Ese código no corresponde a una estación del recorrido». null = sin error. */
  error: string | null;
  /** Deshabilita «Abrir» mientras se registra. */
  ocupado: boolean;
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

/** Puntos de un hexágono de punta arriba centrado en un cuadrado de lado `lado`, con margen `margen`. */
function puntosMarco(lado: number, margen: number) {
  const alto = lado - margen * 2;
  const ancho = alto / proporcionHexagono;
  const cx = lado / 2;
  const arriba = margen;
  return [
    [cx, arriba],
    [cx + ancho / 2, arriba + alto / 4],
    [cx + ancho / 2, arriba + (alto * 3) / 4],
    [cx, arriba + alto],
    [cx - ancho / 2, arriba + (alto * 3) / 4],
    [cx - ancho / 2, arriba + alto / 4],
  ];
}

/** Visor cuadrado: la cámara llena el cuadro; encima, un velo oscuro con una ventana hexagonal y su borde. */
function MarcoEscaner({ estado, camara }: { estado: EstadoEscaner; camara: ReactNode }) {
  const [lado, setLado] = useState(0);
  const { height: altoPantalla } = useWindowDimensions();
  const ladoMaximo = Math.min(
    anchoMaximoMarcoEscaner,
    Math.max(anchoMinimoMarcoEscaner, altoPantalla * fraccionAltoMarcoEscaner),
  );
  const alMedir = (e: LayoutChangeEvent) => setLado(e.nativeEvent.layout.width);
  const definicion: DefinicionEstado = ESTADO_ESCANER[estado];
  const trazo = grosorBorde.destacado;
  const puntos = lado > 0 ? puntosMarco(lado, espaciado.md) : [];
  const poligono = puntos.map(([x, y]) => `${x},${y}`).join(' ');
  const ventana = puntos.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x} ${y}`).join(' ');

  return (
    <View
      testID="escaner-marco"
      onLayout={alMedir}
      style={[estilos.marco, { maxWidth: ladoMaximo }]}
    >
      <View style={StyleSheet.absoluteFill}>{camara}</View>
      {lado > 0 ? (
        <Svg
          width={lado}
          height={lado}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          <Path
            testID="escaner-velo"
            d={`M0 0 H${lado} V${lado} H0 Z ${ventana} Z`}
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
      ) : null}
    </View>
  );
}

/** Chip blanco con ícono y texto del estado; región viva para que el lector anuncie los cambios. */
function IndicadorEstado({ estado }: { estado: EstadoEscaner }) {
  const { texto, icono, colorIcono } = ESTADO_ESCANER[estado];

  // iOS no tiene regiones vivas: se anuncia explícitamente el resultado de una lectura.
  useEffect(() => {
    if (estado !== 'buscando') AccessibilityInfo.announceForAccessibility(texto);
  }, [estado, texto]);

  return (
    <View
      testID="escaner-estado"
      accessible
      accessibilityLabel={`Lector: ${texto}`}
      accessibilityLiveRegion="polite"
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
  const texto = activa ? 'Linterna encendida' : 'Linterna apagada';
  return (
    <Pressable
      testID="escaner-linterna"
      accessibilityRole="switch"
      accessibilityLabel={texto}
      accessibilityHint={activa ? 'Toca para apagarla' : 'Toca para encenderla'}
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

/** Sin cámara: explicación previa al permiso del sistema, o aviso de que solo queda el ingreso manual. */
function SinCamara({
  permiso,
  onPedirPermiso,
  onAbrirAjustes,
}: {
  permiso: 'explicacion' | 'denegado';
  onPedirPermiso: () => void;
  onAbrirAjustes: () => void;
}) {
  const explicacion = permiso === 'explicacion';
  return (
    <View testID={`escaner-${permiso}`} style={estilos.sinCamara}>
      <Hexagono tamano="grande" relleno="gris">
        <Ionicons
          name={explicacion ? 'camera-outline' : 'keypad-outline'}
          size={tamanoIcono.grande}
          color={colores.primarioTexto}
          accessible={false}
        />
      </Hexagono>
      <View accessible style={estilos.textosSinCamara}>
        <Texto variante="subtitulo" tono="sobreOscuro" centrado>
          {explicacion ? 'Usa la cámara para leer el código' : 'La cámara no tiene permiso'}
        </Texto>
        <Texto tono="sobreOscuro" centrado>
          {explicacion
            ? 'La app usa la cámara solo para leer el código QR del panel. No toma ni guarda fotos.'
            : 'Puedes ingresar el código del panel aquí abajo. Para escanear, activa la cámara en los ajustes del teléfono.'}
        </Texto>
      </View>
      <View style={estilos.botonAncho}>
        {explicacion ? (
          <Boton
            titulo="Permitir cámara"
            icono="camera"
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
    </View>
  );
}

/**
 * Escanear (04): fondo oscuro, visor con marco hexagonal y estado en texto, linterna opcional y, siempre
 * visible, la tarjeta para ingresar el código a mano (CP-04). Presentacional: la pantalla entrega la
 * cámara, el permiso y las acciones.
 */
export function VistaEscaner({
  estado,
  permiso,
  camara,
  onPedirPermiso,
  onAbrirAjustes,
  linterna,
  valor,
  onCambiarValor,
  onAbrir,
  error,
  ocupado,
  testID,
}: PropsVistaEscaner) {
  const desplazador = useRef<ScrollViewInstance>(null);
  const campoEnfocado = useRef(false);
  const [enfocado, setEnfocado] = useState(false);

  // Con el campo enfocado, al abrirse el teclado (o al aparecer un error) se lleva la tarjeta a la vista.
  // Salto directo, sin desplazamiento animado (respeta «reducir movimiento» sin depender de Reanimated).
  useEffect(() => {
    const suscripcion = Keyboard.addListener('keyboardDidShow', () => {
      if (campoEnfocado.current) desplazador.current?.scrollToEnd({ animated: false });
    });
    return () => suscripcion.remove();
  }, []);

  useEffect(() => {
    if (error !== null) {
      desplazador.current?.scrollToEnd({ animated: false });
      AccessibilityInfo.announceForAccessibility(error);
    }
  }, [error]);

  const abrir = () => {
    if (!ocupado) onAbrir();
  };

  return (
    <SafeAreaView testID={testID} edges={['top', 'left', 'right']} style={estilos.raiz}>
      <KeyboardAvoidingView
        style={estilos.raiz}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={desplazador}
          testID="escaner-desplazable"
          contentContainerStyle={estilos.scroll}
          keyboardShouldPersistTaps="handled"
        >
          <View style={estilos.columna}>
            <Titulo display="mediano" centrado style={estilos.titulo}>
              ESCANEAR
            </Titulo>

            {permiso === 'concedido' ? (
              <View style={estilos.zonaCamara}>
                <MarcoEscaner estado={estado} camara={camara} />
                <View style={estilos.filaEstado}>
                  <IndicadorEstado estado={estado} />
                  {linterna ? <BotonLinterna {...linterna} /> : null}
                </View>
                <Texto tono="sobreOscuro" centrado>
                  Apunta al código QR del panel de la estación
                </Texto>
              </View>
            ) : (
              <SinCamara
                permiso={permiso}
                onPedirPermiso={onPedirPermiso}
                onAbrirAjustes={onAbrirAjustes}
              />
            )}

            <Tarjeta testID="escaner-manual" style={estilos.tarjeta}>
              <Titulo style={tipografia.subtitulo}>
                ¿No funciona la cámara? Ingresa el código
              </Titulo>
              <Texto tono="suave">Escribe el código del panel, por ejemplo EST-04 o 4.</Texto>
              <View style={estilos.filaCampo}>
                <TextInput
                  testID="escaner-campo"
                  value={valor}
                  onChangeText={onCambiarValor}
                  onSubmitEditing={abrir}
                  onFocus={() => {
                    campoEnfocado.current = true;
                    setEnfocado(true);
                  }}
                  onBlur={() => {
                    campoEnfocado.current = false;
                    setEnfocado(false);
                  }}
                  placeholder="EST-04 o 4"
                  placeholderTextColor={colores.textoSuave}
                  accessibilityLabel="Código de la estación"
                  accessibilityHint="Escribe, por ejemplo, EST-04 o 4"
                  autoCapitalize="characters"
                  autoCorrect={false}
                  autoComplete="off"
                  spellCheck={false}
                  importantForAutofill="no"
                  returnKeyType="go"
                  style={[
                    estilos.campo,
                    {
                      borderColor:
                        error !== null
                          ? colores.error
                          : enfocado
                            ? colores.primario
                            : colores.textoSuave,
                    },
                  ]}
                />
                <Boton
                  testID="escaner-abrir"
                  titulo="Abrir"
                  variante="acento"
                  cargando={ocupado}
                  accessibilityHint="Abre la estación del código ingresado"
                  onPress={abrir}
                />
              </View>
              {error !== null ? (
                <View
                  testID="escaner-error"
                  accessible
                  accessibilityRole="alert"
                  accessibilityLiveRegion="assertive"
                  style={estilos.filaError}
                >
                  <Ionicons
                    name="alert-circle"
                    size={tamanoIcono.normal}
                    color={colores.error}
                    accessible={false}
                  />
                  <Texto tono="error" style={estilos.textoFlexible}>
                    {error}
                  </Texto>
                </View>
              ) : null}
            </Tarjeta>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colores.oscuroEscaner },
  scroll: { flexGrow: 1, alignItems: 'center' },
  columna: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    padding: espaciado.md,
    gap: espaciado.lg,
  },
  titulo: { color: colores.primarioTexto },
  zonaCamara: { alignItems: 'center', gap: espaciado.md },
  // Cuadrado: el alto sale del ancho (acotado por la altura de la pantalla), no del texto.
  marco: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: radio.lg,
    overflow: 'hidden',
    backgroundColor: colores.oscuroEscaner,
  },
  filaEstado: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: espaciado.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    minHeight: altoBoton,
    paddingVertical: espaciado.xs,
    paddingHorizontal: espaciado.md,
    borderRadius: radio.completo,
    backgroundColor: colores.fondo,
  },
  linternaActiva: { backgroundColor: colores.acento },
  textoFlexible: { flexShrink: 1 },
  sinCamara: { alignItems: 'center', gap: espaciado.md },
  textosSinCamara: { gap: espaciado.sm },
  botonAncho: { alignSelf: 'stretch' },
  tarjeta: { gap: espaciado.md },
  filaCampo: { flexDirection: 'row', alignItems: 'stretch', gap: espaciado.sm },
  campo: {
    flex: 1,
    ...tipografia.subtitulo,
    color: colores.texto,
    minHeight: altoBoton,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    borderWidth: grosorBorde.grueso,
    borderRadius: radio.md,
    backgroundColor: colores.fondo,
  },
  filaError: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.sm },
});
