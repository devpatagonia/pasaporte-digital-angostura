import { useRouter } from 'expo-router';

import { IMAGENES_AVES } from '@/datos/imagenesAves.generado';
import { VistaGuiaAves } from '@/ui';

/**
 * Guía de aves del embalse (100 especies de la 1ª Guía de Aves, Colbún 2023). Contenido local de consulta, sin
 * conexión; no exige sesión porque no registra nada del visitante ni cuenta para el pasaporte.
 */
export default function GuiaAves() {
  const router = useRouter();
  return (
    <VistaGuiaAves
      testID="pantalla-guia-aves"
      imagenes={IMAGENES_AVES}
      onAbrirAve={(codigo) => router.push({ pathname: '/ave/[codigo]', params: { codigo } })}
      onAtras={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/coleccion');
      }}
    />
  );
}
