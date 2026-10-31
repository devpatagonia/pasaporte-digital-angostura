import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { ProveedorDatos } from '@/datos/expo/ProveedorDatos';
import { colores } from '@/tema';

export default function LayoutRaiz() {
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
