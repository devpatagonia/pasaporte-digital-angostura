// Proveedor del avatar del pasaporte: estado para useAvatar() y respaldo automatico tras cada visita,
// ronda o Gran Travesia (aviso avisosAvance, emitido despues del COMMIT). Sin la bandera
// EXPO_PUBLIC_AVATAR_ACTIVO=1 entrega el valor neutro y no se suscribe a nada ni llama a la red.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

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
  /** Cada cuánto se reintenta un respaldo pendiente (p. ej. sin red); inyectable en pruebas. */
  intervaloReintentoMs?: number;
  children: ReactNode;
}

/** Reintento de un respaldo que quedó pendiente (sin red, servidor caído): cada 1 minuto con la app abierta. */
export const INTERVALO_REINTENTO_RESPALDO_MS = 60_000;

/**
 * Resultados tras los que no queda nada por subir (ok, sin avatar) o no conviene insistir (código
 * rechazado, u otro teléfono tomó el pasaporte: desplazado).
 */
export function terminaPendiente(resultado: ResultadoRespaldo): boolean {
  return (
    resultado.tipo === 'ok' ||
    resultado.tipo === 'sin_avatar' ||
    resultado.tipo === 'codigo_invalido' ||
    resultado.tipo === 'no_encontrado' ||
    resultado.tipo === 'desplazado'
  );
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
  intervaloReintentoMs = INTERVALO_REINTENTO_RESPALDO_MS,
  children,
}: PropsProveedorAvatar) {
  const deps = useMemo(() => crearDependencias(), [crearDependencias]);
  const [estado, setEstado] = useState<EstadoAvatar>({ tipo: 'cargando' });
  const [respaldando, setRespaldando] = useState(false);
  const sesionRef = useRef<Sesion | null>(sesion);
  const montado = useRef(true);
  // Hay avance sin subir: al abrir (no se sabe), tras cada avance y tras un respaldo fallido. El autoguardado
  // lo reintenta solo; el visitante nunca tiene que acordarse de «Respaldar ahora».
  const pendiente = useRef(true);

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
            desplazado: leido.avatar.desplazado,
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
      pendiente.current = true;
      void respaldarAvatarSiCorresponde(db, sesion, deps).then((r) => {
        if (terminaPendiente(r)) pendiente.current = false;
        if (r.tipo === 'ok' || r.tipo === 'desplazado') void refrescar();
      });
    }
  }, [db, deps, sesion, refrescar]);

  // Reintento del respaldo pendiente: cada minuto con la app en primer plano y al volver a ella (p. ej. tras
  // recuperar la señal). Sin pendiente no llama a la red.
  useEffect(() => {
    let enCurso = false;
    const reintentar = () => {
      const actual = sesionRef.current;
      if (!pendiente.current || enCurso || actual === null) return;
      // En segundo plano no gasta red; al volver lo hace el aviso de AppState.
      if (AppState.currentState === 'background') return;
      enCurso = true;
      void respaldarAvatarSiCorresponde(db, actual, deps)
        .then((r) => {
          if (terminaPendiente(r)) pendiente.current = false;
          if (r.tipo === 'ok' || r.tipo === 'desplazado') void refrescar();
        })
        .finally(() => {
          enCurso = false;
        });
    };
    const reloj = setInterval(reintentar, intervaloReintentoMs);
    const suscripcion = AppState.addEventListener('change', (estadoApp) => {
      if (estadoApp === 'active') reintentar();
    });
    return () => {
      clearInterval(reloj);
      suscripcion.remove();
    };
  }, [db, deps, refrescar, intervaloReintentoMs]);

  // Respaldo automatico tras cada avance (despues del COMMIT; nunca retrasa la accion).
  useEffect(() => {
    const automatico = crearRespaldoAutomatico(
      db,
      () => sesionRef.current,
      deps,
      (resultado: ResultadoRespaldo) => {
        if (terminaPendiente(resultado)) pendiente.current = false;
        if (resultado.tipo === 'ok' || resultado.tipo === 'desplazado') void refrescar();
      },
    );
    const quitar = suscribirAvanceRegistrado(() => {
      pendiente.current = true;
      automatico.avisar();
    });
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
        if (resultado.tipo === 'ok' && sesionRef.current !== null) {
          // Primer respaldo al tiro: el avatar nunca queda «Aún sin respaldo» si hay avance y red.
          pendiente.current = true;
          void respaldarAvatarSiCorresponde(db, sesionRef.current, deps, { forzar: true }).then(
            (r) => {
              if (terminaPendiente(r)) pendiente.current = false;
              if (r.tipo === 'ok') void refrescar();
            },
          );
        }
        return resultado;
      },
      respaldarAhora: async () => {
        setRespaldando(true);
        try {
          const resultado = await respaldarAvatarSiCorresponde(db, sesionRef.current, deps, {
            forzar: true,
          });
          if (terminaPendiente(resultado)) pendiente.current = false;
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
          // Tomar el control al tiro: un respaldo forzado con la version recibida deja al telefono anterior
          // desplazado en su proximo intento. Sin red queda pendiente y lo sube el reintento. Se usa la
          // sesion importada (sesionRef aun no se actualiza); el candado comparte el envio con el respaldo
          // al abrir que dispara el cambio de sesion.
          pendiente.current = true;
          void respaldarAvatarSiCorresponde(db, resultado.sesion, deps, { forzar: true }).then(
            (r) => {
              if (terminaPendiente(r)) pendiente.current = false;
              if (r.tipo === 'ok' || r.tipo === 'desplazado') void refrescar();
            },
          );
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
