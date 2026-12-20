import { useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, View } from 'react-native';
import { textoPlumas } from '@/dominio/ronda';
import { colores, espaciado, tamanoIcono } from '@/tema';
import { IconoPluma } from './IconoPluma';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type PlumasEstacionVista = { numero: number; nombre: string; plumas: number };

export type PropsTarjetaPlumas = {
  /** Solo las estaciones con desafío (la guiada no tiene ronda). */
  estaciones: readonly PlumasEstacionVista[];
  testID?: string;
};

/** «7 de 21 plumas». */
export function textoTotalPlumas(estaciones: readonly PlumasEstacionVista[]): string {
  const total = estaciones.reduce((suma, e) => suma + e.plumas, 0);
  return `${total} de ${estaciones.length * 3} plumas`;
}

/**
 * Plumas de la Travesía en el Pasaporte: la mejor marca (0–3) de cada estación con desafío y el total.
 * Cada fila dice su valor con texto («Estación 3 · Fauna local: 2 plumas de 3»), no solo con íconos.
 */
export function TarjetaPlumas({ estaciones, testID = 'pasaporte-plumas' }: PropsTarjetaPlumas) {
  const traducir = useTraduccion();
  if (estaciones.length === 0) return null;
  return (
    <Tarjeta testID={testID} style={estilos.tarjeta}>
      <Titulo>Plumas de la Travesía</Titulo>
      <Texto tono="suave">
        {`${textoTotalPlumas(estaciones)}. Supera la ronda de cada estación para ganar hasta 3 plumas.`}
      </Texto>
      {estaciones.map((e) => (
        <View
          key={e.numero}
          testID={`${testID}-${e.numero}`}
          accessible
          accessibilityLabel={traducir(
            `Estación ${e.numero} · ${e.nombre}: ${textoPlumas(e.plumas)}`,
          )}
          style={estilos.fila}
        >
          <Texto style={estilos.nombre}>{`${e.numero} · ${e.nombre}`}</Texto>
          <View style={estilos.plumas}>
            {[1, 2, 3].map((n) => (
              <IconoPluma key={n} ganada={n <= e.plumas} tamano={tamanoIcono.normal} />
            ))}
          </View>
        </View>
      ))}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { gap: espaciado.sm },
  fila: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: espaciado.sm,
    paddingTop: espaciado.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colores.borde,
  },
  nombre: { flexShrink: 1 },
  plumas: { flexDirection: 'row', gap: espaciado.xs },
});
