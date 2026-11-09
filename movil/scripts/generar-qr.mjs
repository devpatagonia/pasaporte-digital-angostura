// Genera los QR de PRUEBA de las 8 estaciones en docs/qr/EST-0N_PRUEBA.png.
// Cada QR contiene la URL https://pasaporte.ejemplo.cl/e/EST-0N (formato de Informe 2, 3.4); la app extrae
// el código sin abrir la URL. El dominio es un ejemplo: los QR reales se generan con el dominio definitivo.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import QRCode from 'qrcode';

const DOMINIO = 'pasaporte.ejemplo.cl';
const ESTACIONES = 8;

const aqui = dirname(fileURLToPath(import.meta.url));
const salida = resolve(aqui, '../../docs/qr');
mkdirSync(salida, { recursive: true });

const filas = [];
for (let n = 1; n <= ESTACIONES; n += 1) {
  const codigo = `EST-${String(n).padStart(2, '0')}`;
  const url = `https://${DOMINIO}/e/${codigo}`;
  const archivo = `${codigo}_PRUEBA.png`;
  await QRCode.toFile(resolve(salida, archivo), url, {
    type: 'png',
    width: 600,
    margin: 4, // zona de silencio recomendada por el estándar
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' }, // contraste máximo para lectores
  });
  filas.push(`| ${codigo} | \`${url}\` | \`${archivo}\` |`);
}

const readme = `# QR de prueba de las estaciones [PRUEBA]

Estos QR sirven para probar el lector de la app (HU04) en Expo Go. **No son los definitivos**: el dominio
\`${DOMINIO}\` es un ejemplo y no existe. Antes de imprimir los QR reales hay que definir el dominio con el centro
y regenerarlos.

Formato (Informe 2, sección 3.4): \`https://pasaporte.<dominio>/e/EST-0N\`. La app extrae el código de la URL
**sin abrirla**, así que funciona sin conexión (RN04: el código identifica un lugar, no es una credencial).

| Estación | Contenido del QR | Archivo |
|---|---|---|
${filas.join('\n')}

La estación 8 (Tour de la Energía) es guiada y no tiene desafío, pero su QR se genera igual.

## Cómo regenerarlos

Desde \`movil/\` (PowerShell):

\`\`\`powershell
npm run qr:generar
\`\`\`

Para cambiar el dominio, edita \`DOMINIO\` en \`movil/scripts/generar-qr.mjs\` y vuelve a ejecutar el comando.
Los archivos usan el sufijo \`_PRUEBA\` mientras el dominio sea de ejemplo.

## Cómo probarlos

1. Abre la app en Expo Go y toca **Escanear**.
2. Muestra el PNG en una pantalla (o imprímelo) y apunta la cámara. Debe abrir la estación en ≤ 2 s (CP-02).
3. Sin cámara, el ingreso manual acepta \`EST-03\` o \`3\` (CP-04).
`;
writeFileSync(resolve(salida, 'README.md'), readme, 'utf8');
console.log(`Generados ${ESTACIONES} QR de prueba en ${salida}`);
