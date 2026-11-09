import { StyleSheet, Text, View } from 'react-native';
import { colores, espaciado, tipografia } from '@/tema';
import { Texto } from './Texto';

export type PropsFichaDato = {
  etiqueta: string;
  /** Solo datos que existen en el contenido (p. ej. cantidad de especies). */
  valor: string | number;
  testID?: string;
};

/** Par «etiqueta / valor» (Especies · 3, Sello · Obtenido). El valor va en Oswald. */
export function FichaDato({ etiqueta, valor, testID }: PropsFichaDato) {
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={`${etiqueta}: ${valor}`}
      style={estilos.ficha}
    >
      <Texto variante="pequeno" tono="suave">
        {etiqueta}
      </Texto>
      <Text style={[tipografia.display.pequeno, { color: colores.texto }]}>{valor}</Text>
    </View>
  );
}

const estilos = StyleSheet.create({
  ficha: { gap: espaciado.xs, flexShrink: 1 },
});
