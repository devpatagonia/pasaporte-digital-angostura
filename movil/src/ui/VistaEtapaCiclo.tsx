import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ETAPAS_CICLO_AGUA,
  fuentesDeEtapa,
  siguienteEtapaCiclo,
  type EtapaCiclo,
} from '@/dominio/guiaCicloAgua';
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
import { ImagenContenido } from './ImagenContenido';
import { Pantalla } from './Pantalla';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type PropsVistaEtapaCiclo = {
  etapa: EtapaCiclo;
  /** Foto empaquetada de la etapa; null si no tiene. */
  imagen: number | null;
  onAbrirEtapa: (codigo: string) => void;
  onAbrirEnlace: (url: string) => void;
  onAtras: () => void;
  testID?: string;
};

/**
 * Ficha de una etapa del ciclo del agua: foto con autor y licencia, qué ocurre en general, cómo se ve en la cuenca
 * del Biobío, fuentes tocables y el paso a la etapa siguiente (de la última se vuelve a la primera).
 */
export function VistaEtapaCiclo({
  etapa,
  imagen,
  onAbrirEtapa,
  onAbrirEnlace,
  onAtras,
  testID,
}: PropsVistaEtapaCiclo) {
  const traducir = useTraduccion();
  const siguiente = siguienteEtapaCiclo(etapa.codigo);
  const vuelve = siguiente.orden === 1;
  return (
    <Pantalla testID={testID} contenidoStyle={estilos.raiz}>
      <EncabezadoIlustrado
        variante="especie"
        etiquetaIlustracion={imagen !== null ? 'ninguna' : 'pie'}
        onAtras={onAtras}
      />

      <View style={estilos.cuerpo}>
        {imagen !== null ? (
          <ImagenContenido
            testID="etapa-imagen"
            fuente={imagen}
            textoAlternativo={etapa.imagen.textoAlternativo}
            origen={etapa.imagen.origen}
            licencia={etapa.imagen.licencia}
            relacion="especie"
          />
        ) : null}

        <View style={estilos.cabecera}>
          <Chip
            testID="etapa-chip"
            texto={`Etapa ${etapa.orden} de ${ETAPAS_CICLO_AGUA.length}`}
            icono={etapa.icono}
          />
          <Titulo display="mediano">{etapa.proceso}</Titulo>
          <Texto tono="suave">{etapa.titulo}</Texto>
        </View>

        <View testID="etapa-que-ocurre" style={estilos.bloque}>
          <Titulo>Qué ocurre</Titulo>
          <Texto>{etapa.queOcurre}</Texto>
        </View>

        <View testID="etapa-biobio" style={[estilos.bloque, estilos.recuadro]}>
          <View style={estilos.filaIcono}>
            <Ionicons
              name="location-outline"
              size={tamanoIcono.normal}
              color={colores.primario}
              accessible={false}
            />
            <Titulo>En el Biobío</Titulo>
          </View>
          <Texto>{etapa.enElBiobio}</Texto>
        </View>

        <Boton
          testID="etapa-siguiente"
          titulo={
            vuelve
              ? 'Volver al inicio del ciclo'
              : `${traducir('Siguiente')}: ${traducir(siguiente.proceso)}`
          }
          icono={vuelve ? 'repeat' : 'arrow-forward'}
          variante="secundario"
          accessibilityHint="Abre la ficha de la etapa siguiente del ciclo"
          onPress={() => onAbrirEtapa(siguiente.codigo)}
        />

        <View testID="etapa-fuentes" style={estilos.fuentes}>
          <Texto variante="pequeno" tono="suave">
            Fuentes
          </Texto>
          {fuentesDeEtapa(etapa).map((fuente) => (
            <Pressable
              key={fuente.id}
              testID={`etapa-fuente-${fuente.id}`}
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
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  cuerpo: { padding: espaciado.md, gap: espaciado.lg },
  cabecera: { gap: espaciado.xs, alignItems: 'flex-start' },
  bloque: { gap: espaciado.sm },
  recuadro: {
    padding: espaciado.md,
    borderRadius: radio.md,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    backgroundColor: colores.superficie,
  },
  filaIcono: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  fuentes: { gap: espaciado.xs },
  fuente: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    minHeight: tactilMinimo,
  },
  textoFlexible: { flexShrink: 1 },
});
