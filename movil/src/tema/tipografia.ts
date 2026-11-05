// Tipografía del sistema y, solo para títulos cortos y cifras, Oswald (SIL OFL). Oswald se carga en el
// layout raíz con expo-font; si la carga falla, React Native usa la fuente del sistema.
// Los tamaños se escalan con el texto del dispositivo, así que no se fija alto de línea absoluto.

// Nombres de familia que registra @expo-google-fonts/oswald.
export const familiaOswald = {
  semibold: 'Oswald_600SemiBold',
  bold: 'Oswald_700Bold',
} as const;

export const tipografia = {
  titulo: { fontSize: 28, fontWeight: '700' },
  subtitulo: { fontSize: 20, fontWeight: '600' },
  cuerpo: { fontSize: 16, fontWeight: '400' },
  pequeno: { fontSize: 14, fontWeight: '400' },
  boton: { fontSize: 17, fontWeight: '600' },
  etiqueta: { fontSize: 13, fontWeight: '600', letterSpacing: 0.3 },
  cifra: { fontSize: 34, fontWeight: '700' },
  // Solo títulos cortos y cifras (07_diseno_ui.md §3). Sin fontWeight: el peso lo da la familia.
  display: {
    pequeno: { fontFamily: familiaOswald.semibold, fontSize: 28 },
    mediano: { fontFamily: familiaOswald.bold, fontSize: 34 },
    grande: { fontFamily: familiaOswald.bold, fontSize: 40 },
  },
} as const;
