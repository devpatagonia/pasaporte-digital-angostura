// Copia contenido/contenido_prueba.json a movil/assets/contenido/ (Metro no importa fuera de movil/).
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
const origen = resolve(aqui, '../../contenido/contenido_prueba.json');
const destino = resolve(aqui, '../assets/contenido/contenido_prueba.json');
mkdirSync(dirname(destino), { recursive: true });
copyFileSync(origen, destino);
console.log(`Copiado: ${origen} -> ${destino}`);
