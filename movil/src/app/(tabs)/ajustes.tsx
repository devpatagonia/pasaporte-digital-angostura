import { useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';

import { useDatos } from '@/datos/expo/ProveedorDatos';
import { cerrarSesion } from '@/datos/repoSesion';
import { espaciado, tipografia } from '@/tema';
import { Boton, MensajeError, Pantalla, Texto, Titulo } from '@/ui';

// [PRUEBA] Ajustes provisional: privacidad, sincronización y borrado llegan en las etapas 5 y 6.
// La sección «Desarrollo» existe solo con __DEV__ (nunca llega al visitante).
export default function Ajustes() {
  const { db, dependencias, sesion, refrescarSesion, reiniciar } = useDatos();
  const router = useRouter();
  const [hayError, setHayError] = useState(false);
  const enCurso = useRef(false);

  // Sin sesión (tras cerrarla o reiniciar la base) no hay nada que ajustar: vuelve al inicio.
  if (sesion === null) return <Redirect href="/bienvenida" />;
  const uuidSesion = sesion.uuid_sesion;

  const ejecutarCierre = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setHayError(false);
    try {
      // Guarda el evento cierre_sesion y cierra la sesión en una sola transacción.
      await cerrarSesion(db, uuidSesion, dependencias);
      await refrescarSesion();
      router.replace('/bienvenida');
    } catch {
      setHayError(true);
    } finally {
      enCurso.current = false;
    }
  };

  const confirmarCierre = () =>
    Alert.alert(
      'Cerrar sesión de prueba',
      'Se cierra la sesión actual y vuelves a la bienvenida. El avance queda guardado en la base.',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Cerrar sesión', style: 'destructive', onPress: () => void ejecutarCierre() },
      ],
    );

  const confirmarReinicio = () =>
    Alert.alert(
      'Borrar base y recargar contenido',
      'Se borra TODO el avance de este teléfono y se vuelve a cargar el contenido de prueba. No se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        // La app queda en «cargando» y, al volver, esta pantalla redirige a la bienvenida (sin sesión).
        { text: 'Borrar todo', style: 'destructive', onPress: () => reiniciar() },
      ],
    );

  return (
    <Pantalla testID="pantalla-ajustes">
      <Titulo display="mediano">AJUSTES</Titulo>
      <Texto>Disponible en una próxima etapa</Texto>
      <Texto variante="pequeno" tono="suave">
        [PRUEBA]
      </Texto>

      {__DEV__ ? (
        <View testID="seccion-desarrollo" style={estilos.seccion}>
          <Titulo style={tipografia.subtitulo}>Desarrollo</Titulo>
          <Texto variante="pequeno" tono="suave">
            [PRUEBA] Solo se ve en modo desarrollo.
          </Texto>
          {hayError ? (
            <MensajeError mensaje="No pudimos cerrar la sesión. Intenta de nuevo." />
          ) : null}
          <Boton
            titulo="Cerrar sesión de prueba"
            variante="secundario"
            onPress={confirmarCierre}
            testID="boton-cerrar-sesion"
          />
          <Boton
            titulo="Borrar base y recargar contenido"
            variante="secundario"
            onPress={confirmarReinicio}
            testID="boton-reiniciar-base"
          />
        </View>
      ) : null}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  seccion: { gap: espaciado.md, marginTop: espaciado.lg },
});
