import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, tamanoIcono } from '@/tema';
import { Boton } from './Boton';
import { Hexagono } from './Hexagono';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export const TITULO_TARJETA_GRAN_TRAVESIA = 'Gran Travesía';

export type GranTravesiaVista = {
  desbloqueada: boolean;
  estacionesSuperadas: number;
  totalEstaciones: number;
  superada: boolean;
};

/** Línea de estado de la tarjeta, siempre con texto (RNF06). */
export function textoTarjetaGranTravesia(g: GranTravesiaVista): string {
  if (g.superada) return 'La superaste: tu diploma ya es con honores. Puedes volver a jugarla.';
  if (g.desbloqueada)
    return '20 preguntas de todo el recorrido. Supérala para ganar el diploma con honores.';
  return `Supera la ronda de las ${g.totalEstaciones} estaciones con desafío para desbloquearla: llevas ${g.estacionesSuperadas} de ${g.totalEstaciones}.`;
}

export type PropsTarjetaGranTravesia = {
  travesia: GranTravesiaVista;
  onAbrir: () => void;
  testID?: string;
};

/**
 * Tarjeta del Pasaporte para la Gran Travesía (Fase B). Bloqueada: candado, hexágono con contorno y cuánto
 * falta; el botón no se puede tocar. Desbloqueada: bote en hexágono naranja y «Jugar la Gran Travesía».
 * El estado va en texto, nunca solo en color.
 */
export function TarjetaGranTravesia({
  travesia,
  onAbrir,
  testID = 'pasaporte-gran-travesia',
}: PropsTarjetaGranTravesia) {
  const abierta = travesia.desbloqueada;
  return (
    <Tarjeta testID={testID} style={estilos.tarjeta}>
      <View style={estilos.fila}>
        <Hexagono
          tamano="pequeno"
          relleno={abierta ? 'acento' : 'fondo'}
          borde={abierta ? undefined : 'pendiente'}
          punteado={!abierta}
        >
          <Ionicons
            name={abierta ? (travesia.superada ? 'medal' : 'boat') : 'lock-closed-outline'}
            size={tamanoIcono.normal}
            color={abierta ? colores.texto : colores.textoSuave}
            accessible={false}
          />
        </Hexagono>
        <View style={estilos.textos}>
          <Titulo>{TITULO_TARJETA_GRAN_TRAVESIA}</Titulo>
          <View testID={`${testID}-estado`}>
            <Texto>{textoTarjetaGranTravesia(travesia)}</Texto>
          </View>
        </View>
      </View>
      <Boton
        testID={`${testID}-boton`}
        titulo={travesia.superada ? 'Jugar de nuevo' : 'Jugar la Gran Travesía'}
        icono="boat-outline"
        variante={abierta ? 'primario' : 'secundario'}
        deshabilitado={!abierta}
        accessibilityHint={
          abierta
            ? 'Abre la ronda final del recorrido'
            : 'Bloqueada hasta superar todas las estaciones'
        }
        onPress={onAbrir}
      />
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: espaciado.md },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  textos: { flex: 1, gap: espaciado.xs },
});
