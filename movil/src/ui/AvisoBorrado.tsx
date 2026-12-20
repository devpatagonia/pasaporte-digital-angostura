import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { colores, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';

import { Boton } from './Boton';
import { Texto, type TonoTexto } from './Texto';

export interface ResumenAvisoBorradoVista {
  pendientes: number;
  confirmados: number;
  fallidos: number;
}

export type PropsAvisoBorrado = {
  resumen: ResumenAvisoBorradoVista;
  onEntendido?: () => void;
  descartando?: boolean;
  testID?: string;
};

export interface LineaAvisoBorrado {
  tipo: 'fallidos' | 'pendientes' | 'confirmados';
  icono: keyof typeof Ionicons.glyphMap;
  colorIcono: string;
  tono: TonoTexto;
  texto: string;
}

export const TEXTO_BOTON_ENTENDIDO = 'Entendido';
export const PISTA_BOTON_ENTENDIDO = 'Oculta los resultados de borrado ya informados';

// Cada línea empieza por la cantidad (también en singular): si conviven estados distintos, el visitante
// ve cuántos borrados hay en cada uno sin que se identifique la visita (O2 de CP-12, RNF09).
export function textoFallidosBorrado(cantidad: number): string {
  return cantidad === 1
    ? '1 borrado no se pudo confirmar en el servidor.'
    : `${cantidad} borrados no se pudieron confirmar en el servidor.`;
}

export function textoPendientesBorrado(cantidad: number): string {
  return cantidad === 1
    ? '1 borrado pendiente en el servidor.'
    : `${cantidad} borrados pendientes en el servidor.`;
}

export function textoConfirmadosBorrado(cantidad: number): string {
  return cantidad === 1
    ? '1 borrado confirmado por el servidor.'
    : `${cantidad} borrados confirmados por el servidor.`;
}

export function lineasResumenBorrado(resumen: ResumenAvisoBorradoVista): LineaAvisoBorrado[] {
  const lineas: LineaAvisoBorrado[] = [];
  if (resumen.fallidos > 0) {
    lineas.push({
      tipo: 'fallidos',
      icono: 'alert-circle',
      colorIcono: colores.error,
      tono: 'error',
      texto: textoFallidosBorrado(resumen.fallidos),
    });
  }
  if (resumen.pendientes > 0) {
    lineas.push({
      tipo: 'pendientes',
      icono: 'time-outline',
      colorIcono: colores.pendiente,
      tono: 'normal',
      texto: textoPendientesBorrado(resumen.pendientes),
    });
  }
  if (resumen.confirmados > 0) {
    lineas.push({
      tipo: 'confirmados',
      icono: 'checkmark-circle',
      colorIcono: colores.completada,
      tono: 'normal',
      texto: textoConfirmadosBorrado(resumen.confirmados),
    });
  }
  return lineas;
}

export function textoAnuncioBorrado(resumen: ResumenAvisoBorradoVista): string {
  return lineasResumenBorrado(resumen)
    .map((linea) => linea.texto)
    .join(' ');
}

/**
 * Resumen de solicitudes de borrado central en Bienvenida (HU14, RNF06, RNF09):
 * distingue fallidas, pendientes y confirmadas con ícono + texto, sin identificadores técnicos.
 * El botón «Entendido» aparece solo cuando hay resultados finalizados para descartar.
 */
export function AvisoBorrado({
  resumen,
  onEntendido,
  descartando = false,
  testID = 'aviso-borrado',
}: PropsAvisoBorrado) {
  const traducir = useTraduccion();
  const lineas = lineasResumenBorrado(resumen);
  if (lineas.length === 0) return null;

  const hayFallos = resumen.fallidos > 0;
  const hayFinalizados = resumen.fallidos > 0 || resumen.confirmados > 0;
  const anuncio = lineas.map((linea) => linea.texto).join(' ');

  return (
    <View
      testID={testID}
      style={[estilos.caja, hayFallos ? estilos.cajaError : estilos.cajaNormal]}
    >
      <View
        testID={`${testID}-resumen`}
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion={hayFallos ? 'assertive' : 'polite'}
        accessibilityLabel={traducir(anuncio)}
        style={estilos.lineas}
      >
        {lineas.map((linea) => (
          <View key={linea.tipo} style={estilos.fila}>
            <Ionicons
              name={linea.icono}
              size={tamanoIcono.normal}
              color={linea.colorIcono}
              accessible={false}
            />
            <View style={estilos.texto}>
              <Texto tono={linea.tono}>{linea.texto}</Texto>
            </View>
          </View>
        ))}
      </View>
      {hayFinalizados && onEntendido ? (
        <Boton
          testID={`${testID}-entendido`}
          titulo={TEXTO_BOTON_ENTENDIDO}
          variante="secundario"
          cargando={descartando}
          accessibilityHint={PISTA_BOTON_ENTENDIDO}
          onPress={onEntendido}
        />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  caja: {
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.md,
    backgroundColor: colores.fondo,
  },
  cajaError: {
    borderWidth: grosorBorde.grueso,
    borderColor: colores.error,
  },
  cajaNormal: {
    borderWidth: grosorBorde.fino,
    borderColor: colores.pendiente,
  },
  lineas: { gap: espaciado.sm },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  texto: { flex: 1 },
});
