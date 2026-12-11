# HU19 · Análisis de accesibilidad (paso 2.1, 11/12/2026)

Revisión de solo lectura de `movil/src/app/` y `movil/src/ui/` (agente `disenador-ui`), con los textos de
`contenido_real.json`. No hay problemas graves comprobados en el código. Todo el texto cumple 4,5:1, los táctiles
miden 44 o más, los controles tienen rol y etiqueta, y ningún estado depende solo del color.

## Menores comprobados en el código

| # | Dónde | Problema | Corrección | Costo |
|---|---|---|---|---|
| 1 | `ui/OpcionDesafio.tsx:55` | Borde de la opción sin elegir 1,54:1 (menos de 3:1) | Usar el color `pendiente` | S |
| 2 | `ui/VistaDesafio.tsx:170`, `ui/AvisoLogros.tsx:50`, `ui/AvisoEstacionPendiente.tsx:33` | Android anuncia dos veces | Anuncio explícito solo en iOS | S |
| 3 | `ui/BotonHex.tsx:30` | Con dos líneas al 200 %, ícono y flechas salen de la forma | Limitar la punta | S |
| 4 | `tema/colores.test.ts` | Falta probar `textoSuave` sobre `cieloClaro` (6,97) | Agregar el par | S |
| 5 | `api/app/contenido_campos.py:118`, `contenido_completitud.py:62` | «X es obligatorio» sin concordancia de género | «Complete «X».» y ajustar 3 pruebas | S |
| 6 | `api/app/contenido_campos.py:247-278` | Etiquetas del error distintas de las del formulario | Igualarlas | S |
| 7 | `ui/Titulo.tsx:60`, `ui/BarraPestanas.tsx:93` | Títulos Oswald (1,5×) y pestañas (1,3×) no llegan al 200 % | Documentar como excepción en el informe | S |

S = menos de 30 minutos.

## Solo se puede confirmar en el teléfono

1. **Escáner al 200 % (podría ser grave):** el aviso «Código no reconocido» (CP-03) podría cortarse por arriba.
2. Colección a 1,15×: palabras largas al límite en dos columnas.
3. Mapa: el pie fijo con aviso y botón podría tapar la pantalla al 200 %.
4. Pasaporte: «COMPLETADA» se reduce a unos 10 pt en teléfonos angostos.
5. TalkBack: anuncios dobles y orden de lectura Bienvenida, Estación, Desafío.

Capturas sugeridas (letra normal y 200 %): Escanear con código no reconocido, EST-04 y EST-06, ficha del ciprés,
Colección, desafío con respuesta incorrecta, Mapa con aviso pendiente, Pasaporte y Bienvenida.
