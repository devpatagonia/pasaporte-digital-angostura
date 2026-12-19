import { StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { IMAGENES_AVES } from '@/datos/imagenesAves.generado';
import { buscarAve } from '@/dominio/guiaAves';
import { EstadoVacio, Pantalla, VistaFichaAve } from '@/ui';

/** Ficha de un ave de la Guía de aves del embalse (`/ave/AVE-001`). Contenido local, sin conexión. */
export default function FichaAve() {
  const router = useRouter();
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const ave = typeof codigo === 'string' ? buscarAve(codigo) : null;

  // Vuelve a la guía; si se entró directo, abre la guía.
  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/guia-aves');
  };

  if (ave === null) {
    return (
      <Pantalla testID="pantalla-ave" contenidoStyle={estilos.centrado}>
        <EstadoVacio
          testID="ave-inexistente"
          icono="search-outline"
          titulo="No encontramos esa ave"
          mensaje="Puede que el enlace no corresponda a la guía de aves."
          accion={{ titulo: 'Volver', icono: 'arrow-back', onPress: volver }}
        />
      </Pantalla>
    );
  }

  return (
    <VistaFichaAve
      testID="pantalla-ave"
      ave={ave}
      imagen={IMAGENES_AVES[ave.codigo] ?? null}
      onAtras={volver}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
});
