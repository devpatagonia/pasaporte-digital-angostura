import { useTraduccion } from '@/idiomas/Idioma';
// Bienvenida (HU01, CU-01): crea la sesión anónima y, al cambiar la sesión, la redirección declarativa sigue al aviso de datos.
// Diseño: paisaje del Centro a pantalla completa; arriba, el logo de Angostura del Biobío sobre el cielo y el
// saludo en una píldora verde; abajo, la mascota asomada sobre una tarjeta blanca (subtítulo, garantías y logo
// de Colbún). Ningún texto va directo sobre el fondo ni la mascota (excepción de color, 04_marca.md). Con letra
// normal cabe sin desplazar en un teléfono de 640 dp de alto; la mascota es elástica y lo primero que cede (en
// pantallas bajas no se dibuja). El botón va fijo al pie. Solo si el contenido no cabe (letra grande o pantalla
// pequeña) se activa el desplazamiento; nada se recorta.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Redirect, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

import { useAvatar } from '@/avatar/useAvatar';
import { useDatos } from '@/datos/expo/ProveedorDatos';
import { totalEstacionesInstaladas } from '@/datos/consultas';
import { SelectorIdioma } from '@/ui/SelectorIdioma';
import { iniciarSesion } from '@/datos/repoSesion';
import { useAvisoBorrado } from '@/sincronizacion/useSincronizacion';
import {
  altoLogoCentro,
  altoLogoCompacto,
  anchoLogoCentro,
  anchoLogoCompacto,
  anchoMaximoLogoCentro,
  anchoMaximoLogoCompacto,
  colores,
  espaciado,
  radio,
  tamanoIcono,
} from '@/tema';
import {
  AvisoBorrado,
  Boton,
  BotonHex,
  FondoPaisaje,
  MascotaAsomada,
  MensajeError,
  Pantalla,
  Tarjeta,
  Texto,
  textoAnuncioBorrado,
  Titulo,
} from '@/ui';

const LINEAS: { icono: keyof typeof Ionicons.glyphMap; texto: string }[] = [
  { icono: 'cloud-offline-outline', texto: 'Funciona sin internet.' },
  { icono: 'people-outline', texto: 'Es gratis y voluntaria: la visita y tu guía siguen igual.' },
  { icono: 'shield-checkmark-outline', texto: 'No te pide cuenta ni datos personales.' },
];

