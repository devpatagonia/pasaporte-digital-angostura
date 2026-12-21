// Reproduce la voz natural que envía el servidor (WAV en base64, Gemini TTS; docs/especificacion/10_voz.md). El
// archivo vive solo en la caché mientras suena y se borra siempre. Si algo falla, quien llama lee con la voz del
// teléfono (lector.ts): el modo voz nunca queda mudo.
import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';

/** Si el audio no empieza a sonar en este tiempo, se descarta y se usa la voz del teléfono. */
const ESPERA_CARGA_MS = 4000;

export async function reproducirAudio(datosBase64: string, senal: AbortSignal): Promise<void> {
  if (senal.aborted) return;
  // Sin grabación activa el sonido sale por el altavoz (en iOS, no por el auricular), también en modo silencio.
  await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
  const archivo = new File(Paths.cache, `voz-${randomUUID()}.wav`);
  try {
    await archivo.write(datosBase64, { encoding: 'base64' });
    if (senal.aborted) return;
    const reproductor = createAudioPlayer(archivo.uri);
    try {
      await new Promise<void>((resolver, rechazar) => {
        let empezo = false;
        const cancelar = () => {
          reproductor.pause();
          terminar();
        };
        const carga = setTimeout(() => {
          if (!empezo) terminar(new Error('La voz natural no empezó a sonar'));
        }, ESPERA_CARGA_MS);
        const suscripcion = reproductor.addListener('playbackStatusUpdate', (estado) => {
          if (estado.playing) empezo = true;
          if (estado.didJustFinish) terminar();
        });
        function terminar(error?: Error) {
          clearTimeout(carga);
          suscripcion.remove();
          senal.removeEventListener('abort', cancelar);
          if (error) rechazar(error);
          else resolver();
        }
        senal.addEventListener('abort', cancelar);
        reproductor.play();
      });
    } finally {
      reproductor.remove();
    }
  } finally {
    if (archivo.exists) archivo.delete();
  }
}
