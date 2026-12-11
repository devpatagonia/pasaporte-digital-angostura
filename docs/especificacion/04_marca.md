# 04 · Identidad visual

Uso autorizado de logo y colores de Colbún: ver `docs/fuentes/marca/autorizacion.md`
(autorización verbal, 17/09/2026). Paleta tomada del Manual de Normas Gráficas de Colbún (secciones 1.9 y 1.10).
Logo: `docs/fuentes/marca/COLBUN_logo.png` (PNG con transparencia, 1552 × 448 px). En la etapa 0 se copia a
`movil/assets/marca/logo.png`. No descargar otros logos ni inventar colores.
La página informativa `/e` (`infra/sitio/e/logo-colbun.png`, 384 × 111 px, 19 KB) es una copia reducida del mismo
`COLBUN_logo.png`, sin otro cambio que el tamaño (se generó con System.Drawing de Windows, a 2 veces el ancho de
mostrado, para pesar poco); no es un logo distinto.

**Logo de Angostura del Biobío y mascota del Centro:** autorizados por el encargado del centro (sección 4 de
`autorizacion.md`). Se usan en la Bienvenida: el logo del Centro arriba, sobre el cielo del fondo, y el de Colbún en
la tarjeta blanca de la misma pantalla.

**Excepción de color (Bienvenida, 11/12/2026):** el fondo ilustrado y la mascota son imágenes con colores fuera de la
paleta. Se aceptan como ilustraciones en imagen, solo decorativas y ocultas al lector de pantalla, con una regla:
**ningún texto va directo sobre ellas**; todo texto va sobre superficies de la paleta (píldora verde con texto oscuro
o tarjeta blanca). No llevan la etiqueta «ilustración provisional».

## Paleta oficial y contraste medido (WCAG, mínimo 4,5:1 para texto)

| Color | HEX | Con texto blanco | Con texto oscuro #1A1A1A | Uso permitido |
|---|---|---|---|---|
| Azul (principal) | `#3C6CB1` | 5,29 ✔ | 3,29 | Botones principales y encabezados con texto blanco |
| Gris (principal) | `#505259` | 7,80 ✔ | 2,23 | Texto secundario sobre fondo blanco |
| Verde (principal) | `#8CB740` | 2,34 ✘ | 7,43 ✔ | Fondos o insignias **con texto oscuro**; íconos |
| Naranja (principal) | `#E09B2D` | 2,36 ✘ | 7,37 ✔ | Acentos, sellos, insignias **con texto oscuro** |
| Celeste (secundario) | `#48ABDA` | 2,59 ✘ | 6,72 ✔ | Agua en el mapa, fondos con texto oscuro |
| Verde complementario | `#479E50` | 3,35 ✘ | 5,20 ✔ | Ícono de estación completada (gráfico, ≥ 3:1) |
| Verde lima | `#C4CF30` | 1,71 ✘ | 10,21 ✔ | Solo decorativo |
| Amarillo | `#F2CB27` | 1,57 ✘ | 11,06 ✔ | Solo decorativo o fondo con texto oscuro |

Regla: **nunca texto blanco sobre verde, naranja, celeste, lima o amarillo.** El estado nunca se indica solo con
color: siempre ícono + texto (RNF06).

## Tema (un solo lugar: `movil/src/tema/colores.ts`)

```ts
export const colores = {
  // Marca Colbún
  azul:        '#3C6CB1',
  verde:       '#8CB740',
  naranja:     '#E09B2D',
  gris:        '#505259',
  celeste:     '#48ABDA',
  verdeComp:   '#479E50',
  verdeLima:   '#C4CF30',
  amarillo:    '#F2CB27',

  // Roles de interfaz (las pantallas usan SOLO estos)
  primario:      '#3C6CB1',  // azul
  primarioTexto: '#FFFFFF',
  fondo:         '#FFFFFF',
  superficie:    '#F3F6F8',
  texto:         '#1A1A1A',
  textoSuave:    '#505259',  // gris
  borde:         '#C9D1D8',
  acento:        '#E09B2D',  // naranja, con texto oscuro
  agua:          '#48ABDA',  // celeste, mapa
  completada:    '#479E50',  // ícono ★ + texto «Completada»
  visitada:      '#3C6CB1',  // ícono ✓ + texto «Visitada»
  pendiente:     '#505259',  // ícono ○ + texto «Pendiente»
  error:         '#B3261E',  // no es de marca; necesario para errores legibles
} as const;
```

## Reglas
- El logo aparece en Bienvenida y en Acerca de; no en cada pantalla. Sobre fondo blanco (banda o tarjeta blanca si la pantalla tiene ilustración), con margen libre.
- Tipografía: Oswald (OFL) solo para títulos cortos y cifras; el resto, fuente del sistema (ver `07_diseno_ui.md` §3, versión 2).
- El naranja de la interfaz es **solo** `#E09B2D` y siempre con texto oscuro; no usar naranjas más intensos.
- Fondos decorativos de ilustración (cielo, cerros) se derivan de la paleta y nunca llevan texto blanco encima.
- Íconos: `@expo/vector-icons` (incluido en Expo).
- Nombre visible de la app: «Pasaporte Digital Angostura».
