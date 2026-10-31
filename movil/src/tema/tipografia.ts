// Tipografía del sistema (sin fuentes externas). Los tamaños se escalan con el
// texto del dispositivo, así que no se fija alto de línea en píxeles absolutos.
export const tipografia = {
  titulo: { fontSize: 28, fontWeight: '700' },
  subtitulo: { fontSize: 20, fontWeight: '600' },
  cuerpo: { fontSize: 16, fontWeight: '400' },
  pequeno: { fontSize: 14, fontWeight: '400' },
} as const;
