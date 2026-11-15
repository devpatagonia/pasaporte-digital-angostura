import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, escalaMaximaDisplay, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { Chip } from './Chip';
import { Hexagono } from './Hexagono';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';

export type GrupoVista = 'flora' | 'fauna';

/**
 * Especie tal como la muestra la Colección. La pantalla la arma desde `coleccionSesion`:
 * - `numero`: posición (desde 1) de la especie en la colección COMPLETA de la versión, en el orden de la
 *   consulta (primera estación donde aparece y luego id). No cambia al filtrar ni al descubrir especies.
 * - Por descubrir: solo grupo y `estacion` (orden de la primera estación donde aparece); nunca su nombre.
 */
export type EspecieVista =
  | {
      id: number;
      numero: number;
      grupo: GrupoVista | null;
      descubierta: true;
      nombre: string;
      cientifico: string;
    }
  | {
      id: number;
      numero: number;
      grupo: GrupoVista | null;
      descubierta: false;
      /** Orden de la estación que hay que visitar; null si la especie no está en ninguna (no debería). */
      estacion: number | null;
    };

const NOMBRE_GRUPO: Record<GrupoVista, string> = { flora: 'Flora', fauna: 'Fauna' };

const ICONO_GRUPO = {
  flora: { icono: 'leaf', relleno: 'flora', color: colores.texto }, // oscuro sobre verde
  fauna: { icono: 'paw', relleno: 'fauna', color: colores.primarioTexto }, // blanco sobre azul
} as const;

export const TEXTO_POR_DESCUBRIR = 'Por descubrir';

/** «Visita la estación 04»: número con dos cifras, como en los paneles del recorrido. */
export function textoVisitaEstacion(orden: number): string {
  return `Visita la estación ${String(orden).padStart(2, '0')}`;
}

/**
 * Lectura de la tarjeta para TalkBack/VoiceOver. Sin grupo (contenido anterior a la migración 002) se
 * omite el grupo. Descubierta: «Especie 3, Genus species3, flora, descubierta». Por descubrir: «Especie por
 * descubrir, flora, visita la estación 2» (sin ningún dato de la especie).
 */
export function etiquetaEspecie(especie: EspecieVista): string {
  const grupo = especie.grupo ? [especie.grupo] : [];
  if (especie.descubierta) {
    return [`Especie ${especie.numero}`, especie.cientifico, ...grupo, 'descubierta'].join(', ');
  }
  const visita = especie.estacion !== null ? [`visita la estación ${especie.estacion}`] : [];
  return ['Especie por descubrir', ...grupo, ...visita].join(', ');
}

export type PropsTarjetaColeccion = {
  especie: EspecieVista;
  testID?: string;
};

/**
 * Tarjeta de la cuadrícula de la Colección (07). Descubierta: hexágono con ícono de hoja (flora) o huella
 * (fauna) mientras no haya imágenes, nombre común y científico en cursiva. Por descubrir: hexágono punteado
 * con «?», «Por descubrir» y la estación que hay que visitar. Todavía NO es tocable (la Ficha llega después).
 */
export function TarjetaColeccion({ especie, testID }: PropsTarjetaColeccion) {
  return (
    <Tarjeta testID={testID} style={estilos.tarjeta}>
      <View accessible accessibilityLabel={etiquetaEspecie(especie)} style={estilos.relleno}>
        <View style={estilos.banda}>
          {especie.grupo ? <Chip texto={NOMBRE_GRUPO[especie.grupo]} /> : null}
          <View style={estilos.centro}>
            {especie.descubierta ? (
              <Hexagono
                testID="coleccion-hex-descubierta"
                tamano="mediano"
                relleno={especie.grupo ? ICONO_GRUPO[especie.grupo].relleno : 'primario'}
                elevado
              >
                <Ionicons
                  name={especie.grupo ? ICONO_GRUPO[especie.grupo].icono : 'eye-outline'}
                  size={tamanoIcono.grande}
                  color={especie.grupo ? ICONO_GRUPO[especie.grupo].color : colores.primarioTexto}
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
