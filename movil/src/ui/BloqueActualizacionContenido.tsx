import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, tamanoIcono } from '@/tema';
import { Boton } from './Boton';
import { Texto } from './Texto';

/**
 * Causas y resultado tal como los entrega `useActualizacionContenido()` (se repiten aquí para que
 * `src/ui` no dependa de la actualización; los tipos son compatibles).
 */
export type CausaActualizacionVista =
  | 'sin_configurar'
  | 'red'
  | 'tiempo'
  | 'servidor'
  | 'respuesta_invalida'
  | 'paquete_demasiado_grande'
  | 'tamano_incorrecto'
  | 'huella_incorrecta'
  | 'version_distinta'
  | 'contenido_invalido'
  | 'almacenamiento'
  | 'interno';

export type ResultadoActualizacionVista =
  | { estado: 'instalada'; numero: number }
  | {
      estado: 'sin_novedad';
      motivo: 'al_dia' | 'sin_publicacion' | 'consultado_hace_poco';
    }
  | {
      estado: 'error';
      causa: CausaActualizacionVista;
      errores?: string[];
      estado_http?: number;
    };

export type PropsBloqueActualizacionContenido = {
  /** Versión de contenido más alta instalada, o null mientras se lee. */
  versionInstalada: number | null;
  buscando: boolean;
  ultimoResultado: ResultadoActualizacionVista | null;
  onBuscar: () => void;
  testID?: string;
};

export const TEXTO_BUSCAR_CONTENIDO = 'Buscar contenido nuevo';
/** Visible en el botón mientras busca (el botón agrega «…»). */
export const TEXTO_BUSCANDO = 'Buscando';

/** Causa legible de cada error de la actualización (solo se ve en «Desarrollo»). */
export const TEXTO_CAUSA_ACTUALIZACION: Record<CausaActualizacionVista, string> = {
  sin_configurar: 'falta la dirección del servidor (EXPO_PUBLIC_URL_API)',
  red: 'no hay conexión con el servidor',
  tiempo: 'el servidor tardó demasiado en responder',
  servidor: 'el servidor respondió con un error',
  respuesta_invalida: 'la respuesta del servidor no tiene el formato esperado',
  paquete_demasiado_grande: 'el paquete supera los 80 MB',
  tamano_incorrecto: 'el paquete llegó incompleto o con otro tamaño',
  huella_incorrecta: 'la huella SHA-256 del paquete no coincide',
  version_distinta: 'el paquete trae otro número de versión que el anunciado',
  contenido_invalido: 'el contenido del paquete no es válido',
  almacenamiento: 'no se pudo guardar en el teléfono; se mantiene la versión anterior',
  interno: 'ocurrió un error inesperado',
};

export const TEXTO_SIN_NOVEDAD: Record<
  Extract<ResultadoActualizacionVista, { estado: 'sin_novedad' }>['motivo'],
  string
> = {
  al_dia: 'El contenido está al día',
  sin_publicacion: 'Sin versión publicada',
  consultado_hace_poco: 'Consultado hace poco',
};

/** «Contenido instalado: versión 3» o «Contenido instalado: sin datos». */
export function textoVersionInstalada(version: number | null): string {
  return version === null
    ? 'Contenido instalado: sin datos'
    : `Contenido instalado: versión ${version}`;
}

/** Texto del resultado de la última búsqueda; null si aún no hay ninguna. */
export function textoResultadoActualizacion(
  resultado: ResultadoActualizacionVista | null,
): string | null {
  if (resultado === null) return null;
  switch (resultado.estado) {
    case 'instalada':
      return `Se instaló la versión ${resultado.numero}`;
    case 'sin_novedad':
      return TEXTO_SIN_NOVEDAD[resultado.motivo];
    case 'error': {
      let causa = TEXTO_CAUSA_ACTUALIZACION[resultado.causa];
      if (resultado.causa === 'servidor' && resultado.estado_http !== undefined) {
        causa += ` (HTTP ${resultado.estado_http})`;
      }
      const n = resultado.errores?.length ?? 0;
      if (resultado.causa === 'contenido_invalido' && n > 0) {
        causa += n === 1 ? ' (1 error)' : ` (${n} errores)`;
      }
      return `No se pudo actualizar: ${causa}`;
    }
  }
}

type Marca = { icono: keyof typeof Ionicons.glyphMap; color: string };

/** Ícono gráfico (≥ 3:1 sobre blanco) de cada resultado; el resultado siempre va también en texto. */
function marcaResultado(resultado: ResultadoActualizacionVista): Marca {
  switch (resultado.estado) {
    case 'instalada':
      return { icono: 'checkmark-circle', color: colores.completada };
    case 'sin_novedad':
      return { icono: 'information-circle', color: colores.primario };
    case 'error':
      return { icono: 'alert-circle', color: colores.error };
  }
}

/**
 * SOLO DESARROLLO (Ajustes → Desarrollo, etapa 5c): versión de contenido instalada, botón «Buscar
 * contenido nuevo» y el resultado de la última búsqueda con ícono + texto (región viva; en iOS se
 * anuncia cada cambio). Mientras busca, el botón muestra «Buscando…», queda desactivado y se oculta el
 * resultado anterior, para que el nuevo se note aunque sea igual. Presentacional: la pantalla conecta
 * `useActualizacionContenido()`.
 */
export function BloqueActualizacionContenido({
  versionInstalada,
  buscando,
  ultimoResultado,
  onBuscar,
  testID = 'bloque-actualizacion',
}: PropsBloqueActualizacionContenido) {
  const traducir = useTraduccion();
  const version = textoVersionInstalada(versionInstalada);
  const resultado = buscando ? null : ultimoResultado;
  const texto = textoResultadoActualizacion(resultado);

  // Android lee la región viva; iOS no la tiene, así que ahí se anuncia el cambio (no al montar).
  const anterior = useRef(texto);
  useEffect(() => {
    if (anterior.current === texto) return;
    anterior.current = texto;
    if (texto !== null && Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibility(traducir(texto));
  }, [traducir, texto]);

  const marca = resultado !== null ? marcaResultado(resultado) : null;

  return (
    <View testID={testID} style={estilos.bloque}>
      <View testID="contenido-instalado" accessible accessibilityLabel={traducir(version)}>
        <Texto>{version}</Texto>
      </View>
      <Boton
        titulo={buscando ? TEXTO_BUSCANDO : TEXTO_BUSCAR_CONTENIDO}
        accessibilityLabel={buscando ? `${TEXTO_BUSCANDO}…` : TEXTO_BUSCAR_CONTENIDO}
        accessibilityHint="Consulta el servidor ahora, aunque se haya consultado hace poco."
        icono="cloud-download-outline"
        variante="secundario"
        cargando={buscando}
        onPress={onBuscar}
        testID="boton-buscar-contenido"
      />
      {/* La región viva queda siempre montada: Android anuncia cuando cambia lo que tiene dentro. */}
      <View testID="region-resultado-actualizacion" accessibilityLiveRegion="polite">
        {texto !== null && marca !== null ? (
          <View
            testID="resultado-actualizacion"
            accessible
            accessibilityLabel={traducir(texto)}
            accessibilityRole={resultado?.estado === 'error' ? 'alert' : undefined}
            style={estilos.resultado}
          >
            <Ionicons
              testID="resultado-actualizacion-icono"
              name={marca.icono}
              size={tamanoIcono.normal}
              color={marca.color}
              accessible={false}
            />
            <Texto style={estilos.flexible}>{texto}</Texto>
          </View>
        ) : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloque: { gap: espaciado.sm },
  resultado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.sm },
  flexible: { flex: 1 },
});
