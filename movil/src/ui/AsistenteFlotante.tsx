import { useCallback, useRef, useState } from 'react';
import { Linking } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import {
  asistenteActivo,
  preguntar,
  servidorAlcanzable,
  urlBaseAsistente,
  type DependenciasAsistente,
  type FuenteAsistente,
  type MensajeAsistente,
} from '@/asistente/clienteAsistente';
import { rutaConAsistente, rutaConBarraInferior, rutaConPieFijo } from '@/asistente/visibilidad';
import { espaciado } from '@/tema';
import { BurbujaAsistente } from './BurbujaAsistente';
import { HojaAsistente, type FaseAsistente } from './HojaAsistente';

/** Altura aproximada de la barra de pestañas: en esas rutas la burbuja se sube para no taparla. */
const ALTO_BARRA_INFERIOR = 88;
/** Altura aproximada del pie fijo de la estación (botón principal con su margen). */
const ALTO_PIE_FIJO = 112;

// El visitante acepta el aviso una vez por ejecución: no se guarda nada en el teléfono (ni en SQLite).
let avisoAceptado = false;

/** Solo para pruebas. */
export function reiniciarAvisoAsistente(): void {
  avisoAceptado = false;
}

export type PropsAsistenteFlotante = {
  /** Se puede forzar en pruebas; por defecto lo decide EXPO_PUBLIC_CHAT_ACTIVO. */
  activo?: boolean;
  /** Se puede reemplazar en pruebas; por defecto usa la red real. */
  dependencias?: DependenciasAsistente;
  /** Ruta actual; por defecto la de expo-router. */
  ruta?: string;
  /** Abre una fuente de la web; por defecto, el navegador del teléfono. */
  abrirFuente?: (fuente: FuenteAsistente) => void;
};

function dependenciasPorDefecto(idCliente: string): DependenciasAsistente {
  return { urlBase: urlBaseAsistente(), fetch: (...args) => fetch(...args), idCliente };
}

/**
 * Burbuja del asistente del Centro (chat con internet) sobre las pantallas de consulta, y su hoja de chat. Vive en
 * el layout raíz, pero no se dibuja si la función está apagada ni en las rutas que no la admiten (lector, desafío,
 * quiz, diploma, ajustes…). Sin conexión la burbuja se ve igual y la hoja explica que no está disponible.
 */
export function AsistenteFlotante({
  activo,
  dependencias,
  ruta,
  abrirFuente,
}: PropsAsistenteFlotante) {
  const rutaActual = usePathname();
  const insets = useSafeAreaInsets();
  const idCliente = useRef<string | null>(null);
  const [abierta, setAbierta] = useState(false);
  const [fase, setFase] = useState<FaseAsistente>('consentimiento');
  const [mensajes, setMensajes] = useState<MensajeAsistente[]>([]);
  const [escribiendo, setEscribiendo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  // «Buscar en la web»: un solo uso. Se apaga al preguntar y al cerrar; el visitante la enciende a propósito.
  const [busquedaWeb, setBusquedaWeb] = useState(false);

  const deps = useCallback((): DependenciasAsistente => {
    if (dependencias) return dependencias;
    idCliente.current ??= Crypto.randomUUID();
    return dependenciasPorDefecto(idCliente.current);
  }, [dependencias]);

  const comprobar = useCallback(async () => {
    setFase('comprobando');
    setFase((await servidorAlcanzable(deps())) ? 'chat' : 'sin_conexion');
  }, [deps]);

  const abrir = () => {
    setAbierta(true);
    setAviso(null);
    if (avisoAceptado) void comprobar();
    else setFase('consentimiento');
  };

  const enviar = async (texto: string) => {
    const conversacion: MensajeAsistente[] = [...mensajes, { rol: 'usuario', texto }];
    const usarWeb = busquedaWeb;
    setBusquedaWeb(false);
    setMensajes(conversacion);
    setAviso(null);
    setEscribiendo(true);
    const resultado = await preguntar(deps(), conversacion, usarWeb);
    setEscribiendo(false);
    switch (resultado.tipo) {
      case 'ok':
        setMensajes([
          ...conversacion,
          {
            rol: 'asistente',
            texto: resultado.respuesta,
            ...(usarWeb ? { web: true, fuentes: resultado.fuentes } : {}),
          },
        ]);
        break;
      case 'sin_conexion':
        setFase('sin_conexion');
        break;
      case 'limite':
        setAviso(
          resultado.esperaSegundos === null
            ? 'Hiciste muchas preguntas seguidas. Espera un momento e intenta de nuevo.'
            : `Hiciste muchas preguntas seguidas. Espera ${resultado.esperaSegundos} segundos e intenta de nuevo.`,
        );
        break;
      case 'web_no_disponible':
        setAviso(
          'La búsqueda en la web no está disponible ahora. Puedes volver a preguntar sin ella.',
        );
        break;
      case 'no_disponible':
        setAviso('El asistente no pudo responder ahora. Intenta de nuevo en un momento.');
        break;
    }
  };

  const habilitado = activo ?? asistenteActivo();
  const rutaEvaluada = ruta ?? rutaActual;
  // Con la hoja abierta se sigue dibujando aunque la ruta cambie: nunca se corta una conversación a medias.
  if (!habilitado || (!abierta && !rutaConAsistente(rutaEvaluada))) return null;

  const margen = rutaConBarraInferior(rutaEvaluada)
    ? ALTO_BARRA_INFERIOR
    : rutaConPieFijo(rutaEvaluada)
      ? ALTO_PIE_FIJO
      : espaciado.md;
  const abajo = insets.bottom + margen;

  return (
    <>
      <BurbujaAsistente
        testID="burbuja-asistente"
        derecha={espaciado.md}
        abajo={abajo}
        onPress={abrir}
      />
      <HojaAsistente
        testID="hoja-asistente"
        abierta={abierta}
        fase={fase}
        mensajes={mensajes}
        escribiendo={escribiendo}
        aviso={aviso}
        onCerrar={() => {
          setAbierta(false);
          setBusquedaWeb(false);
        }}
        onAceptar={() => {
          avisoAceptado = true;
          void comprobar();
        }}
        onReintentar={() => void comprobar()}
        onEnviar={(texto) => void enviar(texto)}
        busquedaWeb={busquedaWeb}
        onCambiarBusquedaWeb={setBusquedaWeb}
        onAbrirFuente={(fuente) => {
          if (abrirFuente) abrirFuente(fuente);
          else Linking.openURL(fuente.url).catch(() => undefined);
        }}
      />
    </>
  );
}
