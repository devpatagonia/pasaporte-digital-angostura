import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { BotonHex } from './BotonHex';
import { ChipEstado } from './ChipEstado';
import { EncabezadoIlustrado } from './EncabezadoIlustrado';
import { FichaDato } from './FichaDato';
import { Hexagono } from './Hexagono';
import { Pantalla } from './Pantalla';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type EspecieEstacion = { id: number; nombre: string; cientifico: string };
export type AvisoEstacion = { sello: boolean; insignias: string[] };

export type PropsVistaEstacion = {
  numero: number; // 1..8 → «ESTACIÓN 03»
  nombre: string; // título Oswald
  tema: string; // subtítulo
  estado: 'visitada' | 'completada'; // ChipEstado
  texto: string;
  fuente: string; // se muestra «Fuente: …» al pie
  especies: EspecieEstacion[]; // tarjetas con Hexagono, NO tocables
  /** false en la estación 8 (guiada): no se muestra el botón. */
  mostrarDesafio: boolean;
  /** Avisos de esta apertura (null = ninguno). `sello` true → «¡Sello obtenido!»; `insignias` → una línea de texto por insignia, p. ej. «Nueva insignia: Explorador». Deben ser visibles con ícono + texto, rol alert/liveRegion polite. */
  aviso: AvisoEstacion | null;
  onAtras: () => void;
  testID?: string;
};

export const TEXTO_SELLO_OBTENIDO = '¡Sello obtenido!';
export const TEXTO_PROXIMAMENTE = 'Disponible próximamente';

/** «ESTACIÓN 03»: número con dos cifras, como en los paneles. */
export function etiquetaNumeroEstacion(numero: number): string {
  return `ESTACIÓN ${String(numero).padStart(2, '0')}`;
}

const sinAccion = () => undefined;

/**
 * Hexágono naranja con ícono oscuro. La celebración animada (§6) queda para el `Sello` del pasaporte:
 * Reanimated aún no tiene configuración en Jest y cualquier import suyo en `src/ui` rompe las pruebas.
 */
function MarcaLogro({ icono }: { icono: keyof typeof Ionicons.glyphMap }) {
  return (
    <Hexagono tamano="pequeno" relleno="acento">
      <Ionicons name={icono} size={tamanoIcono.normal} color={colores.texto} accessible={false} />
    </Hexagono>
  );
}

/** Aviso de lo obtenido al abrir la estación: una línea con ícono + texto por logro. */
function AvisoLogros({ aviso }: { aviso: AvisoEstacion }) {
  const lineas = [
    ...(aviso.sello ? [TEXTO_SELLO_OBTENIDO] : []),
    ...aviso.insignias.map((nombre) => `Nueva insignia: ${nombre}`),
  ];
  const anuncio = lineas.join('. ');

  // iOS no tiene regiones vivas: se anuncia explícitamente.
  useEffect(() => {
    if (anuncio !== '') AccessibilityInfo.announceForAccessibility(anuncio);
  }, [anuncio]);

  if (lineas.length === 0) return null;
  return (
    <View
      testID="estacion-aviso"
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={anuncio}
      style={estilos.aviso}
    >
      {aviso.sello ? (
        <View style={estilos.filaAviso}>
          <MarcaLogro icono="checkmark" />
          <Texto variante="subtitulo" style={estilos.flexible}>
            {TEXTO_SELLO_OBTENIDO}
          </Texto>
        </View>
      ) : null}
      {aviso.insignias.map((nombre) => (
        <View key={nombre} style={estilos.filaAviso}>
          <MarcaLogro icono="ribbon" />
          <Texto variante="subtitulo" style={estilos.flexible}>
            {`Nueva insignia: ${nombre}`}
          </Texto>
        </View>
      ))}
    </View>
  );
}

/** Especie de la estación: hexágono con ícono, nombre común y científico en cursiva. No es tocable aún. */
function TarjetaEspecie({ nombre, cientifico }: EspecieEstacion) {
  return (
    <Tarjeta>
      <View
        testID="estacion-especie"
        accessible
        accessibilityLabel={`${nombre}, ${cientifico}`}
        style={estilos.filaEspecie}
      >
        <Hexagono tamano="pequeno" relleno="primario">
          <Ionicons
            name="eye-outline"
            size={tamanoIcono.normal}
            color={colores.primarioTexto}
            accessible={false}
          />
        </Hexagono>
        <View style={estilos.nombresEspecie}>
          <Texto variante="subtitulo">{nombre}</Texto>
          <Texto tono="suave" style={estilos.cursiva}>
            {cientifico}
          </Texto>
        </View>
      </View>
    </Tarjeta>
  );
}

