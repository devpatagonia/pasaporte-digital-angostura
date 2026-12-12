# Capturas del paso 3.3 (Bienvenida y lista del Mapa)

Tomadas el 12/12/2026 en el emulador Android (1080 × 2280 px, densidad 440, unos 393 × 829 dp), Expo Go en
modo desarrollo, con el guion `infra/pruebas/capturar_pantallas.ps1`. El guion fija la rotación en vertical, cambia la
escala de letra del sistema (1,0 y 2,0) y las escalas de animación (0 = reducir movimiento) y al final deja los
ajustes del emulador como estaban.

| Archivo | Qué muestra |
|---|---|
| `01-bienvenida-letra-1.0.png` | Bienvenida con letra normal: cabe sin desplazar, mascota asomada, logo de Colbún visible |
| `01-bienvenida-orden-accesible.txt` | Orden de los elementos con texto o etiqueta según uiautomator |
| `02a`, `02b-bienvenida-letra-2.0*.png` | **No muestran la Bienvenida** (auditoría visual de la etapa 6, I5): el guion capturó la carga de Expo Go al cambiar la escala de letra y «Preparando tu pasaporte…». La Bienvenida al 200 % queda por capturar de nuevo |
| `03-bienvenida-reducir-movimiento.png` | Animaciones del sistema en 0: la mascota aparece sin la animación de entrada |
| `04a`, `04b-estaciones-letra-1.0*.png` | Mapa › Estaciones con letra normal: fila compacta con los cuatro estados (Sello obtenido, Siguiente, Pendiente, Completada) |
| `04-estaciones-orden-accesible.txt` | Orden accesible de la lista: una etiqueta por fila, «Estación N, nombre, estado» |
| `05a` a `05e-estaciones-letra-2.0.png` | Letra al 200 %: el nombre usa todo el ancho y el estado baja debajo, sin cortes |
| `06a-pasaporte-letra-1.0.png` | Pasaporte con letra normal (panal de sellos) |
| `07a` a `07d-pasaporte-letra-2.0.png` | Pasaporte al 200 %: lista de una columna con la misma fila compacta |

La visita de prueba abre EST-01, EST-04 y EST-08 con «Ingresar código». EST-08 no tiene desafío, así que queda
completada.

**Hallazgo corregido durante la prueba:** en la primera corrida, al 200 % el nombre de cada estación quedaba de dos o
tres letras de ancho junto al chip («Ci / cl / o»). Causa: `flexBasis: '100%'` se resolvía casi a 0 en el dispositivo.
Se corrigió en `HU03: fila de estación en columna con letra grande` y estas capturas son posteriores.

**Límites:**
- No hay capturas horizontales: la app está fijada en vertical (`app.json`, `"orientation": "portrait"`).
- El iPad requiere el simulador de iOS (Mac) o un iPad real.
- El orden de uiautomator no reemplaza escuchar TalkBack; esa revisión es manual.
- El botón gris con engranaje, arriba a la derecha, es la herramienta de desarrollo de Expo Go y no es parte de la app.
