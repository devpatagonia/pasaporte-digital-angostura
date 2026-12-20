// Proveedor del avatar del pasaporte: estado para useAvatar() y respaldo automatico tras cada visita,
// ronda o Gran Travesia (aviso avisosAvance, emitido despues del COMMIT). Sin la bandera
// EXPO_PUBLIC_AVATAR_ACTIVO=1 entrega el valor neutro y no se suscribe a nada ni llama a la red.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { BaseDatos } from '@/datos/baseDatos';
import { suscribirAvanceRegistrado } from '@/datos/avisosAvance';
import type { Dependencias } from '@/datos/dependencias';
import type { Sesion } from '@/datos/repoSesion';
import { generarApodo, type IconoAvatar } from '@/dominio/avatar';

import {
  borrarAvatar,
  crearAvatar,
  crearRespaldoAutomatico,
  importarAvatarRecuperado,
  leerCodigoDeSesion,
  leerEstadoAvatar,
  olvidarAvatarLocal,
  recuperar,
  respaldarAvatarSiCorresponde,
  type AvatarRecuperado,
  type DependenciasAvatar,
  type ResultadoRespaldo,
} from './clienteAvatar';
import { ContextoAvatar, VALOR_SIN_AVATAR, type EstadoAvatar, type ValorAvatar } from './useAvatar';

export interface PropsProveedorAvatar {
  db: BaseDatos;
  sesion: Sesion | null;
  dependencias: Pick<Dependencias, 'generarUuid' | 'ahora'>;
  refrescarSesion: () => Promise<Sesion | null>;
  /** avatarActivo() en la app; inyectable en pruebas. */
  activo: boolean;
  /** Se crean solo si `activo` (dependenciasAvatarExpo en la app). */
  crearDependencias: () => DependenciasAvatar;
  children: ReactNode;
}

export function ProveedorAvatar(props: PropsProveedorAvatar) {
  if (!props.activo) {
    return (
      <ContextoAvatar.Provider value={VALOR_SIN_AVATAR}>{props.children}</ContextoAvatar.Provider>
    );
  }
  return <ProveedorAvatarActivo {...props} />;
}

function ProveedorAvatarActivo({
  db,
  sesion,
  dependencias,
  refrescarSesion,
  crearDependencias,
  children,
}: PropsProveedorAvatar) {
  const deps = useMemo(() => crearDependencias(), [crearDependencias]);
  const [estado, setEstado] = useState<EstadoAvatar>({ tipo: 'cargando' });
  const [respaldando, setRespaldando] = useState(false);
  const sesionRef = useRef<Sesion | null>(sesion);
  const montado = useRef(true);

  // Primero en el orden de efectos: los demas leen la sesion vigente desde la referencia.
  useEffect(() => {
    sesionRef.current = sesion;
  }, [sesion]);

  const refrescar = useCallback(async () => {
    const leido = await leerEstadoAvatar(db, sesionRef.current, deps);
    if (!montado.current) return;
    setEstado(
      leido.tipo === 'con_avatar'
        ? {
            tipo: 'con_avatar',
            id_avatar: leido.avatar.id_avatar,
            apodo: leido.avatar.apodo,
            icono: leido.avatar.icono,
            respaldado_en: leido.avatar.respaldado_en,
            tieneCodigo: leido.tieneCodigo,
            respaldando: false,
          }
        : { tipo: 'sin_avatar' },
    );
  }, [db, deps]);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);

  // Estado al montar y al cambiar de sesion; un respaldo silencioso al abrir (sube lo que haya quedado
  // sin subir por falta de red).
  useEffect(() => {
    void refrescar();
    if (sesion !== null) {
      void respaldarAvatarSiCorresponde(db, sesion, deps).then((r) => {
        if (r.tipo === 'ok') void refrescar();
      });
    }
  }, [db, deps, sesion, refrescar]);

  // Respaldo automatico tras cada avance (despues del COMMIT; nunca retrasa la accion).
  useEffect(() => {
    const automatico = crearRespaldoAutomatico(
      db,
      () => sesionRef.current,
      deps,
      (resultado: ResultadoRespaldo) => {
        if (resultado.tipo === 'ok') void refrescar();
      },
    );
    const quitar = suscribirAvanceRegistrado(automatico.avisar);
    return () => {
      quitar();
      automatico.detener();
    };
  }, [db, deps, refrescar]);

  const valor = useMemo<ValorAvatar>(
    () => ({
      activo: true,
      estado: estado.tipo === 'con_avatar' ? { ...estado, respaldando } : estado,
      generarApodo: (icono: IconoAvatar) => generarApodo(icono),
      crear: async (icono, apodo) => {
        const resultado = await crearAvatar(db, { icono, apodo }, deps);
        await refrescar();
        return resultado;
      },
      respaldarAhora: async () => {
        setRespaldando(true);
        try {
          const resultado = await respaldarAvatarSiCorresponde(db, sesionRef.current, deps, {
            forzar: true,
          });
          await refrescar();
          return resultado;
        } finally {
          if (montado.current) setRespaldando(false);
        }
      },
      borrar: async () => {
        const resultado = await borrarAvatar(db, deps);
        await refrescar();
        return resultado;
      },
      leerCodigo: () => leerCodigoDeSesion(db, sesionRef.current, deps),
      recuperar: (codigo) => recuperar(codigo, deps),
      importar: async (recuperado: AvatarRecuperado) => {
        const resultado = await importarAvatarRecuperado(db, recuperado, deps, dependencias);
        if (resultado.tipo === 'ok') {
          await refrescarSesion().catch(() => null);
        }
        await refrescar();
        return resultado;
      },
      olvidarEnEsteTelefono: async () => {
        await olvidarAvatarLocal(db, deps);
        await refrescar();
      },
    }),
    [db, deps, dependencias, estado, respaldando, refrescar, refrescarSesion],
  );

  return <ContextoAvatar.Provider value={valor}>{children}</ContextoAvatar.Provider>;
}
