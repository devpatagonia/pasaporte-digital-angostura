// Bienvenida (HU01, CU-01): crea la sesión anónima y, al cambiar la sesión, la redirección declarativa sigue al aviso de datos.
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useDatos } from '@/datos/expo/ProveedorDatos';
import { iniciarSesion } from '@/datos/repoSesion';
import { altoLogo, anchoLogo, colores, espaciado, tamanoIcono, tipografia } from '@/tema';
import { BotonHex, EncabezadoIlustrado, MensajeError, Pantalla, Texto } from '@/ui';

const LINEAS: { icono: keyof typeof Ionicons.glyphMap; texto: string }[] = [
  { icono: 'cloud-offline-outline', texto: 'Funciona sin internet.' },
  { icono: 'people-outline', texto: 'Es gratis y voluntaria: la visita y tu guía siguen igual.' },
  { icono: 'shield-checkmark-outline', texto: 'No te pide datos personales.' },
];

export default function Bienvenida() {
  const { db, dependencias, sesion, refrescarSesion } = useDatos();
  const [cargando, setCargando] = useState(false);
  const [hayError, setHayError] = useState(false);
  const enCurso = useRef(false);

  // Con sesión activa no se muestra (misma lógica que index.tsx).
  if (sesion !== null) {
    return <Redirect href={sesion.consentimiento === null ? '/aviso-datos' : '/mapa'} />;
  }

  const comenzar = async () => {
    if (enCurso.current) return; // evita doble toque
    enCurso.current = true;
    setCargando(true);
    setHayError(false);
    try {
      await iniciarSesion(db, dependencias);
      await refrescarSesion();
      // La navegación la hace el <Redirect> de arriba cuando cambia la sesión.
    } catch {
      setHayError(true);
      setCargando(false);
      enCurso.current = false;
    }
  };

  return (
    <Pantalla testID="pantalla-bienvenida" contenidoStyle={estilos.pantalla}>
      {/* El logo de Colbún va siempre sobre fondo blanco (04_marca.md). */}
      <View style={estilos.bandaLogo}>
        <Image
          source={require('../../assets/marca/logo.png')}
          accessible
          accessibilityRole="image"
          accessibilityLabel="Colbún"
          contentFit="contain"
          style={estilos.logo}
        />
      </View>

      <EncabezadoIlustrado variante="bienvenida">
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel="Explora Angostura, sello a sello"
          style={estilos.titulo}
        >
          <Text style={estilos.display}>EXPLORA ANGOSTURA,</Text>
          <View style={estilos.destacado}>
            <Text style={estilos.display}>SELLO A SELLO</Text>
            <View style={estilos.subrayado} />
          </View>
        </View>
        <Texto>
          Recorre las estaciones, descubre especies del entorno y completa tu pasaporte.
        </Texto>
      </EncabezadoIlustrado>

      <View style={estilos.cuerpo}>
        <View style={estilos.lineas}>
          {LINEAS.map((linea) => (
            <View key={linea.texto} style={estilos.linea}>
              <Ionicons
                name={linea.icono}
                size={tamanoIcono.normal}
                color={colores.primario}
                accessible={false}
              />
              <View style={estilos.textoLinea}>
                <Texto>{linea.texto}</Texto>
              </View>
            </View>
          ))}
        </View>

        <View style={estilos.linea}>
          <Ionicons
            name="lock-closed-outline"
            size={tamanoIcono.normal}
            color={colores.textoSuave}
            accessible={false}
          />
          <View style={estilos.textoLinea}>
            <Texto variante="pequeno" tono="suave">
              Sin cuenta · se crea una sesión anónima en este teléfono
            </Texto>
          </View>
        </View>

        {hayError ? (
          <MensajeError
            mensaje="No pudimos crear tu pasaporte. Intenta de nuevo."
            onReintentar={comenzar}
          />
        ) : null}
        <BotonHex
          titulo="Comenzar recorrido"
          icono="compass-outline"
          cargando={cargando}
          onPress={comenzar}
        />
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  pantalla: { paddingHorizontal: 0, paddingVertical: 0 },
  bandaLogo: {
    alignItems: 'center',
    padding: espaciado.md,
    backgroundColor: colores.fondo,
  },
  logo: { width: anchoLogo, height: altoLogo, maxWidth: '60%' },
  titulo: { alignItems: 'flex-start' },
  display: { ...tipografia.display.grande, color: colores.texto },
  destacado: { alignSelf: 'flex-start' },
  // Subrayado naranja bajo «SELLO A SELLO»; el texto queda oscuro (el naranja no sirve como color de texto).
  subrayado: { height: espaciado.sm, backgroundColor: colores.acento },
  cuerpo: { padding: espaciado.md, gap: espaciado.lg },
  lineas: { gap: espaciado.md },
  linea: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  textoLinea: { flex: 1 },
});
