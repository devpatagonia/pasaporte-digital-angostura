import { createContext, useContext, useState, type ReactNode } from 'react';
import * as Almacen from 'expo-secure-store';
import { enIngles, textoEnIngles, type Idioma } from './traduccion';

const CLAVE = 'pasaporte.idioma';

export async function leerIdioma(): Promise<Idioma> {
  try {
    return (await Almacen.getItemAsync(CLAVE)) === 'en' ? 'en' : 'es';
  } catch {
    return 'es';
  }
}

type Preferencia = { idioma: Idioma; aplicar: (idioma: Idioma) => Promise<void> };
const Contexto = createContext<Preferencia>({ idioma: 'es', aplicar: async () => {} });

export function ProveedorIdioma({ inicial, children }: { inicial: Idioma; children: ReactNode }) {
  const [idioma, cambiar] = useState(inicial);
  async function aplicar(nuevo: Idioma) {
    if (nuevo === idioma) return;
    await Almacen.setItemAsync(CLAVE, nuevo);
    cambiar(nuevo);
  }
  return <Contexto.Provider value={{ idioma, aplicar }}>{children}</Contexto.Provider>;
}

export function useIdioma() {
  return useContext(Contexto);
}

function original<T>(texto: T) {
  return texto;
}
function ingles(texto: string): string;
function ingles(texto: string | undefined): string | undefined;
function ingles(texto: string | null): string | null;
function ingles(texto: string | null | undefined) {
  return texto == null ? texto : enIngles(texto);
}

export function useTraduccion(): typeof ingles {
  return useIdioma().idioma === 'en' ? ingles : original;
}

// En JSX una frase con cifras o interpolaciones puede llegar como varios hijos.
// Se preservan sin cambios las vistas anidadas y el contenido escrito por el visitante.
export function useTextoTraducido(hijos: ReactNode, literal = false): ReactNode {
  const { idioma } = useIdioma();
  if (idioma === 'es' || literal) return hijos;
  if (typeof hijos === 'string') return textoEnIngles(hijos);
  if (
    Array.isArray(hijos) &&
    hijos.every((h) => typeof h === 'string' || typeof h === 'number' || h == null)
  ) {
    return textoEnIngles(hijos.join(''));
  }
  return hijos;
}
