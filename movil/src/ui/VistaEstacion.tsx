import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colores, espaciado, grosorBorde, tamanoIcono } from '@/tema';
import { AvisoLogros, type AvisoLogrosDatos } from './AvisoLogros';
import { Boton } from './Boton';
import { BotonHex } from './BotonHex';
import { ChipEstado } from './ChipEstado';
import { EncabezadoIlustrado, type FotoEncabezadoVista } from './EncabezadoIlustrado';
import { FichaDato } from './FichaDato';
import { Hexagono } from './Hexagono';
import { ImagenContenido, type DatosImagenVista } from './ImagenContenido';
import { Pantalla } from './Pantalla';
import { iconoGrupo, PISTA_ABRE_FICHA, type GrupoVista } from './TarjetaColeccion';
import { Tarjeta } from './Tarjeta';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type EspecieEstacion = {
  id: number;
  nombre: string;
  cientifico: string;
  /** Flora o fauna: elige hoja o huella, igual que en la Colección; null en contenido anterior a la migración 002. */
  grupo: GrupoVista | null;
};
export type AvisoEstacion = AvisoLogrosDatos;

/**
 * sin_desafio: la estación 8 (guiada), sin botón · por_responder: «Responder desafío» (acción principal; la
 * estación se completa al superar una ronda, 19/12/2026) · respondido: ronda superada, «Ronda superada · Jugar
 * de nuevo» (secundario: la estación ya está completada).
 */
export type DesafioEnEstacion = 'sin_desafio' | 'por_responder' | 'respondido';

export type PropsVistaEstacion = {
  numero: number; // 1..8 → «ESTACIÓN 03»
  nombre: string; // título Oswald
  tema: string; // subtítulo
  estado: 'visitada' | 'completada'; // ChipEstado
  /** Estación guiada (la 8.ª): bajo el estado, «Estación guiada: te acompaña un guía del parque». */
  guiada?: boolean;
  texto: string;
  fuente: string; // se muestra «Fuente: …» al pie
  /** Imagen local de la estación con atribución y texto alternativo; null/undefined si no tiene. */
  imagen?: DatosImagenVista | null;
  /** Foto del tema en el encabezado, en lugar de la ilustración (21/12/2026); null dibuja la ilustración. */
  fondo?: FotoEncabezadoVista | null;
  especies: EspecieEstacion[]; // tarjetas con Hexagono; tocarlas abre la ficha
  /** Abre la ficha de una especie de la estación (al visitar ya quedó descubierta, RN06). */
  onAbrirEspecie: (idEspecie: number) => void;
  desafio: DesafioEnEstacion;
  /** Abre el desafío de la estación (por responder o para verlo de nuevo). */
  onAbrirDesafio: () => void;
  /** Guías de consulta ligadas a la estación (un botón por guía); sin guías no hay botones. */
  guias?: readonly { id: string; titulo: string; indicacion: string; onAbrir: () => void }[];
  /** Avisos de esta apertura (null = ninguno). `sello` true → «¡Sello obtenido!»; `insignias` → una línea de texto por insignia, p. ej. «Nueva insignia: Explorador». Deben ser visibles con ícono + texto, rol alert/liveRegion polite. */
  aviso: AvisoEstacion | null;
  /** Descarta el aviso (botón ✕). */
  onCerrarAviso?: () => void;
  /**
   * «Reducir movimiento» ya consultado por la pantalla: el aviso celebra el sello nuevo (estampado,
   * confeti de insignias) solo si es false. La vibración no depende de él.
   */
  reducirMovimiento?: boolean | null;
  onAtras: () => void;
  testID?: string;
};

export const TEXTO_DESAFIO_RESPONDIDO = 'Ronda superada · Jugar de nuevo';

/** Línea de la estación guiada en su encabezado (ícono de personas + texto, nunca solo ícono). */
export const TEXTO_GUIADA_ESTACION = 'Estación guiada: te acompaña un guía del parque';

/** «ESTACIÓN 03»: número con dos cifras, como en los paneles. */
export function etiquetaNumeroEstacion(numero: number): string {
  return `ESTACIÓN ${String(numero).padStart(2, '0')}`;
}

/**
 * Especie de la estación: hexágono con ícono, nombre común y científico en cursiva y «›» al final. Es un
 * botón (≥ 44 pt por `Tarjeta`) que abre la ficha.
 */
