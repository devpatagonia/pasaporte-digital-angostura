// Bienvenida (HU01, CU-01): crea la sesión anónima y, al cambiar la sesión, la redirección declarativa sigue al aviso de datos.
// Diseño sin desplazamiento: con letra normal cabe completa en un teléfono de 640 dp de alto. La banda de
// ilustración es elástica (toma el alto libre y es lo primero que cede) y el botón va fijo al pie. Solo si
// el contenido no cabe (letra grande o pantalla pequeña) se activa el desplazamiento; nada se recorta.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Redirect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useDatos } from '@/datos/expo/ProveedorDatos';
import { totalEstacionesInstaladas } from '@/datos/consultas';
import { iniciarSesion } from '@/datos/repoSesion';
import { useAvisoBorrado } from '@/sincronizacion/useSincronizacion';
import { altoLogoCompacto, anchoLogoCompacto, colores, espaciado, tamanoIcono } from '@/tema';
import { BotonHex, EncabezadoIlustrado, MensajeError, Pantalla, Texto, Titulo } from '@/ui';

const LINEAS: { icono: keyof typeof Ionicons.glyphMap; texto: string }[] = [
  { icono: 'cloud-offline-outline', texto: 'Funciona sin internet.' },
  { icono: 'people-outline', texto: 'Es gratis y voluntaria: la visita y tu guía siguen igual.' },
  { icono: 'shield-checkmark-outline', texto: 'No te pide cuenta ni datos personales.' },
];

const MENSAJES_BORRADO = {
  pendiente: 'Borrado en el servidor pendiente',
  confirmado: 'El servidor confirmó el borrado',
  fallido: 'No se pudo confirmar el borrado en el servidor',
} as const;

export default function Bienvenida() {
  const { db, dependencias, sesion, refrescarSesion } = useDatos();
  const [cargando, setCargando] = useState(false);
  const [hayError, setHayError] = useState(false);
  const enCurso = useRef(false);
  const avisoBorrado = useAvisoBorrado();
  const mensajeBorrado = avisoBorrado === null ? null : MENSAJES_BORRADO[avisoBorrado];
  // N de estaciones del contenido instalado; mientras carga (o si falla) el texto va sin número.
  const [totalEstaciones, setTotalEstaciones] = useState(0);

  useEffect(() => {
    if (sesion === null && mensajeBorrado !== null && Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(mensajeBorrado);
    }
  }, [mensajeBorrado, sesion]);

  useEffect(() => {
    let activo = true;
    totalEstacionesInstaladas(db)
      .then((total) => {
        if (activo) setTotalEstaciones(total);
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, [db]);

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
    <Pantalla
      testID="pantalla-bienvenida"
      contenidoStyle={estilos.pantalla}
      desplazarSoloSiDesborda
      pie={
        <>
          {/* El error va junto al botón, para que se vea aunque el contenido esté desplazado. */}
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
        </>
      }
    >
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

      {/* Título y subtítulo sobre cielo liso; debajo, la banda de ilustración elástica, sin texto encima
          (solo su etiqueta). Todo crece con el texto al 200 %: no hay alturas fijas. */}
      <EncabezadoIlustrado variante="bienvenida" elastico testID="bienvenida-encabezado">
        <View
          accessible
          accessibilityRole="header"
          accessibilityLabel="Explora Angostura, sello a sello"
          style={estilos.titulo}
        >
          <Titulo display="mediano" encabezado={false}>
            EXPLORA ANGOSTURA,
          </Titulo>
          <View style={estilos.destacado}>
            <Titulo display="mediano" encabezado={false}>
              SELLO A SELLO
            </Titulo>
            <View style={estilos.subrayado} />
          </View>
        </View>
        <Texto>
          Recorre {totalEstaciones > 0 ? `${totalEstaciones} estaciones` : 'las estaciones'},
          descubre especies del entorno y completa tu pasaporte.
        </Texto>
      </EncabezadoIlustrado>

      {mensajeBorrado !== null ? (
        <View style={estilos.avisoBorrado} accessibilityLiveRegion="polite">
          <Texto>{mensajeBorrado}</Texto>
        </View>
      ) : null}

      <View testID="bienvenida-garantias" style={estilos.garantias}>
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
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  pantalla: { paddingHorizontal: 0, paddingVertical: 0 },
  bandaLogo: {
    alignItems: 'center',
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.sm,
    backgroundColor: colores.fondo,
  },
  logo: { width: anchoLogoCompacto, height: altoLogoCompacto, maxWidth: '60%' },
  titulo: { alignItems: 'flex-start' },
  destacado: { alignSelf: 'flex-start' },
  // Subrayado naranja bajo «SELLO A SELLO»; el texto queda oscuro (el naranja no sirve como color de texto).
  subrayado: { height: espaciado.sm, backgroundColor: colores.acento },
  garantias: {
    gap: espaciado.sm,
    paddingHorizontal: espaciado.md,
    paddingTop: espaciado.md,
    paddingBottom: espaciado.sm,
  },
  linea: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  textoLinea: { flex: 1 },
  avisoBorrado: { paddingHorizontal: espaciado.md, paddingTop: espaciado.md },
});
