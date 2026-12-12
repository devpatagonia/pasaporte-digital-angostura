// Duraciones de animación en milisegundos.
export const duracion = {
  rapida: 150,
  media: 250,
  // «Estampado» de un sello nuevo en el Pasaporte (escala `escalaEstampado` → 1 y opacidad 0 → 1).
  estampado: 400,
  // La mascota de Bienvenida sube desde detrás de la tarjeta una sola vez (sin bucle).
  asomo: 400,
  celebracion: 600,
} as const;

// Escala inicial del «estampado» de un sello nuevo: el sello cae desde un poco más grande, como un timbre.
export const escalaEstampado = 1.3;
