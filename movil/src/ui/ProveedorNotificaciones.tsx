import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Notificacion, type DatosNotificacion } from './Notificacion';
import { useReducirMovimiento } from './useReducirMovimiento';

export type ValorNotificaciones = {
  /** Muestra una confirmación flotante; reemplaza a la que esté visible. */
  notificar: (datos: DatosNotificacion | string) => void;
};

// Sin proveedor (pruebas de una pantalla suelta) no hace nada: la acción ya se hizo y la pantalla sigue.
const SIN_PROVEEDOR: ValorNotificaciones = { notificar: () => {} };

const ContextoNotificaciones = createContext<ValorNotificaciones>(SIN_PROVEEDOR);

/** Para mostrar una confirmación desde cualquier pantalla: `notificar('Datos enviados.')`. */
export function useNotificacion(): ValorNotificaciones {
  return useContext(ContextoNotificaciones);
}

type NotificacionActiva = DatosNotificacion & { id: number };

export type PropsProveedorNotificaciones = { children: ReactNode };

/**
 * Monta la capa de notificaciones sobre toda la app (en `src/app/_layout.tsx`, fuera del Stack, así la
 * notificación sigue visible aunque la pantalla que la pidió navegue a otra). Una a la vez: la nueva
 * reemplaza a la anterior. Va **arriba**, bajo la barra de estado: nunca tapa la barra de pestañas ni
 * los botones del pie, y fuera de la tarjeta deja pasar los toques (`box-none`). La región viva
 * `polite` queda siempre montada, para que Android anuncie cada notificación nueva.
 */
export function ProveedorNotificaciones({ children }: PropsProveedorNotificaciones) {
  const [activa, setActiva] = useState<NotificacionActiva | null>(null);
  const siguienteId = useRef(1);
  const reducirMovimiento = useReducirMovimiento();

  const notificar = useCallback((datos: DatosNotificacion | string) => {
    const normalizados = typeof datos === 'string' ? { texto: datos } : datos;
    const id = siguienteId.current;
    siguienteId.current += 1;
    setActiva({ ...normalizados, id });
  }, []);

  const valor = useMemo(() => ({ notificar }), [notificar]);

  return (
    <ContextoNotificaciones.Provider value={valor}>
      <View style={estilos.raiz}>
        {children}
        <SafeAreaView edges={['top']} pointerEvents="box-none" style={estilos.capa}>
          <View
            testID="region-notificaciones"
            pointerEvents="box-none"
            accessibilityLiveRegion="polite"
          >
            {activa !== null ? (
              <Notificacion
                key={activa.id}
                texto={activa.texto}
                tipo={activa.tipo}
                persistente={activa.persistente}
                reducirMovimiento={reducirMovimiento}
                onCerrada={() =>
                  setActiva((actual) =>
                    actual !== null && actual.id === activa.id ? null : actual,
                  )
                }
              />
            ) : null}
          </View>
        </SafeAreaView>
      </View>
    </ContextoNotificaciones.Provider>
  );
}

const estilos = StyleSheet.create({
  raiz: { flex: 1 },
  capa: { position: 'absolute', top: 0, left: 0, right: 0 },
});
