import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  colores,
  escalaMaximaDisplay,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
  type NombreColor,
} from '@/tema';
import { Hexagono } from './Hexagono';
import { Texto } from './Texto';

/**
 * normal: sin elegir · elegida: marcada antes de confirmar · correcta: la respuesta correcta tras confirmar
 * (se elija o no) · incorrecta: la que eligió el visitante y no era.
 */
export type EstadoOpcion = 'normal' | 'elegida' | 'correcta' | 'incorrecta';

export type PropsOpcionDesafio = {
  /** Letra de la opción (A, B, C…), derivada de su orden. */
  letra: string;
  texto: string;
  estado: EstadoOpcion;
  /** Si se omite o `bloqueada` es true, la opción no responde al toque (p. ej. tras confirmar). */
  onPress?: () => void;
  bloqueada?: boolean;
  /** Ronda del juego: menos relleno vertical (sigue midiendo al menos 44 pt). */
  compacta?: boolean;
  testID?: string;
};

type Definicion = {
  borde: NombreColor;
  rellenoHex: NombreColor;
  /** Color de la letra sobre el hexágono (contraste ≥ 4,5:1 con `rellenoHex`). */
  colorLetra: NombreColor;
  icono?: keyof typeof Ionicons.glyphMap;
  colorIcono?: NombreColor;
  /** Texto del estado bajo la opción: nunca solo color (RNF06). */
  nota?: string;
  colorNota?: NombreColor;
};

export const NOTA_OPCION = {
  elegida: 'Tu elección',
  correcta: 'Correcta',
  incorrecta: 'Tu respuesta',
} as const;

// Texto oscuro sobre naranja y sobre verde complementario; blanco solo sobre `error` (rojo oscuro).
// La nota «Correcta» va en texto oscuro: el verde complementario sobre blanco no llega a 4,5:1.
// El borde de la opción sin elegir es `pendiente` (≥ 3:1 sobre blanco, WCAG 1.4.11): el gris `borde`
// (1,54:1) no basta para ver dónde está el control.
const DEFINICION: Record<EstadoOpcion, Definicion> = {
  normal: { borde: 'pendiente', rellenoHex: 'superficie', colorLetra: 'texto' },
  elegida: {
    borde: 'acento',
    rellenoHex: 'acento',
    colorLetra: 'texto',
    icono: 'radio-button-on',
    colorIcono: 'texto',
    nota: NOTA_OPCION.elegida,
    colorNota: 'texto',
  },
  correcta: {
    borde: 'completada',
    rellenoHex: 'completada',
    colorLetra: 'texto',
    icono: 'checkmark-circle',
    colorIcono: 'completada',
    nota: NOTA_OPCION.correcta,
    colorNota: 'texto',
  },
  incorrecta: {
    borde: 'error',
    rellenoHex: 'error',
    colorLetra: 'primarioTexto',
    icono: 'close-circle',
    colorIcono: 'error',
    nota: NOTA_OPCION.incorrecta,
    colorNota: 'error',
  },
};

/** «A», «B», «C»… a partir del orden 1..n de la opción. */
export function letraOpcion(orden: number): string {
  return String.fromCharCode('A'.charCodeAt(0) + orden - 1);
}

/** Etiqueta accesible: «Opción B: En la arena. Tu respuesta». */
export function etiquetaOpcion(letra: string, texto: string, estado: EstadoOpcion): string {
  const nota = DEFINICION[estado].nota;
  return nota ? `Opción ${letra}: ${texto}. ${nota}` : `Opción ${letra}: ${texto}`;
}

/**
 * Opción de un desafío: letra en hexágono, texto y, según el estado, ícono + texto del estado (✓
 * «Correcta», ✕ «Tu respuesta», ◉ «Tu elección»). Se anuncia como botón de opción (radio). Crece en alto
 * con el texto al 200 % (sin alturas fijas).
 */
export function OpcionDesafio({
  letra,
  texto,
  estado,
  onPress,
  bloqueada = false,
  compacta = false,
  testID,
}: PropsOpcionDesafio) {
  const traducir = useTraduccion();
  const d = DEFINICION[estado];
  const inactiva = bloqueada || onPress === undefined;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityLabel={traducir(etiquetaOpcion(letra, texto, estado))}
      accessibilityState={{ checked: estado === 'elegida', disabled: inactiva }}
      disabled={inactiva}
      onPress={onPress}
      style={({ pressed }) => [
        estilos.opcion,
        compacta && estilos.opcionCompacta,
        { borderColor: colores[d.borde] },
        pressed && !inactiva && { opacity: opacidad.presionado },
      ]}
    >
      <Hexagono tamano="pequeno" relleno={d.rellenoHex}>
        <Texto
          variante="subtitulo"
          escalaMaxima={escalaMaximaDisplay}
          style={{ color: colores[d.colorLetra] }}
        >
          {letra}
        </Texto>
      </Hexagono>
      <View style={estilos.textos}>
        <Texto>{texto}</Texto>
        {d.nota ? (
          <Texto variante="etiqueta" style={{ color: colores[d.colorNota ?? 'texto'] }}>
            {d.nota}
          </Texto>
        ) : null}
      </View>
      {d.icono ? (
        <Ionicons
          testID="opcion-icono"
          name={d.icono}
          size={tamanoIcono.normal}
          color={colores[d.colorIcono ?? 'texto']}
          accessible={false}
        />
      ) : null}
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  // Borde siempre grueso (cambia solo su color) para que la opción no salte al elegirla.
  opcion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.md,
    minHeight: tactilMinimo,
    paddingVertical: espaciado.sm,
    paddingHorizontal: espaciado.md,
    borderRadius: radio.lg,
    borderWidth: grosorBorde.grueso,
    backgroundColor: colores.fondo,
  },
  opcionCompacta: { paddingVertical: espaciado.xs },
  textos: { flex: 1, gap: espaciado.xs },
});
