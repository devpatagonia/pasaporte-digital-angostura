import { act, fireEvent, render, screen } from '@testing-library/react-native';

import type { DependenciasAsistente } from '@/asistente/clienteAsistente';
import {
  AsistenteFlotante,
  reiniciarAvisoAsistente,
  reiniciarAvisoImagenAsistente,
  TEXTO_AVISO_WEB,
  TEXTO_SIN_CONEXION,
} from '@/ui';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-crypto', () => ({ randomUUID: () => '5f1b6c0e-3b1c-4c6e-9b5e-2f6f6f6f6f6f' }));
jest.mock('expo-router', () => ({ usePathname: () => '/mapa' }));
jest.mock('expo-image', () => ({ Image: jest.requireActual('react-native').View }));
const mockPermiso = jest.fn();
const mockCamara = jest.fn();
const mockGaleria = jest.fn();
const mockGuardar = jest.fn();
const mockLiberar = jest.fn();
const mockManipular = jest.fn();
const mockBorrar = jest.fn();
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: () => mockPermiso(),
  launchCameraAsync: (opciones: unknown) => mockCamara(opciones),
  launchImageLibraryAsync: (opciones: unknown) => mockGaleria(opciones),
}));
jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: (...args: unknown[]) => mockManipular(...args) },
  SaveFormat: { JPEG: 'jpeg' },
}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///cache/' } },
  File: class {
    exists = true;
    uri: string;
    constructor(uri: string) {
      this.uri = uri;
    }
    delete() {
      mockBorrar(this.uri);
    }
  },
}));
jest.mock('react-native-safe-area-context', () => {
  const { View } = jest.requireActual('react-native');
  return {
    SafeAreaView: View,
    useSafeAreaInsets: () => ({ top: 0, bottom: 10, left: 0, right: 0 }),
  };
});

function respuesta(estado: number, cuerpo: unknown, cabeceras: Record<string, string> = {}) {
  return {
    status: estado,
    ok: estado >= 200 && estado < 300,
    headers: { get: (n: string) => cabeceras[n] ?? null },
    json: async () => cuerpo,
  };
}

function montar(
  fetchFalso: jest.Mock,
  props: {
    activo?: boolean;
    ruta?: string;
    abrirFuente?: (f: { titulo: string; url: string }) => void;
  } = {},
) {
  const dependencias: DependenciasAsistente = {
    urlBase: 'https://servidor.local',
    fetch: fetchFalso as unknown as typeof fetch,
    idCliente: '5f1b6c0e-3b1c-4c6e-9b5e-2f6f6f6f6f6f',
  };
  return render(<AsistenteFlotante activo dependencias={dependencias} ruta="/mapa" {...props} />);
}

const enLinea = () =>
  jest
    .fn()
    .mockImplementation(async (url: string) =>
      url.endsWith('/salud')
        ? respuesta(200, {})
        : respuesta(200, { respuesta: 'Tiene 8 estaciones.' }),
    );

beforeEach(() => reiniciarAvisoAsistente());

const tocar = (id: string) => fireEvent.press(screen.getByTestId(id));

async function abrirChat(f: jest.Mock, props = {}) {
  await montar(f, props);
  await tocar('burbuja-asistente');
  await tocar('asistente-aceptar');
  await screen.findByTestId('asistente-campo');
}

async function preguntarTexto(texto: string) {
  await fireEvent.changeText(screen.getByTestId('asistente-campo'), texto);
  await tocar('asistente-enviar');
}

const cuerpos = (f: jest.Mock) =>
  f.mock.calls.filter((c) => String(c[0]).endsWith('/chat')).map((c) => JSON.parse(c[1].body));

function pendiente() {
  let resolver!: (valor: ReturnType<typeof respuesta>) => void;
  const promesa = new Promise<ReturnType<typeof respuesta>>((aceptar) => {
    resolver = aceptar;
  });
  return { promesa, resolver };
}

