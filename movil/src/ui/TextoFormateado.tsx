import { Text, View, StyleSheet } from 'react-native';
import { espaciado } from '@/tema';
import { Texto } from './Texto';

/**
 * Bloques del Markdown simple que entrega el asistente (el servidor deja solo esto): párrafos, subtítulos «### »,
 * listas «- » y «1. », y **negrita** en línea. Todo lo demás se muestra como texto.
 */
export type BloqueFormateado =
  | { tipo: 'parrafo'; texto: string }
  | { tipo: 'subtitulo'; texto: string }
  | { tipo: 'lista'; ordenada: boolean; elementos: { marca: string; texto: string }[] };

const SUBTITULO = /^\s{0,3}#{1,6}\s+(.*)$/;
const VINETA = /^\s*[-*•]\s+(.*)$/;
const NUMERO = /^\s*(\d{1,3})[.)]\s+(.*)$/;

export function analizarFormato(texto: string): BloqueFormateado[] {
  const bloques: BloqueFormateado[] = [];
  let parrafo: string[] = [];
  const cerrarParrafo = () => {
    if (parrafo.length) bloques.push({ tipo: 'parrafo', texto: parrafo.join('\n') });
    parrafo = [];
  };
  for (const linea of texto.split('\n')) {
    const subtitulo = SUBTITULO.exec(linea);
    const vineta = VINETA.exec(linea);
    const numero = NUMERO.exec(linea);
    if (!linea.trim()) {
      cerrarParrafo();
    } else if (subtitulo) {
      cerrarParrafo();
      bloques.push({ tipo: 'subtitulo', texto: subtitulo[1] });
    } else if (vineta || numero) {
      cerrarParrafo();
      const ordenada = numero !== null;
      const elemento = numero
        ? { marca: `${numero[1]}.`, texto: numero[2] }
        : { marca: '•', texto: vineta![1] };
      const ultimo = bloques[bloques.length - 1];
      if (ultimo?.tipo === 'lista' && ultimo.ordenada === ordenada) ultimo.elementos.push(elemento);
      else bloques.push({ tipo: 'lista', ordenada, elementos: [elemento] });
    } else {
      parrafo.push(linea.trim());
    }
  }
  cerrarParrafo();
  return bloques;
}

/** El mismo texto sin marcas de formato: para el lector de pantalla. */
export function textoSinFormato(texto: string): string {
  return analizarFormato(texto)
    .map((b) =>
      b.tipo === 'lista'
        ? b.elementos
            .map((e) => `${b.ordenada ? `${e.marca} ` : ''}${quitarNegritas(e.texto)}`)
            .join('. ')
        : quitarNegritas(b.texto),
    )
    .join('. ')
    .replace(/\.\s*\./g, '.');
}

function quitarNegritas(texto: string): string {
  return texto.replace(/\*\*/g, '');
}

/** Texto con sus tramos en negrita; los asteriscos sueltos se quitan. */
function EnLinea({ texto }: { texto: string }) {
  return texto
    .split(/(\*\*[^*\n]+?\*\*)/)
    .filter(Boolean)
    .map((parte, i) =>
      parte.length > 4 && parte.startsWith('**') && parte.endsWith('**') ? (
        <Text key={i} style={estilos.negrita}>
          {parte.slice(2, -2)}
        </Text>
      ) : (
        parte.replace(/\*/g, '')
      ),
    );
}

export function TextoFormateado({ texto, testID }: { texto: string; testID?: string }) {
  return (
    <View testID={testID} style={estilos.bloques}>
      {analizarFormato(texto).map((bloque, i) => {
        if (bloque.tipo === 'subtitulo') {
          return (
            <Texto key={i} variante="boton" style={i > 0 && estilos.separacionSubtitulo}>
              <EnLinea texto={quitarNegritas(bloque.texto)} />
            </Texto>
          );
        }
        if (bloque.tipo === 'lista') {
          return (
            <View key={i} style={estilos.lista}>
              {bloque.elementos.map((elemento, j) => (
                <View key={j} style={estilos.elemento}>
                  <Texto tono="primario" style={bloque.ordenada ? estilos.numero : estilos.vineta}>
                    {elemento.marca}
                  </Texto>
                  <Texto style={estilos.textoElemento}>
                    <EnLinea texto={elemento.texto} />
                  </Texto>
                </View>
              ))}
            </View>
          );
        }
        return (
          <Texto key={i}>
            <EnLinea texto={bloque.texto} />
          </Texto>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloques: { gap: espaciado.md - espaciado.xs },
  separacionSubtitulo: { marginTop: espaciado.xs },
  negrita: { fontWeight: '700' },
  lista: { gap: espaciado.sm },
  elemento: { flexDirection: 'row', gap: espaciado.sm, paddingLeft: espaciado.xs },
  vineta: { fontWeight: '700' },
  numero: { fontWeight: '700', minWidth: espaciado.md + espaciado.xs },
  textoElemento: { flex: 1 },
});
