import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, tamanoIcono } from '@/tema';
import { AvisoLogros, type AvisoLogrosDatos } from './AvisoLogros';
import { Boton } from './Boton';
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
export type AvisoEstacion = AvisoLogrosDatos;

/**
 * sin_desafio: la estación 8 (guiada), sin botón · por_responder: «Responder desafío» (acción principal) ·
 * respondido: «Desafío respondido · Ver de nuevo» (secundario: la estación ya está completada, RN03).
 */
export type DesafioEnEstacion = 'sin_desafio' | 'por_responder' | 'respondido';

export type PropsVistaEstacion = {
  numero: number; // 1..8 → «ESTACIÓN 03»
  nombre: string; // título Oswald
  tema: string; // subtítulo
  estado: 'visitada' | 'completada'; // ChipEstado
  texto: string;
  fuente: string; // se muestra «Fuente: …» al pie
  especies: EspecieEstacion[]; // tarjetas con Hexagono, NO tocables
  desafio: DesafioEnEstacion;
  /** Abre el desafío de la estación (por responder o para verlo de nuevo). */
  onAbrirDesafio: () => void;
  /** Avisos de esta apertura (null = ninguno). `sello` true → «¡Sello obtenido!»; `insignias` → una línea de texto por insignia, p. ej. «Nueva insignia: Explorador». Deben ser visibles con ícono + texto, rol alert/liveRegion polite. */
  aviso: AvisoEstacion | null;
  /** Descarta el aviso (botón ✕). */
  onCerrarAviso?: () => void;
  onAtras: () => void;
  testID?: string;
};

export const TEXTO_DESAFIO_RESPONDIDO = 'Desafío respondido · Ver de nuevo';

/** «ESTACIÓN 03»: número con dos cifras, como en los paneles. */
export function etiquetaNumeroEstacion(numero: number): string {
  return `ESTACIÓN ${String(numero).padStart(2, '0')}`;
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
 * texto; especies; fuente al pie y, si tiene desafío, «Responder desafío» o «Desafío respondido · Ver de
 * nuevo».
 */
export function VistaEstacion({
  numero,
  nombre,
  tema,
  estado,
  texto,
  fuente,
  especies,
  desafio,
  onAbrirDesafio,
  aviso,
  onCerrarAviso,
  onAtras,
  testID,
}: PropsVistaEstacion) {
  const pie =
    desafio === 'por_responder' ? (
      <BotonHex
        testID="estacion-desafio"
        titulo="Responder desafío"
        icono="help-circle-outline"
        onPress={onAbrirDesafio}
      />
    ) : desafio === 'respondido' ? (
      <Boton
        testID="estacion-desafio"
        titulo={TEXTO_DESAFIO_RESPONDIDO}
        variante="secundario"
        icono="checkmark-circle"
        accessibilityLabel="Desafío respondido. Ver de nuevo"
        accessibilityHint="Abre el desafío para practicar; solo contó tu primer intento"
        onPress={onAbrirDesafio}
      />
    ) : undefined;

  return (
    <Pantalla testID={testID} contenidoStyle={estilos.raiz} pie={pie}>
      <EncabezadoIlustrado variante="estacion" onAtras={onAtras}>
        <View style={estilos.cabecera}>
          <Texto variante="etiqueta" accessibilityLabel={`Estación ${numero}`}>
            {etiquetaNumeroEstacion(numero)}
          </Texto>
          <Titulo display="mediano">{nombre}</Titulo>
          <Texto tono="suave">{tema}</Texto>
          <ChipEstado testID="estacion-estado" estado={estado} />
        </View>
      </EncabezadoIlustrado>

      <View style={estilos.cuerpo}>
        {aviso !== null ? (
          <AvisoLogros testID="estacion-aviso" aviso={aviso} onCerrar={onCerrarAviso} />
        ) : null}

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
});
