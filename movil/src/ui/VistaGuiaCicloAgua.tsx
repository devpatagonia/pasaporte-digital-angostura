import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { ETAPAS_CICLO_AGUA, type EtapaCiclo } from '@/dominio/guiaCicloAgua';
import {
  anchoMaximoContenido,
  colores,
  espaciado,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
} from '@/tema';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

const LADO_BOTON_ATRAS = tactilMinimo + espaciado.xs;
const LADO_MINIATURA = 72;
const LADO_NUMERO = 28;

export type PropsVistaGuiaCicloAgua = {
  /** Foto empaquetada de cada etapa por su código (CICLO-01…); sin foto se muestra el ícono de la etapa. */
  imagenes: Readonly<Record<string, number>>;
  onAbrirEtapa: (codigo: string) => void;
  onAtras: () => void;
  testID?: string;
};

/**
 * Guía del ciclo del agua en la cuenca del Biobío (estación 1). Las 8 etapas en el orden del viaje del agua: la
 * numeración es la secuencia real del ciclo, y la última vuelve a la primera. Contenido local de consulta.
 */
export function VistaGuiaCicloAgua({
  imagenes,
  onAbrirEtapa,
  onAtras,
  testID,
}: PropsVistaGuiaCicloAgua) {
  const traducir = useTraduccion();
  return (
    <SafeAreaView testID={testID} style={estilos.raiz}>
      <ScrollView testID="ciclo-desplazable" contentContainerStyle={estilos.scroll}>
        <View style={estilos.columna}>
          <Pressable
            testID="ciclo-atras"
            accessibilityRole="button"
            accessibilityLabel={traducir('Volver')}
            onPress={onAtras}
            style={({ pressed }) => [
              estilos.botonAtras,
              pressed && { opacity: opacidad.presionado },
            ]}
          >
            <Ionicons
              name="arrow-back"
              size={tamanoIcono.normal}
              color={colores.texto}
              accessible={false}
            />
          </Pressable>

          <View style={estilos.textos}>
            <Titulo display="mediano">GUÍA DEL CICLO DEL AGUA</Titulo>
            <Texto tono="suave">
              Sigue el agua por la cuenca del Biobío: de la nieve de la cordillera al embalse
              Angostura, al mar y de vuelta a las nubes. Son 8 etapas; toca una para ver su ficha.
            </Texto>
          </View>

          <Tarjeta testID="ciclo-etapas" style={estilos.tarjeta}>
            {ETAPAS_CICLO_AGUA.map((etapa) => (
              <FilaEtapa
                key={etapa.codigo}
                etapa={etapa}
                imagen={imagenes[etapa.codigo] ?? null}
                onPress={() => onAbrirEtapa(etapa.codigo)}
              />
            ))}
            <View testID="ciclo-vuelta" style={estilos.vuelta}>
              <Ionicons
                name="repeat"
                size={tamanoIcono.normal}
                color={colores.primario}
                accessible={false}
              />
              <Texto tono="suave" style={estilos.textoFlexible}>
                Después de la condensación, el agua vuelve a caer en la cordillera y el ciclo
                empieza otra vez.
              </Texto>
            </View>
          </Tarjeta>

          <Texto variante="pequeno" tono="suave">
            Fuentes: USGS, Escuela de Ciencias del Agua; Wikipedia, «Río Biobío» y «Central
            hidroeléctrica Angostura»; El Dínamo (2014); MCH (2014). Fotos: Wikimedia Commons, con
            su autor y licencia en cada ficha.
          </Texto>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FilaEtapa({
  etapa,
  imagen,
  onPress,
}: {
  etapa: EtapaCiclo;
  imagen: number | null;
  onPress: () => void;
}) {
  const traducir = useTraduccion();
  return (
    <Pressable
      testID={`etapa-${etapa.codigo}`}
      accessibilityRole="button"
      accessibilityLabel={`${traducir(`Etapa ${etapa.orden}`)}: ${traducir(etapa.proceso)}, ${traducir(etapa.titulo)}`}
      accessibilityHint={traducir('Abre la ficha de la etapa')}
      onPress={onPress}
      style={({ pressed }) => [estilos.fila, pressed && { opacity: opacidad.presionado }]}
    >
      <View>
        {imagen !== null ? (
          <Image
            source={imagen}
            style={estilos.miniatura}
            contentFit="cover"
            accessible={false}
            recyclingKey={etapa.codigo}
          />
        ) : (
          <View style={[estilos.miniatura, estilos.sinFoto]}>
            <Ionicons
              name={etapa.icono}
              size={tamanoIcono.normal}
              color={colores.textoSuave}
              accessible={false}
            />
          </View>
        )}
        <View style={estilos.numero} accessible={false}>
          <Texto variante="pequeno" style={estilos.textoNumero}>
            {String(etapa.orden)}
          </Texto>
        </View>
      </View>
      <View style={estilos.textoFlexible}>
        <View style={estilos.filaProceso}>
          <Ionicons
            name={etapa.icono}
            size={tamanoIcono.pequeno}
            color={colores.primario}
            accessible={false}
          />
          <Texto variante="etiqueta">{etapa.proceso}</Texto>
        </View>
        <Texto tono="suave">{etapa.titulo}</Texto>
      </View>
      <Ionicons
        name="chevron-forward"
        size={tamanoIcono.normal}
        color={colores.textoSuave}
        accessible={false}
      />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1, backgroundColor: colores.fondo },
  scroll: { flexGrow: 1, padding: espaciado.md },
  columna: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    alignSelf: 'center',
    gap: espaciado.md,
  },
  botonAtras: {
    width: LADO_BOTON_ATRAS,
    height: LADO_BOTON_ATRAS,
    borderRadius: LADO_BOTON_ATRAS / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.superficie,
  },
  textos: { gap: espaciado.xs },
  tarjeta: { gap: 0 },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.md,
    minHeight: tactilMinimo,
    paddingVertical: espaciado.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colores.borde,
  },
  miniatura: { width: LADO_MINIATURA, height: LADO_MINIATURA, borderRadius: radio.md },
  sinFoto: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.superficie,
  },
  numero: {
    position: 'absolute',
    top: -espaciado.xs,
    left: -espaciado.xs,
    minWidth: LADO_NUMERO,
    height: LADO_NUMERO,
    borderRadius: LADO_NUMERO / 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colores.fondo,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colores.borde,
  },
  textoNumero: { color: colores.texto, fontWeight: '700' },
  filaProceso: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
  vuelta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    paddingTop: espaciado.md,
  },
  textoFlexible: { flex: 1, flexShrink: 1 },
});
