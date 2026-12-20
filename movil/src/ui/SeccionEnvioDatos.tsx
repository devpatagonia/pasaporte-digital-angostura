import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, tamanoIcono } from '@/tema';
import { Boton } from './Boton';
import { fechaLarga } from './ModalInsignia';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

/**
 * Estado del envío tal como lo entrega `useSincronizacion()` (se repite aquí para que `src/ui` no
 * dependa de la sincronización; los tipos son compatibles).
 */
export type EstadoEnvioVista =
  'al_dia' | 'enviando' | 'sin_conexion' | 'desactivado' | 'error_permanente';
export type CausaErrorVista =
  'credencial_rechazada' | 'sesion_en_conflicto' | 'sesion_rechazada' | 'lote_rechazado';

export type PropsSeccionEnvioDatos = {
  estado: EstadoEnvioVista;
  pendientes: number;
  enviados: number;
  rechazados: number;
  /** ISO 8601 del último envío aceptado por el servidor, o null. */
  ultimoEnvioCorrecto: string | null;
  causaError: CausaErrorVista | null;
  onEnviarAhora: () => void;
  testID?: string;
};

type Apariencia = {
  icono: keyof typeof Ionicons.glyphMap;
  /** Ícono gráfico (≥ 3:1 sobre blanco); el estado siempre va también en texto. */
  color: string;
  titulo: string;
  detalle: string;
};

export const TEXTO_ESTADO_ENVIO: Record<Exclude<EstadoEnvioVista, 'error_permanente'>, string> = {
  al_dia: 'Al día',
  enviando: 'Enviando…',
  sin_conexion: 'Sin conexión, se reintentará',
  desactivado: 'Envío desactivado (no aceptaste el envío de datos)',
};

export const TEXTO_ENVIAR_AHORA = 'Enviar ahora';
export const TEXTO_SIN_ENVIOS = 'Aún no se envió nada';
/** Por qué «Enviar ahora» no se puede tocar (texto visible, no solo el color atenuado). */
export const MOTIVO_BOTON_DESACTIVADO = 'Disponible solo si aceptas el envío de datos.';
export const MOTIVO_BOTON_ENVIANDO = 'Espera a que termine el envío en curso.';

/** Decisión de envío vigente, en texto, bajo la sección en Ajustes (HU12, RN09). */
export function textoDecisionEnvio(consentimiento: 'aceptado' | 'rechazado' | null): string {
  if (consentimiento === 'aceptado') return 'Decidiste enviar datos anónimos de tu visita.';
  if (consentimiento === 'rechazado') return 'Decidiste no enviar datos. La app funciona igual.';
  return 'Aún no decides si enviar datos anónimos de tu visita.';
}

/** Título y detalle de cada estado, en lenguaje sencillo y sin datos técnicos. */
export function aparienciaEnvio(
  estado: EstadoEnvioVista,
  causaError: CausaErrorVista | null,
): Apariencia {
  switch (estado) {
    case 'al_dia':
      return {
        icono: 'checkmark-circle',
        color: colores.completada,
        titulo: TEXTO_ESTADO_ENVIO.al_dia,
        detalle: 'No quedan datos por enviar.',
      };
    case 'enviando':
      return {
        icono: 'cloud-upload',
        color: colores.primario,
        titulo: TEXTO_ESTADO_ENVIO.enviando,
        detalle: 'Esto toma unos segundos.',
      };
    case 'sin_conexion':
      return {
        icono: 'cloud-offline',
        color: colores.pendiente,
        titulo: TEXTO_ESTADO_ENVIO.sin_conexion,
        detalle: 'Tus datos quedan guardados en el teléfono.',
      };
    case 'desactivado':
      return {
        icono: 'remove-circle',
        color: colores.pendiente,
        titulo: TEXTO_ESTADO_ENVIO.desactivado,
        detalle: 'Nada sale de este teléfono. La app funciona igual.',
      };
    case 'error_permanente':
      return {
        icono: 'alert-circle',
        color: colores.error,
        titulo:
          causaError === 'lote_rechazado'
            ? 'No pudimos enviar algunos datos.'
            : 'No pudimos enviar tus datos.',
        detalle: 'Se intentará de nuevo al abrir la app.',
      };
  }
}

const dosDigitos = (n: number) => String(n).padStart(2, '0');

/**
 * «Último envío: hoy a las 14:05» o «Último envío: 17 de noviembre de 2026 a las 09:30», en la zona
 * del teléfono; «Aún no se envió nada» si no hay fecha (o no es válida). Se arma a mano, como
 * `fechaLarga`, para que Hermes y Jest den el mismo texto.
 */
export function textoUltimoEnvio(iso: string | null, ahora: Date = new Date()): string {
  if (iso === null) return TEXTO_SIN_ENVIOS;
  const fecha = new Date(iso);
  const dia = fechaLarga(iso);
  if (dia === null) return TEXTO_SIN_ENVIOS;
  const hora = `${dosDigitos(fecha.getHours())}:${dosDigitos(fecha.getMinutes())}`;
  const esHoy =
    fecha.getFullYear() === ahora.getFullYear() &&
    fecha.getMonth() === ahora.getMonth() &&
    fecha.getDate() === ahora.getDate();
  return `Último envío: ${esHoy ? 'hoy' : dia} a las ${hora}`;
}

