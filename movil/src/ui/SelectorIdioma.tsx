import { useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useIdioma, useTraduccion } from '@/idiomas/Idioma';
import type { Idioma } from '@/idiomas/traduccion';
import {
  altoBoton,
  anchoMaximoContenido,
  colores,
  espaciado,
  opacidad,
  radio,
  tamanoIcono,
} from '@/tema';
import { Boton } from './Boton';
import { BotonCircular } from './BotonCircular';
import { SelectorOpciones } from './SelectorOpciones';
import { Texto } from './Texto';
import { useReducirMovimiento } from './useReducirMovimiento';

const opciones = [
  { valor: 'es', texto: 'Español' },
  { valor: 'en', texto: 'English' },
] as const;

export function SelectorIdioma({ compacto = false }: { compacto?: boolean }) {
  const { idioma, aplicar } = useIdioma();
  const traducir = useTraduccion();
  const [visible, mostrar] = useState(false);
  const [seleccion, elegir] = useState<Idioma>(idioma);
  const [guardando, guardar] = useState(false);
  const [error, avisar] = useState(false);
  const reducir = useReducirMovimiento();
  const tituloRef = useRef<HostInstance>(null);
  const actual = idioma === 'es' ? 'Español' : 'English';
  const etiqueta = idioma === 'es' ? 'Idioma / Language' : 'Language / Idioma';
  const abrir = () => {
    elegir(idioma);
    avisar(false);
    mostrar(true);
  };
  const cerrar = () => {
    if (!guardando) mostrar(false);
  };
  async function confirmar() {
    if (guardando) return;
    guardar(true);
    try {
      await aplicar(seleccion);
      mostrar(false);
    } catch {
      avisar(true);
    } finally {
      guardar(false);
    }
  }
  return (
    <>
      <Pressable
        testID="idioma-abrir"
        accessibilityRole="button"
        accessibilityLabel={etiqueta + ', ' + actual}
        onPress={abrir}
        style={({ pressed }) => [
          estilos.abrir,
          compacto && estilos.compacto,
          pressed && estilos.presionado,
        ]}
      >
        <Ionicons
          name="globe-outline"
          size={tamanoIcono.normal}
          color={colores.primario}
          accessible={false}
        />
        <View style={[estilos.flexible, !compacto && estilos.expandir]}>
          <Texto variante="boton" tono="primario">
            {compacto ? 'ES / EN' : 'Idioma'}
          </Texto>
        </View>
        {!compacto && <Texto>{actual}</Texto>}
        {!compacto && (
          <Ionicons
            name="chevron-forward"
            size={tamanoIcono.normal}
            color={colores.primario}
            accessible={false}
          />
        )}
      </Pressable>
      {visible && (
        <Modal
          transparent
          visible
          onRequestClose={cerrar}
          animationType={reducir === false ? 'fade' : 'none'}
          onShow={() => {
            if (tituloRef.current)
              AccessibilityInfo.sendAccessibilityEvent(tituloRef.current, 'focus');
          }}
        >
          <View style={estilos.fondo}>
            <Pressable
              style={[StyleSheet.absoluteFill, estilos.velo]}
              accessible={false}
              onPress={cerrar}
            />
            <SafeAreaView
              edges={['bottom']}
              style={estilos.hoja}
              accessibilityViewIsModal
              onAccessibilityEscape={cerrar}
            >
              <ScrollView contentContainerStyle={estilos.contenido}>
                <View style={estilos.cabecera}>
                  <View
                    ref={tituloRef}
                    accessible
                    accessibilityRole="header"
                    style={estilos.flexible}
                  >
                    <Texto variante="subtitulo">{etiqueta}</Texto>
                  </View>
                  <BotonCircular
                    icono="close"
                    etiqueta={traducir('Cerrar selector de idioma')}
                    onPress={cerrar}
                    testID="idioma-cerrar"
                  />
                </View>
                <SelectorOpciones<Idioma>
                  titulo="Elegir idioma"
                  testID="idioma-opciones"
                  opciones={opciones}
                  seleccionado={seleccion}
                  disposicion="lista"
                  onElegir={(valor) => {
                    if (!guardando) elegir(valor);
                  }}
                />
                <Texto tono="suave">Puedes cambiar el idioma sin conexión.</Texto>
                {error && (
                  <View accessible accessibilityRole="alert">
                    <Texto tono="error">No pudimos guardar el idioma. Intenta de nuevo.</Texto>
                  </View>
                )}
                <Boton
                  testID="idioma-aplicar"
                  titulo="Aplicar / Apply"
                  cargando={guardando}
                  onPress={confirmar}
                />
              </ScrollView>
            </SafeAreaView>
          </View>
        </Modal>
      )}
    </>
  );
}

const estilos = StyleSheet.create({
  abrir: {
    minHeight: altoBoton,
    backgroundColor: colores.fondo,
    borderRadius: radio.md,
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: espaciado.sm,
    alignItems: 'center',
  },
  compacto: { paddingHorizontal: espaciado.sm, borderRadius: radio.completo },
  expandir: { flexGrow: 1 },
  flexible: { flexShrink: 1 },
  presionado: { opacity: opacidad.presionado },
  fondo: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  velo: { backgroundColor: colores.sombra, opacity: opacidad.velo },
  hoja: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    maxHeight: '90%',
    backgroundColor: colores.fondo,
    borderTopLeftRadius: radio.lg,
    borderTopRightRadius: radio.lg,
    overflow: 'hidden',
  },
  contenido: { padding: espaciado.lg, gap: espaciado.md },
  cabecera: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: espaciado.sm,
  },
});
