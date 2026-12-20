// Abre la base local, carga el contenido si falta y expone base y sesión activa a las pantallas.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';

import { ProveedorActualizacion } from '@/actualizacion/expo/ProveedorActualizacion';
import { avatarActivo } from '@/avatar/clienteAvatar';
import { dependenciasAvatarExpo } from '@/avatar/expo/dependenciasAvatarExpo';
import { ProveedorAvatar } from '@/avatar/ProveedorAvatar';
import { ProveedorSincronizacion } from '@/sincronizacion/expo/ProveedorSincronizacion';
import { Cargando, MensajeError, Pantalla } from '@/ui';

import type { BaseDatos } from '../baseDatos';
import { sesionActiva, type Sesion } from '../repoSesion';
import { dependenciasExpo } from './dependenciasExpo';
import { exigirModoDesarrollo } from './modoDesarrollo';
import { prepararDatosLocales, reiniciarBase } from './prepararDatosLocales';
import type { Dependencias } from '../dependencias';

export type ContextoDatos = {
  db: BaseDatos;
  dependencias: Dependencias;
  /** Sesión activa (null si aún no se comenzó el recorrido). */
  sesion: Sesion | null;
  /** Vuelve a leer la sesión desde SQLite (tras crearla o cambiar el consentimiento). */
  refrescarSesion: () => Promise<Sesion | null>;
  /**
   * SOLO DESARROLLO: borra la base local y vuelve a prepararla. Deja la app en «cargando»
   * (las pantallas se desmontan antes de cerrar la conexión). Lanza si __DEV__ es false.
   */
  reiniciar: () => void;
};

const Contexto = createContext<ContextoDatos | null>(null);

// Se lee una vez: Expo reemplaza EXPO_PUBLIC_* al empaquetar.
const AVATAR_ACTIVO = avatarActivo();

export function useDatos(): ContextoDatos {
  const contexto = useContext(Contexto);
  if (contexto === null) {
    throw new Error('useDatos debe usarse dentro de ProveedorDatos');
  }
  return contexto;
}

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error' }
  | { tipo: 'listo'; db: BaseDatos; sesion: Sesion | null };

export function ProveedorDatos({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  // Cada intento dispara el efecto; `reiniciar` indica si antes se borra la base.
  const [intento, setIntento] = useState<{ numero: number; reiniciar: boolean }>({
    numero: 0,
    reiniciar: false,
  });

  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        // El efecto corre tras renderizar «cargando»: las pantallas ya no usan la base cuando
        // reiniciarBase la cierra.
        const { db } = await (intento.reiniciar ? reiniciarBase() : prepararDatosLocales());
        const sesion = await sesionActiva(db);
        if (activo) setEstado({ tipo: 'listo', db, sesion });
      } catch {
        // Mensaje amigable al visitante; el detalle técnico no le sirve.
        if (activo) setEstado({ tipo: 'error' });
      }
    })();
    return () => {
      activo = false;
    };
  }, [intento]);

  const db = estado.tipo === 'listo' ? estado.db : null;
  const refrescarSesion = useCallback(async () => {
    if (db === null) return null;
    const sesion = await sesionActiva(db);
    // El proveedor es la raíz de la app: no se desmonta mientras las pantallas lo usan.
    setEstado({ tipo: 'listo', db, sesion });
    return sesion;
  }, [db]);

  const reiniciar = useCallback(() => {
    // Lanza antes de tocar el estado: fuera de desarrollo la app sigue como estaba.
    exigirModoDesarrollo('reiniciar');
    setEstado({ tipo: 'cargando' });
    setIntento((previo) => ({ numero: previo.numero + 1, reiniciar: true }));
  }, []);

  const valor = useMemo<ContextoDatos | null>(
    () =>
      estado.tipo === 'listo'
        ? {
            db: estado.db,
            dependencias: dependenciasExpo,
            sesion: estado.sesion,
            refrescarSesion,
            reiniciar,
          }
        : null,
    [estado, refrescarSesion, reiniciar],
  );

  if (estado.tipo === 'cargando') {
    return (
      <Pantalla testID="pantalla-carga" contenidoStyle={estilos.centrado}>
        <Cargando texto="Preparando tu pasaporte…" />
      </Pantalla>
    );
  }
  if (estado.tipo === 'error' || valor === null) {
    return (
      <Pantalla testID="pantalla-error-arranque" contenidoStyle={estilos.centrado}>
        <MensajeError
          mensaje="No pudimos preparar la app. Cierra y vuelve a abrirla, o intenta de nuevo."
          onReintentar={() => {
            setEstado({ tipo: 'cargando' });
            // Reintentar nunca borra: si falló un reinicio, abre lo que quedó en disco.
            setIntento((previo) => ({ numero: previo.numero + 1, reiniciar: false }));
          }}
        />
      </Pantalla>
    );
  }
  return (
    <Contexto.Provider value={valor}>
      {/* Sincronizacion (HU13): envio en segundo plano; las pantallas usan useSincronizacion(). */}
      <ProveedorSincronizacion db={valor.db} sesion={valor.sesion}>
        {/* Contenido nuevo del servidor (5c): al abrir y en primer plano; useActualizacionContenido(). */}
        <ProveedorActualizacion db={valor.db}>
          {/* Avatar del pasaporte (08_avatar.md): neutro sin EXPO_PUBLIC_AVATAR_ACTIVO=1; useAvatar(). */}
          <ProveedorAvatar
            db={valor.db}
            sesion={valor.sesion}
            dependencias={valor.dependencias}
            refrescarSesion={refrescarSesion}
            activo={AVATAR_ACTIVO}
            crearDependencias={dependenciasAvatarExpo}
          >
            {children}
          </ProveedorAvatar>
        </ProveedorActualizacion>
      </ProveedorSincronizacion>
    </Contexto.Provider>
  );
}

const estilos = StyleSheet.create({
  centrado: { justifyContent: 'center' },
});
