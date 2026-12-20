import { useEffect, useState } from 'react';
import { leerIdioma, ProveedorIdioma } from '@/idiomas/Idioma';
import type { Idioma } from '@/idiomas/traduccion';
import { Stack } from 'expo-router';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { Oswald_600SemiBold, Oswald_700Bold } from '@expo-google-fonts/oswald';

import { ProveedorDatos } from '@/datos/expo/ProveedorDatos';
import { colores, familiaOswald } from '@/tema';
import { AsistenteFlotante, ProveedorNotificaciones, useReducirMovimiento } from '@/ui';

// El splash sigue visible hasta que Oswald termine de cargar (o falle).
SplashScreen.preventAutoHideAsync().catch(() => {});

export default function LayoutRaiz() {
  const [cargadas, errorFuentes] = useFonts({
    [familiaOswald.semibold]: Oswald_600SemiBold,
    [familiaOswald.bold]: Oswald_700Bold,
  });
  const [inicial, setInicial] = useState<Idioma | null>(null);
  useEffect(() => {
    void leerIdioma().then(setInicial);
  }, []);
  const listas = (cargadas || errorFuentes !== null) && inicial !== null;
  // Transiciones entre pantallas (Fase 4b, M3): deslizamiento lateral; con «reducir movimiento» (o mientras
  // se consulta) solo un fundido, sin desplazamiento.
  const reducirMovimiento = useReducirMovimiento();
  const conMovimiento = reducirMovimiento === false;

  useEffect(() => {
    // Si Oswald falla, la app sigue con la fuente del sistema.
    if (listas) SplashScreen.hideAsync().catch(() => {});
  }, [listas]);

  if (!listas) return null;

  return (
    <ProveedorIdioma inicial={inicial}>
      <ProveedorDatos>
        {/* Confirmaciones flotantes (toast) sobre todas las pantallas: fuera del Stack, para que sigan
          visibles aunque la pantalla que las pidió navegue a otra (p. ej. tras borrar la visita). */}
        <ProveedorNotificaciones>
          <StatusBar style="dark" />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colores.fondo },
              animation: conMovimiento ? 'ios_from_right' : 'fade',
            }}
          >
            {/* El diploma sube desde abajo, como una tarjeta que se entrega. */}
            <Stack.Screen
              name="diploma"
              options={{ animation: conMovimiento ? 'fade_from_bottom' : 'fade' }}
            />
          </Stack>
          {/* Asistente del Centro (chat con internet): burbuja flotante solo si EXPO_PUBLIC_CHAT_ACTIVO=1. */}
          <AsistenteFlotante />
        </ProveedorNotificaciones>
      </ProveedorDatos>
    </ProveedorIdioma>
  );
}
