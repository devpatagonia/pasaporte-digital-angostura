import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fotoAvatar } from '@/avatar/fotosAvatar';
import type { DescripcionRespaldo } from '@/dominio/avatar';
import { colores, espaciado, tamanoFotoAvatar, tamanoIcono } from '@/tema';
import { FotoAvatar } from './FotoAvatar';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { textoRespaldadoEl, textoResumenRespaldo } from './textosAvatar';

export type PropsTarjetaAvatarRecuperado = {
  apodo: string;
  icono: string;
  descripcion: DescripcionRespaldo;
  /** Fecha del respaldo (ISO); sin fecha válida no se muestra la línea. */
  respaldadoEn: string | null;
  testID?: string;
};

/**
 * Resumen del pasaporte encontrado, para confirmar «¿Este es tu pasaporte?»: foto grande, apodo, avance en
 * texto («5 estaciones visitadas · 3 superadas · 7 insignias · 9 plumas»), «Gran Travesía superada» con
 * ícono y la fecha del respaldo.
 */
export function TarjetaAvatarRecuperado({
  apodo,
  icono,
  descripcion,
  respaldadoEn,
  testID = 'avatar-recuperado',
}: PropsTarjetaAvatarRecuperado) {
  const respaldado = textoRespaldadoEl(respaldadoEn);
  return (
    <Tarjeta testID={testID} style={estilos.tarjeta}>
      <FotoAvatar fuente={fotoAvatar(icono)} tamano={tamanoFotoAvatar.grande} />
      {/* El apodo es un nombre propio: no se traduce. */}
      <Texto variante="subtitulo" centrado literal>
        {apodo}
      </Texto>
      <Texto centrado>{textoResumenRespaldo(descripcion)}</Texto>
      {descripcion.granTravesiaSuperada ? (
        <View testID={`${testID}-gran-travesia`} style={estilos.filaIcono} accessible>
          <Ionicons
            name="trophy-outline"
            size={tamanoIcono.normal}
            color={colores.primario}
            accessible={false}
          />
          <Texto style={estilos.flexible}>Gran Travesía superada</Texto>
        </View>
      ) : null}
      {respaldado !== null ? (
        <Texto variante="pequeno" tono="suave" centrado>
          {respaldado}
        </Texto>
      ) : null}
    </Tarjeta>
  );
}

const estilos = StyleSheet.create({
  tarjeta: { alignItems: 'center', gap: espaciado.sm },
  filaIcono: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  flexible: { flexShrink: 1 },
});
