import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, escalaMaximaDisplay, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { BotonHex } from './BotonHex';
import { Chip } from './Chip';
import { EncabezadoIlustrado } from './EncabezadoIlustrado';
import { FichaDato } from './FichaDato';
import { Hexagono } from './Hexagono';
import { ImagenContenido, type DatosImagenVista } from './ImagenContenido';
import { Pantalla } from './Pantalla';
import { iconoGrupo, NOMBRE_GRUPO, textoVisitaEstacion, type GrupoVista } from './TarjetaColeccion';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

/** Estación donde aparece la especie («Dónde verla»). */
export type EstacionFichaVista = { orden: number; nombre: string };

/**
 * Lo que muestra la Ficha (08). La pantalla lo arma desde `fichaEspecie`:
 * - descubierta: todos los datos del contenido; `estadoConservacion` y `habitat` pueden faltar (null).
 * - por_descubrir: solo la estación que hay que visitar; NINGÚN dato de la especie (ni nombre ni grupo).
 */
export type FichaVista =
  | {
      tipo: 'descubierta';
      grupo: GrupoVista | null;
      nombre: string;
      cientifico: string;
      descripcion: string;
      estadoConservacion: string | null;
      /** `lugar_observacion`; null → no se muestra la ficha «Hábitat». */
      habitat: string | null;
      /** Estaciones de la versión donde aparece, por `orden` (una línea por estación). */
      estaciones: EstacionFichaVista[];
      /** Imagen local con origen, licencia y texto alternativo; null → Hexagono con ícono del grupo. */
      imagen: DatosImagenVista | null;
    }
  | {
      tipo: 'por_descubrir';
      /** Orden de la primera estación donde aparece; null si no está en ninguna (no debería). */
      estacion: number | null;
    };

export type PropsVistaFichaEspecie = {
  ficha: FichaVista;
  onAtras: () => void;
  /** Lleva a Escanear (especie por descubrir). */
  onEscanear: () => void;
  testID?: string;
};

export const TEXTO_POR_VALIDAR = 'Por validar con fuente oficial';
export const TITULO_NO_DESCUBIERTA = 'Aún no descubres esta especie';

/** «Estación 02 · Flora local»: número con dos cifras y espacio sin corte antes del número. */
export function textoEstacionFicha({ orden, nombre }: EstacionFichaVista): string {
  return `Estación ${String(orden).padStart(2, '0')} · ${nombre}`;
}

/** «Visita la estación 03 para descubrirla» (sin estación conocida, una indicación general). */
export function textoParaDescubrir(estacion: number | null): string {
  return estacion !== null
    ? `${textoVisitaEstacion(estacion)} para descubrirla.`
    : 'Visita las estaciones del recorrido para descubrirla.';
}

/** Estado de conservación: ícono + texto en un recuadro (nunca solo color, RNF06). */
function EstadoConservacion({ estado }: { estado: string | null }) {
  const traducir = useTraduccion();
  const valor = estado ?? TEXTO_POR_VALIDAR;
  return (
    <View
      testID="ficha-conservacion"
      accessible
      accessibilityLabel={traducir(`Estado de conservación: ${valor}`)}
      style={estilos.conservacion}
    >
      <Ionicons
        name={estado === null ? 'help-circle-outline' : 'information-circle-outline'}
        size={tamanoIcono.normal}
        color={colores.primario}
        accessible={false}
      />
      <View style={estilos.conservacionTextos}>
        <Texto variante="pequeno" tono="suave">
          Estado de conservación
        </Texto>
        <Texto variante="subtitulo">{valor}</Texto>
      </View>
    </View>
  );
}

/**
 * Ficha de especie (08): encabezado ilustrado con el hexágono grande (imagen o ícono del grupo); chips de
 * grupo y «✓ Descubierta»; nombre común (Oswald) y científico (cursiva); «Dónde verla» y «Hábitat»;
 * descripción y estado de conservación. Si la especie no está descubierta, solo dice qué estación
 * visitar y ofrece ir a Escanear. Todo crece con el texto (sin alturas fijas) y el ancho lo acota
 * `Pantalla` (iPad).
 */
