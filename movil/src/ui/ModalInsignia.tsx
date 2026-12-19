import { useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Modal,
  ScrollView,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';
import {
  anchoMaximoContenido,
  colores,
  duracion,
  elevacion,
  espaciado,
  opacidad,
  radio,
} from '@/tema';
import { BarraProgreso } from './BarraProgreso';
import { Boton } from './Boton';
import {
  EstadoInsignia,
  HexagonoInsignia,
  progresoAcotado,
  textoProgresoInsignia,
  type InsigniaTarjetaVista,
} from './TarjetaInsignia';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { useReducirMovimiento } from './useReducirMovimiento';

const MESES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

/**
 * «15 de noviembre de 2026» en la zona horaria del teléfono (la hora guardada es la del dispositivo).
 * Se arma a mano y no con `toLocaleDateString('es-CL')`: Hermes en Expo Go y Node en Jest no garantizan
 * los mismos datos de idioma de `Intl`, y el texto debe ser el mismo en todos lados. null si no es fecha.
 */
export function fechaLarga(iso: string): string | null {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return null;
  return `${fecha.getDate()} de ${MESES[fecha.getMonth()]} de ${fecha.getFullYear()}`;
}

/** «Obtenida el 15 de noviembre de 2026», o null si no hay fecha válida. */
export function textoObtenidaEl(iso: string | null): string | null {
  const fecha = iso === null ? null : fechaLarga(iso);
  return fecha === null ? null : `Obtenida el ${fecha}`;
}

export type PropsModalInsignia = {
  /** Insignia abierta; null = modal cerrado. */
  insignia: InsigniaTarjetaVista | null;
  /** Posición en la lista (1, 2, 3…), para el color del hexágono (igual que en su tarjeta). */
  posicion: number;
  /** Botón «Cerrar» y botón atrás de Android (`onRequestClose`). */
  onCerrar: () => void;
};

/**
 * Detalle de una insignia (HU10): hexágono grande, nombre (recibe el foco del lector al abrir),
 * estado en ícono + texto, descripción, cómo se obtiene, progreso escrito y en barra (`progressbar`) y,
 * si está obtenida, la fecha. El contenido se desplaza con letra grande; «Cerrar» queda siempre visible
 * al pie. Modal de React Native con velo; sin animación si el visitante pidió reducir movimiento.
 */
export function ModalInsignia({ insignia, posicion, onCerrar }: PropsModalInsignia) {
  const titulo = useRef<HostInstance>(null);
  const reducir = useReducirMovimiento();
  const abierta = insignia !== null;

  // Foco de lectura al título al abrir. `setAccessibilityFocus(findNodeHandle(…))` está obsoleto en
  // RN 0.88 (solo nueva arquitectura) y va por el camino de las vistas antiguas; su reemplazo es
  // `sendAccessibilityEvent(instancia, 'focus')`. Se espera a que la ventana del modal esté en pantalla.
  useEffect(() => {
    if (!abierta) return undefined;
    const espera = setTimeout(() => {
      if (titulo.current) AccessibilityInfo.sendAccessibilityEvent(titulo.current, 'focus');
    }, duracion.media);
    return () => clearTimeout(espera);
  }, [abierta, insignia?.id]);

  const fecha = insignia?.obtenida ? textoObtenidaEl(insignia.obtenidaEn) : null;
  // En el contenido de prueba la descripción repite la condición: no se escribe dos veces.
  const mostrarDescripcion =
    insignia !== null &&
    insignia.descripcion.trim() !== '' &&
    insignia.descripcion.trim().toLowerCase() !== insignia.condicion.trim().toLowerCase();

  return (
    <Modal
      testID="modal-insignia"
      visible={abierta}
      transparent
      animationType={reducir === false ? 'fade' : 'none'}
      onRequestClose={onCerrar}
      statusBarTranslucent
    >
      <View style={estilos.fondo}>
        <View
          pointerEvents="none"
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          style={[StyleSheet.absoluteFill, estilos.velo]}
        />
        {insignia ? (
          <View testID="modal-insignia-tarjeta" accessibilityViewIsModal style={estilos.tarjeta}>
            <ScrollView style={estilos.desplazable} contentContainerStyle={estilos.contenido}>
              <View style={estilos.centrado}>
                <HexagonoInsignia
                  testID="modal-insignia-hexagono"
                  obtenida={insignia.obtenida}
                  posicion={posicion}
                  familia={insignia.familia}
                  tamano="grande"
                />
              </View>
              <Titulo ref={titulo} centrado>
                {insignia.nombre}
              </Titulo>
              <EstadoInsignia insignia={insignia} centrado />
              {fecha ? <Texto centrado>{fecha}</Texto> : null}
              {mostrarDescripcion ? <Texto>{insignia.descripcion}</Texto> : null}
              <View style={estilos.bloque}>
                <Texto variante="etiqueta" tono="suave">
                  Cómo se obtiene
                </Texto>
                <Texto>{insignia.condicion}</Texto>
              </View>
              <View style={estilos.bloque}>
                <Texto variante="etiqueta" tono="suave">
                  Tu avance
                </Texto>
                <Texto variante="subtitulo">{textoProgresoInsignia(insignia)}</Texto>
                <BarraProgreso
                  testID="modal-insignia-barra"
                  valor={progresoAcotado(insignia).actual}
                  total={progresoAcotado(insignia).meta}
                  accessibilityLabel={`Avance de la insignia ${insignia.nombre}`}
                  textoValor={textoProgresoInsignia(insignia)}
                />
              </View>
            </ScrollView>
            <View style={estilos.pie}>
              <Boton testID="modal-insignia-cerrar" titulo="Cerrar" onPress={onCerrar} />
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const estilos = StyleSheet.create({
  fondo: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: espaciado.lg },
  velo: { backgroundColor: colores.texto, opacity: opacidad.veloPanel },
  // Sin alto fijo: crece con el contenido y, si no cabe, se encoge y el contenido se desplaza.
  tarjeta: {
    width: '100%',
    maxWidth: anchoMaximoContenido,
    flexShrink: 1,
    backgroundColor: colores.fondo,
    borderRadius: radio.lg,
    ...elevacion.flotante,
  },
  desplazable: { flexShrink: 1 },
  contenido: { padding: espaciado.lg, gap: espaciado.md },
  centrado: { alignItems: 'center' },
  bloque: { gap: espaciado.xs },
  pie: { padding: espaciado.md, paddingTop: 0 },
});
