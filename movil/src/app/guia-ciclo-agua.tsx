import { useRouter } from 'expo-router';

import { IMAGENES_CICLO_AGUA } from '@/datos/imagenesCicloAgua';
import { VistaGuiaCicloAgua } from '@/ui';

/**
 * Guía del ciclo del agua en la cuenca del Biobío (estación 1). Contenido local de consulta, sin conexión; no exige
 * sesión porque no registra nada del visitante ni cuenta para el pasaporte.
 */
export default function GuiaCicloAgua() {
  const router = useRouter();
  return (
    <VistaGuiaCicloAgua
      testID="pantalla-guia-ciclo"
      imagenes={IMAGENES_CICLO_AGUA}
      onAbrirEtapa={(codigo) =>
        router.push({ pathname: '/ciclo-agua/[codigo]', params: { codigo } })
      }
      onAtras={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/mapa');
      }}
    />
  );
}
