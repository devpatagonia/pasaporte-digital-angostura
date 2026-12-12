import type { ComponentProps } from 'react';
import { Tabs } from 'expo-router';

import { colores, duracion } from '@/tema';
import { BarraPestanas, type PropsBarraPestanas } from '@/ui';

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
  return (
    <Tabs
      tabBar={(props) => <BarraPestanas {...adaptar(props)} />}
      screenOptions={{
        headerShown: false,
        // Con el teclado abierto la barra se oculta (la honra BarraPestanas) para no tapar el campo de Escanear.
        tabBarHideOnKeyboard: true,
        sceneStyle: { backgroundColor: colores.fondo },
        // Fundido corto al cambiar de pestaña (Fase 4b, M3). Es un fundido, sin desplazamiento: vale también
        // con «reducir movimiento».
        animation: 'fade',
        transitionSpec: { animation: 'timing', config: { duration: duracion.rapida } },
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
