import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { NOMBRE_DIFICULTAD } from '@/dominio/quiz';
import type { EfectoRespuesta, EstadoRonda } from '@/dominio/ronda';
import { colores, espaciado, tamanoIcono } from '@/tema';
import { Texto } from './Texto';

function LineaEfecto({ icono, texto }: { icono: keyof typeof Ionicons.glyphMap; texto: string }) {
  return (
    <View accessible style={estilos.efecto}>
      <Ionicons name={icono} size={tamanoIcono.normal} color={colores.texto} accessible={false} />
      <Texto variante="subtitulo" style={estilos.flexible}>
        {texto}
      </Texto>
    </View>
  );
}

/** Lo que pasó con la respuesta, siempre con texto (RNF06). */
export function EfectoRonda({ efecto, ronda }: { efecto: EfectoRespuesta; ronda: EstadoRonda }) {
  const lineas: { icono: keyof typeof Ionicons.glyphMap; texto: string }[] = [];
  if (efecto.gotaPerdida)
    lineas.push({
      icono: 'water-outline',
      texto: ronda.final === 'sin_gotas' ? 'Perdiste tu última gota.' : 'Perdiste una gota.',
    });
  if (efecto.gotaPorCorriente)
    lineas.push({ icono: 'pulse', texto: '¡Corriente! Recuperaste una gota.' });
  if (efecto.mediaGotaPorRepaso)
    lineas.push({ icono: 'water', texto: 'Repaso acertado: recuperaste media gota.' });
  if (efecto.nivelNuevo !== efecto.nivelAnterior && ronda.final === null) {
    const sube = efecto.correcta;
    lineas.push({
      icono: sube ? 'trending-up' : 'trending-down',
      texto: `${sube ? 'Sube' : 'Baja'} la dificultad: ${NOMBRE_DIFICULTAD[efecto.nivelNuevo]}.`,
    });
  }
  if (lineas.length === 0) return null;
  return (
    <View testID="ronda-efecto" style={estilos.efectos}>
      {lineas.map((l) => (
        <LineaEfecto key={l.texto} icono={l.icono} texto={l.texto} />
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  efectos: { gap: espaciado.sm },
  efecto: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  flexible: { flex: 1 },
});