describe('Imagen en el asistente', () => {
  const original = 'file:///cache/ImagePicker/foto.jpg';
  const jpeg = 'file:///cache/ImageManipulator/reducida.jpg';
  const datos = '/9j/AA==';
  const grande = 'a'.repeat(600_004);
  const foto = (uri: string) => ({ canceled: false, assets: [{ uri }] });
  const vista = () => screen.queryByTestId('asistente-imagen-vista');
  const enviada = () => screen.queryByTestId('asistente-imagen-enviada');

  beforeEach(() => {
    reiniciarAvisoImagenAsistente();
    jest.clearAllMocks();
    mockPermiso.mockResolvedValue({ granted: true });
    mockCamara.mockResolvedValue(foto(original));
    mockGaleria.mockResolvedValue(foto(original));
    mockManipular.mockReturnValue({
      renderAsync: async () => ({ saveAsync: mockGuardar, release: mockLiberar }),
      release: mockLiberar,
    });
    mockGuardar.mockResolvedValue({ uri: jpeg, base64: datos });
  });

  async function elegir(origen = 'galeria') {
    await tocar('asistente-imagen');
    if (screen.queryByTestId('asistente-imagen-aviso')) await tocar('asistente-imagen-aceptar');
    await tocar('asistente-imagen-' + origen);
  }

  it('pide consentimiento aparte, respeta «Ahora no» y recuerda la aceptación al reabrir', async () => {
    await abrirChat(enLinea());
    await fireEvent.press(screen.getByLabelText('Imagen'));
    expect(screen.getByText(/Evita fotos con personas/)).toBeTruthy();
    expect(screen.queryByText('Tomar foto')).toBeNull();
    expect(screen.queryByText('Elegir de la galería')).toBeNull();
    await tocar('asistente-imagen-ahora-no');
    expect(screen.getByTestId('asistente-campo')).toBeTruthy();
    await tocar('asistente-imagen');
    await tocar('asistente-imagen-aceptar');
    expect(screen.getByText('Tomar foto')).toBeTruthy();
    expect(screen.getByText('Elegir de la galería')).toBeTruthy();
    await fireEvent.press(screen.getByText('Cancelar'));
    await tocar('asistente-cerrar');
    await tocar('burbuja-asistente');
    await tocar('asistente-imagen');
    expect(screen.queryByTestId('asistente-imagen-aviso')).toBeNull();
    expect(screen.getByTestId('asistente-imagen-galeria')).toBeTruthy();
    expect(mockPermiso).not.toHaveBeenCalled();
    expect(mockCamara).not.toHaveBeenCalled();
    expect(mockGaleria).not.toHaveBeenCalled();
  });

  it('respeta la denegación de cámara y la cancelación de ambos selectores', async () => {
    mockPermiso.mockResolvedValueOnce({ granted: false });
    await abrirChat(enLinea());
    await elegir('camara');
    expect(
      screen.getByText('No hay permiso para usar la cámara. Puedes elegir una foto de la galería.'),
    ).toBeTruthy();
    expect(mockCamara).not.toHaveBeenCalled();
    mockCamara.mockResolvedValueOnce({ canceled: true });
    mockGaleria.mockResolvedValueOnce({ canceled: true });
    await elegir('camara');
    await elegir();
    expect(mockCamara).toHaveBeenCalledTimes(1);
    expect(mockPermiso).toHaveBeenCalledTimes(2);
    expect(mockManipular).not.toHaveBeenCalled();
    expect(vista()).toBeNull();
  });

  it('reduce una sola foto, elimina las dos copias temporales y permite quitarla', async () => {
    await abrirChat(enLinea());
    await elegir();
    expect(mockPermiso).not.toHaveBeenCalled();
    expect(mockGaleria).toHaveBeenCalledWith(
      expect.objectContaining({
        mediaTypes: ['images'],
        allowsMultipleSelection: false,
        exif: false,
      }),
    );
    expect(mockManipular).toHaveBeenCalledWith(original, { maxWidth: 1024, maxHeight: 1024 });
    expect(mockGuardar).toHaveBeenCalledWith({ format: 'jpeg', compress: 0.6, base64: true });
    expect(mockBorrar.mock.calls).toEqual([[jpeg], [original]]);
    expect(mockLiberar).toHaveBeenCalledTimes(2);
    expect(vista()?.props.source.uri).toBe('data:image/jpeg;base64,' + datos);
    expect(screen.getByLabelText('Imagen adjunta')).toBeTruthy();
    expect(screen.getByTestId('asistente-enviar')).toBeEnabled();
    await tocar('asistente-imagen-quitar');
    expect(vista()).toBeNull();
    expect(screen.getByTestId('asistente-enviar')).toBeDisabled();
  });

  it('reintenta solo una vez y descarta ambas copias si superan el límite', async () => {
    mockGuardar
      .mockResolvedValueOnce({ uri: jpeg, base64: grande })
      .mockResolvedValueOnce({ uri: jpeg + '2', base64: grande });
    await abrirChat(enLinea());
    await elegir();
    expect(mockManipular).toHaveBeenNthCalledWith(2, original, { maxWidth: 768, maxHeight: 768 });
    expect(mockGuardar).toHaveBeenNthCalledWith(2, { format: 'jpeg', compress: 0.4, base64: true });
    expect(mockGuardar).toHaveBeenCalledTimes(2);
    expect(mockBorrar.mock.calls).toEqual([[jpeg], [jpeg + '2'], [original]]);
    expect(screen.getByText('La imagen es demasiado grande. Intenta con otra.')).toBeTruthy();
    expect(vista()).toBeNull();
  });

  it('acepta exactamente 600.000 caracteres en el segundo intento y respeta el original externo', async () => {
    mockGaleria.mockResolvedValueOnce(foto('file:///cache-externa/imagen.jpg'));
    mockGuardar
      .mockResolvedValueOnce({ uri: jpeg, base64: grande })
      .mockResolvedValueOnce({ uri: jpeg + '2', base64: 'a'.repeat(600_000) });
    await abrirChat(enLinea());
    await elegir();
    expect(vista()).toBeTruthy();
    expect(mockBorrar.mock.calls).toEqual([[jpeg], [jpeg + '2']]);
  });

  it('libera los recursos y elimina el temporal del selector si falla la conversión', async () => {
    mockGuardar.mockRejectedValueOnce(new Error());
    await abrirChat(enLinea());
    await elegir();
    expect(mockLiberar).toHaveBeenCalledTimes(2);
    expect(mockBorrar.mock.calls).toEqual([[original]]);
    expect(vista()).toBeNull();
    expect(screen.getByTestId('asistente-imagen')).toBeEnabled();
  });

  it('envía solo una vez la foto de cámara con el texto predeterminado y conserva la miniatura local', async () => {
    const f = enLinea();
    await abrirChat(f);
    await elegir('camara');
    await tocar('asistente-enviar');
    const pregunta = { rol: 'usuario', texto: 'Describe esta imagen en relación con el destino.' };
    expect(cuerpos(f)[0].mensajes).toEqual([pregunta]);
    expect(cuerpos(f)[0].imagen).toEqual({ tipo: 'image/jpeg', datos });
    expect(cuerpos(f)[0].busqueda_web).toBeUndefined();
    expect(vista()).toBeNull();
    expect(enviada()?.props.source.uri).toBe('data:image/jpeg;base64,' + datos);
    await preguntarTexto('¿Y dónde está?');
    expect(cuerpos(f)[1].imagen).toBeUndefined();
    expect(cuerpos(f)[1].mensajes[0]).toEqual(pregunta);
    expect(JSON.stringify(cuerpos(f)[1])).not.toContain(datos);
    await tocar('asistente-limpiar');
    await tocar('asistente-limpiar-confirmar');
    expect(enviada()).toBeNull();
  });

  it('muestra las fuentes de la comparación automática en la web aunque el visitante no la encendiera', async () => {
    const f = jest.fn().mockImplementation(async (url: string, init?: { body?: string }) => {
      if (url.endsWith('/salud')) return respuesta(200, {});
      const conImagen = JSON.parse(init?.body ?? '{}').imagen !== undefined;
      return respuesta(
        200,
        conImagen
          ? {
              respuesta: 'Según la web: es la Central Pangue, no la Central Angostura.',
              fuentes: [{ titulo: 'Central Pangue', url: 'https://ejemplo.cl/pangue' }],
            }
          : { respuesta: 'Tiene 8 estaciones.' },
      );
    });
    await abrirChat(f);
    await elegir('camara');
    await tocar('asistente-enviar');
    expect(cuerpos(f)[0].busqueda_web).toBeUndefined();
    expect(screen.getByText(/es la Central Pangue/)).toBeTruthy();
    expect(screen.getByTestId('asistente-fuentes')).toBeTruthy();
    expect(screen.getByText('Central Pangue')).toBeTruthy();
    // Una respuesta sin fuentes no se marca como búsqueda en la web.
    await preguntarTexto('¿Cuántas estaciones hay?');
    expect(screen.getAllByTestId('asistente-fuentes')).toHaveLength(1);
  });

  it('combina web e imagen, prioriza el aviso 503 de imagen y consume ambas opciones', async () => {
    const f = enLinea();
    await abrirChat(f);
    f.mockResolvedValueOnce(respuesta(503, {}));
    await tocar('asistente-web');
    await elegir();
    await preguntarTexto('¿Qué especie es?');
    expect(cuerpos(f)[0]).toMatchObject({
      busqueda_web: true,
      imagen: { tipo: 'image/jpeg', datos },
      mensajes: [{ rol: 'usuario', texto: '¿Qué especie es?' }],
    });
    expect(
      screen.getByText(
        'El análisis de imágenes no está disponible ahora. Puedes volver a preguntar sin imagen.',
      ),
    ).toBeTruthy();
    expect(screen.queryByTestId('asistente-aviso-web')).toBeNull();
    expect(vista()).toBeNull();
  });

  it('descarta el adjunto al crear, cambiar, limpiar o cerrar', async () => {
    await abrirChat(enLinea());
    await preguntarTexto('Destino');
    await elegir();
    await tocar('asistente-menu');
    await tocar('asistente-nuevo-chat');
    expect(vista()).toBeNull();
    await elegir();
    await tocar('asistente-menu');
    await tocar('asistente-chat-1');
    expect(vista()).toBeNull();
    await elegir();
    await tocar('asistente-limpiar');
    await tocar('asistente-limpiar-confirmar');
    expect(vista()).toBeNull();
    await elegir();
    await tocar('asistente-cerrar');
    await tocar('burbuja-asistente');
    expect(screen.getByTestId('asistente-campo')).toBeTruthy();
    expect(vista()).toBeNull();
  });

  it('ignora la selección que termina con la hoja cerrada y elimina solo su copia', async () => {
    let terminar!: (valor: ReturnType<typeof foto>) => void;
    mockGaleria.mockReturnValueOnce(
      new Promise((resolver) => {
        terminar = resolver;
      }),
    );
    await abrirChat(enLinea());
    await elegir();
    expect(screen.getByTestId('asistente-imagen')).toBeDisabled();
    await tocar('asistente-cerrar');
    await act(async () => terminar(foto(original)));
    await tocar('burbuja-asistente');
    expect(vista()).toBeNull();
    expect(mockBorrar.mock.calls).toEqual([[original]]);
  });

  it('bloquea Imagen durante la respuesta y no mezcla las fotos de dos chats', async () => {
    const f = enLinea();
    const demora = pendiente();
    await abrirChat(f);
    f.mockReturnValueOnce(demora.promesa);
    await elegir();
    await preguntarTexto('¿Qué lugar es?');
    expect(screen.getByTestId('asistente-imagen')).toBeDisabled();
    await tocar('asistente-menu');
    await tocar('asistente-nuevo-chat');
    mockGuardar.mockResolvedValueOnce({ uri: jpeg, base64: 'b3RyYQ==' });
    await elegir();
    await act(async () => demora.resolver(respuesta(200, { respuesta: 'Quilaco' })));
    expect(screen.queryByText('Quilaco')).toBeNull();
    expect(enviada()).toBeNull();
    expect(vista()?.props.source.uri).toBe('data:image/jpeg;base64,b3RyYQ==');
    await tocar('asistente-menu');
    await tocar('asistente-chat-1');
    expect(screen.getByText('Quilaco')).toBeTruthy();
    expect(enviada()?.props.source.uri).toBe('data:image/jpeg;base64,' + datos);
  });
});

