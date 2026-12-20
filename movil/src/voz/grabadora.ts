import {
  AudioModule,
  type AudioRecorder,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { Platform } from 'react-native';
import type { MuestraNivel } from './tipos';

const base = RecordingPresets.HIGH_QUALITY;
// El constructor nativo recibe las opciones de la plataforma ya combinadas.
const opciones = {
  ...(Platform.OS === 'ios' ? base.ios : base.android),
  directory: 'cache' as const,
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 32000,
  isMeteringEnabled: true,
};

export async function pedirPermiso() {
  return (await requestRecordingPermissionsAsync()).granted;
}

type Medir = (muestra: MuestraNivel) => 'seguir' | 'enviar' | 'descartar';

function medir(grabadora: AudioRecorder, senal: AbortSignal, alMedir: Medir) {
  const inicio = Date.now();
  return new Promise<boolean>((resolver, rechazar) => {
    const cancelar = () => finalizar(false);
    function finalizar(enviar: boolean, error?: unknown) {
      clearInterval(reloj);
      senal.removeEventListener('abort', cancelar);
      if (error) rechazar(error);
      else resolver(enviar);
    }
    const reloj = setInterval(() => {
      try {
        const estado = grabadora.getStatus();
        if (!estado.isRecording) throw new Error('Grabación interrumpida');
        const nivel = estado.metering;
        const decision = alMedir({
          nivelDb:
            typeof nivel === 'number' && Number.isFinite(nivel)
              ? Math.max(-160, Math.min(0, nivel))
              : -160,
          tMs: Date.now() - inicio,
        });
        if (decision !== 'seguir') finalizar(decision === 'enviar');
      } catch (error) {
        finalizar(false, error);
      }
    }, 100);
    senal.addEventListener('abort', cancelar);
    if (senal.aborted) cancelar();
  });
}

export async function grabar(senal: AbortSignal, alMedir: Medir): Promise<string | null> {
  if (senal.aborted) return null;
  try {
    await setAudioModeAsync({
      allowsRecording: true,
      playsInSilentMode: true,
      allowsBackgroundRecording: false,
    });
    if (senal.aborted) return null;
    const modulo = AudioModule;
    const grabadora = new modulo.AudioRecorder(opciones);
    let ruta: string | null = null;
    try {
      await grabadora.prepareToRecordAsync();
      ruta = grabadora.uri;
      if (senal.aborted) return null;
      grabadora.record();
      let enviar: boolean;
      try {
        enviar = await medir(grabadora, senal, alMedir);
      } finally {
        await grabadora.stop();
      }
      if (!enviar || senal.aborted) return null;
      ruta ??= grabadora.uri;
      if (!ruta) throw new Error('Grabación sin archivo');
      return await new File(ruta).base64();
    } finally {
      try {
        ruta ??= grabadora.uri;
      } finally {
        try {
          grabadora.release();
        } finally {
          if (ruta) {
            const archivo = new File(ruta);
            if (archivo.exists) archivo.delete();
          }
        }
      }
    }
  } finally {
    await setAudioModeAsync({ allowsRecording: false });
  }
}
