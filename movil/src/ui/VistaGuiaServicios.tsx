import { useTraduccion } from '@/idiomas/Idioma';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  CATEGORIAS_GUIA,
  GUIA_SERVICIOS,
  OFICINAS_INFORMACION,
  enlaceCorreo,
  enlaceTelefono,
  enlaceWeb,
  filtrarGuia,
  type CategoriaGuia,
  type ComunaGuia,
  type EntradaGuia,
} from '@/dominio/guiaServicios';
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
const COMUNAS: readonly ComunaGuia[] = ['Santa Bárbara', 'Quilaco'];

export type PropsVistaGuiaServicios = {
  /** Abre un enlace `tel:`, `mailto:` o `https:` fuera de la app. */
  onAbrirEnlace: (url: string) => void;
  onAtras: () => void;
  testID?: string;
};

/**
 * Guía de servicios del destino (alojamiento, comida, guías, transporte, artesanía) de Santa Bárbara y Quilaco,
 * con teléfono. Se puede buscar por nombre o rubro y filtrar por comuna y categoría. Todo es local: funciona sin
 * conexión; llamar o escribir abre la app del teléfono.
 */
export function VistaGuiaServicios({ onAbrirEnlace, onAtras, testID }: PropsVistaGuiaServicios) {
  const traducir = useTraduccion();
  const [texto, setTexto] = useState('');
  const [comuna, setComuna] = useState<ComunaGuia | null>(null);
  const [categoria, setCategoria] = useState<CategoriaGuia | null>(null);
  const [enfocado, setEnfocado] = useState(false);
  const [filtrosAbiertos, setFiltrosAbiertos] = useState(false);
  const filtrosActivos = (comuna !== null ? 1 : 0) + (categoria !== null ? 1 : 0);
  const resumenFiltros = [comuna, categoria]
    .filter((f) => f !== null)
    .map((f) => traducir(f as string))
    .join(' · ');

  const visibles = useMemo(
    () => filtrarGuia(GUIA_SERVICIOS, { comuna, categoria, texto }, traducir),
    [comuna, categoria, texto, traducir],
  );
  const sectores = useMemo(() => {
    const grupos: { clave: string; comuna: ComunaGuia; sector: string; entradas: EntradaGuia[] }[] =
      [];
    for (const e of visibles) {
      const clave = `${e.comuna}|${e.sector}`;
      const ultimo = grupos[grupos.length - 1];
      if (ultimo !== undefined && ultimo.clave === clave) ultimo.entradas.push(e);
      else grupos.push({ clave, comuna: e.comuna, sector: e.sector, entradas: [e] });
    }
    return grupos;
  }, [visibles]);

  return (
    <SafeAreaView testID={testID} style={estilos.raiz}>
      <ScrollView
        testID="guia-desplazable"
        contentContainerStyle={estilos.scroll}
        keyboardShouldPersistTaps="handled"
      >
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
            <Titulo display="mediano">GUÍA DE SERVICIOS</Titulo>
            <Texto tono="suave">
              Dónde alojar, comer y qué contratar en Santa Bárbara y Quilaco. Toca un teléfono para
              llamar.
            </Texto>
          </View>

          <View style={estilos.filtros}>
            <TextInput
              testID="guia-busqueda"
              value={texto}
              onChangeText={setTexto}
              onFocus={() => setEnfocado(true)}
              onBlur={() => setEnfocado(false)}
              placeholder={traducir('Buscar por nombre o rubro')}
              placeholderTextColor={colores.textoSuave}
              accessibilityLabel={traducir('Buscar en la guía de servicios')}
              accessibilityHint={traducir(
                'Escribe un nombre o rubro, por ejemplo cabañas o Quilaco',
              )}
              autoCorrect={false}
              autoComplete="off"
              returnKeyType="search"
              style={[
                estilos.campo,
                { borderColor: enfocado ? colores.primario : colores.textoSuave },
              ]}
            />
            <Pressable
              testID="guia-filtros-boton"
              accessibilityRole="button"
              accessibilityState={{ expanded: filtrosAbiertos }}
              accessibilityLabel={traducir(
                filtrosActivos > 0
                  ? `Filtros, ${filtrosActivos} activos: ${resumenFiltros}`
                  : 'Filtros',
              )}
              accessibilityHint={traducir(
                filtrosAbiertos
                  ? 'Oculta las opciones de filtro'
                  : 'Muestra las opciones de filtro',
              )}
              onPress={() => setFiltrosAbiertos((abierto) => !abierto)}
              style={({ pressed }) => [
                estilos.botonFiltros,
                filtrosActivos > 0 && estilos.botonFiltrosActivo,
                pressed && { opacity: opacidad.presionado },
              ]}
            >
              <Ionicons
                name="options-outline"
                size={tamanoIcono.normal}
                color={colores.primario}
                accessible={false}
              />
              <View style={estilos.textoFlexible}>
                <Texto variante="etiqueta">
                  {filtrosActivos > 0 ? `${traducir('Filtros')} (${filtrosActivos})` : 'Filtros'}
                </Texto>
                {filtrosActivos > 0 ? (
                  <Texto tono="suave" literal>
                    {resumenFiltros}
                  </Texto>
                ) : null}
              </View>
              <Ionicons
                name={filtrosAbiertos ? 'chevron-up' : 'chevron-down'}
                size={tamanoIcono.normal}
                color={colores.texto}
                accessible={false}
              />
            </Pressable>
            {filtrosAbiertos ? (
              <View testID="guia-filtros-panel" style={estilos.panelFiltros}>
                <View style={estilos.grupoFiltro}>
                  <Texto variante="etiqueta" tono="suave">
                    Comuna
                  </Texto>
                  <View testID="guia-filtros-comuna" style={estilos.chips}>
                    <Chip
                      testID="filtro-comuna-todas"
                      texto="Ambas comunas"
                      seleccionado={comuna === null}
                      onPress={() => setComuna(null)}
                    />
                    {COMUNAS.map((c) => (
                      <Chip
                        key={c}
                        testID={`filtro-comuna-${c === 'Quilaco' ? 'quilaco' : 'santa-barbara'}`}
                        texto={c}
                        seleccionado={comuna === c}
                        onPress={() => setComuna(c)}
                      />
                    ))}
                  </View>
                </View>
                <View style={estilos.grupoFiltro}>
                  <Texto variante="etiqueta" tono="suave">
                    Categoría
                  </Texto>
                  <View testID="guia-filtros-categoria" style={estilos.chips}>
                    <Chip
                      testID="filtro-categoria-todas"
                      texto="Todas"
                      accessibilityLabel="Todas las categorías"
                      seleccionado={categoria === null}
                      onPress={() => setCategoria(null)}
                    />
                    {CATEGORIAS_GUIA.map((c, i) => (
                      <Chip
                        key={c}
                        testID={`filtro-categoria-${i}`}
                        texto={c}
                        seleccionado={categoria === c}
                        onPress={() => setCategoria(c)}
                      />
                    ))}
                  </View>
                </View>
                {filtrosActivos > 0 ? (
                  <Pressable
                    testID="guia-filtros-quitar"
                    accessibilityRole="button"
                    accessibilityLabel={traducir('Quitar filtros')}
                    onPress={() => {
                      setComuna(null);
                      setCategoria(null);
                    }}
                    style={({ pressed }) => [
                      estilos.quitarFiltros,
                      pressed && { opacity: opacidad.presionado },
                    ]}
                  >
                    <Texto tono="primario">Quitar filtros</Texto>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <View testID="guia-conteo" accessible accessibilityLiveRegion="polite">
              <Texto tono="suave">
                {visibles.length === 1 ? '1 resultado' : `${visibles.length} resultados`}
              </Texto>
            </View>
          </View>

          {visibles.length === 0 ? (
            <View testID="guia-vacio">
              <Texto>
                No hay servicios con esa búsqueda. Intenta con otra palabra o quita un filtro.
              </Texto>
            </View>
          ) : (
            sectores.map((g) => (
              <Tarjeta key={g.clave} testID={`guia-sector-${g.clave}`} style={estilos.tarjeta}>
                <Titulo>{g.sector}</Titulo>
                <Texto variante="etiqueta" tono="suave">
                  {g.comuna}
                </Texto>
                {g.entradas.map((e) => (
                  <FilaServicio
                    key={e.id}
                    entrada={e}
                    onLlamar={() => onAbrirEnlace(enlaceTelefono(e.telefono))}
                  />
                ))}
              </Tarjeta>
            ))
          )}

          <Tarjeta testID="guia-oficinas" style={estilos.tarjeta}>
            <Titulo>Información turística</Titulo>
            {OFICINAS_INFORMACION.map((o) => (
              <View key={o.id} testID={`oficina-${o.id}`} style={estilos.oficina}>
                <Texto variante="etiqueta">{o.nombre}</Texto>
                <FilaContacto
                  icono="call"
                  texto={o.telefono}
                  etiqueta={`Llamar al ${o.telefono}`}
                  onPress={() => onAbrirEnlace(enlaceTelefono(o.telefono))}
                />
                <FilaContacto
                  icono="mail"
                  texto={o.correo}
                  etiqueta={`Escribir a ${o.correo}`}
                  onPress={() => onAbrirEnlace(enlaceCorreo(o.correo))}
                />
                <FilaContacto
                  icono="globe"
                  texto={o.web}
                  etiqueta={`Abrir el sitio ${o.web}`}
                  onPress={() => onAbrirEnlace(enlaceWeb(o.web))}
                />
                <Texto tono="suave">{`Facebook: ${o.facebook}`}</Texto>
              </View>
            ))}
          </Tarjeta>

          <Texto tono="suave">
            Fuente: folleto oficial del destino Angostura del Biobío. Los datos pueden haber
            cambiado: confirma por teléfono. «RG» es Registrado en SERNATUR y «Q» es Sello de
            calidad turística.
          </Texto>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function FilaContacto({
  icono,
  texto,
  etiqueta,
  onPress,
}: {
  icono: keyof typeof Ionicons.glyphMap;
  texto: string;
  etiqueta: string;
  onPress: () => void;
}) {
  const traducir = useTraduccion();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={traducir(etiqueta)}
      onPress={onPress}
      style={({ pressed }) => [estilos.contacto, pressed && { opacity: opacidad.presionado }]}
    >
      <Ionicons
        name={icono}
        size={tamanoIcono.normal}
        color={colores.primario}
        accessible={false}
      />
      <Texto tono="primario" style={estilos.textoFlexible}>
        {texto}
      </Texto>
    </Pressable>
  );
}

function FilaServicio({ entrada, onLlamar }: { entrada: EntradaGuia; onLlamar: () => void }) {
  const traducir = useTraduccion();
  const marcas = [
    entrada.registroSernatur ? 'Registrado en SERNATUR' : null,
    entrada.selloCalidad ? 'Sello de calidad turística' : null,
  ].filter((m): m is string => m !== null);
  return (
    <Pressable
      testID={`servicio-guia-${entrada.id}`}
      accessibilityRole="button"
      accessibilityLabel={traducir(
        [entrada.nombre, entrada.rubro, `teléfono ${entrada.telefono}`, ...marcas].join(', '),
      )}
      accessibilityHint={traducir('Abre la aplicación de llamadas')}
      onPress={onLlamar}
      style={({ pressed }) => [estilos.fila, pressed && { opacity: opacidad.presionado }]}
    >
      <View style={estilos.textoFlexible}>
        <Texto variante="etiqueta">{entrada.nombre}</Texto>
        <Texto tono="suave">{entrada.rubro}</Texto>
        <View style={estilos.filaTelefono}>
          <Ionicons
            name="call"
            size={tamanoIcono.pequeno}
            color={colores.primario}
            accessible={false}
          />
          <Texto tono="primario">{entrada.telefono}</Texto>
        </View>
        {marcas.length > 0 ? (
          <View style={estilos.marcas}>
            {marcas.map((m) => (
              <Chip key={m} texto={m} icono="ribbon" />
            ))}
          </View>
        ) : null}
      </View>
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
  oficina: { gap: espaciado.xs, paddingTop: espaciado.xs },
  contacto: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    minHeight: tactilMinimo,
  },
  filtros: { gap: espaciado.sm },
  botonFiltros: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    minHeight: altoBoton,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.textoSuave,
    borderRadius: radio.md,
    backgroundColor: colores.fondo,
  },
  botonFiltrosActivo: { borderColor: colores.primario },
  panelFiltros: {
    gap: espaciado.md,
    padding: espaciado.md,
    borderRadius: radio.md,
    backgroundColor: colores.superficie,
  },
  grupoFiltro: { gap: espaciado.xs },
  quitarFiltros: {
    minHeight: tactilMinimo,
    alignSelf: 'flex-start',
    justifyContent: 'center',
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
    gap: espaciado.sm,
    minHeight: tactilMinimo,
    paddingVertical: espaciado.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colores.borde,
  },
  filaTelefono: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
  marcas: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.xs, marginTop: espaciado.xs },
  textoFlexible: { flexShrink: 1 },
});