describe('Panel de chats del asistente', () => {
  async function elegir(id: string) {
    await tocar('asistente-menu');
    await tocar(id);
    expect(screen.queryByTestId('asistente-panel')).toBeNull();
  }

  it('reserva el menú y la limpieza para la fase de chat', async () => {
    const salud = pendiente();
    await montar(jest.fn().mockReturnValue(salud.promesa));
    await tocar('burbuja-asistente');
    const sinControles = () => {
      expect(screen.queryByTestId('asistente-menu')).toBeNull();
      expect(screen.queryByTestId('asistente-limpiar')).toBeNull();
    };
    sinControles();
    await tocar('asistente-aceptar');
    expect(screen.getByTestId('asistente-comprobando')).toBeTruthy();
    sinControles();
    await act(async () => salud.resolver(respuesta(503, {})));
    expect(screen.getByTestId('asistente-sin-conexion')).toBeTruthy();
    sinControles();
  });

  it('muestra el chat activo, aísla el panel y lo cierra con el velo o Atrás antes que la hoja', async () => {
    await abrirChat(enLinea());
    await fireEvent.press(screen.getByLabelText('Abrir menú de chats'));
    expect(screen.getByRole('header', { name: 'Chats' })).toBeTruthy();
    expect(
      screen.getByText('Los chats se guardan solo mientras la aplicación está abierta.'),
    ).toBeTruthy();
    expect(screen.getByTestId('asistente-chat-1').props.accessibilityState.selected).toBe(true);
    expect(screen.getByText('Chat nuevo')).toBeTruthy();
    expect(screen.queryByTestId('asistente-campo')).toBeNull();
    await tocar('asistente-panel-velo');
    expect(screen.queryByTestId('asistente-panel')).toBeNull();
    await tocar('asistente-menu');
    await fireEvent(screen.getByTestId('hoja-asistente'), 'requestClose');
    expect(screen.queryByTestId('asistente-panel')).toBeNull();
    expect(screen.getByTestId('asistente-campo')).toBeTruthy();
    await fireEvent(screen.getByTestId('hoja-asistente'), 'requestClose');
    expect(screen.queryByTestId('asistente-campo')).toBeNull();
  });

  it('no duplica un chat vacío y deshabilita Limpiar chat', async () => {
    await abrirChat(enLinea());
    expect(screen.getByLabelText('Limpiar chat')).toBeDisabled();
    await tocar('asistente-limpiar');
    expect(screen.queryByTestId('asistente-limpiar-confirmar')).toBeNull();
    await elegir('asistente-nuevo-chat');
    await tocar('asistente-menu');
    expect(screen.getAllByTestId(/^asistente-chat-/)).toHaveLength(1);
  });

  it('usa los primeros 40 caracteres de la primera pregunta y envía solo el historial activo', async () => {
    const f = enLinea();
    await abrirChat(f);
    const titulo = 'a'.repeat(39) + '\u{20bb7}';
    await preguntarTexto(titulo + ' más');
    await tocar('asistente-web');
    await elegir('asistente-nuevo-chat');
    expect(screen.getByTestId('asistente-sugerencias')).toBeTruthy();
    expect(screen.queryByTestId('asistente-aviso-web')).toBeNull();
    await preguntarTexto('Quilaco');
    await tocar('asistente-web');
    await elegir('asistente-chat-1');
    expect(screen.queryByTestId('asistente-aviso-web')).toBeNull();
    expect(screen.queryByText('Quilaco')).toBeNull();
    await preguntarTexto('Otra');
    expect(cuerpos(f)[1].mensajes).toEqual([{ rol: 'usuario', texto: 'Quilaco' }]);
    expect(cuerpos(f)[2].mensajes).toEqual([
      { rol: 'usuario', texto: titulo + ' más' },
      { rol: 'asistente', texto: 'Tiene 8 estaciones.' },
      { rol: 'usuario', texto: 'Otra' },
    ]);
    await tocar('asistente-menu');
    expect(screen.getByText(titulo)).toBeTruthy();
    await tocar('asistente-chat-2');
    expect(screen.getByText('Quilaco')).toBeTruthy();
    expect(screen.queryByText('Otra')).toBeNull();
  });

  it('cancelar conserva los mensajes y confirmar vacía solo el chat actual', async () => {
    await abrirChat(enLinea());
    await preguntarTexto('Primero');
    await elegir('asistente-nuevo-chat');
    await preguntarTexto('Segundo');
    await tocar('asistente-limpiar');
    expect(screen.getByText('¿Borrar los mensajes de este chat?')).toBeTruthy();
    await tocar('asistente-limpiar-cancelar');
    expect(screen.getByText('Segundo')).toBeTruthy();
    await tocar('asistente-limpiar');
    await tocar('asistente-limpiar-confirmar');
    expect(screen.getByTestId('asistente-sugerencias')).toBeTruthy();
    expect(screen.queryByText('Segundo')).toBeNull();
    expect(screen.queryByTestId('asistente-mensaje-asistente')).toBeNull();
    expect(screen.getByTestId('asistente-limpiar')).toBeDisabled();
    await elegir('asistente-chat-1');
    expect(screen.getByText('Primero')).toBeTruthy();
    expect(screen.getByText('Tiene 8 estaciones.')).toBeTruthy();
  });

  it('al crear el undécimo descarta el más antiguo aunque se haya vuelto a abrir', async () => {
    await abrirChat(enLinea());
    for (let i = 1; i <= 10; i++) {
      await preguntarTexto(`Pregunta ${i}`);
      if (i < 10) await elegir('asistente-nuevo-chat');
    }
    await elegir('asistente-chat-1');
    await elegir('asistente-nuevo-chat');
    await tocar('asistente-menu');
    expect(screen.getAllByTestId(/^asistente-chat-/)).toHaveLength(10);
    expect(screen.queryByTestId('asistente-chat-1')).toBeNull();
    expect(screen.getByTestId('asistente-chat-11').props.accessibilityState.selected).toBe(true);
  });

  it('mantiene la espera y la respuesta en el chat de origen con dos preguntas en curso', async () => {
    const primera = pendiente();
    const segunda = pendiente();
    const f = enLinea();
    await abrirChat(f);
    f.mockReturnValueOnce(primera.promesa).mockReturnValueOnce(segunda.promesa);
    await preguntarTexto('Primero');
    expect(screen.getByTestId('asistente-escribiendo')).toBeTruthy();
    await elegir('asistente-nuevo-chat');
    expect(screen.queryByTestId('asistente-escribiendo')).toBeNull();
    await preguntarTexto('Segundo');
    await act(async () => primera.resolver(respuesta(200, { respuesta: 'Uno' })));
    expect(screen.queryByText('Uno')).toBeNull();
    expect(screen.getByTestId('asistente-escribiendo')).toBeTruthy();
    await elegir('asistente-chat-1');
    expect(screen.getByText('Uno')).toBeTruthy();
    expect(screen.queryByTestId('asistente-escribiendo')).toBeNull();
    await act(async () => segunda.resolver(respuesta(200, { respuesta: 'Dos' })));
    await elegir('asistente-chat-2');
    expect(screen.getByText('Dos')).toBeTruthy();
  });

  it('descarta una respuesta tras limpiar aunque se vuelva a enviar la misma pregunta', async () => {
    const anterior = pendiente();
    const actual = pendiente();
    const f = enLinea();
    await abrirChat(f);
    f.mockReturnValueOnce(anterior.promesa).mockReturnValueOnce(actual.promesa);
    await preguntarTexto('Hola');
    await tocar('asistente-limpiar');
    await tocar('asistente-limpiar-confirmar');
    expect(screen.queryByTestId('asistente-escribiendo')).toBeNull();
    await preguntarTexto('Hola');
    await act(async () => anterior.resolver(respuesta(200, { respuesta: 'Anterior' })));
    expect(screen.getByTestId('asistente-escribiendo')).toBeTruthy();
    await act(async () => actual.resolver(respuesta(200, { respuesta: 'Actual' })));
    expect(screen.getByText('Actual')).toBeTruthy();
    expect(screen.queryByText('Anterior')).toBeNull();
    expect(cuerpos(f)[1].mensajes).toEqual([{ rol: 'usuario', texto: 'Hola' }]);
  });
});

