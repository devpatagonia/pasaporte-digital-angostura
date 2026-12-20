import { useTraduccion } from '@/idiomas/Idioma';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  FESTIVIDADES_MAPA,
  SERVICIOS_MAPA,
  fichaDePunto,
  fichaDeServicio,
  puntosDeComuna,
  type ComunaPunto,
  type FichaInformacion,
  type PuntoMapa,
} from '@/dominio/puntosMapa';
import {
  colores,
  espaciado,
  grosorBorde,
  opacidad,
  radio,
  tactilMinimo,
  tamanoIcono,
} from '@/tema';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type PropsGuiaDestino = {
  onAbrir: (ficha: FichaInformacion) => void;
  testID?: string;
};

/**
 * Listas del plano oficial en texto: atractivos de cada comuna (numerados como en el plano), servicios y
 * principales festividades. Son la vía accesible del plano (lector de pantalla, letra grande, objetivos de
 * 44 pt): cada atractivo y cada servicio abre la misma hoja de información que el punto del plano.
 */
export function GuiaDestino({ onAbrir, testID }: PropsGuiaDestino) {
  const traducir = useTraduccion();
  return (
    <View testID={testID} style={estilos.guia}>
      <ListaAtractivos comuna="Santa Bárbara" onAbrir={onAbrir} />
      <ListaAtractivos comuna="Quilaco" onAbrir={onAbrir} />

      <Tarjeta testID="guia-servicios" style={estilos.tarjeta}>
        <Titulo>Servicios</Titulo>
        {SERVICIOS_MAPA.map((servicio) => (
          <Pressable
            key={servicio.id}
            testID={`servicio-${servicio.id}`}
            accessibilityRole="button"
            accessibilityLabel={traducir(`Servicio: ${servicio.nombre}`)}
            accessibilityHint={traducir('Abre la información del servicio')}
            onPress={() => onAbrir(fichaDeServicio(servicio))}
            style={({ pressed }) => [estilos.fila, pressed && estilos.presionada]}
          >
            <Ionicons
              name={servicio.icono}
              size={tamanoIcono.normal}
              color={colores.primario}
              accessible={false}
            />
            <Texto style={estilos.nombre}>{servicio.nombre}</Texto>
            <Ionicons
              name="chevron-forward"
              size={tamanoIcono.pequeno}
              color={colores.textoSuave}
              accessible={false}
            />
          </Pressable>
        ))}
      </Tarjeta>

      <Tarjeta testID="guia-festividades" style={estilos.tarjeta}>
        <Titulo>Principales festividades</Titulo>
        {(['Santa Bárbara', 'Quilaco'] as const).map((comuna) => (
          <View key={comuna} style={estilos.grupo}>
            <Texto variante="etiqueta" tono="suave">
              {comuna}
            </Texto>
            {FESTIVIDADES_MAPA.filter((f) => f.comuna === comuna).map((f) => (
              <View
                key={f.id}
                accessible
                accessibilityLabel={traducir(`${f.nombre}, ${f.mes}`)}
                style={estilos.festividad}
              >
                <Texto style={estilos.nombre}>{f.nombre}</Texto>
                <Texto variante="etiqueta" tono="suave">
                  {f.mes}
                </Texto>
              </View>
            ))}
          </View>
        ))}
      </Tarjeta>
    </View>
  );
}

function ListaAtractivos({
  comuna,
  onAbrir,
}: {
  comuna: ComunaPunto;
  onAbrir: (ficha: FichaInformacion) => void;
}) {
  const puntos = puntosDeComuna(comuna);
  return (
    <Tarjeta
      testID={`guia-atractivos-${comuna === 'Quilaco' ? 'quilaco' : 'santa-barbara'}`}
      style={estilos.tarjeta}
    >
      <Titulo>{`Atractivos de ${comuna}`}</Titulo>
      {puntos.map((punto) => (
        <FilaAtractivo key={punto.id} punto={punto} onPress={() => onAbrir(fichaDePunto(punto))} />
      ))}
    </Tarjeta>
  );
}

function FilaAtractivo({ punto, onPress }: { punto: PuntoMapa; onPress: () => void }) {
  const traducir = useTraduccion();
  const quilaco = punto.comuna === 'Quilaco';
  return (
    <Pressable
      testID={`atractivo-${punto.id}`}
      accessibilityRole="button"
      accessibilityLabel={traducir(`${punto.comuna}, atractivo ${punto.numero}: ${punto.nombre}`)}
      accessibilityHint={traducir('Abre la información del lugar')}
      onPress={onPress}
      style={({ pressed }) => [estilos.fila, pressed && estilos.presionada]}
    >
      <View style={[estilos.numero, quilaco ? estilos.numeroQuilaco : estilos.numeroSantaBarbara]}>
        <Texto variante="etiqueta">{String(punto.numero)}</Texto>
      </View>
      <Texto style={estilos.nombre}>{punto.nombre}</Texto>
      <Ionicons
        name="chevron-forward"
        size={tamanoIcono.pequeno}
        color={colores.textoSuave}
        accessible={false}
      />
    </Pressable>
  );
}

const estilos = StyleSheet.create({
  guia: { gap: espaciado.md },
  tarjeta: { gap: espaciado.xs },
  grupo: { gap: espaciado.xs, marginTop: espaciado.xs },
  fila: {
    minHeight: tactilMinimo,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    paddingVertical: espaciado.xs,
  },
  presionada: { opacity: opacidad.presionado },
  nombre: { flex: 1, flexShrink: 1 },
  festividad: {
    minHeight: tactilMinimo,
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.sm,
    borderBottomWidth: grosorBorde.fino,
    borderBottomColor: colores.borde,
  },
  numero: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Santa Bárbara: hexágono amarillo en el plano; Quilaco: cuadrado naranja. Texto oscuro sobre ambos.
  numeroSantaBarbara: { backgroundColor: colores.amarillo, borderRadius: radio.completo },
  numeroQuilaco: { backgroundColor: colores.naranja, borderRadius: radio.sm },
});
