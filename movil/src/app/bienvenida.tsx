// Bienvenida (HU01, CU-01): crea la sesión anónima y, al cambiar la sesión, la redirección declarativa sigue al aviso de datos.
import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useDatos } from '@/datos/expo/ProveedorDatos';
import { iniciarSesion } from '@/datos/repoSesion';
import { anchoLogo, colores, espaciado, grosorBorde, altoLogo, radio, tamanoIcono } from '@/tema';
import { Boton, MensajeError, Pantalla, Texto, Titulo } from '@/ui';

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
      <View style={estilos.superior}>
        <Image
          source={require('../../assets/marca/logo.png')}
          accessible
          accessibilityRole="image"
          accessibilityLabel="Colbún"
          contentFit="contain"
          style={estilos.logo}
        />

        <View
          accessible
          accessibilityLabel="Marcador de imagen de prueba: aquí irá una foto del embalse o del río"
          style={estilos.marcador}
        >
          <Ionicons
            name="image-outline"
            size={tamanoIcono.grande}
            color={colores.textoSuave}
            accessible={false}
          />
          <Texto variante="pequeno" tono="suave" centrado>
            [PRUEBA] Aquí irá una foto del embalse o del río
          </Texto>
        </View>

        <Titulo centrado>Pasaporte Digital Angostura</Titulo>
        <Texto tono="suave" centrado>
          Recorre las estaciones, descubre especies y junta sellos.
        </Texto>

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
      </View>

      <View style={estilos.inferior}>
        {hayError ? (
          <MensajeError
            mensaje="No pudimos crear tu pasaporte. Intenta de nuevo."
            onReintentar={comenzar}
          />
        ) : null}
        <Boton
          titulo="Comenzar recorrido"
          icono="arrow-forward"
          cargando={cargando}
          onPress={comenzar}
        />
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  pantalla: { justifyContent: 'space-between', gap: espaciado.lg },
  superior: { alignItems: 'center', gap: espaciado.md },
  inferior: { gap: espaciado.md },
  logo: {
    width: anchoLogo,
    height: altoLogo,
    maxWidth: '60%',
    marginVertical: espaciado.md,
  },
  marcador: {
    alignSelf: 'stretch',
    alignItems: 'center',
    gap: espaciado.sm,
    padding: espaciado.xl,
    backgroundColor: colores.superficie,
    borderWidth: grosorBorde.fino,
    borderStyle: 'dashed',
    borderColor: colores.borde,
    borderRadius: radio.lg,
  },
  lineas: { alignSelf: 'stretch', gap: espaciado.md, marginTop: espaciado.sm },
  linea: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  textoLinea: { flex: 1 },
});
