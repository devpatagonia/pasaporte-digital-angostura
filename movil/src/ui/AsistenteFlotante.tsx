import { useCallback, useEffect, useRef, useState } from 'react';
import { useIdioma } from '@/idiomas/Idioma';
import { Linking } from 'react-native';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as Selector from 'expo-image-picker';
import {
  asistenteActivo,
  preguntar,
  servidorAlcanzable,
  urlBaseAsistente,
  type DependenciasAsistente,
  type FuenteAsistente,
  type ImagenAsistente,
  type MensajeAsistente,
  type ResultadoAsistente,
} from '@/asistente/clienteAsistente';
import { rutaConAsistente, rutaConBarraInferior, rutaConPieFijo } from '@/asistente/visibilidad';
import { espaciado } from '@/tema';
import { BurbujaAsistente } from './BurbujaAsistente';
import { HojaAsistente, type FaseAsistente } from './HojaAsistente';
import { prepararVozDesdeChat, turnosComoMensajes } from '@/voz/puenteChat';

/** Altura aproximada de la barra de pestañas: en esas rutas la burbuja se sube para no taparla. */
const ALTO_BARRA_INFERIOR = 88;
/** Altura aproximada del pie fijo de la estación (botón principal con su margen). */
const ALTO_PIE_FIJO = 112;
const MAXIMO_CHATS = 10;
const MAXIMO_BASE64 = 600_000;

// Solo las copias de trabajo devueltas por Expo dentro de la caché privada.
function eliminarTemporal(uri: string) {
  if (!uri.startsWith('file:')) return;
  const archivo = new File(uri);
  const raiz = Paths.cache.uri.replace(/\/+$/, '') + '/';
  if (archivo.uri.startsWith(raiz) && archivo.exists) archivo.delete();
}

async function reducirImagen(uri: string): Promise<ImagenAsistente | null> {
  try {
    for (const [lado, calidad] of [
      [1024, 0.6],
      [768, 0.4],
    ]) {
      // SDK 58 limita ambos ejes al decodificar, respetando la proporción original.
      const contexto = ImageManipulator.manipulate(uri, { maxWidth: lado, maxHeight: lado });
      try {
        const foto = await contexto.renderAsync();
        try {
          const jpeg = await foto.saveAsync({
            format: SaveFormat.JPEG,
            compress: calidad,
            base64: true,
          });
          eliminarTemporal(jpeg.uri);
          if (!jpeg.base64) throw new Error('Falta el contenido de la imagen');
          if (jpeg.base64.length <= MAXIMO_BASE64)
            return { tipo: 'image/jpeg', datos: jpeg.base64 };
        } finally {
          foto.release();
        }
      } finally {
        contexto.release();
      }
    }
    return null;
  } finally {
    eliminarTemporal(uri);
  }
}

function chatVacio(id: number) {
  return {
    id,
    mensajes: [] as MensajeAsistente[],
    escribiendo: false,
    aviso: null as string | null,
    borrador: '',
    // Última pregunta sin respuesta (sin conexión o fallo del servicio): se reenvía tal cual, con su imagen, al
    // tocar «Reenviar pregunta» o sola al volver la conexión. Solo en memoria, nunca en el teléfono.
    pendiente: null as Pendiente | null,
  };
}

type Pendiente = { usarWeb: boolean; imagen?: ImagenAsistente };

type Chat = ReturnType<typeof chatVacio>;

