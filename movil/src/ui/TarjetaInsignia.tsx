import type { Ref } from 'react';
import { StyleSheet, View, type HostInstance } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { anchoTarjetaInsignia, colores, espaciado, tamanoIcono, type NombreColor } from '@/tema';
import { Hexagono, type TamanoHexagono } from './Hexagono';
import { colorSello } from './SelloPasaporte';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';

/** Una insignia tal como la muestra el Pasaporte (sale de `insigniasSesion`, sin rankings: RN07). */
export type InsigniaTarjetaVista = {
  id: number;
  nombre: string;
  descripcion: string;
  /** «Visita 3 estaciones» (del dominio). */
  condicion: string;
  progreso: number;
  umbral: number;
  obtenida: boolean;
  /** Hora del dispositivo (ISO 8601) en que se obtuvo; null si no está obtenida. */
  obtenidaEn: string | null;
  /** Familia de la regla: elige el ícono del hexágono. Sin ella, la cinta de siempre. */
  familia?: FamiliaInsignia;
};

/** Familias de insignias (RN07): cada una con su ícono, para que se distingan de un vistazo. */
export type FamiliaInsignia = 'recorrido' | 'naturaleza' | 'desafios' | 'travesia' | 'plumas';

const ICONOS_FAMILIA: Record<
  FamiliaInsignia,
  { lleno: keyof typeof Ionicons.glyphMap; contorno: keyof typeof Ionicons.glyphMap }
> = {
  recorrido: { lleno: 'footsteps', contorno: 'footsteps-outline' },
  naturaleza: { lleno: 'leaf', contorno: 'leaf-outline' },
  desafios: { lleno: 'bulb', contorno: 'bulb-outline' },
  travesia: { lleno: 'boat', contorno: 'boat-outline' },
  plumas: { lleno: 'sparkles', contorno: 'sparkles-outline' },
};

const ORDEN_FAMILIAS: readonly (FamiliaInsignia | undefined)[] = [
  'recorrido',
  'naturaleza',
  'desafios',
  'travesia',
  'plumas',
  undefined,
];

/**
 * Orden de las insignias en el Pasaporte: por familia (Recorrido, Naturaleza, Desafíos, Travesía, Plumas) y,
 * dentro de cada una, de la más fácil (meta menor) a la más difícil. Una familia desconocida va al final.
 * No cambia los códigos ni el contenido: solo cómo se muestra. Devuelve una lista nueva.
 */
export function ordenarInsignias<T extends Pick<InsigniaTarjetaVista, 'id' | 'umbral' | 'familia'>>(
  insignias: readonly T[],
): T[] {
  const lugar = (i: T) => ORDEN_FAMILIAS.indexOf(i.familia);
  return [...insignias].sort((a, b) => lugar(a) - lugar(b) || a.umbral - b.umbral || a.id - b.id);
}

/** Familia según el tipo de regla del contenido; un tipo desconocido no tiene familia (cinta). */
export function familiaInsignia(tipoRegla: string): FamiliaInsignia | undefined {
  switch (tipoRegla) {
    case 'estaciones_visitadas':
    case 'recorrido_completo':
      return 'recorrido';
    case 'especies_descubiertas':
      return 'naturaleza';
    case 'desafios_respondidos':
      return 'desafios';
    case 'rondas_superadas':
      return 'travesia';
    case 'plumas_obtenidas':
      return 'plumas';
    default:
      return undefined;
  }
}

export const TEXTO_OBTENIDA = 'Obtenida';
export const TEXTO_POR_OBTENER = 'Por obtener';
export const PISTA_INSIGNIA = 'Abre el detalle de la insignia';

/** Avance acotado entre 0 y la meta (nunca «5 de 3»). */
export function progresoAcotado({
  progreso,
  umbral,
}: Pick<InsigniaTarjetaVista, 'progreso' | 'umbral'>) {
  const meta = Math.max(0, Math.floor(umbral));
  return { actual: Math.min(meta, Math.max(0, Math.floor(progreso))), meta };
}

/** «2 de 3». */
export function textoProgresoInsignia(insignia: Pick<InsigniaTarjetaVista, 'progreso' | 'umbral'>) {
  const { actual, meta } = progresoAcotado(insignia);
  return `${actual} de ${meta}`;
}

/** «Primeros pasos, Por obtener, 2 de 3, Visita 3 estaciones». */
export function etiquetaInsignia(insignia: InsigniaTarjetaVista): string {
  const estado = insignia.obtenida ? TEXTO_OBTENIDA : TEXTO_POR_OBTENER;
  return `${insignia.nombre}, ${estado}, ${textoProgresoInsignia(insignia)}, ${insignia.condicion}`;
}

type Apariencia = {
  relleno: NombreColor;
  borde?: NombreColor;
  punteado: boolean;
  elevado: boolean;
  icono: keyof typeof Ionicons.glyphMap;
  colorIcono: NombreColor;
};

/**
 * Hexágono de la insignia. Obtenida: color de la paleta (el mismo orden de los sellos; ícono blanco solo
 * sobre azul) con la sombra de forma. Por obtener: blanco con contorno discontinuo `pendiente` (7,8:1,
 * cumple el 3:1 de WCAG 1.4.11; `borde` no llega) e ícono de contorno. El estado además va en texto.
 */
