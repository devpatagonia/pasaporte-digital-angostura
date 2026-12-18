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
  type ResultadoAsistente,
} from '@/asistente/clienteAsistente';
import { rutaConAsistente, rutaConBarraInferior, rutaConPieFijo } from '@/asistente/visibilidad';
import { espaciado } from '@/tema';
import { BurbujaAsistente } from './BurbujaAsistente';
import { HojaAsistente, type FaseAsistente } from './HojaAsistente';

/** Altura aproximada de la barra de pestañas: en esas rutas la burbuja se sube para no taparla. */
const ALTO_BARRA_INFERIOR = 88;
/** Altura aproximada del pie fijo de la estación (botón principal con su margen). */
const ALTO_PIE_FIJO = 112;
const MAXIMO_CHATS = 10;

function chatVacio(id: number) {
  return {
    id,
    mensajes: [] as MensajeAsistente[],
    escribiendo: false,
    aviso: null as string | null,
    borrador: '',
  };
}

type Chat = ReturnType<typeof chatVacio>;

function conResultado(chat: Chat, resultado: ResultadoAsistente, usarWeb: boolean): Chat {
  const listo = { ...chat, escribiendo: false };
  switch (resultado.tipo) {
    case 'ok':
      return {
        ...listo,
        mensajes: [
          ...chat.mensajes,
          {
            rol: 'asistente',
            texto: resultado.respuesta,
            ...(usarWeb ? { web: true, fuentes: resultado.fuentes } : {}),
          },
        ],
      };
    case 'sin_conexion':
      return listo;
    case 'limite':
      return {
        ...listo,
        aviso:
          resultado.esperaSegundos === null
            ? 'Hiciste muchas preguntas seguidas. Espera un momento e intenta de nuevo.'
            : `Hiciste muchas preguntas seguidas. Espera ${resultado.esperaSegundos} segundos e intenta de nuevo.`,
      };
    case 'web_no_disponible':
      return {
        ...listo,
        aviso:
          'La búsqueda en la web no está disponible ahora. Puedes volver a preguntar sin ella.',
      };
    case 'no_disponible':
      return {
        ...listo,
        aviso: 'El asistente no pudo responder ahora. Intenta de nuevo en un momento.',
      };
  }
}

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
  const [estado, setEstado] = useState(() => ({
    fase: 'consentimiento' as FaseAsistente,
    chats: [chatVacio(1)],
    idActivo: 1,
  }));
  const { fase, chats, idActivo } = estado;
  const actual = chats.find((chat) => chat.id === idActivo)!;
  // «Buscar en la web»: un solo uso. Se apaga al preguntar y al cerrar; el visitante la enciende a propósito.
  const [busquedaWeb, setBusquedaWeb] = useState(false);

  const setFase = useCallback((fase: FaseAsistente) => {
    setEstado((previo) => ({ ...previo, fase }));
  }, []);

  const actualizarActual = (cambios: Partial<Chat>) => {
    setEstado((previo) => ({
      ...previo,
      chats: previo.chats.map((chat) => (chat.id === idActivo ? { ...chat, ...cambios } : chat)),
    }));
  };

  const nuevoChat = () => {
    if (actual.mensajes.length === 0) return;
    setBusquedaWeb(false);
    setEstado((previo) => {
      // En orden de creación, del más reciente al más antiguo. Los id no se reutilizan.
      const nuevo = chatVacio(previo.chats[0].id + 1);
      return {
        ...previo,
        idActivo: nuevo.id,
        chats: [nuevo, ...previo.chats].slice(0, MAXIMO_CHATS),
      };
    });
  };

  const deps = useCallback((): DependenciasAsistente => {
    if (dependencias) return dependencias;
    idCliente.current ??= Crypto.randomUUID();
    return dependenciasPorDefecto(idCliente.current);
  }, [dependencias]);

  const comprobar = useCallback(async () => {
    setFase('comprobando');
    setFase((await servidorAlcanzable(deps())) ? 'chat' : 'sin_conexion');
  }, [deps, setFase]);

  const abrir = () => {
    setAbierta(true);
    actualizarActual({ aviso: null });
    if (avisoAceptado) void comprobar();
    else setFase('consentimiento');
  };

  const enviar = async (texto: string) => {
    const conversacion: MensajeAsistente[] = [...actual.mensajes, { rol: 'usuario', texto }];
    const usarWeb = busquedaWeb;
    setBusquedaWeb(false);
    actualizarActual({ mensajes: conversacion, aviso: null, escribiendo: true, borrador: '' });
    const resultado = await preguntar(deps(), conversacion, usarWeb);
    setEstado((previo) => {
      // Limpiar reemplaza el arreglo, incluso si se vuelve a hacer la misma pregunta.
      const origen = previo.chats.find((chat) => chat.id === idActivo);
      if (origen?.mensajes !== conversacion) return previo;
      return {
        ...previo,
        fase:
          resultado.tipo === 'sin_conexion' && previo.idActivo === idActivo
            ? 'sin_conexion'
            : previo.fase,
        chats: previo.chats.map((chat) =>
          chat === origen ? conResultado(chat, resultado, usarWeb) : chat,
        ),
      };
    });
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
        chats={chats.map(({ id, mensajes }) => ({
          id,
          titulo: mensajes.length
            ? Array.from(mensajes[0].texto).slice(0, 40).join('')
            : 'Chat nuevo',
        }))}
        idActivo={idActivo}
        onNuevoChat={nuevoChat}
        onElegirChat={(id) => {
          if (id === idActivo) return;
          setBusquedaWeb(false);
          setEstado((previo) => ({ ...previo, idActivo: id }));
        }}
        onLimpiar={() => actualizarActual(chatVacio(idActivo))}
        texto={actual.borrador}
        onCambiarTexto={(borrador) => actualizarActual({ borrador })}
        mensajes={actual.mensajes}
        escribiendo={actual.escribiendo}
        aviso={actual.aviso}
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
