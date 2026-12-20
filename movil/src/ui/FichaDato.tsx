import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, Text, View } from 'react-native';
import { colores, espaciado, tipografia } from '@/tema';
import { Texto } from './Texto';
import { useEscalaTextoImagen } from './textoImagen';

export type PropsFichaDato = {
  etiqueta: string;
  /**
   * Solo datos que existen en el contenido (p. ej. cantidad de especies). Una lista se muestra con una
   * línea por elemento (p. ej. las estaciones donde se ve una especie).
   */
  valor: string | number | readonly string[];
  /**
   * Valor de lectura (fuente del sistema, sin tope de escala) en lugar de Oswald: para datos que pueden
   * ser largos, como nombres de estación o un hábitat. Oswald queda para valores cortos y cifras (§3).
   */
  largo?: boolean;
  testID?: string;
};

/** Par «etiqueta / valor» (Especies · 3, Sello · Obtenido). El valor va en Oswald salvo si es largo. */
export function FichaDato({ etiqueta, valor, largo = false, testID }: PropsFichaDato) {
  const traducir = useTraduccion();
  const lineas = typeof valor === 'object' ? valor : [String(valor)];
  // Solo en una copia para imagen (ContextoTextoImagen); en pantalla, undefined (sin tope).
  const escalaImagen = useEscalaTextoImagen();
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={traducir(`${etiqueta}: ${lineas.join(', ')}`)}
      style={estilos.ficha}
    >
      <Texto variante="pequeno" tono="suave">
        {etiqueta}
      </Texto>
      {lineas.map((linea, i) =>
        largo ? (
          <Texto key={`${i}-${linea}`} variante="subtitulo">
            {linea}
          </Texto>
        ) : (
          <Text
            key={`${i}-${linea}`}
            maxFontSizeMultiplier={escalaImagen}
            style={[tipografia.display.pequeno, { color: colores.texto }]}
          >
            {traducir(linea)}
          </Text>
        ),
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  ficha: { gap: espaciado.xs, flexShrink: 1 },
});
