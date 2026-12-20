import { useTraduccion } from '@/idiomas/Idioma';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { colores, espaciado } from '@/tema';
import { Texto } from './Texto';

export type PropsCargando = {
  texto?: string;
};

export function Cargando({ texto = 'Cargando…' }: PropsCargando) {
  const traducir = useTraduccion();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={traducir(texto)}
      accessibilityLiveRegion="polite"
      style={estilos.caja}
    >
      <ActivityIndicator size="large" color={colores.primario} />
      <Texto tono="suave" centrado>
        {texto}
      </Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaciado.md,
    padding: espaciado.lg,
  },
});
