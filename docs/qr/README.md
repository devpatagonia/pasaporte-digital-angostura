# QR de prueba de las estaciones [PRUEBA]

Estos QR sirven para probar el lector de la app (HU04) en Expo Go. **No son los definitivos**: el dominio
`pasaporte.ejemplo.cl` es un ejemplo y no existe. Antes de imprimir los QR reales hay que definir el dominio con el centro
y regenerarlos.

Formato (Informe 2, sección 3.4): `https://pasaporte.<dominio>/e/EST-0N`. La app extrae el código de la URL
**sin abrirla**, así que funciona sin conexión (RN04: el código identifica un lugar, no es una credencial).

| Estación | Contenido del QR | Archivo |
|---|---|---|
| EST-01 | `https://pasaporte.ejemplo.cl/e/EST-01` | `EST-01_PRUEBA.png` |
| EST-02 | `https://pasaporte.ejemplo.cl/e/EST-02` | `EST-02_PRUEBA.png` |
| EST-03 | `https://pasaporte.ejemplo.cl/e/EST-03` | `EST-03_PRUEBA.png` |
| EST-04 | `https://pasaporte.ejemplo.cl/e/EST-04` | `EST-04_PRUEBA.png` |
| EST-05 | `https://pasaporte.ejemplo.cl/e/EST-05` | `EST-05_PRUEBA.png` |
| EST-06 | `https://pasaporte.ejemplo.cl/e/EST-06` | `EST-06_PRUEBA.png` |
| EST-07 | `https://pasaporte.ejemplo.cl/e/EST-07` | `EST-07_PRUEBA.png` |
| EST-08 | `https://pasaporte.ejemplo.cl/e/EST-08` | `EST-08_PRUEBA.png` |

La estación 8 (Tour de la Energía) es guiada y no tiene desafío, pero su QR se genera igual.

## Cómo regenerarlos

Desde `movil/` (PowerShell):

```powershell
npm run qr:generar
```

Para cambiar el dominio, edita `DOMINIO` en `movil/scripts/generar-qr.mjs` y vuelve a ejecutar el comando.
Los archivos usan el sufijo `_PRUEBA` mientras el dominio sea de ejemplo.

## Cómo probarlos

1. Abre la app en Expo Go y toca **Escanear**.
2. Muestra el PNG en una pantalla (o imprímelo) y apunta la cámara. Debe abrir la estación en ≤ 2 s (CP-02).
3. Sin cámara, el ingreso manual acepta `EST-03` o `3` (CP-04).
