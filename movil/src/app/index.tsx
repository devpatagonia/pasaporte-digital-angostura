import { Redirect } from 'expo-router';

import { useDatos } from '@/datos/expo/ProveedorDatos';

// Sin sesión → Bienvenida; sesión sin decisión de datos (p. ej. cierre en el aviso) → Aviso; si no → Mapa.
export default function Inicio() {
  const { sesion } = useDatos();
  if (sesion === null) return <Redirect href="/bienvenida" />;
  if (sesion.consentimiento === null) return <Redirect href="/aviso-datos" />;
  return <Redirect href="/mapa" />;
}
