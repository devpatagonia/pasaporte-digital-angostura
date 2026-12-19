import type { ComponentProps } from 'react';
import { Easing, useWindowDimensions } from 'react-native';
import { Tabs } from 'expo-router';

import { colores, duracion } from '@/tema';
import { BarraPestanas, useReducirMovimiento, type PropsBarraPestanas } from '@/ui';

type PropsTabBar = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

// Expo Router entrega `emitter` y `navigateToTab`; `BarraPestanas` espera la forma `navigation.emit/navigate`.
function adaptar({ state, descriptors, emitter, navigateToTab }: PropsTabBar): PropsBarraPestanas {
  return {
    state,
    descriptors,
    navigation: {
      emit: (evento) => emitter.emit(evento),
      navigate: (nombre) => {
        const ruta = state.routes.find((r) => r.name === nombre);
        if (ruta) navigateToTab(ruta.key);
      },
    },
  };
}

// Barra inferior de 5 pestañas (Mapa, Colección, Escanear, Pasaporte, Ajustes). `BarraPestanas` solo
// dibuja las rutas de `PESTANAS`; cualquier otra ruta dentro de `(tabs)` queda fuera de la barra.
export default function LayoutPestanas() {
  // null (consultando) cuenta como «reducir»: sin movimiento hasta saberlo.
  const reducir = useReducirMovimiento() !== false;
  const { width: ancho } = useWindowDimensions();
  return (
    <Tabs
      tabBar={(props) => <BarraPestanas {...adaptar(props)} />}
      screenOptions={{
        headerShown: false,
        // Con el teclado abierto la barra se oculta (la honra BarraPestanas) para no tapar el campo de Escanear.
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: colores.fondo },
        // Las pestañas se deslizan de lado a lado a pantalla completa, sin opacidad; con «reducir movimiento»
        // cambian al instante. Los presets `fade` y `shift` mezclan las dos pestañas semitransparentes: en Android
        // la pestaña anterior y las sombras (`elevation`) de sus tarjetas quedaban visibles sobre la nueva
        // («pantalla fantasma», visto en un teléfono real el 19/12/2026). Cada escena es opaca (`sceneStyle`), así
        // que en el deslizamiento nunca se ven dos pestañas superpuestas.
        animation: reducir ? 'none' : 'shift',
        ...(reducir
          ? {}
          : {
              sceneStyleInterpolator: ({ current }) => ({
                sceneStyle: {
                  transform: [
                    {
                      translateX: current.progress.interpolate({
                        inputRange: [-1, 0, 1],
                        outputRange: [-ancho, 0, ancho],
                      }),
                    },
                  ],
                },
              }),
              transitionSpec: {
                animation: 'timing',
                config: { duration: duracion.media, easing: Easing.out(Easing.cubic) },
              },
            }),
      }}
    >
      <Tabs.Screen name="mapa" options={{ title: 'Mapa' }} />
      <Tabs.Screen name="coleccion" options={{ title: 'Colección' }} />
      <Tabs.Screen name="escanear" options={{ title: 'Escanear' }} />
      <Tabs.Screen name="pasaporte" options={{ title: 'Pasaporte' }} />
      <Tabs.Screen name="ajustes" options={{ title: 'Ajustes' }} />
    </Tabs>
  );
}
