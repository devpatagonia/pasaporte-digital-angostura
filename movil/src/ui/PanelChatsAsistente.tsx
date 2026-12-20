import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  useAnimatedValue,
  useWindowDimensions,
  View,
  type HostInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  anchoMaximoContenido,
  colores,
  duracion,
  espaciado,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
} from '@/tema';
import { Boton } from './Boton';
import { BotonCircular } from './BotonCircular';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type PropsPanelChatsAsistente = {
  chats: readonly { id: number; titulo: string }[];
  idActivo: number;
  onElegirChat: (id: number) => void;
  onNuevoChat: () => void;
  onCerrar: () => void;
  reducirMovimiento: boolean | null;
};

export function PanelChatsAsistente({
  chats,
  idActivo,
  onElegirChat,
  onNuevoChat,
  onCerrar,
  reducirMovimiento,
}: PropsPanelChatsAsistente) {
  const traducir = useTraduccion();
  const titulo = useRef<HostInstance>(null);
  const { width } = useWindowDimensions();
  const ancho = Math.min(width, anchoMaximoContenido) * 0.8;
  const entrada = useAnimatedValue(reducirMovimiento === false ? 0 : 1);

  useEffect(() => {
    const enfocar = () => {
      if (titulo.current) AccessibilityInfo.sendAccessibilityEvent(titulo.current, 'focus');
    };
    if (reducirMovimiento !== false) {
      entrada.setValue(1);
      enfocar();
      return;
    }
    const animacion = Animated.timing(entrada, {
      toValue: 1,
      duration: duracion.media,
      useNativeDriver: true,
    });
    animacion.start(({ finished }) => {
      if (finished) enfocar();
    });
    return () => animacion.stop();
  }, [entrada, reducirMovimiento]);

  const translateX = entrada.interpolate({ inputRange: [0, 1], outputRange: [-ancho, 0] });
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal onAccessibilityEscape={onCerrar}>
      <Pressable
        testID="asistente-panel-velo"
        accessible={false}
        importantForAccessibility="no"
        onPress={onCerrar}
        style={[StyleSheet.absoluteFill, estilos.velo]}
      />
      <Animated.View
        testID="asistente-panel"
        style={[estilos.panel, { width: ancho, transform: [{ translateX }] }]}
      >
        <SafeAreaView edges={['bottom']} style={estilos.contenido}>
          <View style={estilos.cabecera}>
            <Titulo ref={titulo} style={estilos.titulo}>
              Chats
            </Titulo>
            <BotonCircular icono="close" etiqueta="Cerrar menú de chats" onPress={onCerrar} />
          </View>
          <ScrollView contentContainerStyle={estilos.lista}>
            <Boton
              testID="asistente-nuevo-chat"
              titulo="Nuevo chat"
              icono="add"
              onPress={onNuevoChat}
            />
            {chats.map(({ id, titulo }) => {
              const activo = id === idActivo;
              return (
                <Pressable
                  key={id}
                  testID={`asistente-chat-${id}`}
                  accessibilityRole="button"
                  accessibilityLabel={titulo === 'Chat nuevo' ? traducir(titulo) : titulo}
                  accessibilityState={{ selected: activo }}
                  onPress={() => onElegirChat(id)}
                  style={({ pressed }) => [
                    estilos.chat,
                    activo && estilos.activo,
                    pressed && { opacity: opacidad.presionado },
                  ]}
                >
                  <Ionicons
                    name={activo ? 'checkmark-circle' : 'chatbubble-outline'}
                    color={colores.texto}
                    size={tamanoIcono.normal}
                    accessible={false}
                  />
                  <Texto
                    literal={titulo !== 'Chat nuevo'}
                    variante={activo ? 'chipSeleccionado' : 'chip'}
                    style={estilos.titulo}
                  >
                    {titulo}
                  </Texto>
                </Pressable>
              );
            })}
            <Texto tono="suave" variante="pequeno">
              Los chats se guardan solo mientras la aplicación está abierta.
            </Texto>
          </ScrollView>
        </SafeAreaView>
      </Animated.View>
    </View>
  );
}

const estilos = StyleSheet.create({
  velo: { backgroundColor: colores.sombra, opacity: opacidad.velo },
  panel: { flex: 1, backgroundColor: colores.fondo, borderTopRightRadius: radio.lg },
  contenido: { flex: 1, padding: espaciado.md, gap: espaciado.md },
  cabecera: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titulo: { flexShrink: 1 },
  lista: { gap: espaciado.sm, paddingBottom: espaciado.md },
  chat: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: tactilMinimo,
    gap: espaciado.sm,
    padding: espaciado.sm,
    borderRadius: radio.md,
    backgroundColor: colores.superficie,
  },
  activo: { backgroundColor: colores.acento },
});
