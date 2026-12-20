import { useTraduccion } from '@/idiomas/Idioma';
import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';
import { altoBoton, colores, radio } from '@/tema';

export function MiniaturaAsistente({ uri, testID }: { uri: string; testID: string }) {
  const traducir = useTraduccion();
  return (
    <Image
      testID={testID}
      accessible
      accessibilityRole="image"
      accessibilityLabel={traducir('Imagen adjunta')}
      source={{ uri }}
      cachePolicy="none"
      contentFit="contain"
      style={estilos.imagen}
    />
  );
}

const estilos = StyleSheet.create({
  imagen: {
    width: altoBoton * 1.5,
    height: altoBoton * 1.5,
    borderRadius: radio.sm,
    backgroundColor: colores.superficie,
  },
});
