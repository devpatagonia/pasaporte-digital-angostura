import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { useIdioma } from '@/idiomas/Idioma';
import type { Idioma } from '@/idiomas/traduccion';
import {
  urlBaseAsistente,
  type DependenciasAsistente,
  type MensajeAsistente,
} from '@/asistente/clienteAsistente';
import { preguntarPorVoz } from '@/asistente/clienteVoz';
import { crearDetector } from './detectorVoz';
import { grabar, pedirPermiso } from './grabadora';
import { leer } from './lector';
import { reproducirAudio } from './reproductor';
import { VOZ_PREDETERMINADA, type VozElegida } from './preferenciaVoz';
import { estadoInicial, reducirConversacion, type Accion } from './maquinaConversacion';
import {
  INACTIVIDAD_MS,
  PAUSA_ANTES_DE_ESCUCHAR_MS,
  type ConversacionVoz,
  type TurnoVoz,
} from './tipos';

type Par = readonly [TurnoVoz, TurnoVoz];
type Opciones = {
  dependencias?: DependenciasAsistente;
  /** Conversación al entrar. El gancho añade los pares nuevos en memoria. */
  mensajes?: readonly MensajeAsistente[];
  alAgregarTurnos?: (turnos: Par) => void;
  /** Voz con que responde al entrar; se cambia con elegirVoz sin cortar la conversación. */
  voz?: VozElegida;
};

function esperar(senal: AbortSignal) {
  return new Promise<void>((resolver) => {
    function finalizar() {
      clearTimeout(reloj);
      senal.removeEventListener('abort', finalizar);
      resolver();
    }
    const reloj = setTimeout(finalizar, PAUSA_ANTES_DE_ESCUCHAR_MS);
    senal.addEventListener('abort', finalizar);
  });
}

