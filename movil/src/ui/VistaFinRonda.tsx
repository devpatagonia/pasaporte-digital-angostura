import { useTraduccion } from '@/idiomas/Idioma';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, StyleSheet, View, type HostInstance } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { textoPlumas } from '@/dominio/ronda';
import { colores, duracion, espaciado, tamanoIcono } from '@/tema';
import { AvisoLogros } from './AvisoLogros';
import { Boton } from './Boton';
import { BotonHex } from './BotonHex';
import { EncabezadoQuiz, type TextosEncabezadoQuiz } from './EncabezadoQuiz';
import { IconoPluma } from './IconoPluma';
import { Pantalla } from './Pantalla';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';
import { useReducirMovimiento } from './useReducirMovimiento';

export const TITULO_RONDA_SUPERADA = '¡Ronda superada!';
export const TITULO_SIN_GOTAS = 'Te quedaste sin gotas';
export const TITULO_PRACTICA_TERMINADA = 'Práctica terminada';
export const TEXTO_ESTACION_COMPLETADA = 'Estación completada';

/** Lo aprendido de una pregunta fallada: enunciado y respuesta correcta. */
export type PreguntaAprendida = { enunciado: string; correcta: string };

export type PropsVistaFinRonda = {
  tipo: 'superada' | 'sin_gotas' | 'practica';
  /** 0..3; solo se muestran si la ronda se superó. */
  plumas: number;
  /** Mejor marca de la sesión en esta estación (para «¡Nuevo récord!»). */
  mejoresPlumasAntes: number;
  aciertos: number;
  total: number;
  mejorRacha: number;
  /** «Guardaparques · 10 preguntas». */
  resumen: string;
  /** La ronda completó la estación ahora (antes no lo estaba). */
  completadaAhora: boolean;
  insignias: readonly string[];
  /** Preguntas falladas, para repasar. */
  aprendido: readonly PreguntaAprendida[];
  /** Error al guardar la ronda (con texto); null si se guardó. */
  error?: string | null;
  encabezado?: TextosEncabezadoQuiz;
  onJugarOtraVez: () => void;
  /** Solo en `sin_gotas`: terminar las preguntas como práctica. */
  onSeguirPractica?: () => void;
  onCambiarOpciones: () => void;
  onVolver: () => void;
  /** Texto del logro de la primera vez (por omisión «Estación completada»). */
  textoLogro?: string;
  /** Texto del botón de volver (por omisión «Volver a la estación»). */
  textoVolver?: string;
  /** Si se entrega, ofrece «Ver mi diploma» (Gran Travesía superada). */
  onVerDiploma?: () => void;
  testID?: string;
};

/**
 * Fin de la ronda del desafío. Superada: plumas ganadas (1–3, con texto), «Estación completada» la primera
 * vez e insignias nuevas. Sin gotas: mensaje que anima, lo que aprendiste (las falladas con su respuesta),
 * «Intentar de nuevo» y «Seguir como práctica». Sin rankings ni comparación con otros (RN07).
 */
