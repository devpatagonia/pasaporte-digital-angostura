import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Oswald_600SemiBold, Oswald_700Bold } from '@expo-google-fonts/oswald';

import { ProveedorDatos } from '@/datos/expo/ProveedorDatos';
import { colores, familiaOswald } from '@/tema';

// El splash sigue visible hasta que Oswald termine de cargar (o falle).
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function LayoutRaiz() {
  const [cargadas, errorFuentes] = useFonts({
    [familiaOswald.semibold]: Oswald_600SemiBold,
    [familiaOswald.bold]: Oswald_700Bold,
  });
  const listas = cargadas || errorFuentes !== null;

  useEffect(() => {
    // Si Oswald falla, la app sigue con la fuente del sistema.
    if (listas) SplashScreen.hideAsync().catch(() => {});
  }, [listas]);

  if (!listas) return null;

  return (
    <ProveedorDatos>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colores.fondo },
        }}
      />
    </ProveedorDatos>
  );
}
