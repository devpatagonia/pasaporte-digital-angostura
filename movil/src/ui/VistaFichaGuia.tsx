import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  creditoFoto,
  entradasDeGrupo,
  fuentesDeEntrada,
  grupoDe,
  posicionEnGrupo,
  siguienteEntrada,
  type EntradaGuiaEstacion,
  type GuiaEstacion,
} from '@/dominio/guiasEstacion';
import {
  colores,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
} from '@/tema';
import { Boton } from './Boton';
import { Chip } from './Chip';
import { EncabezadoIlustrado } from './EncabezadoIlustrado';
import { Pantalla } from './Pantalla';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type PropsVistaFichaGuia = {
  guia: GuiaEstacion;
  entrada: EntradaGuiaEstacion;
  /** Foto empaquetada de la entrada; null si no tiene. */
  imagen: number | null;
  onAbrirEntrada: (codigo: string) => void;
  onAbrirEnlace: (url: string) => void;
  onAtras: () => void;
  testID?: string;
};

/**
 * Ficha de una entrada de guía: foto con autor y licencia, etiquetas, bloques de texto (el destacado va en un
 * recuadro), datos, fuentes tocables y, en los grupos secuenciales, el paso a la siguiente (de la última se vuelve a
 * la primera).
 */
export function VistaFichaGuia({
  guia,
  entrada,
  imagen,
  onAbrirEntrada,
  onAbrirEnlace,
  onAtras,
  testID,
}: PropsVistaFichaGuia) {
  const traducir = useTraduccion();
  const grupo = grupoDe(guia, entrada);
  const credito = creditoFoto(entrada.codigo);
  const secuencial = grupo.secuencial === true;
  const siguiente = siguienteEntrada(guia, entrada.codigo);
  const vuelve = siguiente !== null && posicionEnGrupo(guia, siguiente) === 1;
  const icono = (entrada.icono ?? 'leaf-outline') as keyof typeof Ionicons.glyphMap;
  // Portada (21/12/2026, como en Estación): la foto llena el encabezado y el título va encima en blanco.
  const sobreFoto = imagen !== null;
  const cabecera = (
    <View style={estilos.cabecera}>
      <View style={estilos.chips}>
        {secuencial ? (
          <Chip
            testID="ficha-chip"
            texto={`${grupo.unidad ?? 'Etapa'} ${posicionEnGrupo(guia, entrada)} de ${entradasDeGrupo(guia, grupo.id).length}`}
            icono={icono}
          />
        ) : (
          <Chip testID="ficha-chip" texto={grupo.nombre} icono={icono} />
        )}
        {(entrada.etiquetas ?? []).map((etiqueta) => (
          <Chip key={etiqueta} texto={etiqueta} />
        ))}
      </View>
      <Titulo display="mediano" style={sobreFoto ? estilos.textoSobreFoto : undefined}>
        {entrada.titulo}
      </Titulo>
      {entrada.subtitulo ? (
        <Texto tono={sobreFoto ? 'sobreOscuro' : 'suave'}>{entrada.subtitulo}</Texto>
      ) : null}
    </View>
  );

  return (
    <Pantalla testID={testID} contenidoStyle={estilos.raiz}>
      {imagen !== null ? (
        <EncabezadoIlustrado
          variante="especie"
          foto={{
            fuente: imagen,
            textoAlternativo: entrada.textoAlternativo ?? entrada.titulo,
            origen: credito?.origen ?? 'Wikimedia Commons',
            licencia: credito?.licencia ?? 'licencia libre',
          }}
          onAtras={onAtras}
          cedeConLetra
        >
          {cabecera}
        </EncabezadoIlustrado>
      ) : (
        <EncabezadoIlustrado variante="especie" etiquetaIlustracion="pie" onAtras={onAtras} />
      )}

      <View style={estilos.cuerpo}>
        {imagen === null ? cabecera : null}

        {entrada.secciones.map((seccion, i) => (
          <View
            key={seccion.titulo}
            testID={`ficha-seccion-${i}`}
            style={[estilos.bloque, seccion.destacada === true && estilos.recuadro]}
          >
            {seccion.destacada === true ? (
              <View style={estilos.filaIcono}>
                <Ionicons
                  name="location-outline"
                  size={tamanoIcono.normal}
                  color={colores.primario}
                  accessible={false}
                />
                <Titulo>{seccion.titulo}</Titulo>
              </View>
            ) : (
              <Titulo>{seccion.titulo}</Titulo>
            )}
            <Texto>{seccion.texto}</Texto>
          </View>
        ))}

        {entrada.datos && entrada.datos.length > 0 ? (
          <View testID="ficha-datos" style={estilos.datos}>
            {entrada.datos.map((dato) => (
              <View key={dato.etiqueta} style={estilos.dato}>
                <Texto variante="pequeno" tono="suave">
                  {dato.etiqueta}
                </Texto>
                <Texto>{dato.valor}</Texto>
              </View>
            ))}
          </View>
        ) : null}

        {secuencial && siguiente !== null ? (
          <Boton
            testID="ficha-siguiente"
            titulo={
              vuelve
                ? 'Volver al inicio del ciclo'
                : `${traducir('Siguiente')}: ${traducir(siguiente.titulo)}`
            }
            icono={vuelve ? 'repeat' : 'arrow-forward'}
            variante="secundario"
            accessibilityHint="Abre la ficha siguiente de la secuencia"
            onPress={() => onAbrirEntrada(siguiente.codigo)}
          />
        ) : null}

        <View testID="ficha-fuentes" style={estilos.fuentes}>
          <Texto variante="pequeno" tono="suave">
            Fuentes
          </Texto>
          {fuentesDeEntrada(guia, entrada).map((fuente) => (
            <Pressable
              key={fuente.id}
              testID={`ficha-fuente-${fuente.id}`}
              accessibilityRole="link"
              accessibilityLabel={`${traducir('Fuente')}: ${traducir(fuente.titulo)}`}
              accessibilityHint={traducir('Abre la página en el navegador')}
              onPress={() => onAbrirEnlace(fuente.url)}
              style={({ pressed }) => [estilos.fuente, pressed && { opacity: opacidad.presionado }]}
            >
              <Ionicons
                name="open-outline"
                size={tamanoIcono.pequeno}
                color={colores.primario}
                accessible={false}
              />
              <Texto variante="pequeno" tono="primario" style={estilos.textoFlexible}>
                {fuente.titulo}
              </Texto>
            </Pressable>
          ))}
        </View>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  textoSobreFoto: { color: colores.primarioTexto },
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  cuerpo: { padding: espaciado.md, gap: espaciado.lg },
  cabecera: { gap: espaciado.xs, alignItems: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.xs },
  bloque: { gap: espaciado.sm },
  recuadro: {
    padding: espaciado.md,
    borderRadius: radio.md,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    backgroundColor: colores.superficie,
  },
  filaIcono: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  datos: { gap: espaciado.sm },
  dato: { gap: 2 },
  fuentes: { gap: espaciado.xs },
  fuente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    minHeight: tactilMinimo,
  },
  textoFlexible: { flexShrink: 1 },
});
