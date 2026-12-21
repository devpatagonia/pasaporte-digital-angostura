# Datos y perfiles de prueba · Pasaporte Digital Visitante Angostura

Versión del 21/12/2026. Este documento no contiene contraseñas, claves de API ni el PIN real. Cada evaluador crea las
suyas al instalar el sistema (`Manual_tecnico_instalacion.md`, sección 4), y el sistema solo guarda sus hashes: Argon2id
para las contraseñas del panel y SHA-256 con sal para el PIN.

## 1. Datos de prueba incluidos en el repositorio

| Archivo | Contenido | Uso |
|---|---|---|
| `contenido/contenido_prueba.json` | Versión 3: 8 estaciones, 14 especies, 7 desafíos y 4 insignias, marcados como contenido de prueba | Pruebas automáticas de la app. El servidor lo carga con `python -m app.cargar_contenido` |
| `api/herramientas_dev/contenido_prueba_v4.json` | Versión 4 sintética | Probar la distribución de una versión nueva y RN01 (la sesión abierta conserva su versión) |
| `contenido/contenido_real.json` | Versión 106: 8 estaciones, 14 especies, 7 desafíos y 18 insignias, con fuentes citadas | Contenido que empaqueta la app. Queda pendiente de validación por el Centro |
| `contenido/banco_preguntas.csv` | 183 preguntas del quiz, cada una con su fuente | Rondas del desafío. Se carga con `npm run banco:cargar` |
| `docs/pruebas/6h/cp18.json` | 1.000 eventos sintéticos de 5 sesiones | Evidencia de CP-18: sin duplicados al reenviar |
| `docs/pruebas/6h/cp17/` | Resultados de Locust | Evidencia de CP-17: carga con 50 usuarios durante 10 minutos |
| `movil/src/pruebas/` y `api/pruebas/` | Datos que crean las propias pruebas | Jest usa SQLite en memoria. pytest usa una base `<POSTGRES_DB>_pruebas` que se limpia sola |

**Datos del visitante:** la app no pide ningún dato personal (RNF09). Para generar datos basta con recorrer estaciones en
la app, ingresando los códigos `1` a `8` o `EST-01` a `EST-08`. Los QR de las estaciones están en `docs/qr/`.

## 2. Perfiles de prueba del panel (`/admin`)

El administrador crea las cuentas. El sistema muestra una contraseña temporal **una sola vez**, y la persona la cambia en
su primer ingreso. Los correos de esta tabla son ficticios. La columna «Contraseña» indica cómo se obtiene, no el valor.

| Perfil | Correo sugerido | Contraseña | Qué puede hacer | Caso de prueba |
|---|---|---|---|---|
| Administrador | `administrador@centro-demo.cl` | La define el evaluador con `python -m app.crear_administrador` (de 12 a 128 caracteres) | Crear, desactivar y desbloquear cuentas, asignar roles, fijar el PIN de reinicio y ver la auditoría | CP-13, CU-17 |
| Editor | `editor@centro-demo.cl` | La temporal que entrega el panel | Editar el borrador: estaciones, especies, desafíos e imágenes. No puede publicar | CP-14 |
| Publicador | `publicador@centro-demo.cl` | La temporal que entrega el panel | Revisar el borrador, devolverlo con observaciones o publicarlo. No puede publicar un borrador que él mismo editó | CP-15 |
| Encargado | `encargado@centro-demo.cl` | La temporal que entrega el panel | Consultar los indicadores y exportarlos a CSV. Los grupos con menos de 5 sesiones aparecen ocultos | CP-16 |

**Reglas que se pueden comprobar con estos perfiles:**
- Tras 5 contraseñas incorrectas, la cuenta se bloquea (CP-13).
- Cada perfil ve solo su menú. Si escribe a mano una dirección que no le corresponde, el panel responde «Sin permiso».
- Toda acción queda en `registro_auditoria`, sin textos del contenido ni datos personales.

## 3. Equipo del centro (reinicio con PIN)

- El administrador define el PIN en `/admin`, sección Configuración. El PIN no se muestra ni se guarda en claro.
- En la app, el modo «Equipo del centro» se activa con `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1` en `movil/.env`.
- Tras 5 intentos fallidos, la app bloquea el reinicio durante 5 minutos (CP-19). Con el PIN correcto borra la visita local y conserva el
  contenido (CP-20).

## 4. Asistente con IA

- Requiere `GEMINI_API_KEY`, y como respaldo `OPENROUTER_API_KEY`, en `infra/.env`. Cada evaluador usa sus propias claves:
  las del equipo no se entregan.
- Sin claves, el asistente informa que no está disponible y el resto de la app funciona igual.