export function VistaFichaEspecie({ ficha, onAtras, onEscanear, testID }: PropsVistaFichaEspecie) {
  if (ficha.tipo === 'por_descubrir') {
    return (
      <Pantalla
        testID={testID}
        contenidoStyle={estilos.raiz}
        pie={
          <BotonHex
            testID="ficha-escanear"
            titulo="Ir a Escanear"
            icono="qr-code-outline"
            accessibilityHint="Abre la cámara para leer el código de una estación"
            onPress={onEscanear}
          />
        }
      >
        <EncabezadoIlustrado
          variante="especie"
          etiquetaIlustracion="pie"
          onAtras={onAtras}
          flotante={
            <Hexagono
              testID="ficha-hex-por-descubrir"
              tamano="grande"
              relleno="fondo"
              borde="textoSuave"
              grosor="grueso"
              punteado
            >
              <Texto variante="cifra" tono="suave" escalaMaxima={escalaMaximaDisplay}>
                ?
              </Texto>
            </Hexagono>
          }
        />
        <View testID="ficha-por-descubrir" style={estilos.cuerpo}>
          <Titulo>{TITULO_NO_DESCUBIERTA}</Titulo>
          <Texto>{textoParaDescubrir(ficha.estacion)}</Texto>
        </View>
      </Pantalla>
    );
  }

  const icono = iconoGrupo(ficha.grupo);
  // Decisión 6.2: Hexagono queda solo para el ícono de respaldo cuando la especie no tiene imagen.
  const hexagonoRespaldo =
    ficha.imagen === null ? (
      <Hexagono
        testID="ficha-hex-icono"
        tamano="grande"
        relleno={icono.relleno}
        borde="fondo"
        grosor="grueso"
        elevado
      >
        <Ionicons
          testID="ficha-icono-grupo"
          name={icono.icono}
          size={tamanoIcono.grande}
          color={icono.color}
          accessible={false}
        />
      </Hexagono>
    ) : undefined;

  // Portada (21/12/2026, como en Estación): con foto, la foto llena el encabezado y el nombre va encima en blanco
  // sobre el velo oscuro. Con el archivo faltante, `ImagenContenido` muestra su estado de error bajo el dibujo.
  const portada =
    ficha.imagen !== null && ficha.imagen.fuente !== null
      ? { ...ficha.imagen, fuente: ficha.imagen.fuente }
      : null;
  const sobreFoto = portada !== null;
  const cabecera = (
    <View style={estilos.cabecera}>
      <View testID="ficha-chips" style={estilos.chips}>
        {ficha.grupo ? (
          <Chip
            testID="ficha-chip-grupo"
            texto={NOMBRE_GRUPO[ficha.grupo]}
            accessibilityLabel={NOMBRE_GRUPO[ficha.grupo]}
          />
        ) : null}
        <Chip testID="ficha-chip-descubierta" texto="Descubierta" icono="checkmark-circle" />
      </View>
      <Titulo display="mediano" style={sobreFoto ? estilos.textoSobreFoto : undefined}>
        {ficha.nombre}
      </Titulo>
      <Texto tono={sobreFoto ? 'sobreOscuro' : 'suave'} style={estilos.cursiva}>
        {ficha.cientifico}
      </Texto>
    </View>
  );

  return (
    <Pantalla testID={testID} contenidoStyle={estilos.raiz}>
      {/* Sin foto: etiqueta «Ilustración provisional» al pie (el hexágono grande no la tapa con letra al 200 %). */}
      {portada !== null ? (
        <EncabezadoIlustrado variante="especie" foto={portada} onAtras={onAtras} cedeConLetra>
          {cabecera}
        </EncabezadoIlustrado>
      ) : (
        <EncabezadoIlustrado
          variante="especie"
          etiquetaIlustracion={ficha.imagen !== null ? 'ninguna' : 'pie'}
          onAtras={onAtras}
          flotante={hexagonoRespaldo}
        />
      )}

      <View style={estilos.cuerpo}>
        {ficha.imagen !== null && portada === null ? (
          <ImagenContenido testID="ficha-imagen" {...ficha.imagen} relacion="especie" />
        ) : null}
        {portada === null ? cabecera : null}

        {ficha.estaciones.length > 0 || ficha.habitat !== null ? (
          <View testID="ficha-datos" style={estilos.fichas}>
            {ficha.estaciones.length > 0 ? (
              <FichaDato
                testID="ficha-donde"
                etiqueta="Dónde verla"
                valor={ficha.estaciones.map(textoEstacionFicha)}
                largo
              />
            ) : null}
            {ficha.habitat !== null ? (
              <FichaDato testID="ficha-habitat" etiqueta="Hábitat" valor={ficha.habitat} largo />
            ) : null}
          </View>
        ) : null}

        <Texto>{ficha.descripcion}</Texto>

        <EstadoConservacion estado={ficha.estadoConservacion} />
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  cuerpo: { padding: espaciado.md, gap: espaciado.lg },
  cabecera: { gap: espaciado.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.sm },
  cursiva: { fontStyle: 'italic' },
  textoSobreFoto: { color: colores.primarioTexto },
  fichas: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: espaciado.xl,
    rowGap: espaciado.md,
    paddingVertical: espaciado.sm,
    borderTopWidth: grosorBorde.fino,
    borderBottomWidth: grosorBorde.fino,
    borderColor: colores.borde,
  },
  conservacion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.md,
    padding: espaciado.md,
    borderRadius: radio.md,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    backgroundColor: colores.fondo,
  },
  conservacionTextos: { flex: 1, gap: espaciado.xs },
});