/** «1 registro no fue aceptado…» / «3 registros no fueron aceptados…»; null si no hay rechazados. */
export function textoRechazados(rechazados: number): string | null {
  if (rechazados <= 0) return null;
  return rechazados === 1
    ? '1 registro no fue aceptado y no se volverá a enviar. Tu avance en la app no cambia.'
    : `${rechazados} registros no fueron aceptados y no se volverán a enviar. Tu avance en la app no cambia.`;
}

function Contador({
  etiqueta,
  valor,
  testID,
}: {
  etiqueta: string;
  valor: number;
  testID: string;
}) {
  const traducir = useTraduccion();
  return (
    <View
      testID={testID}
      accessible
      accessibilityLabel={traducir(`${etiqueta}: ${valor}`)}
      style={estilos.contador}
    >
      <Texto tono="suave" style={estilos.flexible}>
        {etiqueta}
      </Texto>
      <Texto variante="subtitulo">{String(valor)}</Texto>
    </View>
  );
}

/**
 * Sección «Envío de datos» de Ajustes (HU13): estado con ícono + texto (región viva; en iOS se anuncia
 * cada cambio), contadores, hora del último envío correcto y «Enviar ahora». Sin consentimiento
 * (`desactivado`) solo se ven el estado y el botón desactivado con su motivo. Presentacional: la
 * pantalla conecta `useSincronizacion()`.
 */
export function SeccionEnvioDatos({
  estado,
  pendientes,
  enviados,
  rechazados,
  ultimoEnvioCorrecto,
  causaError,
  onEnviarAhora,
  testID = 'seccion-envio-datos',
}: PropsSeccionEnvioDatos) {
  const traducir = useTraduccion();
  const apariencia = aparienciaEnvio(estado, causaError);
  const anuncio = `${traducir('Estado del envío')}: ${traducir(apariencia.titulo)} ${traducir(apariencia.detalle)}`;
  const rechazo = textoRechazados(rechazados);
  const desactivado = estado === 'desactivado';
  const enviando = estado === 'enviando';
  const motivo = desactivado ? MOTIVO_BOTON_DESACTIVADO : enviando ? MOTIVO_BOTON_ENVIANDO : null;

  // Android lee la región viva; iOS no la tiene, así que ahí se anuncia el cambio (no al montar).
  const anterior = useRef(anuncio);
  useEffect(() => {
    if (anterior.current === anuncio) return;
    anterior.current = anuncio;
    if (Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(anuncio);
  }, [anuncio]);

  return (
    <View testID={testID} style={estilos.seccion}>
      <Titulo>Envío de datos</Titulo>
      <Tarjeta style={estilos.tarjeta}>
        <View
          testID="envio-estado"
          accessible
          accessibilityLabel={anuncio}
          accessibilityLiveRegion="polite"
          style={estilos.estado}
        >
          <Ionicons
            testID="envio-estado-icono"
            name={apariencia.icono}
            size={tamanoIcono.normal}
            color={apariencia.color}
            accessible={false}
          />
          <View style={estilos.flexible}>
            <Texto variante="subtitulo">{apariencia.titulo}</Texto>
            <Texto tono="suave">{apariencia.detalle}</Texto>
          </View>
        </View>

        {/* Sin consentimiento nada sale del teléfono: no se muestran contadores ni último envío. */}
        {desactivado ? null : (
          <>
            <View style={estilos.separador} />

            <View style={estilos.contadores}>
              <Contador etiqueta="Pendientes" valor={pendientes} testID="envio-pendientes" />
              <Contador etiqueta="Enviados" valor={enviados} testID="envio-enviados" />
              <Contador etiqueta="Rechazados" valor={rechazados} testID="envio-rechazados" />
            </View>

            <View testID="envio-ultimo">
              <Texto>{textoUltimoEnvio(ultimoEnvioCorrecto)}</Texto>
            </View>

            {rechazo !== null ? (
              <View testID="envio-rechazo" accessible style={estilos.estado}>
                <Ionicons
                  name="information-circle"
                  size={tamanoIcono.normal}
                  color={colores.primario}
                  accessible={false}
                />
                <Texto style={estilos.flexible}>{rechazo}</Texto>
              </View>
            ) : null}
          </>
        )}

        <Boton
          titulo={TEXTO_ENVIAR_AHORA}
          icono="cloud-upload-outline"
          onPress={onEnviarAhora}
          deshabilitado={desactivado}
          cargando={enviando}
          accessibilityHint={motivo ?? 'Envía ahora los datos pendientes.'}
          testID="boton-enviar-ahora"
        />
        {motivo !== null ? (
          <View testID="envio-motivo">
            <Texto variante="pequeno" tono="suave">
              {motivo}
            </Texto>
          </View>
        ) : null}
      </Tarjeta>
    </View>
  );
}

const estilos = StyleSheet.create({
  seccion: { gap: espaciado.sm, marginTop: espaciado.lg },
  tarjeta: { gap: espaciado.md },
  estado: { flexDirection: 'row', alignItems: 'flex-start', gap: espaciado.sm },
  flexible: { flex: 1 },
  separador: { borderTopWidth: grosorBorde.fino, borderTopColor: colores.borde },
  contadores: { gap: espaciado.xs },
  contador: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
});
