import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet } from 'react-native';

import { IMAGENES_GUIAS } from '@/datos/imagenesGuias.generado';
import { buscarGuia } from '@/dominio/guias/todas';
import { EstadoVacio, Pantalla, VistaGuiaEstacion } from '@/ui';

/**
 * Guía de una estación (`/guia-estacion/agua`). Contenido local de consulta, sin conexión; no exige sesión porque no
 * registra nada del visitante ni cuenta para el pasaporte.
 */
export default function GuiaDeEstacion() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const guia = typeof id === 'string' ? buscarGuia(id) : null;
  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/mapa');
  };

  if (guia === null) {
    return (
      <Pantalla testID="pantalla-guia-estacion" contenidoStyle={estilos.centrado}>
        <EstadoVacio
          testID="guia-inexistente"
          icono="search-outline"
          titulo="No encontramos esa guía"
          mensaje="Puede que el enlace no corresponda a una guía de la aplicación."
          accion={{ titulo: 'Volver', icono: 'arrow-back', onPress: volver }}
        />
      </Pantalla>
    );
  }
  return (
    <VistaGuiaEstacion
      testID="pantalla-guia-estacion"
      guia={guia}
      imagenes={IMAGENES_GUIAS}
      onAbrirEntrada={(codigo) =>
        router.push({ pathname: '/guia-estacion/[id]/[codigo]', params: { id: guia.id, codigo } })
      }
      onAtras={volver}
    />
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
});
