import { StyleSheet } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { espaciado } from '@/tema';
import { Boton, Pantalla, Texto, Titulo } from '@/ui';

// [PRUEBA] Ruta provisional: el contenido de la estación (HU05) llega en la parte 3c.
export default function Estacion() {
  const { codigo } = useLocalSearchParams<{ codigo: string }>();
  const router = useRouter();

  // Toda acción con botón visible (07_diseno_ui.md §7): vuelve al mapa aunque se haya entrado directo.
  const volver = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/mapa');
  };

  return (
    <Pantalla testID="pantalla-estacion" contenidoStyle={estilos.contenido}>
      <Titulo display="mediano">{codigo ?? ''}</Titulo>
      <Texto>[PRUEBA] Aquí irá la estación; es la parte 3c.</Texto>
      <Boton titulo="Volver al mapa" variante="secundario" icono="arrow-back" onPress={volver} />
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espaciado.md },
});