export default function Bienvenida() {
  const traducir = useTraduccion();
  const { db, dependencias, sesion, refrescarSesion } = useDatos();
  // Avatar del pasaporte (08_avatar.md): «Ya tengo un pasaporte» solo con EXPO_PUBLIC_AVATAR_ACTIVO=1.
  const { activo: avatarActivo } = useAvatar();
  const [cargando, setCargando] = useState(false);
  const [hayError, setHayError] = useState(false);
  const [descartandoAviso, setDescartandoAviso] = useState(false);
  const enCurso = useRef(false);
  const descartandoRef = useRef(false);
  const ultimoAnuncio = useRef<{ clave: string; texto: string } | null>(null);
  const { aviso: avisoBorrado, descartar: descartarAvisoBorrado } = useAvisoBorrado();
  const anuncioBorrado = textoAnuncioBorrado(avisoBorrado);
  const claveAnuncio =
    anuncioBorrado === ''
      ? null
      : `${anuncioBorrado}|${avisoBorrado.hastaIdFallido ?? ''}|${avisoBorrado.hastaIdConfirmado ?? ''}`;
  // N de estaciones del contenido instalado; mientras carga (o si falla) el texto va sin número.
  const [totalEstaciones, setTotalEstaciones] = useState(0);

  useEffect(() => {
    if (sesion !== null || claveAnuncio === null) {
      ultimoAnuncio.current = null;
      return;
    }
    const anterior = ultimoAnuncio.current;
    if (anterior?.clave === claveAnuncio) return;
    ultimoAnuncio.current = { clave: claveAnuncio, texto: anuncioBorrado };
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(traducir(anuncioBorrado));
    } else if (
      Platform.OS === 'android' &&
      anterior !== null &&
      anterior.texto === anuncioBorrado
    ) {
      // En Android, accessibilityLiveRegion anuncia cambios de texto; si solo cambia la identidad
      // del aviso manteniendo idéntico texto visible, forzamos el reanuncio explícito.
      AccessibilityInfo.announceForAccessibility(traducir(anuncioBorrado));
    }
  }, [traducir, anuncioBorrado, claveAnuncio, sesion]);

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

  const confirmarLecturaAviso = async () => {
    if (descartandoRef.current) return;
    const cotas = {
      hastaIdConfirmado: avisoBorrado.hastaIdConfirmado,
      hastaIdFallido: avisoBorrado.hastaIdFallido,
    };
    if (cotas.hastaIdConfirmado === null && cotas.hastaIdFallido === null) return;
    descartandoRef.current = true;
    setDescartandoAviso(true);
    try {
      await descartarAvisoBorrado(cotas);
    } catch {
      // Si falla SQLite, se conserva el aviso y se libera el botón para reintentar.
    } finally {
      descartandoRef.current = false;
      setDescartandoAviso(false);
    }
  };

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
      fondo={<FondoPaisaje />}
      contenidoStyle={estilos.pantalla}
      desplazarSoloSiDesborda
      pie={
        <>
          {/* El error va junto al botón, para que se vea aunque el contenido esté desplazado. Va sobre una
              superficie blanca: el pie es transparente sobre el paisaje. */}
          {hayError ? (
            <View testID="bienvenida-error" style={estilos.superficieError}>
              <MensajeError
                mensaje="No pudimos crear tu pasaporte. Intenta de nuevo."
                onReintentar={comenzar}
              />
            </View>
          ) : null}
          <BotonHex
            titulo="Comenzar recorrido"
            icono="compass-outline"
            cargando={cargando}
            onPress={comenzar}
          />
          {avatarActivo ? (
            <Boton
              testID="bienvenida-recuperar"
              titulo="Ya tengo un pasaporte"
              icono="cloud-download-outline"
              variante="secundario"
              deshabilitado={cargando}
              accessibilityHint="Recupera tu avance con tu código de recuperación"
              onPress={() => router.push('/avatar/recuperar')}
            />
          ) : null}
        </>
      }
    >
      <View style={estilos.superior}>
        <View style={estilos.cabecera}>
          {/* Logo del Centro sobre el cielo: es una imagen con su propio texto (autorizada, 04_marca.md). */}
          <Image
            source={require('../../assets/bienvenida/logo-angostura-biobio.webp')}
            accessible
            accessibilityRole="image"
            accessibilityLabel="Angostura del Biobío, Quilaco y Santa Bárbara"
            contentFit="contain"
            style={estilos.logoCentro}
          />
          <SelectorIdioma compacto />
        </View>

        {/* Saludo centrado (excepción de alineación, 07 §1) en píldora verde con texto oscuro (7,43:1). */}
        <View testID="bienvenida-saludo" style={estilos.saludo}>
          <Titulo display="mediano" centrado>
            ¡Te damos la bienvenida!
          </Titulo>
        </View>

        {anuncioBorrado !== '' ? (
          <View style={estilos.avisoBorrado}>
            <AvisoBorrado
              resumen={avisoBorrado}
              descartando={descartandoAviso}
              onEntendido={() => void confirmarLecturaAviso()}
            />
          </View>
        ) : null}
      </View>

      {/* Abajo: la mascota (elástica, decorativa) se asoma sobre la tarjeta blanca con todo el texto. */}
      <View style={estilos.inferior}>
        <MascotaAsomada testID="bienvenida-mascota" />
        <Tarjeta testID="bienvenida-tarjeta" style={estilos.tarjeta}>
          <Texto>
            Recorre {totalEstaciones > 0 ? `${totalEstaciones} estaciones` : 'las estaciones'},
            descubre especies del entorno y completa tu pasaporte.
          </Texto>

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

          {/* El logo de Colbún va siempre sobre fondo blanco (04_marca.md): dentro de la tarjeta. */}
          <Image
            source={require('../../assets/marca/logo.png')}
            accessible
            accessibilityRole="image"
            accessibilityLabel="Colbún"
            contentFit="contain"
            style={estilos.logo}
          />
        </Tarjeta>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  // Arriba poco margen: el logo del Centro queda cerca del borde, como en la propuesta.
  pantalla: { paddingTop: espaciado.sm },
  superior: { alignItems: 'center', gap: espaciado.md },
  cabecera: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaciado.sm,
  },
  logoCentro: {
    flexShrink: 1,
    width: anchoLogoCentro,
    height: altoLogoCentro,
    maxWidth: anchoMaximoLogoCentro,
  },
  saludo: {
    maxWidth: '100%',
    paddingHorizontal: espaciado.md,
    paddingVertical: espaciado.xs,
    borderRadius: radio.completo,
    backgroundColor: colores.verde,
  },
  avisoBorrado: { alignSelf: 'stretch' },
  // Toma el alto libre: la mascota crece en él y el sobrante queda como cielo sobre ella.
  inferior: { flexGrow: 1, justifyContent: 'flex-end', paddingTop: espaciado.md },
  tarjeta: { gap: espaciado.sm },
  garantias: { gap: espaciado.sm },
  linea: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  textoLinea: { flex: 1 },
  logo: {
    alignSelf: 'center',
    width: anchoLogoCompacto,
    height: altoLogoCompacto,
    maxWidth: anchoMaximoLogoCompacto,
  },
  superficieError: { backgroundColor: colores.fondo, borderRadius: radio.lg },
});