/**
 * Estación (05): encabezado ilustrado con número, nombre y tema; estado; fichas reales (especies y sello);
 * texto; especies; fuente al pie y, si corresponde, «Responder desafío» (deshabilitado hasta la etapa 4).
 */
export function VistaEstacion({
  numero,
  nombre,
  tema,
  estado,
  texto,
  fuente,
  especies,
  mostrarDesafio,
  aviso,
  onAtras,
  testID,
}: PropsVistaEstacion) {
  const pie = mostrarDesafio ? (
    <View style={estilos.pie}>
      <BotonHex
        testID="estacion-desafio"
        titulo="Responder desafío"
        icono="help-circle-outline"
        deshabilitado
        accessibilityLabel={`Responder desafío, ${TEXTO_PROXIMAMENTE.toLowerCase()}`}
        onPress={sinAccion}
      />
      <View style={estilos.filaProximamente}>
        <Ionicons
          name="time-outline"
          size={tamanoIcono.normal}
          color={colores.textoSuave}
          accessible={false}
        />
        <Texto tono="suave" style={estilos.encogible}>
          {TEXTO_PROXIMAMENTE}
        </Texto>
      </View>
    </View>
  ) : undefined;

  return (
    <Pantalla testID={testID} contenidoStyle={estilos.raiz} pie={pie}>
      <EncabezadoIlustrado variante="estacion" onAtras={onAtras}>
        <View style={estilos.cabecera}>
          <Texto variante="etiqueta" accessibilityLabel={`Estación ${numero}`}>
            {etiquetaNumeroEstacion(numero)}
          </Texto>
          <Titulo display="mediano">{nombre}</Titulo>
          <Texto variante="subtitulo">{tema}</Texto>
          <ChipEstado testID="estacion-estado" estado={estado} />
        </View>
      </EncabezadoIlustrado>

      <View style={estilos.cuerpo}>
        {aviso !== null ? <AvisoLogros aviso={aviso} /> : null}

        <View style={estilos.fichas}>
          {especies.length > 0 ? (
            <FichaDato
              testID="estacion-ficha-especies"
              etiqueta="Especies"
              valor={especies.length}
            />
          ) : null}
          <FichaDato testID="estacion-ficha-sello" etiqueta="Sello" valor="Obtenido" />
        </View>

        <Texto>{texto}</Texto>

        {especies.length > 0 ? (
          <View testID="estacion-especies" style={estilos.especies}>
            <Titulo display="pequeno">Especies de esta estación</Titulo>
            {especies.map((especie) => (
              <TarjetaEspecie key={especie.id} {...especie} />
            ))}
          </View>
        ) : null}

        <Texto variante="pequeno" tono="suave">
          {`Fuente: ${fuente}`}
        </Texto>
      </View>
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  cabecera: { gap: espaciado.xs },
  cuerpo: { padding: espaciado.md, gap: espaciado.lg },
  aviso: {
    gap: espaciado.sm,
    padding: espaciado.md,
    borderRadius: radio.lg,
    borderWidth: grosorBorde.grueso,
    borderColor: colores.acento,
    backgroundColor: colores.fondo,
  },
  filaAviso: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  flexible: { flex: 1 },
  encogible: { flexShrink: 1 },
  fichas: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: espaciado.xl,
    rowGap: espaciado.sm,
    paddingVertical: espaciado.sm,
    borderTopWidth: grosorBorde.fino,
    borderBottomWidth: grosorBorde.fino,
    borderColor: colores.borde,
  },
  especies: { gap: espaciado.sm },
  filaEspecie: { flexDirection: 'row', alignItems: 'center', gap: espaciado.md },
  nombresEspecie: { flex: 1, gap: espaciado.xs },
  cursiva: { fontStyle: 'italic' },
  pie: { gap: espaciado.xs },
  filaProximamente: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: espaciado.xs,
  },
});
