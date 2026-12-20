import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useState } from 'react';
import {
  Keyboard,
  PixelRatio,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  colores,
  espaciado,
  grosorBorde,
  opacidad,
  tactilMinimo,
  tamanoIcono,
  tipografia,
} from '@/tema';
import { Hexagono } from './Hexagono';
import { Texto } from './Texto';

type Icono = keyof typeof Ionicons.glyphMap;

type DefinicionPestana = {
  /** Nombre de la ruta en expo-router (archivo dentro de `(tabs)`). */
  ruta: string;
  titulo: string;
  icono: Icono;
  iconoActivo: Icono;
  central?: boolean;
};

/** Las 5 pestañas, en orden. Las rutas que no estén aquí (p. ej. `estacion/[codigo]`) no se muestran. */
export const PESTANAS: readonly DefinicionPestana[] = [
  { ruta: 'mapa', titulo: 'Mapa', icono: 'map-outline', iconoActivo: 'map' },
  {
    ruta: 'coleccion',
    titulo: 'Colección',
    icono: 'leaf-outline',
    iconoActivo: 'leaf',
  },
  {
    ruta: 'escanear',
    titulo: 'Escanear',
    icono: 'qr-code-outline',
    iconoActivo: 'qr-code',
    central: true,
  },
  {
    ruta: 'pasaporte',
    titulo: 'Pasaporte',
    icono: 'ribbon-outline',
    iconoActivo: 'ribbon',
  },
  {
    ruta: 'ajustes',
    titulo: 'Ajustes',
    icono: 'settings-outline',
    iconoActivo: 'settings',
  },
];

// Subconjunto estructural de `BottomTabBarProps` (React Navigation): así `<Tabs tabBar={(p) => <BarraPestanas {...p} />}>`
// de expo-router compila sin importar tipos de otro paquete.
export type PropsBarraPestanas = {
  state: {
    index: number;
    routes: readonly { key: string; name: string; params?: object }[];
  };
  descriptors?: Record<
    string,
    {
      options?: {
        title?: string;
        tabBarAccessibilityLabel?: string;
        tabBarHideOnKeyboard?: boolean;
      };
    }
  >;
  navigation: {
    emit: (evento: { type: 'tabPress'; target: string; canPreventDefault: true }) => {
      defaultPrevented: boolean;
    };
    navigate: (nombre: string, params?: object) => void;
  };
  testID?: string;
};

// La etiqueta puede crecer hasta 1,3× con el texto del sistema (antes se encoge) para que las 5 pestañas
// quepan en teléfono; el resto de la app sí escala al 200 %.
const ESCALA_MAXIMA_ETIQUETA = 1.3;

// Ancho aproximado de un carácter de la etiqueta, como fracción de su tamaño de letra (semibold con espaciado).
const ANCHO_CARACTER = 0.6;
const CARACTERES_MAS_LARGO = Math.max(...PESTANAS.map((p) => p.titulo.length));

/**
 * Tamaño de letra común a las 5 etiquetas: crece con el texto del sistema hasta 1,3× y se acota para que
 * la más larga quepa en su pestaña. Todas usan el mismo tamaño (ninguna se ve más grande que otra).
 */
function tamanoEtiqueta(anchoPantalla: number): number {
  const deseado =
    tipografia.etiqueta.fontSize * Math.min(PixelRatio.getFontScale(), ESCALA_MAXIMA_ETIQUETA);
  const anchoUtil = anchoPantalla / PESTANAS.length - 2 * espaciado.xs;
  return Math.min(deseado, anchoUtil / (CARACTERES_MAS_LARGO * ANCHO_CARACTER));
}

/** true mientras el teclado del sistema está abierto. */
function useTecladoAbierto(): boolean {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    const mostrar = Keyboard.addListener('keyboardDidShow', () => setAbierto(true));
    const ocultar = Keyboard.addListener('keyboardDidHide', () => setAbierto(false));
    return () => {
      mostrar.remove();
      ocultar.remove();
    };
  }, []);
  return abierto;
}

/** Barra inferior de 5 pestañas, compatible con la prop `tabBar` de `Tabs` de expo-router. */
export function BarraPestanas({ state, descriptors, navigation, testID }: PropsBarraPestanas) {
  const traducir = useTraduccion();
  const activa = state.routes[state.index]?.name;
  const rutaActiva = state.routes[state.index];
  const ocultarConTeclado =
    rutaActiva !== undefined &&
    descriptors?.[rutaActiva.key]?.options?.tabBarHideOnKeyboard === true;
  const tecladoAbierto = useTecladoAbierto();
  const { width: anchoPantalla } = useWindowDimensions();
  const tamanoLetra = tamanoEtiqueta(anchoPantalla);
  if (ocultarConTeclado && tecladoAbierto) return null;

  return (
    <SafeAreaView edges={['bottom']} style={estilos.raiz} testID={testID}>
      <View accessibilityRole="tablist" style={estilos.fila}>
        {PESTANAS.map((def) => {
          const ruta = state.routes.find((r) => r.name === def.ruta);
          if (!ruta) return null;
          const enfocada = activa === def.ruta;
          const opciones = descriptors?.[ruta.key]?.options;
          const titulo = opciones?.title ?? def.titulo;

          const alPresionar = () => {
            const evento = navigation.emit({
              type: 'tabPress',
              target: ruta.key,
              canPreventDefault: true,
            });
            if (!enfocada && !evento.defaultPrevented) navigation.navigate(ruta.name, ruta.params);
          };

          return (
            <Pressable
              key={ruta.key}
              accessibilityRole="tab"
              accessibilityLabel={traducir(opciones?.tabBarAccessibilityLabel ?? titulo)}
              accessibilityState={{ selected: enfocada }}
              onPress={alPresionar}
              style={({ pressed }) => [
                estilos.pestana,
                pressed && { opacity: opacidad.presionado },
              ]}
            >
              {def.central ? (
                // Sin contorno negro: profundidad con sombra de forma; activa, además, borde azul (el
                // estado también se lee en el texto, con color y peso).
                <Hexagono
                  tamano="pequeno"
                  relleno="acento"
                  borde={enfocada ? 'primario' : undefined}
                  grosor="grueso"
                  elevado
                >
                  <Ionicons
                    name={enfocada ? def.iconoActivo : def.icono}
                    size={tamanoIcono.normal}
                    color={colores.texto}
                    accessible={false}
                  />
                </Hexagono>
              ) : (
                <Ionicons
                  name={enfocada ? def.iconoActivo : def.icono}
                  size={tamanoIcono.normal}
                  color={enfocada ? colores.primario : colores.textoSuave}
                  accessible={false}
                />
              )}
              <Texto
                variante="etiqueta"
                tono={enfocada ? 'primario' : 'suave'}
                centrado
                numberOfLines={1}
                style={[
                  enfocada ? estilos.textoActivo : estilos.textoInactivo,
                  { fontSize: tamanoLetra },
                ]}
                escalaMaxima={1}
              >
                {titulo}
              </Texto>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  raiz: {
    backgroundColor: colores.fondo,
    borderTopWidth: grosorBorde.fino,
    borderTopColor: colores.borde,
  },
  fila: { flexDirection: 'row', alignItems: 'flex-end' },
  pestana: {
    flex: 1,
    minHeight: tactilMinimo,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: espaciado.xs,
    paddingVertical: espaciado.sm,
    paddingHorizontal: espaciado.xs,
  },
  textoActivo: { fontWeight: '700' },
  textoInactivo: { fontWeight: '400' },
});