export function VistaFinRonda({
  tipo,
  plumas,
  mejoresPlumasAntes,
  aciertos,
  total,
  mejorRacha,
  resumen,
  completadaAhora,
  insignias,
  aprendido,
  error = null,
  encabezado,
  onJugarOtraVez,
  onSeguirPractica,
  onCambiarOpciones,
  onVolver,
  textoLogro = TEXTO_ESTACION_COMPLETADA,
  textoVolver = 'Volver a la estación',
  onVerDiploma,
  testID,
}: PropsVistaFinRonda) {
  const traducir = useTraduccion();
  const titulo = useRef<HostInstance>(null);
  const reducirMovimiento = useReducirMovimiento();
  const superada = tipo === 'superada';
  const record = superada && plumas > mejoresPlumasAntes && mejoresPlumasAntes > 0;

  useEffect(() => {
    const espera = setTimeout(() => {
      if (titulo.current) AccessibilityInfo.sendAccessibilityEvent(titulo.current, 'focus');
    }, duracion.media);
    return () => clearTimeout(espera);
  }, []);

  const encabezadoTexto =
    tipo === 'superada'
      ? TITULO_RONDA_SUPERADA
      : tipo === 'sin_gotas'
        ? TITULO_SIN_GOTAS
        : TITULO_PRACTICA_TERMINADA;
  const mensaje =
    tipo === 'superada'
      ? plumas === 3
        ? '¡Perfecto! Vuelo sin errores.'
        : 'Lo lograste. Vuelve a jugar para ganar más plumas.'
      : tipo === 'sin_gotas'
        ? 'Cada error también enseña. Repasa lo que aprendiste e inténtalo de nuevo.'
        : 'Terminaste las preguntas como práctica. Para completar la estación, supera una ronda con gotas.';

  return (
    <Pantalla
      testID={testID}
      fondoSuave
      contenidoStyle={estilos.raiz}
      pie={
        <BotonHex
          testID="ronda-jugar-otra-vez"
          titulo={superada ? 'Jugar otra vez' : 'Intentar de nuevo'}
          icono="refresh"
          accessibilityHint="Misma configuración, preguntas nuevas"
          onPress={onJugarOtraVez}
        />
      }
    >
      <EncabezadoQuiz onVolver={onVolver} {...encabezado} />

      <View style={estilos.cuerpo}>
        <Tarjeta testID="ronda-resultado" style={estilos.tarjeta}>
          <View
            ref={titulo}
            testID="ronda-titulo"
            accessible
            accessibilityRole="header"
            accessibilityLabel={traducir(
              `${encabezadoTexto}. ${aciertos} de ${total} correctas.${
                superada ? ` ${textoPlumas(plumas)}.` : ''
              } ${mensaje}`,
            )}
            style={estilos.textos}
          >
            <Titulo display="mediano" encabezado={false} centrado>
              {encabezadoTexto}
            </Titulo>
            {superada ? (
              <View testID="ronda-plumas" style={estilos.plumas}>
                {[1, 2, 3].map((n) => (
                  <IconoPluma key={n} ganada={n <= plumas} tamano={tamanoIcono.grande} />
                ))}
              </View>
            ) : (
              <Ionicons
                name={tipo === 'sin_gotas' ? 'water-outline' : 'school-outline'}
                size={tamanoIcono.grande}
                color={colores.texto}
                accessible={false}
              />
            )}
            {superada ? (
              <Texto variante="subtitulo" centrado>
                {textoPlumas(plumas)}
                {record ? ' · ¡Nuevo récord!' : ''}
              </Texto>
            ) : null}
            <Texto
              centrado
            >{`${aciertos} de ${total} correctas · mejor corriente: ${mejorRacha}`}</Texto>
            <Texto centrado>{mensaje}</Texto>
          </View>
          <Texto tono="suave" centrado>
            {resumen}
          </Texto>
        </Tarjeta>

        {error !== null ? (
          <View testID="ronda-error" accessible accessibilityRole="alert">
            <Texto tono="error">{error}</Texto>
          </View>
        ) : null}

        {completadaAhora || insignias.length > 0 ? (
          <View testID="ronda-logros" style={estilos.logros}>
            {completadaAhora ? (
              <View testID="ronda-completada" accessible style={estilos.fila}>
                <Ionicons
                  name="star"
                  size={tamanoIcono.normal}
                  color={colores.completada}
                  accessible={false}
                />
                <Texto variante="subtitulo" style={estilos.flexibleLogro}>
                  {textoLogro}
                </Texto>
              </View>
            ) : null}
            {insignias.length > 0 ? (
              <AvisoLogros
                testID="desafio-insignias"
                aviso={{ sello: false, insignias: [...insignias] }}
                celebrar
                reducirMovimiento={reducirMovimiento}
              />
            ) : null}
          </View>
        ) : null}

        {aprendido.length > 0 ? (
          <Tarjeta testID="ronda-aprendido" style={estilos.aprendido}>
            <Titulo>Lo que aprendiste</Titulo>
            {aprendido.map((p) => (
              <View key={p.enunciado} style={estilos.itemAprendido}>
                <Texto variante="etiqueta">{p.enunciado}</Texto>
                <Texto>{`Respuesta: ${p.correcta}`}</Texto>
              </View>
            ))}
          </Tarjeta>
        ) : null}

        {tipo === 'sin_gotas' && onSeguirPractica ? (
          <Boton
            testID="ronda-seguir-practica"
            titulo="Seguir como práctica"
            variante="secundario"
            icono="school-outline"
            accessibilityHint="Termina las preguntas sin gotas; no completa la estación"
            onPress={onSeguirPractica}
          />
        ) : null}
        {onVerDiploma ? (
          <Boton
            testID="ronda-ver-diploma"
            titulo="Ver mi diploma"
            variante="secundario"
            icono="medal-outline"
            onPress={onVerDiploma}
          />
        ) : null}
        <Boton
          testID="ronda-cambiar-opciones"
          titulo="Cambiar opciones"
          variante="secundario"
          icono="options-outline"
          onPress={onCambiarOpciones}
        />
        <Boton
          testID="ronda-volver"
          titulo={textoVolver}
          variante="texto"
          icono="arrow-back"
          onPress={onVolver}
        />
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  flexibleLogro: { flexShrink: 1 },
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  cuerpo: { padding: espaciado.md, gap: espaciado.md },
  tarjeta: { alignItems: 'center', gap: espaciado.md },
  textos: { alignItems: 'center', gap: espaciado.sm },
  plumas: { flexDirection: 'row', gap: espaciado.sm },
  logros: { gap: espaciado.sm },
  fila: { flexDirection: 'row', alignItems: 'center', gap: espaciado.sm },
  aprendido: { gap: espaciado.sm },
  itemAprendido: {
    gap: espaciado.xs,
    paddingTop: espaciado.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colores.borde,
  },
});
