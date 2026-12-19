// Duraciones de animación en milisegundos.
export const duracion = {
  rapida: 150,
  media: 250,
  // «Estampado» de un sello nuevo en el Pasaporte (escala `escalaEstampado` → 1 y opacidad 0 → 1).
  estampado: 400,
  // La mascota de Bienvenida sube desde detrás de la tarjeta una sola vez (sin bucle).
  asomo: 400,
  celebracion: 600,
  // Tiempo visible de una notificación flotante (toast) antes de cerrarse sola. Nunca baja de
  // `duracionMinimaNotificacion`: con letra al 200 % o lector de pantalla se necesita tiempo para leerla.
  notificacion: 7000,
} as const;

// Piso de la notificación flotante: si se cierra sola, nunca antes de 6 s (07 §4, `Notificacion`).
export const duracionMinimaNotificacion = 6000;

// Escala inicial del «estampado» de un sello nuevo: el sello cae desde un poco más grande, como un timbre.
export const escalaEstampado = 1.3;

// Rebote del «estampado» (Fase 4b, M3): fuerza de `Easing.back` al bajar la escala; el sello pasa un poco
// por debajo de su tamaño y vuelve, como un timbre que golpea el papel.
export const reboteEstampado = 2;

// Giro inicial del «estampado» en grados: el sello cae levemente torcido y se endereza con el rebote.
export const rotacionEstampado = 12;

// Escala de un botón o tarjeta mientras se presiona (cambio instantáneo, sin animación: vale también con
// «reducir movimiento»). Se suma a `opacidad.presionado`.
export const escalaPresionado = 0.97;

// Confeti ligero de una insignia nueva (Fase 4b, M3): cantidad de piezas, lado de cada pieza (pt) y cuánto
// se alejan del centro (pt). Una sola ráfaga de `duracion.celebracion`, sin bucle.
export const confeti = {
  piezas: 12,
  tamanoPieza: 10,
  alcance: 64,
} as const;

// Brillo detrás de la marca de una insignia nueva: escala final del halo que se expande y se apaga.
export const escalaBrillo = 1.8;

// Pausa entre los dos golpes de la vibración de una insignia (ms).
export const pausaVibracion = 150;

// Corriente de la ronda del desafío (3 aciertos seguidos devuelven una gota): escala del «oleaje» del
// marcador, que crece y vuelve con rebote una sola vez (sin bucle).
export const escalaCorriente = 1.25;
