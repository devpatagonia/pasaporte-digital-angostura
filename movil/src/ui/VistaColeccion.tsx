import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { escalaTextoUnaColumna, espaciado } from '@/tema';
import { Boton } from './Boton';
import { Chip } from './Chip';
import { EstadoVacio } from './EstadoVacio';
import { Pantalla } from './Pantalla';
import { TarjetaColeccion, type EspecieVista, type GrupoVista } from './TarjetaColeccion';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export type FiltroVista = 'todas' | GrupoVista;
export type ConteoVista = { descubiertas: number; total: number };

export type PropsVistaColeccion = {
  /** Toda la colección de la versión (sin filtrar): el filtro se aplica aquí, sin volver a leer. */
  especies: EspecieVista[];
  /** Totales de toda la versión: «N de M especies descubiertas» y el chip «Todas». */
  conteo: ConteoVista;
  porGrupo: Record<GrupoVista, ConteoVista>;
  /** Lleva a Escanear (estado vacío). */
  onEscanear: () => void;
  /** Abre la ficha de una especie descubierta (las por descubrir no son tocables). */
  onAbrirEspecie?: (idEspecie: number) => void;
  /** Abre la Guía de aves del embalse (consulta, no se colecciona). Sin él no se muestra el botón. */
  onAbrirGuiaAves?: () => void;
  testID?: string;
};

const FILTROS: readonly { filtro: FiltroVista; nombre: string }[] = [
  { filtro: 'todas', nombre: 'Todas' },
  { filtro: 'flora', nombre: 'Flora' },
  { filtro: 'fauna', nombre: 'Fauna' },
];

/** Una especie sin grupo (contenido anterior a la migración 002) aparece solo en «Todas». */
export function filtrarEspecies(especies: EspecieVista[], filtro: FiltroVista): EspecieVista[] {
  return filtro === 'todas' ? especies : especies.filter((e) => e.grupo === filtro);
}

/** Con letra grande (≥ `escalaTextoUnaColumna`) la cuadrícula pasa a 1 columna para que nada se corte. */
export function useColumnasColeccion(): 1 | 2 {
  const { fontScale } = useWindowDimensions();
  return (fontScale || 1) >= escalaTextoUnaColumna ? 1 : 2;
}

function enFilas<T>(lista: T[], columnas: number): T[][] {
  const filas: T[][] = [];
  for (let i = 0; i < lista.length; i += columnas) filas.push(lista.slice(i, i + columnas));
  return filas;
}

/**
 * Colección (07): «MI COLECCIÓN», «N de M especies descubiertas», filtros Todas · Flora · Fauna con su
 * conteo, estado vacío con acción a Escanear y cuadrícula de 2 columnas (1 con letra grande). El ancho lo
 * acota `Pantalla` (`anchoMaximoContenido`), así en iPad las tarjetas no se estiran.
 */
export function VistaColeccion({
  especies,
  conteo,
  porGrupo,
  onEscanear,
  onAbrirEspecie,
  onAbrirGuiaAves,
  testID,
}: PropsVistaColeccion) {
  const [filtro, setFiltro] = useState<FiltroVista>('todas');
  const columnas = useColumnasColeccion();
  const visibles = filtrarEspecies(especies, filtro);
  const conteoDe = (f: FiltroVista) => (f === 'todas' ? conteo : porGrupo[f]);

  return (
    <Pantalla testID={testID} contenidoStyle={estilos.contenido}>
      <View testID="coleccion-cabecera" style={estilos.cabecera}>
        <Titulo display="mediano">MI COLECCIÓN</Titulo>
        <Texto variante="subtitulo">
          {`${conteo.descubiertas} de ${conteo.total} especies descubiertas`}
        </Texto>
      </View>

      {onAbrirGuiaAves ? (
        <Boton
          testID="coleccion-guia-aves"
          titulo="Guía de aves del embalse"
          variante="secundario"
          icono="book"
          accessibilityHint="Abre la guía con las 100 aves del embalse Angostura, con foto y ficha"
          onPress={onAbrirGuiaAves}
        />
      ) : null}

      {conteo.descubiertas === 0 ? (
        <EstadoVacio
          testID="coleccion-vacia"
          icono="leaf-outline"
          titulo="Aún no descubres especies"
          mensaje="Escanea el código de tu primera estación y sus especies aparecerán aquí."
          accion={{
            titulo: 'Ir a Escanear',
            icono: 'qr-code-outline',
            accessibilityHint: 'Abre la cámara para leer el código de una estación',
            onPress: onEscanear,
          }}
        />
      ) : null}

      <View testID="coleccion-filtros" style={estilos.filtros}>
        {FILTROS.map(({ filtro: f, nombre }) => {
          const { descubiertas, total } = conteoDe(f);
          return (
            <Chip
              key={f}
              testID={`filtro-${f}`}
              texto={`${nombre} ${descubiertas}/${total}`}
              accessibilityLabel={`${nombre}, ${descubiertas} de ${total} descubiertas`}
              accessibilityHint="Filtra la lista de especies"
              seleccionado={filtro === f}
              onPress={() => setFiltro(f)}
            />
          );
        })}
      </View>

      {visibles.length === 0 ? (
        <Texto tono="suave">No hay especies de este grupo en el recorrido.</Texto>
      ) : (
        <View testID="coleccion-cuadricula" style={estilos.cuadricula}>
          {enFilas(visibles, columnas).map((fila) => (
            <View key={fila[0].id} testID="coleccion-fila" style={estilos.fila}>
              {fila.map((especie) => (
                <TarjetaColeccion
                  key={especie.id}
                  testID={`especie-${especie.id}`}
                  especie={especie}
                  onAbrir={onAbrirEspecie ? () => onAbrirEspecie(especie.id) : undefined}
                />
              ))}
              {/* Hueco de la última fila impar: la tarjeta conserva el ancho de media columna. */}
              {fila.length < columnas ? <View style={estilos.hueco} /> : null}
            </View>
          ))}
        </View>
      )}
    </Pantalla>
  );
}

const estilos = StyleSheet.create({
  contenido: { gap: espaciado.lg },
  cabecera: { gap: espaciado.xs },
  filtros: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.sm },
  cuadricula: { gap: espaciado.md },
  fila: { flexDirection: 'row', gap: espaciado.md },
  hueco: { flex: 1 },
});
