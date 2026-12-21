// Contrato común del modo voz del asistente (docs/especificacion/10_voz.md). Lo implementa Codex
// (lógica y gancho) y lo consume agy (pantalla). Cambiarlo es decisión de Claude Code, que integra.
import type { Idioma } from '@/idiomas/traduccion';
import type { FuenteAsistente } from '@/asistente/clienteAsistente';
import type { VozElegida } from './preferenciaVoz';

/** Estados que ve el visitante. Cada uno se muestra con texto e ícono (RNF06). */
export type EstadoVoz =
  | 'inactivo'
  | 'pidiendo_permiso'
  | 'sin_permiso'
  | 'escuchando'
  | 'procesando'
  | 'hablando'
  | 'silenciado'
  | 'en_pausa'
  | 'error';

/** Por qué falló el último turno; la pantalla muestra un texto traducido para cada caso. */
export type ErrorVoz =
  'sin_conexion' | 'limite' | 'no_disponible' | 'no_te_escuche' | 'microfono' | 'lectura';

export type TurnoVoz = {
  id: string;
  rol: 'usuario' | 'asistente';
  /** Transcripción del visitante o respuesta del asistente. */
  texto: string;
  fuentes?: readonly FuenteAsistente[];
};

/** Configuración del detector de voz (valores iniciales en CONFIG_DETECTOR_PREDETERMINADA). */
export type ConfigDetector = {
  calibracionMs: number;
  margenInicioDb: number;
  nivelMinimoVozDb: number;
  inicioMs: number;
  margenSilencioDb: number;
  silencioFinMs: number;
  vozMinimaMs: number;
  esperaSinVozMs: number;
  maximoMs: number;
};

export const CONFIG_DETECTOR_PREDETERMINADA: ConfigDetector = {
  calibracionMs: 400,
  margenInicioDb: 10,
  nivelMinimoVozDb: -50,
  inicioMs: 200,
  margenSilencioDb: 6,
  silencioFinMs: 1200,
  vozMinimaMs: 400,
  esperaSinVozMs: 8000,
  maximoMs: 15000,
};

/** Sin ninguna intervención durante este tiempo, el modo voz se cierra solo. */
export const INACTIVIDAD_MS = 60000;
/** Pausa entre el fin de la lectura y volver a escuchar (evita captar la cola del altavoz). */
export const PAUSA_ANTES_DE_ESCUCHAR_MS = 300;

/** Una muestra del medidor de nivel de la grabadora (dBFS; -160 a 0). */
export type MuestraNivel = { nivelDb: number; tMs: number };

/**
 * Resultado del detector tras cada muestra:
 * - `calibrando` / `esperando`: aún no habla; `hablando`: intervención en curso.
 * - `fin`: terminó de hablar, enviar. `tope`: llegó a maximoMs, enviar.
 * - `sin_voz`: no hubo voz suficiente, descartar sin enviar y volver a escuchar.
 */
export type ResultadoDetector =
  'calibrando' | 'esperando' | 'hablando' | 'fin' | 'tope' | 'sin_voz';

/** Lo que el gancho useConversacionVoz entrega a la pantalla. */
export type ConversacionVoz = {
  estado: EstadoVoz;
  /** Nivel del micrófono normalizado 0 a 1 para animar la esfera (0 cuando no escucha). */
  nivel: number;
  turnos: readonly TurnoVoz[];
  error: ErrorVoz | null;
  /** Segundos de espera si error es 'limite' y el servidor los indicó. */
  esperaSegundos: number | null;
  idioma: Idioma;
  /** Pide permiso si falta y empieza a escuchar. */
  iniciar: () => Promise<void>;
  /** Apaga el micrófono sin salir (estado 'silenciado'). */
  silenciar: () => void;
  /** Vuelve a escuchar tras silenciar, pausa o error. */
  reanudar: () => void;
  /** Corta la lectura en curso y vuelve a escuchar. */
  interrumpir: () => void;
  /** Detiene todo, libera el micrófono y deja el estado 'inactivo'. */
  terminar: () => void;
  /** Voz elegida (natural o del teléfono). Opcional para pantallas y pruebas sin selector. */
  voz?: VozElegida;
  /** Cambia la voz desde la respuesta siguiente. */
  elegirVoz?: (voz: VozElegida) => void;
  /** Se pidió una voz natural y no sonó (cuota agotada o falla): se usó la del teléfono. */
  vozRespaldo?: boolean;
};