describe('Asistente del Centro (burbuja y chat)', () => {
  it('no se dibuja con la función apagada ni en rutas que no la admiten', async () => {
    await montar(enLinea(), { activo: false });
    expect(screen.queryByTestId('burbuja-asistente')).toBeNull();
  });

  it.each(['/escanear', '/desafio/EST-01', '/quiz', '/diploma', '/ajustes', '/bienvenida'])(
    'no aparece en %s',
    async (ruta) => {
      await montar(enLinea(), { ruta });
      expect(screen.queryByTestId('burbuja-asistente')).toBeNull();
    },
  );

  it('aparece en Mapa con su etiqueta accesible', async () => {
    await montar(enLinea());
    const burbuja = screen.getByTestId('burbuja-asistente');
    expect(burbuja.props.accessibilityLabel).toBe('Asistente del Centro');
    expect(burbuja.props.accessibilityRole).toBe('button');
  });

  it('la primera vez pide aceptar el aviso; «Ahora no» cierra sin llamar a la red', async () => {
    const f = enLinea();
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    expect(screen.getByText('Aceptar y continuar')).toBeTruthy();
    expect(screen.getByText(/No escribas datos personales/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('asistente-ahora-no'));
    expect(f).not.toHaveBeenCalled();
  });

  it('con conexión: acepta, pregunta y muestra la respuesta', async () => {
    const f = enLinea();
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    expect(await screen.findByTestId('asistente-campo')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('asistente-campo'), '¿Cuántas estaciones hay?');
    await fireEvent.press(screen.getByTestId('asistente-enviar'));
    expect(await screen.findByText('Tiene 8 estaciones.')).toBeTruthy();
    expect(screen.getByText('¿Cuántas estaciones hay?')).toBeTruthy();
    const llamadaChat = f.mock.calls.find((c) => String(c[0]).endsWith('/chat'));
    expect(JSON.parse(llamadaChat?.[1].body).mensajes).toEqual([
      { rol: 'usuario', texto: '¿Cuántas estaciones hay?' },
    ]);
  });

  it('una sugerencia envía la pregunta', async () => {
    await montar(enLinea());
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    await fireEvent.press(await screen.findByText('¿Qué especies puedo ver?'));
    expect(await screen.findByText('Tiene 8 estaciones.')).toBeTruthy();
  });

  it('sin conexión: muestra que no está disponible, sin tocar el resto, y permite reintentar', async () => {
    const f = jest.fn().mockRejectedValue(new TypeError('Network request failed'));
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    expect(await screen.findByText(TEXTO_SIN_CONEXION)).toBeTruthy();
    expect(screen.queryByTestId('asistente-campo')).toBeNull();
    // Vuelve la conexión.
    f.mockImplementation(async () => respuesta(200, {}));
    await fireEvent.press(screen.getByTestId('asistente-reintentar'));
    expect(await screen.findByTestId('asistente-campo')).toBeTruthy();
  });

  it('si la conexión se cae a mitad de la conversación, vuelve al aviso de no disponible', async () => {
    const f = jest.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/salud')) return respuesta(200, {});
      throw new TypeError('Network request failed');
    });
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    await fireEvent.changeText(await screen.findByTestId('asistente-campo'), 'Hola');
    await fireEvent.press(screen.getByTestId('asistente-enviar'));
    expect(await screen.findByText(TEXTO_SIN_CONEXION)).toBeTruthy();
  });

  it('al volver la conexión reenvía sola la pregunta que quedó sin respuesta, una vez', async () => {
    let caida = true;
    const preguntas: string[] = [];
    const f = jest.fn().mockImplementation(async (url: string, init?: { body?: string }) => {
      if (url.endsWith('/salud'))
        return caida ? Promise.reject(new TypeError('sin red')) : respuesta(200, {});
      if (caida) throw new TypeError('Network request failed');
      const mensajes = JSON.parse(init?.body ?? '{}').mensajes as { texto: string }[];
      preguntas.push(mensajes[mensajes.length - 1].texto);
      return respuesta(200, { respuesta: 'Tiene 8 estaciones.', fuentes: [] });
    });
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    caida = false;
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    await fireEvent.changeText(
      await screen.findByTestId('asistente-campo'),
      '¿Cuántas estaciones hay?',
    );
    caida = true;
    await fireEvent.press(screen.getByTestId('asistente-enviar'));
    expect(await screen.findByText(TEXTO_SIN_CONEXION)).toBeTruthy();
    // Vuelve la conexión: al reintentar, la pregunta se envía sola y llega la respuesta.
    caida = false;
    await fireEvent.press(screen.getByTestId('asistente-reintentar'));
    expect(await screen.findByText('Tiene 8 estaciones.')).toBeTruthy();
    expect(preguntas).toEqual(['¿Cuántas estaciones hay?']);
    expect(screen.queryByTestId('asistente-reenviar')).toBeNull();
    expect(screen.getAllByText('¿Cuántas estaciones hay?')).toHaveLength(1);
  });

  it('si el servicio falla ofrece «Reenviar pregunta» sin reescribirla', async () => {
    let intento = 0;
    const f = jest.fn().mockImplementation(async (url: string) => {
      if (url.endsWith('/salud')) return respuesta(200, {});
      intento++;
      return intento === 1
        ? respuesta(503, {})
        : respuesta(200, { respuesta: 'Tiene 8 estaciones.', fuentes: [] });
    });
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    await fireEvent.changeText(await screen.findByTestId('asistente-campo'), 'Hola');
    await fireEvent.press(screen.getByTestId('asistente-enviar'));
    await fireEvent.press(await screen.findByTestId('asistente-reenviar'));
    expect(await screen.findByText('Tiene 8 estaciones.')).toBeTruthy();
    expect(screen.queryByTestId('asistente-reenviar')).toBeNull();
    expect(screen.queryByTestId('asistente-aviso')).toBeNull();
  });

  it('bajo la última respuesta ofrece preguntas para seguir y al tocar una la envía', async () => {
    const preguntas: string[] = [];
    const f = jest.fn().mockImplementation(async (url: string, init?: { body?: string }) => {
      if (url.endsWith('/salud')) return respuesta(200, {});
      const mensajes = JSON.parse(init?.body ?? '{}').mensajes as { texto: string }[];
      preguntas.push(mensajes[mensajes.length - 1].texto);
      return preguntas.length === 1
        ? respuesta(200, {
            respuesta: 'Tiene 8 estaciones.',
            sugerencias: ['¿Cuánto dura el recorrido?', '¿Hay guía?', 42, '¿Hay guía?'],
          })
        : respuesta(200, { respuesta: 'Dura unos 20 minutos.' });
    });
    await montar(f);
    await tocar('burbuja-asistente');
    await tocar('asistente-aceptar');
    await fireEvent.changeText(await screen.findByTestId('asistente-campo'), 'Hola');
    await tocar('asistente-enviar');
    expect(await screen.findByTestId('asistente-seguimiento')).toBeTruthy();
    // Solo textos válidos y sin repetir.
    expect(screen.getAllByTestId('asistente-seguimiento-opcion')).toHaveLength(2);
    await fireEvent.press(screen.getByLabelText('¿Cuánto dura el recorrido?'));
    expect(await screen.findByText('Dura unos 20 minutos.')).toBeTruthy();
    expect(preguntas).toEqual(['Hola', '¿Cuánto dura el recorrido?']);
    // La nueva respuesta no trae sugerencias: las anteriores ya no se ofrecen.
    expect(screen.queryByTestId('asistente-seguimiento')).toBeNull();
  });

  it('avisa del límite de uso con la espera que indica el servidor', async () => {
    const f = jest
      .fn()
      .mockImplementation(async (url: string) =>
        url.endsWith('/salud') ? respuesta(200, {}) : respuesta(429, {}, { 'Retry-After': '30' }),
      );
    await montar(f);
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    await fireEvent.changeText(await screen.findByTestId('asistente-campo'), 'Hola');
    await fireEvent.press(screen.getByTestId('asistente-enviar'));
    expect(await screen.findByText(/Espera 30 segundos/)).toBeTruthy();
  });

  it('al cerrar y volver a abrir conserva la conversación y no repite el aviso', async () => {
    await montar(enLinea());
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    await fireEvent.press(screen.getByTestId('asistente-aceptar'));
    await fireEvent.changeText(await screen.findByTestId('asistente-campo'), 'Hola');
    await fireEvent.press(screen.getByTestId('asistente-enviar'));
    await screen.findByText('Tiene 8 estaciones.');
    await fireEvent.press(screen.getByTestId('asistente-cerrar'));
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    expect(screen.queryByText('Aceptar y continuar')).toBeNull();
    expect(await screen.findByText('Tiene 8 estaciones.')).toBeTruthy();
  });

  describe('Buscar en la web (un solo uso)', () => {
    const conWeb = () =>
      jest.fn().mockImplementation(async (url: string, init?: { body?: string }) => {
        if (url.endsWith('/salud')) return respuesta(200, {});
        const web = JSON.parse(init?.body ?? '{}').busqueda_web === true;
        return respuesta(
          200,
          web
            ? {
                respuesta: 'Según la web: 18 °C en Quilaco.',
                fuentes: [{ titulo: 'Clima Quilaco', url: 'https://ejemplo.cl/clima' }],
              }
            : { respuesta: 'Tiene 8 estaciones.' },
        );
      });

    it('el aviso de consentimiento menciona la búsqueda en la web', async () => {
      await montar(conWeb());
      await fireEvent.press(screen.getByTestId('burbuja-asistente'));
      expect(screen.getByText(/Buscar en la web/)).toBeTruthy();
    });

    it('arranca apagado, se enciende a propósito y muestra el aviso', async () => {
      await abrirChat(conWeb());
      const chip = screen.getByTestId('asistente-web');
      expect(chip.props.accessibilityState?.selected ?? false).toBe(false);
      expect(screen.queryByTestId('asistente-aviso-web')).toBeNull();
      await fireEvent.press(chip);
      expect(screen.getByTestId('asistente-web').props.accessibilityState?.selected).toBe(true);
      expect(screen.getByText(TEXTO_AVISO_WEB)).toBeTruthy();
    });

    it('con la búsqueda encendida envía busqueda_web, muestra las fuentes y se apaga sola', async () => {
      const f = conWeb();
      await abrirChat(f);
      await fireEvent.press(screen.getByTestId('asistente-web'));
      await preguntarTexto('clima en Quilaco');
      expect(await screen.findByText('Según la web: 18 °C en Quilaco.')).toBeTruthy();
      expect(screen.getByText('Respuesta con búsqueda en la web')).toBeTruthy();
      expect(screen.getByText('Clima Quilaco')).toBeTruthy();
      expect(screen.getByText('Fuentes (no validadas por el Centro)')).toBeTruthy();
      expect(cuerpos(f)[0].busqueda_web).toBe(true);
      // Se apagó: la siguiente pregunta va sin búsqueda.
      expect(screen.getByTestId('asistente-web').props.accessibilityState?.selected ?? false).toBe(
        false,
      );
      await preguntarTexto('¿cuántas estaciones hay?');
      expect(await screen.findByText('Tiene 8 estaciones.')).toBeTruthy();
      expect(cuerpos(f)[1]).not.toHaveProperty('busqueda_web');
      // La respuesta normal no lleva marca ni fuentes.
      expect(screen.getAllByText('Respuesta con búsqueda en la web')).toHaveLength(1);
    });

    it('tocar una fuente la abre fuera de la app', async () => {
      const abrir = jest.fn();
      const f = conWeb();
      await abrirChat(f, { abrirFuente: abrir });
      await fireEvent.press(screen.getByTestId('asistente-web'));
      await preguntarTexto('clima');
      await fireEvent.press(await screen.findByLabelText('Fuente: Clima Quilaco'));
      expect(abrir).toHaveBeenCalledWith({
        titulo: 'Clima Quilaco',
        url: 'https://ejemplo.cl/clima',
      });
    });

    it('si la web no está disponible avisa, apaga el interruptor y permite seguir sin ella', async () => {
      const f = jest.fn().mockImplementation(async (url: string, init?: { body?: string }) => {
        if (url.endsWith('/salud')) return respuesta(200, {});
        return JSON.parse(init?.body ?? '{}').busqueda_web === true
          ? respuesta(503, {})
          : respuesta(200, { respuesta: 'Tiene 8 estaciones.' });
      });
      await abrirChat(f);
      await fireEvent.press(screen.getByTestId('asistente-web'));
      await preguntarTexto('clima');
      expect(await screen.findByText(/búsqueda en la web no está disponible/)).toBeTruthy();
      expect(screen.getByTestId('asistente-web').props.accessibilityState?.selected ?? false).toBe(
        false,
      );
      await preguntarTexto('¿cuántas estaciones hay?');
      expect(await screen.findByText('Tiene 8 estaciones.')).toBeTruthy();
    });

    it('al cerrar la hoja con el interruptor encendido, se apaga', async () => {
      await abrirChat(conWeb());
      await fireEvent.press(screen.getByTestId('asistente-web'));
      await fireEvent.press(screen.getByTestId('asistente-cerrar'));
      await fireEvent.press(screen.getByTestId('burbuja-asistente'));
      expect(screen.getByTestId('asistente-web').props.accessibilityState?.selected ?? false).toBe(
        false,
      );
    });
  });

  it('no usa textos que digan «prueba»', async () => {
    await montar(enLinea());
    await fireEvent.press(screen.getByTestId('burbuja-asistente'));
    expect(JSON.stringify(screen.toJSON()).toLowerCase()).not.toContain('prueba');
  });
});
