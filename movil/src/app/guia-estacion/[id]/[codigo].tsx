import { Linking, StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { IMAGENES_GUIAS } from '@/datos/imagenesGuias.generado';
import { buscarEntrada } from '@/dominio/guiasEstacion';
import { buscarGuia } from '@/dominio/guias/todas';
import { EstadoVacio, Pantalla, VistaFichaGuia } from '@/ui';

/** Ficha de una entrada de guía (`/guia-estacion/agua/CICLO-01`). Contenido local, sin conexión. */
export default function FichaDeGuia() {
  const router = useRouter();
  const { id, codigo } = useLocalSearchParams<{ id: string; codigo: string }>();
  const guia = typeof id === 'string' ? buscarGuia(id) : null;
  const entrada = guia !== null && typeof codigo === 'string' ? buscarEntrada(guia, codigo) : null;

  const volver = () => {
    if (router.canGoBack()) router.back();
    else if (guia !== null)
      router.replace({ pathname: '/guia-estacion/[id]/index', params: { id: guia.id } });
    else router.replace('/mapa');
  };

  if (guia === null || entrada === null) {
    return (
      <Pantalla testID="pantalla-ficha-guia" contenidoStyle={estilos.centrado}>
        <EstadoVacio
          testID="ficha-inexistente"
          icono="search-outline"
          titulo="No encontramos esa ficha"
          mensaje="Puede que el enlace no corresponda a una guía de la aplicación."
          accion={{ titulo: 'Volver', icono: 'arrow-back', onPress: volver }}
        />
      </Pantalla>
    );
  }

  return (
    <VistaFichaGuia
      testID="pantalla-ficha-guia"
      guia={guia}
      entrada={entrada}
      imagen={IMAGENES_GUIAS[entrada.codigo] ?? null}
      // La siguiente etapa reemplaza a la actual: «Volver» regresa a la lista, no recorre todo el ciclo.
      onAbrirEntrada={(siguiente) =>
        router.replace({
          pathname: '/guia-estacion/[id]/[codigo]',
          params: { id: guia.id, codigo: siguiente },
        })
      }
      onAbrirEnlace={(url) => void Linking.openURL(url)}
      onAtras={volver}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
});
