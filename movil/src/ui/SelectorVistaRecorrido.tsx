import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  colores,
  escalaTextoUnaColumna,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
} from '@/tema';
import { Texto } from './Texto';

const vistas = [
  { nombre: 'Mapa', icono: 'map-outline', iconoActivo: 'map' },
  { nombre: 'Estaciones', icono: 'list-outline', iconoActivo: 'list' },
] as const;

export type VistaRecorrido = (typeof vistas)[number]['nombre'];

type Props = {
  vista: VistaRecorrido;
  onSeleccionar: (vista: VistaRecorrido) => void;
};

export function SelectorVistaRecorrido({ vista, onSeleccionar }: Props) {
  const traducir = useTraduccion();
  const { fontScale } = useWindowDimensions();
  const enColumna = fontScale >= escalaTextoUnaColumna;
  return (
    <View accessibilityRole="tablist" style={[estilos.selector, enColumna && estilos.columna]}>
      {vistas.map(({ nombre, icono, iconoActivo }) => {
        const activa = vista === nombre;
        return (
          <Pressable
            key={nombre}
            accessibilityRole="tab"
            accessibilityLabel={traducir(nombre)}
            accessibilityState={{ selected: activa }}
            onPress={() => onSeleccionar(nombre)}
            style={({ pressed }) => [
              estilos.pestana,
              !enColumna && estilos.mitad,
              activa && estilos.activa,
              pressed && estilos.presionada,
            ]}
          >
            <Ionicons
              name={activa ? iconoActivo : icono}
              size={tamanoIcono.normal}
              color={activa ? colores.primarioTexto : colores.texto}
              accessible={false}
            />
            <Texto
              variante={activa ? 'chipSeleccionado' : 'chip'}
              tono={activa ? 'sobrePrimario' : 'normal'}
              centrado
              style={estilos.etiqueta}
            >
              {nombre}
            </Texto>
          </Pressable>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  selector: {
    flexDirection: 'row',
    borderWidth: grosorBorde.fino,
    borderColor: colores.textoSuave,
    borderRadius: radio.lg,
    backgroundColor: colores.superficie,
  },
  columna: { flexDirection: 'column' },
  mitad: { flex: 1 },
  pestana: {
    minWidth: tactilMinimo,
    minHeight: tactilMinimo,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaciado.xs,
    paddingHorizontal: espaciado.sm,
    paddingVertical: espaciado.sm,
    borderRadius: radio.lg,
  },
  activa: { backgroundColor: colores.primario },
  presionada: { opacity: opacidad.presionado },
  etiqueta: { flexShrink: 1 },
});
