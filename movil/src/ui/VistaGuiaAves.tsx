import { useTraduccion } from '@/idiomas/Idioma';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import {
  AVES,
  FUENTES_GUIA_AVES,
  GRUPOS_AVES,
  NOMBRE_GRUPO_AVE,
  agruparAves,
  filtrarAves,
  type Ave,
  type GrupoAve,
} from '@/dominio/guiaAves';
import {
  altoBoton,
  anchoMaximoContenido,
  colores,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
  tipografia,
} from '@/tema';
import { Chip } from './Chip';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

const LADO_BOTON_ATRAS = tactilMinimo + espaciado.xs;
const LADO_MINIATURA = 64;

export type PropsVistaGuiaAves = {
  /** Foto empaquetada de cada ave por su código (AVE-001…); sin foto se muestra un ícono. */
  imagenes: Readonly<Record<string, number>>;
  onAbrirAve: (codigo: string) => void;
  onAtras: () => void;
  testID?: string;
};

/**
 * Guía de aves del embalse Angostura: las 100 especies de la 1ª Guía de Aves (Colbún, 2023) por grupo, con foto,
 * nombre común y científico. Se busca por nombre (sin distinguir tildes) y se filtra por grupo. Es de consulta:
 * no se colecciona ni cuenta para el pasaporte. Todo es local y funciona sin conexión.
 */
