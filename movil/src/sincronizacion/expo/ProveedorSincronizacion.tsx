// Crea el sincronizador sobre la base abierta y conecta los disparadores:
//   - al abrir la app (montaje);
//   - al volver a primer plano (AppState 'active');
//   - al cambiar la sesion o su consentimiento (iniciar, aceptar/revocar, cerrar);
//   - ~2 s despues de registrar un evento (aviso de la cola tras el COMMIT, con debounce);
//   - «Enviar ahora» (enviarAhora del hook).
// Todo es asincrono y nunca bloquea la interfaz. La UI lee el estado con useSincronizacion().
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';

import { suscribirColaCambiada } from '@/datos/avisosCola';
import type { BaseDatos } from '@/datos/baseDatos';
import type { DependenciasSincronizacion } from '@/datos/dependencias';
import {
  AVISO_BORRADO_VACIO,
  type AvisoBorrado,
  type CotasDescarteBorrado,
} from '@/datos/repoBorrado';
import type { Sesion } from '@/datos/repoSesion';

import { normalizarUrlBase } from '../configuracion';
import { crearSincronizador, ESTADO_INICIAL, type Sincronizador } from '../sincronizador';
import { ContextoSincronizacion, type ValorSincronizacion } from '../useSincronizacion';
import { dependenciasSincronizacionExpo } from './dependenciasSincronizacionExpo';

export interface PropsProveedorSincronizacion {
  db: BaseDatos;
  sesion: Sesion | null;
  children: ReactNode;
  /** Solo pruebas: dependencias inyectadas (por omision, las reales de expo). */
  dependencias?: DependenciasSincronizacion;
}

function mismoAvisoBorrado(a: AvisoBorrado, b: AvisoBorrado): boolean {
  return (
    a.pendientes === b.pendientes &&
    a.confirmados === b.confirmados &&
    a.fallidos === b.fallidos &&
    a.hastaIdConfirmado === b.hastaIdConfirmado &&
    a.hastaIdFallido === b.hastaIdFallido
  );
}

export function ProveedorSincronizacion({
  db,
  sesion,
  children,
  dependencias,
}: PropsProveedorSincronizacion) {
  // Una instancia por montaje (y por base): se crea y se detiene en el mismo efecto, asi el doble
  // montaje de desarrollo (StrictMode) nunca deja una instancia detenida en uso.
  const sincronizador = useRef<Sincronizador | null>(null);
  const [estado, setEstado] = useState(ESTADO_INICIAL);
  const [avisoBorrado, setAvisoBorrado] = useState<AvisoBorrado>(AVISO_BORRADO_VACIO);

  useEffect(() => {
    const s = crearSincronizador(
      db,
      dependencias ?? dependenciasSincronizacionExpo(),
      (siguiente) =>
        setAvisoBorrado((anterior) =>
          mismoAvisoBorrado(anterior, siguiente) ? anterior : siguiente,
        ),
    );
    sincronizador.current = s;
    const quitarOyente = s.suscribir(setEstado);
    const quitarCola = suscribirColaCambiada(() => s.avisarEventoNuevo());
    const suscripcion = AppState.addEventListener('change', (siguiente) => {
      if (siguiente === 'active') void s.sincronizar('primer_plano');
    });
    void s.sincronizar('apertura');
    return () => {
      quitarOyente();
      quitarCola();
      suscripcion.remove();
      s.detener();
      if (sincronizador.current === s) sincronizador.current = null;
    };
  }, [db, dependencias]);

  const uuidSesion = sesion?.uuid_sesion ?? null;
  const consentimiento = sesion?.consentimiento ?? null;
  const cerradaEn = sesion?.cerrada_en ?? null;
  useEffect(() => {
    // Sesion nueva, consentimiento aceptado o revocado, o sesion cerrada: recalcular y enviar.
    // Corre despues del efecto anterior; en el montaje se une al envio de apertura (candado).
    void sincronizador.current?.sincronizar('sesion');
  }, [db, dependencias, uuidSesion, consentimiento, cerradaEn]);

  const enviarAhora = useCallback(
    () => sincronizador.current?.enviarAhora() ?? Promise.resolve(),
    [],
  );
  const borrarVisita = useCallback(
    (uuid: string) => sincronizador.current?.borrarVisita(uuid) ?? Promise.resolve(false),
    [],
  );
  const reiniciarDispositivo = useCallback(
    () => sincronizador.current?.reiniciarDispositivo() ?? Promise.resolve(false),
    [],
  );
  const descartarAvisoBorrado = useCallback(
    (cotas: CotasDescarteBorrado) =>
      sincronizador.current?.descartarAvisoBorrado(cotas) ?? Promise.resolve(),
    [],
  );
  const urlConfigurada =
    dependencias !== undefined
      ? dependencias.urlBase !== null
      : normalizarUrlBase(process.env.EXPO_PUBLIC_URL_API) !== null;
  const valor = useMemo<ValorSincronizacion>(
    () => ({
      ...estado,
      urlConfigurada,
      enviarAhora,
      avisoBorrado,
      borrarVisita,
      reiniciarDispositivo,
      descartarAvisoBorrado,
    }),
    [
      estado,
      urlConfigurada,
      enviarAhora,
      avisoBorrado,
      borrarVisita,
      reiniciarDispositivo,
      descartarAvisoBorrado,
    ],
  );

  return (
    <ContextoSincronizacion.Provider value={valor}>{children}</ContextoSincronizacion.Provider>
  );
}
