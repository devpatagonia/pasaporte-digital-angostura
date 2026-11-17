// Paleta oficial de Colbún (Manual de Normas Gráficas, secciones 1.9 y 1.10).
// Contraste medido y reglas de uso en docs/especificacion/04_marca.md.
// Nunca texto blanco sobre verde, naranja, celeste, lima o amarillo.
export const colores = {
  // Marca Colbún
  azul: '#3C6CB1',
  verde: '#8CB740',
  naranja: '#E09B2D',
  gris: '#505259',
  celeste: '#48ABDA',
  verdeComp: '#479E50',
  verdeLima: '#C4CF30',
  amarillo: '#F2CB27',

  // Roles de interfaz (las pantallas usan SOLO estos)
  primario: '#3C6CB1', // azul
  primarioTexto: '#FFFFFF',
  fondo: '#FFFFFF',
  superficie: '#F3F6F8',
  texto: '#1A1A1A',
  textoSuave: '#505259', // gris
  borde: '#C9D1D8',
  acento: '#E09B2D', // naranja, con texto oscuro
  agua: '#48ABDA', // celeste, mapa
  completada: '#479E50', // ícono ★ + texto «Completada»
  visitada: '#3C6CB1', // ícono ✓ + texto «Visitada»
  pendiente: '#505259', // ícono ○ + texto «Pendiente»
  error: '#B3261E', // no es de marca; necesario para errores legibles
  // Grupo de la especie en la Colección (hexágono con ícono). Alias de la paleta, no colores nuevos.
  flora: '#479E50', // verde complementario; ícono OSCURO encima (nunca blanco sobre verde)
  fauna: '#3C6CB1', // azul; ícono blanco encima (5,29:1)
  // Decorativos de ilustración (versión 2): derivados de la paleta; nunca bajo texto blanco.
  cielo: '#BFE3F5', // derivado del celeste
  cieloClaro: '#E8F4FB', // derivado del celeste
  cerro1: '#8CB740A6', // verde de la paleta con opacidad
  cerro2: '#479E50BF', // verde complementario con opacidad
  oscuroEscaner: '#1A1A1A', // igual a texto; fondo del escáner

  sombra: '#000000', // no es de marca; solo sombras (elevacion)
  transparente: 'transparent', // utilitario, no es de marca; bordes que no se ven
} as const;

export type NombreColor = keyof typeof colores;