export function VistaGuiaAves({ imagenes, onAbrirAve, onAtras, testID }: PropsVistaGuiaAves) {
  const traducir = useTraduccion();
  const [texto, setTexto] = useState('');
  const [grupo, setGrupo] = useState<GrupoAve | null>(null);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const [enfocado, setEnfocado] = useState(false);

  const visibles = useMemo(() => filtrarAves(AVES, { grupo, texto }), [grupo, texto]);
  const grupos = useMemo(() => agruparAves(visibles), [visibles]);
  const grupoActivo = grupo !== null;
  const etiquetaGrupo = grupoActivo ? NOMBRE_GRUPO_AVE[grupo] : 'Todas';
  const etiquetaBotonFiltro = `Filtrar por grupo: ${etiquetaGrupo}`;

  const elegirGrupo = (nuevo: GrupoAve | null) => {
    setGrupo(nuevo);
    setFiltrosAbiertos(false);
  };

  return (
    <SafeAreaView testID={testID} style={estilos.raiz}>
      <ScrollView
        testID="aves-desplazable"
        contentContainerStyle={estilos.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={estilos.columna}>
          <Pressable
            testID="aves-atras"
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
            <Titulo display="mediano">GUÍA DE AVES DEL EMBALSE</Titulo>
            <Texto tono="suave">
              En el embalse Angostura se han identificado 101 especies de aves. Aquí están las 100
              de la 1ª Guía de Aves del embalse. Toca una para ver su ficha.
            </Texto>
          </View>

          <View style={estilos.filtros}>
            <TextInput
              testID="aves-busqueda"
              value={texto}
              onChangeText={setTexto}
              onFocus={() => setEnfocado(true)}
              onBlur={() => setEnfocado(false)}
              placeholder={traducir('Buscar por nombre')}
              placeholderTextColor={colores.textoSuave}
              accessibilityLabel={traducir('Buscar en la guía de aves')}
              accessibilityHint={traducir('Escribe un nombre, por ejemplo garza o cóndor')}
              autoCorrect={false}
              autoComplete="off"
              returnKeyType="search"
              style={[
                estilos.campo,
                { borderColor: enfocado ? colores.primario : colores.textoSuave },
              ]}
            />
            <View style={estilos.filaBotonFiltro}>
              <Pressable
                testID="aves-boton-filtros"
                accessibilityRole="button"
                accessibilityLabel={traducir(etiquetaBotonFiltro)}
                accessibilityHint={
                  filtrosAbiertos
                    ? traducir('Oculta los filtros por grupo')
                    : traducir('Muestra los filtros por grupo')
                }
                accessibilityState={{ expanded: filtrosAbiertos }}
                onPress={() => setFiltrosAbiertos((abierto) => !abierto)}
                style={({ pressed }) => [
                  estilos.botonFiltros,
                  grupoActivo || filtrosAbiertos
                    ? estilos.botonFiltrosActivo
                    : estilos.botonFiltrosNormal,
                  pressed && { opacity: opacidad.presionado },
                ]}
              >
                <Ionicons
                  name={grupoActivo ? 'filter' : 'filter-outline'}
                  size={tamanoIcono.normal}
                  color={colores.primario}
                  accessible={false}
                />
                <Texto
                  variante={grupoActivo ? 'chipSeleccionado' : 'boton'}
                  style={estilos.textoBotonFiltro}
                >
                  {etiquetaBotonFiltro}
                </Texto>
                <Ionicons
                  name={filtrosAbiertos ? 'chevron-up' : 'chevron-down'}
                  size={tamanoIcono.normal}
                  color={colores.primario}
                  accessible={false}
                />
              </Pressable>
              {grupoActivo ? (
                <Chip
                  testID="aves-quitar-filtro"
                  texto="Quitar filtro"
                  accessibilityHint="Vuelve a mostrar todos los grupos"
                  onPress={() => elegirGrupo(null)}
                />
              ) : null}
            </View>
            {filtrosAbiertos ? (
              <View testID="aves-filtros-grupo" style={estilos.panelFiltros}>
                <View style={estilos.chips}>
                  <Chip
                    testID="filtro-grupo-todos"
                    texto="Todas"
                    accessibilityLabel="Todos los grupos"
                    seleccionado={grupo === null}
                    onPress={() => elegirGrupo(null)}
                  />
                  {GRUPOS_AVES.map((g, i) => (
                    <Chip
                      key={g}
                      testID={`filtro-grupo-${i}`}
                      texto={NOMBRE_GRUPO_AVE[g]}
                      seleccionado={grupo === g}
                      onPress={() => elegirGrupo(g)}
                    />
                  ))}
                </View>
              </View>
            ) : null}
            <View testID="aves-conteo" accessible accessibilityLiveRegion="polite">
              <Texto tono="suave">
                {visibles.length === 1 ? '1 especie' : `${visibles.length} especies`}
              </Texto>
            </View>
          </View>

          {visibles.length === 0 ? (
            <View testID="aves-vacio">
              <Texto>
                No hay aves con esa búsqueda. Intenta con otra palabra o quita el filtro.
              </Texto>
            </View>
          ) : (
            grupos.map((g) => (
              <Tarjeta key={g.grupo} testID={`aves-grupo-${g.grupo}`} style={estilos.tarjeta}>
                <Titulo>{g.titulo}</Titulo>
                {g.aves.map((a) => (
                  <FilaAve
                    key={a.codigo}
                    ave={a}
                    imagen={imagenes[a.codigo] ?? null}
                    onPress={() => onAbrirAve(a.codigo)}
                  />
                ))}
              </Tarjeta>
            ))
          )}

          <Texto tono="suave" variante="pequeno">
            {FUENTES_GUIA_AVES}
          </Texto>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FilaAve({
  ave,
  imagen,
  onPress,
}: {
  ave: Ave;
  imagen: number | null;
  onPress: () => void;
}) {
  const traducir = useTraduccion();
  const enColeccion = ave.especieColeccion !== null;
  return (
    <Pressable
      testID={`ave-${ave.codigo}`}
      accessibilityRole="button"
      accessibilityLabel={traducir(
        [ave.nombreComun, ave.nombreCientifico, enColeccion ? 'también en tu Colección' : null]
          .filter(Boolean)
          .join(', '),
      )}
      accessibilityHint={traducir('Abre la ficha del ave')}
      onPress={onPress}
      style={({ pressed }) => [estilos.fila, pressed && { opacity: opacidad.presionado }]}
    >
      {imagen !== null ? (
        <Image
          source={imagen}
          style={estilos.miniatura}
          contentFit="cover"
          accessible={false}
          recyclingKey={ave.codigo}
        />
      ) : (
        <View style={[estilos.miniatura, estilos.sinFoto]}>
          <Ionicons
            name="paw"
            size={tamanoIcono.normal}
            color={colores.textoSuave}
            accessible={false}
          />
        </View>
      )}
      <View style={estilos.textoFlexible}>
        <Texto variante="etiqueta">{ave.nombreComun}</Texto>
        <Texto tono="suave" style={estilos.cursiva}>
          {ave.nombreCientifico}
        </Texto>
        {enColeccion ? <Chip texto="En tu Colección" icono="leaf" /> : null}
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
  tarjeta: { gap: espaciado.sm },
  filtros: { gap: espaciado.sm },
  filaBotonFiltro: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: espaciado.sm,
  },
  botonFiltros: {
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    minHeight: altoBoton,
    minWidth: 200,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    borderRadius: radio.md,
  },
  botonFiltrosNormal: {
    backgroundColor: colores.fondo,
    borderWidth: grosorBorde.fino,
    borderColor: colores.textoSuave,
  },
  botonFiltrosActivo: {
    backgroundColor: colores.superficie,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.primario,
  },
  textoBotonFiltro: { flex: 1, flexShrink: 1 },
  panelFiltros: {
    padding: espaciado.sm,
    borderRadius: radio.md,
    backgroundColor: colores.superficie,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.sm },
  campo: {
    ...tipografia.subtitulo,
    color: colores.texto,
    minHeight: altoBoton,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    borderWidth: grosorBorde.grueso,
    borderRadius: radio.md,
    backgroundColor: colores.fondo,
  },
  fila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.md,
    minHeight: tactilMinimo,
    paddingVertical: espaciado.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colores.borde,
  },
  miniatura: {
    width: LADO_MINIATURA,
    height: LADO_MINIATURA,
    borderRadius: radio.md,
    backgroundColor: colores.superficie,
  },
  sinFoto: { alignItems: 'center', justifyContent: 'center' },
  textoFlexible: { flex: 1, flexShrink: 1, gap: espaciado.xs, alignItems: 'flex-start' },
  cursiva: { fontStyle: 'italic' },
});
