import { useTraduccion } from '@/idiomas/Idioma';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { Texto } from './Texto';
import { useReducirMovimiento } from './useReducirMovimiento';

/** Relación de aspecto fija según la pantalla (07_diseno_ui.md, decisión 6.2). */
export type RelacionImagen = 'estacion' | 'especie';

/** Fuente local para `expo-image`: archivo descargado (`{ uri }`) o recurso empaquetado (`require`). */
export type FuenteImagenVista = number | { uri: string };

export type DatosImagenVista = {
  /** Fuente local resuelta (`{ uri: 'file://...' }` o `require(...)`); `null` = archivo faltante. */
  fuente: FuenteImagenVista | null;
  textoAlternativo: string;
  origen: string;
  licencia: string;
};

export type PropsImagenContenido = DatosImagenVista & {
  relacion: RelacionImagen;
  testID?: string;
};

export const TEXTO_CARGANDO_IMAGEN = 'Cargando imagen…';
export const TEXTO_IMAGEN_NO_DISPONIBLE = 'Imagen no disponible';
export const TRANSICION_IMAGEN_MS = 200;

const RELACION_ASPECTO: Record<RelacionImagen, number> = {
  estacion: 16 / 9,
  especie: 1,
};

/** Pie de atribución debajo de la imagen, separado de «Fuente:» y ampliable al 200 %. */
export function textoPieImagen(origen: string, licencia: string): string {
  return `Imagen: ${origen} · ${licencia}`;
}

type EstadoImagen = 'cargando' | 'lista' | 'error';
type ClaveFuente = number | string;

function claveFuente(fuente: FuenteImagenVista | null): ClaveFuente | null {
  if (fuente === null) return null;
  return typeof fuente === 'number' ? fuente : fuente.uri;
}

/**
 * Imagen local de contenido (`expo-image`) para Estación (16:9) y Ficha de especie (1:1).
 * Nunca consulta la red; muestra estados de carga y error con ícono + texto (RNF06),
 * expone `accessibilityRole="image"` con `texto_alternativo` al quedar lista (no accesible
 * mientras carga para evitar doble foco en TalkBack), respeta reducir movimiento y presenta
 * no muestra el crédito: origen y licencia se reciben pero no se ven desde el 21/12/2026.
 */
export function ImagenContenido({
  fuente,
  textoAlternativo,
  origen,
  licencia,
  relacion,
  testID = 'imagen-contenido',
}: PropsImagenContenido) {
  const traducir = useTraduccion();
  const reducirMovimiento = useReducirMovimiento();
  const clave = claveFuente(fuente);
  const [registro, setRegistro] = useState<{
    clave: ClaveFuente | null;
    estado: EstadoImagen;
  }>({
    clave,
    estado: clave === null ? 'error' : 'cargando',
  });

  const estado: EstadoImagen =
    clave === null ? 'error' : registro.clave === clave ? registro.estado : 'cargando';
  const lista = estado === 'lista';

  const transicion = reducirMovimiento === false ? TRANSICION_IMAGEN_MS : 0;
  const proporcion = RELACION_ASPECTO[relacion];

  return (
    <View testID={testID} style={estilos.bloque}>
      <View testID={`${testID}-marco`} style={[estilos.marco, { aspectRatio: proporcion }]}>
        {fuente !== null && estado !== 'error' ? (
          <Image
            testID={`${testID}-imagen`}
            source={fuente}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={transicion}
            accessible={lista}
            accessibilityElementsHidden={!lista}
            importantForAccessibility={lista ? 'yes' : 'no'}
            accessibilityRole={lista ? 'image' : undefined}
            accessibilityLabel={traducir(lista ? textoAlternativo : undefined)}
            onLoad={() => setRegistro({ clave, estado: 'lista' })}
            onError={() => setRegistro({ clave, estado: 'error' })}
          />
        ) : null}

        {estado === 'cargando' && fuente !== null ? (
          <View
            testID={`${testID}-carga`}
            style={estilos.superpuesto}
            accessible
            accessibilityLabel={traducir(TEXTO_CARGANDO_IMAGEN)}
          >
            <Ionicons
              testID={`${testID}-carga-icono`}
              name="image-outline"
              size={tamanoIcono.grande}
              color={colores.primario}
              accessible={false}
            />
            <Texto variante="pequeno" tono="suave" style={estilos.textoCentrado}>
              {TEXTO_CARGANDO_IMAGEN}
            </Texto>
          </View>
        ) : null}

        {estado === 'error' || fuente === null ? (
          <View
            testID={`${testID}-error`}
            style={estilos.superpuesto}
            accessible
            accessibilityRole="image"
            accessibilityLabel={traducir(`${textoAlternativo}. ${TEXTO_IMAGEN_NO_DISPONIBLE}`)}
          >
            <Ionicons
              testID={`${testID}-error-icono`}
              name="image-outline"
              size={tamanoIcono.grande}
              color={colores.textoSuave}
              accessible={false}
            />
            <Texto variante="pequeno" tono="suave" style={estilos.textoCentrado}>
              {TEXTO_IMAGEN_NO_DISPONIBLE}
            </Texto>
          </View>
        ) : null}
      </View>
      {/* El crédito «Imagen: autor · licencia» no se muestra en pantalla (decisión del usuario del 21/12/2026,
          por estética); los créditos de cada foto están en docs/fuentes/README.md. */}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espaciado.xs },
  marco: {
    width: '100%',
    borderRadius: radio.lg,
    overflow: 'hidden',
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    backgroundColor: colores.fondo,
    alignItems: 'center',
    justifyContent: 'center',
  },
  superpuesto: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaciado.xs,
    padding: espaciado.md,
    backgroundColor: colores.fondo,
  },
  textoCentrado: { textAlign: 'center' },
});