function TarjetaEspecie({
  nombre,
  cientifico,
  grupo,
  onAbrir,
}: EspecieEstacion & { onAbrir: () => void }) {
  const icono = iconoGrupo(grupo);
  return (
    <Tarjeta
      testID="estacion-especie"
      onPress={onAbrir}
      accessibilityLabel={`${nombre}, ${cientifico}`}
      accessibilityHint={PISTA_ABRE_FICHA}
    >
      <View style={estilos.filaEspecie}>
        <Hexagono tamano="pequeno" relleno={icono.relleno}>
          <Ionicons
            name={icono.icono}
            size={tamanoIcono.normal}
            color={icono.color}
            accessible={false}
          />
        </Hexagono>
        <View style={estilos.nombresEspecie}>
          <Texto variante="subtitulo">{nombre}</Texto>
          <Texto tono="suave" style={estilos.cursiva}>
            {cientifico}
          </Texto>
        </View>
        <Ionicons
          name="chevron-forward"
          size={tamanoIcono.normal}
          color={colores.primario}
          accessible={false}
        />
      </View>
    </Tarjeta>
  );
}

/**
 * Estación (05): encabezado ilustrado con número, nombre y tema; estado (y, en la guiada, «Estación
 * guiada: te acompaña un guía del parque»); fichas reales (especies y sello);
 * texto; especies; fuente al pie y, si tiene desafío, «Responder desafío» o «Desafío respondido · Ver de
 * nuevo».
 */
export function VistaEstacion({
  numero,
  nombre,
  tema,
  estado,
  guiada = false,
  texto,
  fuente,
  imagen = null,
  fondo = null,
  especies,
  onAbrirEspecie,
  desafio,
  onAbrirDesafio,
  guias = [],
  aviso,
  onCerrarAviso,
  reducirMovimiento,
  onAtras,
  testID,
}: PropsVistaEstacion) {
  // Con foto de portada, el título va en blanco sobre el velo oscuro del encabezado (≥ 4,5:1).
  const sobreFoto = fondo !== null;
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
        accessibilityLabel="Ronda superada. Jugar de nuevo"
        accessibilityHint="Abre el desafío para ganar más plumas; la estación ya está completada"
        onPress={onAbrirDesafio}
      />
    ) : undefined;

  return (
    <Pantalla testID={testID} contenidoStyle={estilos.raiz} pie={pie}>
      <EncabezadoIlustrado
        variante="estacion"
        onAtras={onAtras}
        etiquetaIlustracion={imagen !== null ? 'ninguna' : 'dentro'}
        foto={fondo}
        // Con letra grande la ilustración cede alto: el aviso de logros queda a la vista al abrir.
        cedeConLetra
      >
        <View style={estilos.cabecera}>
          <Texto
            variante="etiqueta"
            tono={sobreFoto ? 'sobreOscuro' : 'normal'}
            accessibilityLabel={`Estación ${numero}`}
          >
            {etiquetaNumeroEstacion(numero)}
          </Texto>
          <Titulo display="mediano" style={sobreFoto ? estilos.textoSobreFoto : undefined}>
            {nombre}
          </Titulo>
          <Texto tono={sobreFoto ? 'sobreOscuro' : 'suave'}>{tema}</Texto>
          <ChipEstado testID="estacion-estado" estado={estado} />
          {guiada ? (
            <View testID="estacion-guiada" style={estilos.guiada}>
              <Ionicons
                name="people-outline"
                size={tamanoIcono.normal}
                color={sobreFoto ? colores.primarioTexto : colores.textoSuave}
                accessible={false}
              />
              <Texto tono={sobreFoto ? 'sobreOscuro' : 'suave'} style={estilos.textoGuiada}>
                {TEXTO_GUIADA_ESTACION}
              </Texto>
            </View>
          ) : null}
        </View>
      </EncabezadoIlustrado>

      <View style={estilos.cuerpo}>
        {aviso !== null ? (
          // Celebra al montarse (una vez por apertura: la pantalla consume el aviso al leerlo).
          <AvisoLogros
            testID="estacion-aviso"
            aviso={aviso}
            onCerrar={onCerrarAviso}
            celebrar
            reducirMovimiento={reducirMovimiento}
          />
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

        {imagen !== null ? (
          <ImagenContenido testID="estacion-imagen" {...imagen} relacion="estacion" />
        ) : null}

        <Texto>{texto}</Texto>

        {guias.map((guia) => (
          <Boton
            key={guia.id}
            testID={`estacion-guia-${guia.id}`}
            titulo={guia.titulo}
            variante="secundario"
            icono="book"
            accessibilityHint={guia.indicacion}
            onPress={guia.onAbrir}
          />
        ))}

        {especies.length > 0 ? (
          <View testID="estacion-especies" style={estilos.especies}>
            <Titulo>Especies de esta estación</Titulo>
            {especies.map((especie) => (
              <TarjetaEspecie
                key={especie.id}
                {...especie}
                onAbrir={() => onAbrirEspecie(especie.id)}
              />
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
  textoSobreFoto: { color: colores.primarioTexto },
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  cabecera: { gap: espaciado.xs },
  guiada: { flexDirection: 'row', alignItems: 'center', gap: espaciado.xs },
  textoGuiada: { flexShrink: 1 },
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
