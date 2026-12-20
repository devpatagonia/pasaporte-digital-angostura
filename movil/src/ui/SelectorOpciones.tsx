import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  colores,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
  tipografia,
} from '@/tema';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type OpcionSelector<T extends string | number> = {
  valor: T;
  texto: string;
  /** Segunda línea pequeña (solo en `lista`), p. ej. «12 preguntas». */
  detalle?: string;
  /** No se puede elegir: candado + borde discontinuo (no solo opacidad) y estado `disabled`. */
  deshabilitada?: boolean;
};

export type PropsSelectorOpciones<T extends string | number> = {
  /** Título visible del grupo; también es el nombre accesible del `radiogroup`. */
  titulo: string;
  opciones: readonly OpcionSelector<T>[];
  seleccionado: T;
  onElegir: (valor: T) => void;
  /** `chips`: opciones cortas en fila que se envuelve (Fácil, 5, 10…) · `lista`: una por fila, a todo el ancho. */
  disposicion?: 'chips' | 'lista';
  testID?: string;
};

export const TEXTO_NO_DISPONIBLE = 'no disponible';

/** Etiqueta accesible: «Estación 3 · Fauna local, 7 preguntas» (+ «, no disponible»). */
export function etiquetaOpcionSelector(opcion: OpcionSelector<string | number>): string {
  return [opcion.texto, opcion.detalle, opcion.deshabilitada ? TEXTO_NO_DISPONIBLE : null]
    .filter(Boolean)
    .join(', ');
}

/**
 * Grupo de opciones de una sola elección (rol `radiogroup`; cada opción rol `radio` con estado `selected`,
 * `checked` y `disabled`). El estado no depende solo del color: la elegida lleva fondo azul, letra más
 * gruesa y ◉; las demás ○; las no disponibles, candado y borde discontinuo. Crece con el texto al 200 %
 * (sin alturas fijas ni `numberOfLines`); los chips pasan a la línea siguiente cuando no caben.
 */
export function SelectorOpciones<T extends string | number>({
  titulo,
  opciones,
  seleccionado,
  onElegir,
  disposicion = 'chips',
  testID,
}: PropsSelectorOpciones<T>) {
  const traducir = useTraduccion();
  const enLista = disposicion === 'lista';
  return (
    <View style={estilos.grupo}>
      <Titulo style={tipografia.subtitulo}>{titulo}</Titulo>
      <View
        testID={testID}
        accessibilityRole="radiogroup"
        accessibilityLabel={traducir(titulo)}
        style={enLista ? estilos.lista : estilos.chips}
      >
        {opciones.map((opcion) => {
          const elegida = opcion.valor === seleccionado;
          const inactiva = opcion.deshabilitada === true;
          const icono = inactiva
            ? 'lock-closed-outline'
            : elegida
              ? 'radio-button-on'
              : 'radio-button-off';
          const colorIcono = elegida
            ? colores.primarioTexto
            : inactiva
              ? colores.textoSuave
              : colores.primario;
          return (
            <Pressable
              key={String(opcion.valor)}
              testID={testID ? `${testID}-${opcion.valor}` : undefined}
              accessibilityRole="radio"
              accessibilityLabel={traducir(etiquetaOpcionSelector(opcion))}
              accessibilityState={{ selected: elegida, checked: elegida, disabled: inactiva }}
              disabled={inactiva}
              onPress={() => onElegir(opcion.valor)}
              style={({ pressed }) => [
                estilos.opcion,
                enLista ? estilos.opcionLista : estilos.opcionChip,
                elegida ? estilos.elegida : inactiva ? estilos.inactiva : estilos.normal,
                pressed && !inactiva && { opacity: opacidad.presionado },
              ]}
            >
              <Ionicons
                name={icono}
                size={tamanoIcono.normal}
                color={colorIcono}
                accessible={false}
              />
              <View style={enLista ? estilos.textosLista : estilos.textosChip}>
                <Texto
                  variante={elegida ? 'chipSeleccionado' : 'chip'}
                  tono={elegida ? 'sobrePrimario' : inactiva ? 'suave' : 'normal'}
                >
                  {opcion.texto}
                </Texto>
                {enLista && opcion.detalle ? (
                  <Texto variante="pequeno" tono={elegida ? 'sobrePrimario' : 'suave'}>
                    {opcion.detalle}
                  </Texto>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  grupo: { gap: espaciado.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.sm },
  lista: { gap: espaciado.sm },
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    minHeight: tactilMinimo,
    minWidth: tactilMinimo,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    // Borde siempre grueso (cambia color y trazo) para que la opción no salte al elegirla.
    borderWidth: grosorBorde.grueso,
  },
  opcionChip: { borderRadius: radio.completo },
  opcionLista: { borderRadius: radio.lg },
  // Borde gris oscuro (no el `borde` claro, 1,5:1): el contorno se ve al sol (≥ 3:1, WCAG 1.4.11).
  normal: { backgroundColor: colores.fondo, borderColor: colores.pendiente },
  // Texto blanco solo sobre azul (5,29:1).
  elegida: { backgroundColor: colores.primario, borderColor: colores.primario },
  // Sin opacidad (bajaría el contraste del texto): candado + borde discontinuo + texto suave.
  inactiva: {
    backgroundColor: colores.superficie,
    borderColor: colores.pendiente,
    borderStyle: 'dashed',
  },
  textosChip: { flexShrink: 1 },
  textosLista: { flex: 1, gap: espaciado.xs },
});
