import { useIdioma, useTraduccion } from '@/idiomas/Idioma';
import { StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { nombreGrupoAve, type Ave } from '@/dominio/guiaAves';
import { colores, espaciado, grosorBorde, radio, tamanoIcono } from '@/tema';
import { Chip } from './Chip';
import { EncabezadoIlustrado } from './EncabezadoIlustrado';
import { FichaDato } from './FichaDato';
import { Pantalla } from './Pantalla';
import { Texto } from './Texto';
import { Titulo } from './Titulo';

export const TEXTO_UICN_SIN_DATO = 'Sin categoría UICN en las fuentes consultadas';

export type PropsVistaFichaAve = {
  ave: Ave;
  /** Foto empaquetada del ave; null si no tiene. */
  imagen: number | null;
  onAtras: () => void;
  testID?: string;
};

/**
 * Ficha de un ave de la Guía de aves del embalse: foto con autor y licencia, grupo, nombre común y científico,
 * familia, orden y nombre en inglés, descripción (Wikipedia en español) y categoría UICN. Es de consulta: no se
 * colecciona; si el ave también está en la Colección del pasaporte, lo indica.
 */
export function VistaFichaAve({ ave, imagen, onAtras, testID }: PropsVistaFichaAve) {
  const traducir = useTraduccion();
  const { idioma: idiomaActual } = useIdioma();
  const datos = [
    ave.familia !== null ? { clave: 'familia', etiqueta: 'Familia', valor: ave.familia } : null,
    ave.orden !== null ? { clave: 'orden', etiqueta: 'Orden', valor: ave.orden } : null,
    ave.nombreIngles !== null && idiomaActual === 'es'
      ? { clave: 'ingles', etiqueta: 'En inglés', valor: ave.nombreIngles }
      : null,
  ].filter((d) => d !== null);

  // Portada (21/12/2026, como en Estación): la foto llena el encabezado y el nombre va encima en blanco.
  const sobreFoto = imagen !== null;
  const cabecera = (
    <View style={estilos.cabecera}>
      <View testID="ave-chips" style={estilos.chips}>
        <Chip testID="ave-chip-grupo" texto={nombreGrupoAve(ave.grupo)} />
        {ave.especieColeccion !== null ? (
          <Chip testID="ave-chip-coleccion" texto="En tu Colección" icono="leaf" />
        ) : null}
      </View>
      <Titulo display="mediano" style={sobreFoto ? estilos.textoSobreFoto : undefined}>
        {ave.nombreComun}
      </Titulo>
      <Texto tono={sobreFoto ? 'sobreOscuro' : 'suave'} style={estilos.cursiva}>
        {ave.nombreCientifico}
      </Texto>
    </View>
  );

  return (
    <Pantalla testID={testID} contenidoStyle={estilos.raiz}>
      {imagen !== null ? (
        <EncabezadoIlustrado
          variante="especie"
          foto={{ ...ave.imagen, fuente: imagen }}
          onAtras={onAtras}
          cedeConLetra
        >
          {cabecera}
        </EncabezadoIlustrado>
      ) : (
        <EncabezadoIlustrado variante="especie" etiquetaIlustracion="pie" onAtras={onAtras} />
      )}

      <View style={estilos.cuerpo}>
        {imagen === null ? cabecera : null}

        {datos.length > 0 ? (
          <View testID="ave-datos" style={estilos.fichas}>
            {datos.map((d) => (
              <FichaDato
                key={d.clave}
                testID={`ave-dato-${d.clave}`}
                etiqueta={d.etiqueta}
                valor={d.valor}
                largo
              />
            ))}
          </View>
        ) : null}

        {ave.descripcion !== null ? (
          <View testID="ave-descripcion">
            <Texto>{ave.descripcion}</Texto>
          </View>
        ) : null}

        {ave.especieColeccion !== null ? (
          <View testID="ave-nota-coleccion">
            <Texto tono="suave">
              Esta ave también es parte de la Colección del pasaporte: se agrega al visitar su
              estación.
            </Texto>
          </View>
        ) : null}

        <View
          testID="ave-conservacion"
          accessible
          accessibilityLabel={traducir(`Categoría UICN: ${ave.uicn ?? TEXTO_UICN_SIN_DATO}`)}
          style={estilos.conservacion}
        >
          <Ionicons
            name={ave.uicn === null ? 'help-circle-outline' : 'information-circle-outline'}
            size={tamanoIcono.normal}
            color={colores.primario}
            accessible={false}
          />
          <View style={estilos.conservacionTextos}>
            <Texto variante="pequeno" tono="suave">
              Categoría UICN (estado global)
            </Texto>
            <Texto variante="subtitulo">{ave.uicn ?? TEXTO_UICN_SIN_DATO}</Texto>
          </View>
        </View>

        <View testID="ave-fuentes">
          <Texto variante="pequeno" tono="suave">
            {[
              'Listado: 1ª Guía de Aves del embalse Angostura (Colbún, 2023).',
              ave.descripcion !== null
                ? `Descripción: Wikipedia en español, artículo «${tituloArticulo(ave.wikipedia) ?? ave.nombreCientifico}» (CC BY-SA 4.0).`
                : null,
              'Familia, orden y categoría UICN: Wikidata.',
            ]
              .filter(Boolean)
              .join(' ')}
          </Texto>
        </View>
      </View>
    </Pantalla>
  );
}

/** «https://es.wikipedia.org/wiki/Ardea_ibis» → «Ardea ibis». */
export function tituloArticulo(url: string | null): string | null {
  if (url === null) return null;
  const ultimo = url.split('/wiki/')[1];
  if (!ultimo) return null;
  try {
    return decodeURIComponent(ultimo).replace(/_/g, ' ');
  } catch {
    return ultimo.replace(/_/g, ' ');
  }
}

const estilos = StyleSheet.create({
  raiz: { paddingHorizontal: 0, paddingVertical: 0 },
  cuerpo: { padding: espaciado.md, gap: espaciado.lg },
  cabecera: { gap: espaciado.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaciado.sm },
  cursiva: { fontStyle: 'italic' },
  textoSobreFoto: { color: colores.primarioTexto },
  fichas: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: espaciado.xl,
    rowGap: espaciado.md,
    paddingVertical: espaciado.sm,
    borderTopWidth: grosorBorde.fino,
    borderBottomWidth: grosorBorde.fino,
    borderColor: colores.borde,
  },
  conservacion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaciado.md,
    padding: espaciado.md,
    borderRadius: radio.md,
    borderWidth: grosorBorde.fino,
    borderColor: colores.borde,
    backgroundColor: colores.fondo,
  },
  conservacionTextos: { flex: 1, gap: espaciado.xs },
});