export function aparienciaInsignia(
  obtenida: boolean,
  posicion: number,
  familia?: FamiliaInsignia,
): Apariencia {
  const iconos = familia
    ? ICONOS_FAMILIA[familia]
    : { lleno: 'ribbon', contorno: 'ribbon-outline' };
  if (!obtenida) {
    return {
      relleno: 'fondo',
      borde: 'pendiente',
      punteado: true,
      elevado: false,
      icono: iconos.contorno as keyof typeof Ionicons.glyphMap,
      colorIcono: 'textoSuave',
    };
  }
  const color = colorSello(posicion);
  return {
    relleno: color.relleno,
    punteado: false,
    elevado: true,
    icono: iconos.lleno as keyof typeof Ionicons.glyphMap,
    colorIcono: color.texto,
  };
}

export type PropsHexagonoInsignia = {
  obtenida: boolean;
  /** Posición en la lista (1, 2, 3…): elige el color de la paleta, estable para cada insignia. */
  posicion: number;
  tamano: TamanoHexagono;
  familia?: FamiliaInsignia;
  testID?: string;
};

/** Hexágono decorativo de una insignia (lo describe la tarjeta o el modal que lo contiene). */
export function HexagonoInsignia({
  obtenida,
  posicion,
  tamano,
  familia,
  testID,
}: PropsHexagonoInsignia) {
  const a = aparienciaInsignia(obtenida, posicion, familia);
  const icono =
    tamano === 'grande' || tamano === 'mediano' ? tamanoIcono.grande : tamanoIcono.normal;
  return (
    <Hexagono
      testID={testID}
      tamano={tamano}
      relleno={a.relleno}
      borde={a.borde}
      grosor="grueso"
      punteado={a.punteado}
      elevado={a.elevado}
    >
      <Ionicons name={a.icono} size={icono} color={colores[a.colorIcono]} accessible={false} />
    </Hexagono>
  );
}

export type PropsEstadoInsignia = { insignia: InsigniaTarjetaVista; centrado?: boolean };

/** Estado en ícono + texto: «✓ Obtenida» o «(candado) Por obtener · 2 de 3» (nunca solo color). */
export function EstadoInsignia({ insignia, centrado = false }: PropsEstadoInsignia) {
  return (
    <View style={[estilos.estado, centrado && estilos.estadoCentrado]}>
      <Ionicons
        name={insignia.obtenida ? 'checkmark-circle' : 'lock-closed-outline'}
        size={tamanoIcono.pequeno}
        color={insignia.obtenida ? colores.completada : colores.textoSuave}
        accessible={false}
      />
      <Texto variante="pequeno" style={estilos.estadoTexto}>
        {insignia.obtenida
          ? TEXTO_OBTENIDA
          : `${TEXTO_POR_OBTENER} · ${textoProgresoInsignia(insignia).replace(/ /g, ' ')}`}
      </Texto>
    </View>
  );
}

export type PropsTarjetaInsignia = {
  insignia: InsigniaTarjetaVista;
  /** Posición en la lista (1, 2, 3…), para el color del hexágono. */
  posicion: number;
  /** `carrusel`: tarjeta angosta y centrada; `lista` (letra grande): fila a todo el ancho. */
  disposicion: 'carrusel' | 'lista';
  onPress: () => void;
  testID?: string;
  /** Para devolverle el foco del lector al cerrar el detalle. */
  ref?: Ref<HostInstance>;
};

/**
 * Tarjeta de una insignia del Pasaporte (HU10). Toda la tarjeta es un botón (≥ 44 × 44) con etiqueta
 * «nombre, estado, progreso, condición» y abre el detalle. Sin rankings ni comparación con otros
 * visitantes (RN07). El alto crece con el texto.
 */
export function TarjetaInsignia({
  insignia,
  posicion,
  disposicion,
  onPress,
  testID,
  ref,
}: PropsTarjetaInsignia) {
  const enLista = disposicion === 'lista';
  return (
    <Tarjeta
      ref={ref}
      testID={testID}
      onPress={onPress}
      accessibilityLabel={etiquetaInsignia(insignia)}
      accessibilityHint={PISTA_INSIGNIA}
      style={enLista ? estilos.tarjetaLista : estilos.tarjetaCarrusel}
    >
      <View style={enLista ? estilos.fila : estilos.columna}>
        <HexagonoInsignia
          testID={testID ? `${testID}-hexagono` : undefined}
          obtenida={insignia.obtenida}
          posicion={posicion}
          familia={insignia.familia}
          tamano={enLista ? 'pequeno' : 'mediano'}
        />
        <View style={enLista ? estilos.textosLista : estilos.textosCarrusel}>
          <Texto variante="boton" centrado={!enLista}>
            {insignia.nombre}
          </Texto>
          <EstadoInsignia insignia={insignia} centrado={!enLista} />
          <Texto variante="pequeno" tono="suave" centrado={!enLista}>
            {insignia.condicion}
          </Texto>
        </View>
        {enLista ? (
          <Ionicons
            name="chevron-forward"
            size={tamanoIcono.normal}
            color={colores.textoSuave}
            accessible={false}
          />
        ) : null}
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjetaCarrusel: { width: anchoTarjetaInsignia },
  tarjetaLista: { paddingVertical: espaciado.sm },
  columna: { alignItems: 'center', gap: espaciado.sm },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  textosCarrusel: { alignSelf: 'stretch', gap: espaciado.xs },
  textosLista: { flex: 1, gap: espaciado.xs },
  estado: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
  estadoCentrado: { justifyContent: 'center' },
  estadoTexto: { flexShrink: 1 },
});
