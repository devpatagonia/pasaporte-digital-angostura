import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import {
  entradasDeGrupo,
  type EntradaGuiaEstacion,
  type GrupoGuia,
  type GuiaEstacion,
} from '@/dominio/guiasEstacion';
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

type Icono = keyof typeof Ionicons.glyphMap;

export type PropsVistaGuiaEstacion = {
  guia: GuiaEstacion;
  /** Foto empaquetada de cada entrada por su código; sin foto se muestra el ícono de la entrada. */
  imagenes: Readonly<Record<string, number>>;
  onAbrirEntrada: (codigo: string) => void;
  onAtras: () => void;
  testID?: string;
};

/**
 * Guía de una estación: introducción y las entradas agrupadas. Los grupos secuenciales (el viaje del agua) se numeran
 * en el orden real del proceso; los demás son listas de consulta. Contenido local, sin conexión.
 */
export function VistaGuiaEstacion({
  guia,
  imagenes,
  onAbrirEntrada,
  onAtras,
  testID,
}: PropsVistaGuiaEstacion) {
  const traducir = useTraduccion();
  return (
    <SafeAreaView testID={testID} style={estilos.raiz}>
      <ScrollView testID="guia-desplazable" contentContainerStyle={estilos.scroll}>
        <View style={estilos.columna}>
          <Pressable
            testID="guia-atras"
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
            <Titulo display="mediano">{guia.titulo}</Titulo>
            <Texto tono="suave">{guia.introduccion}</Texto>
          </View>

          {guia.grupos.map((grupo) => (
            <SeccionGrupo
              key={grupo.id}
              grupo={grupo}
              entradas={entradasDeGrupo(guia, grupo.id)}
              imagenes={imagenes}
              onAbrirEntrada={onAbrirEntrada}
            />
          ))}

          {guia.notaPie ? (
            <Texto variante="pequeno" tono="suave">
              {guia.notaPie}
            </Texto>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function SeccionGrupo({
  grupo,
  entradas,
  imagenes,
  onAbrirEntrada,
}: {
  grupo: GrupoGuia;
  entradas: EntradaGuiaEstacion[];
  imagenes: Readonly<Record<string, number>>;
  onAbrirEntrada: (codigo: string) => void;
}) {
  return (
    <View testID={`guia-grupo-${grupo.id}`} style={estilos.grupo}>
      <View style={estilos.textos}>
        <Titulo>{grupo.nombre}</Titulo>
        {grupo.descripcion ? <Texto tono="suave">{grupo.descripcion}</Texto> : null}
      </View>
      <Tarjeta style={estilos.tarjeta}>
        {entradas.map((entrada, i) => (
          <FilaEntrada
            key={entrada.codigo}
            entrada={entrada}
            numero={grupo.secuencial ? i + 1 : null}
            unidad={grupo.unidad ?? 'Etapa'}
            imagen={imagenes[entrada.codigo] ?? null}
            onPress={() => onAbrirEntrada(entrada.codigo)}
          />
        ))}
        {grupo.cierre ? (
          <View testID={`guia-cierre-${grupo.id}`} style={estilos.vuelta}>
            <Ionicons
              name="repeat"
              size={tamanoIcono.normal}
              color={colores.primario}
              accessible={false}
            />
            <Texto tono="suave" style={estilos.textoFlexible}>
              {grupo.cierre}
            </Texto>
          </View>
        ) : null}
      </Tarjeta>
    </View>
  );
}

function FilaEntrada({
  entrada,
  numero,
  unidad,
  imagen,
  onPress,
}: {
  entrada: EntradaGuiaEstacion;
  numero: number | null;
  unidad: string;
  imagen: number | null;
  onPress: () => void;
}) {
  const traducir = useTraduccion();
  const icono = (entrada.icono ?? 'leaf-outline') as Icono;
  const etiqueta = [
    numero !== null ? traducir(`${unidad} ${numero}`) : null,
    traducir(entrada.titulo),
    entrada.subtitulo ? traducir(entrada.subtitulo) : null,
  ]
    .filter((parte) => parte !== null)
    .join(', ');
  return (
    <Pressable
      testID={`guia-entrada-${entrada.codigo}`}
      accessibilityRole="button"
      accessibilityLabel={etiqueta}
      accessibilityHint={traducir('Abre la ficha')}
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
            recyclingKey={entrada.codigo}
          />
        ) : (
          <View style={[estilos.miniatura, estilos.sinFoto]}>
            <Ionicons
              name={icono}
              size={tamanoIcono.normal}
              color={colores.textoSuave}
              accessible={false}
            />
          </View>
        )}
        {numero !== null ? (
          <View style={estilos.numero} accessible={false}>
            <Texto variante="pequeno" style={estilos.textoNumero}>
              {String(numero)}
            </Texto>
          </View>
        ) : null}
      </View>
      <View style={estilos.textoFlexible}>
        <View style={estilos.filaTitulo}>
          <Ionicons
            name={icono}
            size={tamanoIcono.pequeno}
            color={colores.primario}
            accessible={false}
          />
          <Texto variante="etiqueta" style={estilos.textoFlexible}>
            {entrada.titulo}
          </Texto>
        </View>
        {entrada.subtitulo ? <Texto tono="suave">{entrada.subtitulo}</Texto> : null}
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
    gap: espaciado.lg,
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
  grupo: { gap: espaciado.sm },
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
  filaTitulo: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
  vuelta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    paddingTop: espaciado.md,
  },
  textoFlexible: { flex: 1, flexShrink: 1 },
});
