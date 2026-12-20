import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, escalaMaximaDisplay, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { Chip } from './Chip';
import { Hexagono } from './Hexagono';
import type { FuenteImagenVista } from './ImagenContenido';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';

export type GrupoVista = 'flora' | 'fauna';

/**
 * Especie tal como la muestra la Colección. La pantalla la arma desde `coleccionSesion`:
 * - Por descubrir: solo grupo y `estacion` (orden de la primera estación donde aparece); nunca su nombre.
 */
export type EspecieVista =
  | {
      id: number;
      grupo: GrupoVista | null;
      descubierta: true;
      nombre: string;
      cientifico: string;
      /**
       * Foto local ya resuelta (descargada o empaquetada) para la miniatura; null u omitida = ícono del
       * grupo. El crédito de la foto se muestra en la Ficha, junto a la imagen grande.
       */
      imagen?: FuenteImagenVista | null;
    }
  | {
      id: number;
      grupo: GrupoVista | null;
      descubierta: false;
      /** Orden de la estación que hay que visitar; null si la especie no está en ninguna (no debería). */
      estacion: number | null;
    };

export const NOMBRE_GRUPO: Record<GrupoVista, string> = { flora: 'Flora', fauna: 'Fauna' };

const ICONO_GRUPO = {
  flora: { icono: 'leaf', relleno: 'flora', color: colores.texto }, // oscuro sobre verde
  fauna: { icono: 'paw', relleno: 'fauna', color: colores.primarioTexto }, // blanco sobre azul
} as const;
// Sin grupo (contenido anterior a la migración 002): ojo blanco sobre azul.
const ICONO_SIN_GRUPO = {
  icono: 'eye-outline',
  relleno: 'primario',
  color: colores.primarioTexto,
} as const;

/**
 * Hexágono de una especie descubierta sin imagen: hoja (flora) u huella (fauna), con el ícono oscuro sobre
 * verde y blanco sobre azul (nunca blanco sobre verde). Lo comparten la Colección y la Ficha.
 */
export function iconoGrupo(grupo: GrupoVista | null) {
  return grupo ? ICONO_GRUPO[grupo] : ICONO_SIN_GRUPO;
}

export const TEXTO_POR_DESCUBRIR = 'Por descubrir';
export const PISTA_ABRE_FICHA = 'Abre la ficha';

/** «Visita la estación 04»: número con dos cifras y espacio sin corte (el número no queda solo en otra línea). */
export function textoVisitaEstacion(orden: number): string {
  return `Visita la estación\u00A0${String(orden).padStart(2, '0')}`;
}

/**
 * Lectura de la tarjeta para TalkBack/VoiceOver. Sin grupo (contenido anterior a la migración 002) se
 * omite el grupo. Descubierta: «Especie 3, Genus species3, flora, descubierta». Por descubrir: «Especie por
 * descubrir, flora, visita la estación 2» (sin ningún dato de la especie).
 */
export function etiquetaEspecie(especie: EspecieVista): string {
  const grupo = especie.grupo ? [especie.grupo] : [];
  if (especie.descubierta) {
    return [especie.nombre, especie.cientifico, ...grupo, 'descubierta'].join(', ');
  }
  const visita = especie.estacion !== null ? [`visita la estación ${especie.estacion}`] : [];
  return ['Especie por descubrir', ...grupo, ...visita].join(', ');
}

export type PropsTarjetaColeccion = {
  especie: EspecieVista;
  /**
   * Abre la ficha. Solo se usa si la especie está descubierta: una por descubrir nunca es tocable (no
   * tiene ficha que mostrar).
   */
  onAbrir?: () => void;
  testID?: string;
};

/**
 * Tarjeta de la cuadrícula de la Colección (07). Descubierta: miniatura con la foto de la especie recortada
 * en hexágono grande (o, sin foto, hexágono con hoja para flora o huella para fauna), nombre común y
 * científico en cursiva, y es tocable (abre la Ficha). La foto es decorativa: la tarjeta ya se lee por su
 * nombre.
 * Por descubrir: hexágono punteado con «?», «Por descubrir» y la estación que hay que visitar; no se toca.
 */
export function TarjetaColeccion({ especie, onAbrir, testID }: PropsTarjetaColeccion) {
  const traducir = useTraduccion();
  const etiqueta = etiquetaEspecie(especie);
  const tocable = especie.descubierta && onAbrir !== undefined;
  const icono = iconoGrupo(especie.grupo);
  return (
    <Tarjeta
      testID={testID}
      style={estilos.tarjeta}
      onPress={tocable ? onAbrir : undefined}
      accessibilityLabel={tocable ? etiqueta : undefined}
      accessibilityHint={tocable ? PISTA_ABRE_FICHA : undefined}
    >
      {/* Si la tarjeta es botón, ella lleva la etiqueta; si no, este bloque se lee como uno solo. */}
      <View
        accessible={!tocable}
        accessibilityLabel={traducir(tocable ? undefined : etiqueta)}
        style={estilos.relleno}
      >
        <View style={estilos.banda}>
          {especie.grupo ? <Chip texto={NOMBRE_GRUPO[especie.grupo]} /> : null}
          <View style={estilos.centro}>
            {especie.descubierta && especie.imagen ? (
              <Hexagono
                testID="coleccion-hex-foto"
                tamano="grande"
                relleno="superficie"
                borde="borde"
                imagen={especie.imagen}
                elevado
              />
            ) : especie.descubierta ? (
              <Hexagono
                testID="coleccion-hex-descubierta"
                tamano="mediano"
                relleno={icono.relleno}
                elevado
              >
                <Ionicons
                  name={icono.icono}
                  size={tamanoIcono.grande}
                  color={icono.color}
                  accessible={false}
                />
              </Hexagono>
            ) : (
              <Hexagono
                testID="coleccion-hex-por-descubrir"
                tamano="mediano"
                relleno="fondo"
                borde="textoSuave"
                grosor="grueso"
                punteado
              >
                <Texto variante="cifra" tono="suave" escalaMaxima={escalaMaximaDisplay}>
                  ?
                </Texto>
              </Hexagono>
            )}
          </View>
        </View>
        <View style={estilos.cuerpo}>
          {especie.descubierta ? (
            <>
              <Texto variante="subtitulo">{especie.nombre}</Texto>
              <Texto tono="suave" style={estilos.cursiva}>
                {especie.cientifico}
              </Texto>
            </>
          ) : (
            <>
              <Texto variante="subtitulo">{TEXTO_POR_DESCUBRIR}</Texto>
              {especie.estacion !== null ? (
                <Texto tono="suave">{textoVisitaEstacion(especie.estacion)}</Texto>
              ) : null}
            </>
          )}
        </View>
      </View>
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  // La tarjeta no recorta (overflow) para no perder la sombra en iOS: la banda lleva sus propias esquinas.
  tarjeta: { flex: 1, padding: 0 },
  relleno: { flex: 1 },
  banda: {
    gap: espaciado.sm,
    padding: espaciado.sm,
    paddingBottom: espaciado.md,
    backgroundColor: colores.superficie,
    borderTopLeftRadius: radio.lg,
    borderTopRightRadius: radio.lg,
    borderBottomWidth: grosorBorde.fino,
    borderBottomColor: colores.borde,
  },
  centro: { alignItems: 'center' },
  cuerpo: { gap: espaciado.xs, padding: espaciado.md },
  cursiva: { fontStyle: 'italic' },
});
