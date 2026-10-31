import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colores, espaciado, tipografia } from '@/tema';

// [PRUEBA] Pantalla provisional de la etapa 0; la reemplaza Bienvenida en la etapa 1.
export default function Inicio() {
  return (
    <SafeAreaView style={estilos.contenedor}>
      <View style={estilos.centro}>
        <Text accessibilityRole="header" style={estilos.titulo}>
          Pasaporte Digital Angostura
        </Text>
        <Text style={estilos.texto}>[PRUEBA] Etapa 0: proyecto base funcionando.</Text>
      </View>
    </SafeAreaView>
  );
}

const estilos = StyleSheet.create({
  contenedor: { flex: 1, backgroundColor: colores.fondo },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: espaciado.lg },
  titulo: { ...tipografia.titulo, color: colores.texto, textAlign: 'center' },
  texto: { ...tipografia.cuerpo, color: colores.textoSuave, marginTop: espaciado.md },
});
