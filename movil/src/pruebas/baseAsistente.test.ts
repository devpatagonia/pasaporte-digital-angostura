// El asistente responde solo con contenido/asistente/base_conocimiento.md (docs/especificacion/10_voz.md y 05_api.md).
// Si cambia la app y no se regenera la base, el asistente queda desactualizado: estas pruebas lo impiden.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const movil = resolve(__dirname, '../..');
const base = () =>
  readFileSync(resolve(movil, '../contenido/asistente/base_conocimiento.md'), 'utf8');

describe('base de conocimiento del asistente', () => {
  it('está al día con su generador (npm run asistente:base)', () => {
    expect(() =>
      execFileSync('node', ['scripts/generar-base-asistente.mjs', '--comprobar'], {
        cwd: movil,
        stdio: 'pipe',
      }),
    ).not.toThrow();
  });

  // Funciones visibles que el asistente debe saber explicar. Al agregar una función al visitante, súmala aquí y a la
  // guía de generar-base-asistente.mjs (regla de CLAUDE.md, «Registro obligatorio»).
  it.each([
    'Comenzar recorrido',
    'Ingresar código',
    'Responder desafío',
    'Gran Travesía',
    'Ver mi diploma',
    'Guía de aves del embalse',
    'Guía de servicios',
    'Guías de consulta de las estaciones',
    'Enviar ahora',
    'Borrar mis datos de este teléfono',
    'Crear mi avatar',
    'Ya tengo un pasaporte',
    'Ver mi código',
    'Respaldar ahora',
    'Borrar mi avatar de la nube',
    'Buscar en la web',
    'Conversar por voz',
    'English',
  ])('explica «%s»', (funcion) => {
    expect(base()).toContain(funcion);
  });
});
