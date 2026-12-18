import { Linking } from 'react-native';
import { useRouter } from 'expo-router';

import { VistaGuiaServicios } from '@/ui';

/**
 * Guía de servicios del destino (alojamiento, comida, guías, transporte). Contenido local, sin conexión; no
 * exige sesión porque no registra nada del visitante. Llamar o escribir abre la app del teléfono.
 */
export default function GuiaServicios() {
  const router = useRouter();
  return (
    <VistaGuiaServicios
      testID="pantalla-guia-servicios"
      onAbrirEnlace={(url) => {
        // Sin app de llamadas (p. ej. un iPad sin telefonía) no pasa nada: el número queda a la vista.
        Linking.openURL(url).catch(() => {});
      }}
      onAtras={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/mapa');
      }}
    />
  );
}
