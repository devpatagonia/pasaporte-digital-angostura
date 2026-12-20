// Tipografía del sistema y, solo para títulos cortos y cifras, Oswald (SIL OFL). Oswald se carga en el
// layout raíz con expo-font; si la carga falla, React Native usa la fuente del sistema.
// Los estilos de lectura no fijan alto de línea. Los de Oswald sí (interlineado compacto): React Native
// multiplica `lineHeight` por la escala de texto del sistema, así que crece junto con la letra.

import { Platform } from 'react-native';

// Nombres de familia que registra @expo-google-fonts/oswald.
export const familiaOswald = {
  semibold: 'Oswald_600SemiBold',
  bold: 'Oswald_700Bold',
} as const;

// Interlineado compacto de los títulos Oswald (1,15 × tamaño).
export const interlineadoDisplay = 1.15;

// Holgura arriba y abajo de un título Oswald, como fracción del tamaño de letra (se multiplica por la
// escala de texto del sistema en `Titulo`). Con interlineado 1,15 las mayúsculas con tilde de Oswald
// (Á, É, Í, Ó, Ú llegan a 1,075 del tamaño) y las descendentes (j, y, coma) sobresalen ~0,05–0,08 de la
// caja de línea; sin holgura Android las recorta en la primera y la última línea.
export const holguraDisplay = 0.1;

// Letra monoespaciada del sistema para el código de recuperación del avatar: cada símbolo ocupa lo mismo y
// los grupos XXXX-XXXX se leen alineados (sin descargar fuentes).
export const familiaMonoespaciada = Platform.select({
  ios: 'Menlo',
  default: 'monospace',
});

const display = (fontFamily: string, fontSize: number) => ({
  fontFamily,
  fontSize,
  lineHeight: Math.round(fontSize * interlineadoDisplay),
});

export const tipografia = {
  titulo: { fontSize: 28, fontWeight: '700' },
  subtitulo: { fontSize: 20, fontWeight: '600' },
  cuerpo: { fontSize: 16, fontWeight: '400' },
  pequeno: { fontSize: 14, fontWeight: '400' },
  boton: { fontSize: 17, fontWeight: '600' },
  etiqueta: { fontSize: 13, fontWeight: '600', letterSpacing: 0.3 },
  cifra: { fontSize: 34, fontWeight: '700' },
  // Chip de filtro (Colección): mismo tamaño en ambos estados; el seleccionado cambia de peso (además
  // del color y del ícono ✓), para que el estado no dependa solo del color (RNF06).
  chip: { fontSize: 16, fontWeight: '500' },
  chipSeleccionado: { fontSize: 16, fontWeight: '700' },
  // Código de recuperación del avatar (XXXX-XXXX-XXXX-XXXX): grande, monoespaciado y espaciado.
  codigo: { fontFamily: familiaMonoespaciada, fontSize: 22, fontWeight: '700', letterSpacing: 1 },
  // Solo títulos cortos y cifras (07_diseno_ui.md §3). Sin fontWeight: el peso lo da la familia.
  display: {
    pequeno: display(familiaOswald.semibold, 28),
    mediano: display(familiaOswald.bold, 34),
    grande: display(familiaOswald.bold, 40),
  },
} as const;
