import { Linking, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { IMAGENES_CICLO_AGUA } from '@/datos/imagenesCicloAgua';
import { buscarEtapaCiclo } from '@/dominio/guiaCicloAgua';
import { EstadoVacio, Pantalla, VistaEtapaCiclo } from '@/ui';

/** Ficha de una etapa de la Guía del ciclo del agua (`/ciclo-agua/CICLO-01`). Contenido local, sin conexión. */
export default function FichaEtapaCiclo() {
  const router = useRouter();
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const etapa = typeof codigo === 'string' ? buscarEtapaCiclo(codigo) : null;

  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/guia-ciclo-agua');
  };

  if (etapa === null) {
    return (
      <Pantalla testID="pantalla-etapa-ciclo" contenidoStyle={estilos.centrado}>
        <EstadoVacio
          testID="etapa-inexistente"
          icono="search-outline"
          titulo="No encontramos esa etapa"
          mensaje="Puede que el enlace no corresponda a la guía del ciclo del agua."
          accion={{ titulo: 'Volver', icono: 'arrow-back', onPress: volver }}
        />
      </Pantalla>
    );
  }

  return (
    <VistaEtapaCiclo
      testID="pantalla-etapa-ciclo"
      etapa={etapa}
      imagen={IMAGENES_CICLO_AGUA[etapa.codigo] ?? null}
      // La siguiente etapa reemplaza a la actual: «Volver» regresa a la lista, no recorre todo el ciclo.
      onAbrirEtapa={(siguiente) =>
        router.replace({ pathname: '/ciclo-agua/[codigo]', params: { codigo: siguiente } })
      }
      onAbrirEnlace={(url) => void Linking.openURL(url)}
      onAtras={volver}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
});
