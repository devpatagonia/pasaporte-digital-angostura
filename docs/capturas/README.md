# Capturas de la app

Capturas reales de la app en Expo Go, tomadas por el usuario al cerrar cada etapa. Las revisa el subagente
`auditor-visual` contra `docs/especificacion/07_diseno_ui.md` y sirven de evidencia para el informe.

## Dónde
Una carpeta por etapa: `docs/capturas/etapa-2/`, `docs/capturas/etapa-3/`, …

## Nombres
`NN-pantalla_dispositivo_letra.png`, por ejemplo:

- `01-bienvenida_android_normal.png`
- `01-bienvenida_android_max.png`
- `03-mapa_ipad_normal.png`

El número `NN` sigue el de las referencias de `docs/referencias/propuesta-gerald/` (01 bienvenida,
02 aviso, 03 mapa, 04 escanear, 05 estación, 06 pasaporte, 07 colección, 08 especie, 09 desafío, 10 ajustes).
Si una pantalla tiene varios estados, agrega una letra: `04b-escanear-reconocido_android_normal.png`.

## Qué capturar en cada etapa
- Cada pantalla nueva o modificada, en **Android** con letra **normal** y al **máximo**.
- Las mismas en **iPad**, al menos con letra normal.
- Estados importantes: vacío, error, éxito (por ejemplo, código no reconocido, sello obtenido).

## Reglas
- Sin datos personales ni notificaciones privadas visibles (recorta la barra de estado si hace falta).
- El botón de engranaje de Expo Go no cuenta como parte de la app.
- PNG o JPG, sin editar.
