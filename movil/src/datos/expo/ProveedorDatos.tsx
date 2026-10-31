// Abre la base local, carga el contenido si falta y expone base y sesión activa a las pantallas.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { Cargando, MensajeError } from '@/ui';

import type { BaseDatos } from '../baseDatos';
import { sesionActiva, type Sesion } from '../repoSesion';
import { dependenciasExpo } from './dependenciasExpo';
import { prepararDatosLocales } from './prepararDatosLocales';
import type { Dependencias } from '../dependencias';

export type ContextoDatos = {
  db: BaseDatos;
  dependencias: Dependencias;
  /** Sesión activa (null si aún no se comenzó el recorrido). */
  sesion: Sesion | null;
  /** Vuelve a leer la sesión desde SQLite (tras crearla o cambiar el consentimiento). */
  refrescarSesion: () => Promise<Sesion | null>;
};

const Contexto = createContext<ContextoDatos | null>(null);

export function useDatos(): ContextoDatos {
  const contexto = useContext(Contexto);
  if (contexto === null) {
    throw new Error('useDatos debe usarse dentro de ProveedorDatos');
  }
  return contexto;
}

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'error'; mensaje: string }
  | { tipo: 'listo'; db: BaseDatos; sesion: Sesion | null };

export function ProveedorDatos({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    let activo = true;
    (async () => {
      try {
        const { db } = await prepararDatosLocales();
        const sesion = await sesionActiva(db);
        if (activo) setEstado({ tipo: 'listo', db, sesion });
      } catch (error) {
        const detalle = error instanceof Error ? error.message : 'error desconocido';
        if (activo) setEstado({ tipo: 'error', mensaje: detalle });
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
    setEstado({ tipo: 'listo', db, sesion });
    return sesion;
  }, [db]);

  const valor = useMemo<ContextoDatos | null>(
    () =>
      estado.tipo === 'listo'
        ? { db: estado.db, dependencias: dependenciasExpo, sesion: estado.sesion, refrescarSesion }
        : null,
    [estado, refrescarSesion],
  );

  if (estado.tipo === 'cargando') return <Cargando texto="Preparando tu pasaporte…" />;
  if (estado.tipo === 'error' || valor === null) {
    return (
      <MensajeError
        mensaje="No pudimos preparar la app. Cierra y vuelve a abrirla, o intenta de nuevo."
        onReintentar={() => {
          setEstado({ tipo: 'cargando' });
          setIntento((n) => n + 1);
        }}
      />
    );
  }
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}