function conResultado(
  chat: Chat,
  resultado: ResultadoAsistente,
  usarWeb: boolean,
  imagen: ImagenAsistente | undefined,
): Chat {
  const pendiente: Pendiente = { usarWeb, ...(imagen ? { imagen } : {}) };
  const listo = { ...chat, escribiendo: false, pendiente: null };
  switch (resultado.tipo) {
    case 'ok':
      return {
        ...listo,
        mensajes: [
          ...chat.mensajes,
          {
            rol: 'asistente',
            texto: resultado.respuesta,
            // Con imagen el servidor también busca en la web por su cuenta, para comparar qué muestra:
            // si trae fuentes, se marcan y se muestran igual que cuando el visitante la encendió.
            ...(usarWeb || resultado.fuentes.length > 0
              ? { web: true, fuentes: resultado.fuentes }
              : {}),
            ...(resultado.sugerencias.length > 0 ? { sugerencias: resultado.sugerencias } : {}),
          },
        ],
      };
    case 'sin_conexion':
      return {
        ...listo,
        pendiente,
        aviso: 'Tu pregunta no se envió porque se perdió la conexión.',
      };
    case 'limite':
      return {
        ...listo,
        pendiente,
        aviso:
          resultado.esperaSegundos === null
            ? 'Hiciste muchas preguntas seguidas. Espera un momento e intenta de nuevo.'
            : `Hiciste muchas preguntas seguidas. Espera ${resultado.esperaSegundos} segundos e intenta de nuevo.`,
      };
    case 'imagen_no_disponible':
      return {
        ...listo,
        aviso:
          'El análisis de imágenes no está disponible ahora. Puedes volver a preguntar sin imagen.',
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
        pendiente,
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
  const { idioma } = useIdioma();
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
  const [imagen, setImagen] = useState<ImagenAsistente>();
  const [preparando, setPreparando] = useState(false);
  const seleccion = useRef(0);

  const descartarImagen = () => {
    // Una operación que termine después de cerrar o cambiar de chat ya no puede adjuntar nada.
    seleccion.current++;
    setImagen(undefined);
    setPreparando(false);
  };

  const setFase = useCallback((fase: FaseAsistente) => {
    setEstado((previo) => ({ ...previo, fase }));
  }, []);

  const actualizarActual = (cambios: Partial<Chat>) => {
    setEstado((previo) => ({
      ...previo,
      chats: previo.chats.map((chat) => (chat.id === idActivo ? { ...chat, ...cambios } : chat)),
    }));
  };

  const elegirImagen = async (origen: 'camara' | 'galeria') => {
    if (actual.escribiendo || preparando) return;
    const turno = ++seleccion.current;
    setPreparando(true);
    try {
      const opciones: Selector.ImagePickerOptions = {
        mediaTypes: ['images'],
        allowsMultipleSelection: false,
        exif: false,
        quality: 1,
      };
      if (origen === 'camara') {
        const permiso = await Selector.requestCameraPermissionsAsync();
        if (turno !== seleccion.current) return;
        if (!permiso.granted) {
          actualizarActual({
            aviso: 'No hay permiso para usar la cámara. Puedes elegir una foto de la galería.',
          });
          return;
        }
      }
      const resultado =
        origen === 'camara'
          ? await Selector.launchCameraAsync(opciones)
          : await Selector.launchImageLibraryAsync(opciones);
      if (resultado.canceled) return;
      const uri = resultado.assets[0].uri;
      if (turno !== seleccion.current) {
        eliminarTemporal(uri);
        return;
      }
      const reducida = await reducirImagen(uri);
      if (turno !== seleccion.current) return;
      if (!reducida) {
        actualizarActual({ aviso: 'La imagen es demasiado grande. Intenta con otra.' });
        return;
      }
      setImagen(reducida);
      actualizarActual({ aviso: null });
    } catch {
      if (turno === seleccion.current) {
        actualizarActual({ aviso: 'No se pudo preparar la imagen. Intenta de nuevo.' });
      }
    } finally {
      if (turno === seleccion.current) setPreparando(false);
    }
  };

  const nuevoChat = () => {
    if (actual.mensajes.length === 0) return;
    descartarImagen();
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

  // Siempre la versión más reciente de reenviar, para llamarla al volver la conexión.
  const reenviarPendiente = useRef<() => void>(() => undefined);

  const comprobar = useCallback(async () => {
    setFase('comprobando');
    const conectado = await servidorAlcanzable(deps());
    setFase(conectado ? 'chat' : 'sin_conexion');
    // Volvió la conexión: la pregunta que quedó sin respuesta se envía sola, sin que el visitante la reescriba.
    if (conectado) reenviarPendiente.current();
  }, [deps, setFase]);

  const abrir = () => {
    setAbierta(true);
    actualizarActual({ aviso: null });
    if (avisoAceptado) void comprobar();
    else setFase('consentimiento');
  };

  const solicitar = async (
    conversacion: MensajeAsistente[],
    usarWeb: boolean,
    imagen: ImagenAsistente | undefined,
  ) => {
    actualizarActual({ mensajes: conversacion, aviso: null, escribiendo: true, pendiente: null });
    const resultado = await preguntar(deps(), conversacion, usarWeb, imagen, idioma);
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
          chat === origen ? conResultado(chat, resultado, usarWeb, imagen) : chat,
        ),
      };
    });
  };

  const enviar = (texto: string) => {
    const conversacion: MensajeAsistente[] = [
      ...actual.mensajes,
      {
        rol: 'usuario',
        texto,
        ...(imagen ? { miniatura: `data:image/jpeg;base64,${imagen.datos}` } : {}),
      },
    ];
    descartarImagen();
    const usarWeb = busquedaWeb;
    setBusquedaWeb(false);
    actualizarActual({ borrador: '' });
    return solicitar(conversacion, usarWeb, imagen);
  };

  const reenviar = () => {
    const { pendiente } = actual;
    if (!pendiente || actual.escribiendo) return;
    void solicitar(actual.mensajes, pendiente.usarWeb, pendiente.imagen);
  };
  useEffect(() => {
    reenviarPendiente.current = reenviar;
  });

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
          descartarImagen();
          setBusquedaWeb(false);
          setEstado((previo) => ({ ...previo, idActivo: id }));
        }}
        onLimpiar={() => {
          descartarImagen();
          actualizarActual(chatVacio(idActivo));
        }}
        imagen={imagen}
        preparando={preparando}
        onElegirImagen={elegirImagen}
        onQuitarImagen={descartarImagen}
        texto={actual.borrador}
        onCambiarTexto={(borrador) => actualizarActual({ borrador })}
        mensajes={actual.mensajes}
        escribiendo={actual.escribiendo}
        aviso={actual.aviso}
        pendiente={actual.pendiente !== null && !actual.escribiendo}
        onReenviar={reenviar}
        onCerrar={() => {
          descartarImagen();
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
        onAbrirVoz={() => {
          descartarImagen();
          setAbierta(false);
          setBusquedaWeb(false);
          // La voz continúa este chat: recibe su conversación y le devuelve cada turno.
          const idChat = actual.id;
          prepararVozDesdeChat({
            mensajes: actual.mensajes,
            dependencias: deps(),
            agregar: (turnos) =>
              setEstado((previo) => ({
                ...previo,
                chats: previo.chats.map((chat) =>
                  chat.id === idChat
                    ? { ...chat, mensajes: [...chat.mensajes, ...turnosComoMensajes(turnos)] }
                    : chat,
                ),
              })),
          });
          router?.push('/asistente-voz');
        }}
      />
    </>
  );
}