function crearConversacion(
  opciones: Opciones,
  idioma: Idioma,
  publicar: (estado: typeof estadoInicial) => void,
  avisarRespaldo: (enRespaldo: boolean) => void,
) {
  // Se lee en cada turno: cambiar la voz vale desde la respuesta siguiente.
  let voz: VozElegida = opciones.voz ?? VOZ_PREDETERMINADA;
  let actual = estadoInicial;
  let activo = AppState.currentState === 'active';
  let control: AbortController | undefined;
  let lectura: AbortController | undefined;
  let pendiente = Promise.resolve();
  let reloj: ReturnType<typeof setTimeout> | undefined;
  let deps = opciones.dependencias;
  const historial = opciones.mensajes ?? [];

  function enviar(accion: Accion) {
    const siguiente = reducirConversacion(actual, accion);
    if (siguiente === actual) return false;
    actual = siguiente;
    publicar(actual);
    return true;
  }

  function cancelar() {
    clearTimeout(reloj);
    control?.abort();
    lectura?.abort();
  }
  function terminar() {
    cancelar();
    enviar({ tipo: 'terminar' });
  }

  async function conversar(senal: AbortSignal) {
    try {
      while (!senal.aborted) {
        enviar({ tipo: 'escuchar' });
        const detector = crearDetector();
        if (reloj === undefined) reloj = setTimeout(terminar, INACTIVIDAD_MS);
        const datos = await grabar(senal, (muestra) => {
          if (senal.aborted) return 'descartar';
          const resultado = detector.agregar(muestra);
          enviar({ tipo: 'nivel', nivel: (muestra.nivelDb + 60) / 60 });
          // Si empieza una intervención al final del minuto, dejar que termine.
          if (resultado === 'hablando' && reloj !== undefined) {
            clearTimeout(reloj);
            reloj = undefined;
          }
          if (resultado === 'sin_voz') return 'descartar';
          if (resultado === 'fin' || resultado === 'tope') return 'enviar';
          return 'seguir';
        });
        if (senal.aborted) return;
        if (datos === null) continue;
        clearTimeout(reloj);
        reloj = undefined;
        enviar({ tipo: 'procesar' });
        deps ??= {
          idCliente: randomUUID(),
          urlBase: urlBaseAsistente(),
          fetch: (...args) => fetch(...args),
        };
        const resultado = await preguntarPorVoz(
          deps,
          { formato: 'm4a', datos },
          [...historial, ...actual.turnos],
          idioma,
          senal,
          voz,
        );
        if (senal.aborted) return;
        if (resultado.tipo !== 'ok') {
          enviar({
            tipo: 'error',
            error: resultado.tipo,
            esperaSegundos: resultado.tipo === 'limite' ? resultado.esperaSegundos : null,
          });
          return;
        }
        const turnos: Par = [
          { id: randomUUID(), rol: 'usuario', texto: resultado.transcripcion },
          {
            id: randomUUID(),
            rol: 'asistente',
            texto: resultado.respuesta,
            fuentes: resultado.fuentes,
          },
        ];
        enviar({ tipo: 'responder', turnos });
        opciones.alAgregarTurnos?.(turnos);
        if (senal.aborted) return;
        lectura = new AbortController();
        // Voz natural del servidor si llegó; si falla o no llegó, la voz del teléfono (nunca queda mudo).
        let sono = false;
        if (resultado.audio) {
          try {
            await reproducirAudio(resultado.audio, lectura.signal);
            sono = true;
          } catch {
            sono = false;
          }
        }
        // Se pidió una voz natural y no sonó (cuota agotada o falla): la pantalla avisa que se usa la del teléfono.
        if (!lectura.signal.aborted) avisarRespaldo(voz !== 'telefono' && !sono);
        if (!sono && !lectura.signal.aborted)
          await leer(resultado.respuesta, resultado.idioma, lectura.signal);
        const interrumpida = lectura.signal.aborted;
        lectura = undefined;
        if (senal.aborted) return;
        if (!interrumpida) await esperar(senal);
      }
    } catch {
      if (!senal.aborted)
        enviar({ tipo: 'error', error: actual.estado === 'hablando' ? 'lectura' : 'microfono' });
    } finally {
      lectura = undefined;
      clearTimeout(reloj);
      reloj = undefined;
    }
  }

  async function iniciar() {
    if (!activo || !enviar({ tipo: 'iniciar' })) return;
    control = new AbortController();
    const { signal } = control;
    // Al reanudar rápido, la grabación anterior aún puede estar cerrando su archivo.
    await pendiente;
    if (signal.aborted) return;
    try {
      const permitido = await pedirPermiso();
      if (signal.aborted) return;
      if (!permitido) {
        enviar({ tipo: 'denegar' });
        return;
      }
      pendiente = conversar(signal);
    } catch {
      if (!signal.aborted) enviar({ tipo: 'error', error: 'microfono' });
    }
  }

  function observar() {
    activo = AppState.currentState === 'active';
    const suscripcion = AppState.addEventListener('change', (estado) => {
      activo = estado === 'active';
      if (!activo) {
        cancelar();
        enviar({ tipo: 'pausar' });
      }
    });
    return () => {
      activo = false;
      suscripcion.remove();
      cancelar();
    };
  }

  return {
    observar,
    acciones: {
      iniciar,
      terminar,
      silenciar() {
        if (enviar({ tipo: 'silenciar' })) cancelar();
      },
      reanudar() {
        if (['silenciado', 'error', 'en_pausa'].includes(actual.estado)) void iniciar();
      },
      elegirVoz(nueva: VozElegida) {
        voz = nueva;
        if (nueva === 'telefono') avisarRespaldo(false);
      },
      interrumpir() {
        lectura?.abort();
      },
    },
  };
}

/** Montar por conversación. La pantalla llama iniciar tras aceptar el aviso de voz. */
export function useConversacionVoz(opciones: Opciones = {}): ConversacionVoz {
  const { idioma } = useIdioma();
  const [estado, publicar] = useState(estadoInicial);
  const [voz, setVoz] = useState<VozElegida>(opciones.voz ?? VOZ_PREDETERMINADA);
  const [vozRespaldo, setVozRespaldo] = useState(false);
  const [sesion] = useState(() =>
    crearConversacion(opciones, idioma, publicar, (enRespaldo) => setVozRespaldo(enRespaldo)),
  );
  useEffect(() => sesion.observar(), [sesion]);
  return {
    ...estado,
    idioma,
    ...sesion.acciones,
    voz,
    vozRespaldo,
    elegirVoz: (nueva: VozElegida) => {
      sesion.acciones.elegirVoz(nueva);
      setVoz(nueva);
    },
  };
}
