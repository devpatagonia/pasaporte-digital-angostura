// Aviso de datos (HU12, CU-02): decisión informada de enviar datos anónimos (RN09).
// También se abre desde Ajustes («Cambiar mi decisión», `?desde=ajustes`): guarda la decisión y vuelve a
// Ajustes. Desde el inicio de la visita, guarda la decisión y sigue al mapa.
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useDatos } from '@/datos/expo/ProveedorDatos';
import { guardarConsentimiento, type Consentimiento } from '@/datos/repoSesion';
import { colores, espaciado, tamanoIcono, tipografia } from '@/tema';
import {
  Boton,
  EncabezadoIlustrado,
  Hexagono,
  MensajeError,
  Pantalla,
  Tarjeta,
  Texto,
  Titulo,
} from '@/ui';

const SE_ENVIA = [
  'Qué estaciones visitaste',
  'Tus respuestas a los desafíos',
  'Las insignias que obtienes',
  'La plataforma (Android o iOS) y la versión de la app',
];

const NO_SE_ENVIA = ['Tu nombre', 'Tu RUT', 'Tu correo', 'Tu ubicación', 'Tus fotos'];

type PropsLista = {
  titulo: string;
  icono: keyof typeof Ionicons.glyphMap;
  colorIcono: string;
  items: string[];
};

function ListaAviso({ titulo, icono, colorIcono, items }: PropsLista) {
  return (
    <Tarjeta style={estilos.tarjeta}>
      <Titulo style={tipografia.subtitulo}>{titulo}</Titulo>
      {items.map((item) => (
        <View key={item} style={estilos.fila}>
          <Ionicons name={icono} size={tamanoIcono.normal} color={colorIcono} accessible={false} />
          <View style={estilos.textoFila}>
            <Texto>{item}</Texto>
          </View>
        </View>
      ))}
    </Tarjeta>
  );
}

export default function AvisoDatos() {
  const { db, sesion, refrescarSesion } = useDatos();
  const router = useRouter();
  const { desde } = useLocalSearchParams<{ desde?: string }>();
  const [guardando, setGuardando] = useState<Consentimiento | null>(null);
  const [fallida, setFallida] = useState<Consentimiento | null>(null);
  const enCurso = useRef(false);

  if (sesion === null) return <Redirect href="/bienvenida" />;
  const uuidSesion = sesion.uuid_sesion;

  const decidir = async (decision: Consentimiento) => {
    if (enCurso.current) return; // evita doble toque
    enCurso.current = true;
    setGuardando(decision);
    setFallida(null);
    try {
      await guardarConsentimiento(db, uuidSesion, decision);
      await refrescarSesion();
      if (desde === 'ajustes' && router.canGoBack()) router.back();
      else router.replace('/mapa');
    } catch {
      setFallida(decision);
      setGuardando(null);
      enCurso.current = false;
    }
  };

  const ocupado = guardando !== null;

  return (
    <Pantalla testID="pantalla-aviso-datos" contenidoStyle={estilos.raiz}>
      {/* El hexágono con ícono (sin texto) va superpuesto a la ilustración; ningún texto va encima. */}
      <EncabezadoIlustrado
        variante="aviso"
        flotante={
          <Hexagono tamano="grande" relleno="fondo" borde="borde" elevado>
            <Ionicons
              name="analytics-outline"
              size={tamanoIcono.grande}
              color={colores.texto}
              accessible={false}
            />
          </Hexagono>
        }
      />

      <View style={estilos.pantalla}>
        <Texto variante="etiqueta" tono="suave">
          AVISO DE DATOS
        </Texto>
        <Titulo display="pequeno">¿Nos ayudas a mejorar el centro?</Titulo>
        <Texto>Si quieres, puedes enviar datos anónimos de tu visita. La decisión es tuya.</Texto>

        <ListaAviso
          titulo="Qué se envía"
          icono="checkmark-circle"
          colorIcono={colores.primario}
          items={SE_ENVIA}
        />
        <ListaAviso
          titulo="Qué no se envía"
          icono="close-circle"
          colorIcono={colores.textoSuave}
          items={NO_SE_ENVIA}
        />

        <View style={estilos.fila}>
          <Ionicons
            name="information-circle-outline"
            size={tamanoIcono.normal}
            color={colores.primario}
            accessible={false}
          />
          <View style={estilos.textoFila}>
            <Texto>
              Es opcional y la app funciona igual. Puedes cambiar tu decisión después, en Ajustes.
            </Texto>
          </View>
        </View>

        {fallida !== null ? (
          <MensajeError
            mensaje="No pudimos guardar tu decisión. Intenta de nuevo."
            onReintentar={() => decidir(fallida)}
          />
        ) : null}

        <View style={estilos.botones}>
          <Boton
            titulo="Acepto enviar datos anónimos"
            variante="secundario"
            cargando={guardando === 'aceptado'}
            deshabilitado={ocupado && guardando !== 'aceptado'}
            onPress={() => decidir('aceptado')}
          />
          <Boton
            titulo="Prefiero no enviar"
            variante="secundario"
            cargando={guardando === 'rechazado'}
            deshabilitado={ocupado && guardando !== 'rechazado'}
            onPress={() => decidir('rechazado')}
          />
        </View>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  pantalla: { padding: espaciado.md, gap: espaciado.md },
  tarjeta: { gap: espaciado.sm },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  textoFila: { flex: 1 },
  botones: { gap: espaciado.md, marginTop: espaciado.sm },
});
