# Pasaporte Digital Visitante Angostura · app móvil

App Expo (SDK 58, Expo Router, TypeScript estricto) para Android e iPad. Funciona sin conexión
(local-first) y sincroniza los eventos anónimos con el servicio central solo si el visitante acepta
el aviso de datos (RN09). Especificación en `../docs/especificacion/` y reglas de trabajo en
`../CLAUDE.md`.

Comandos para PowerShell, desde `movil/`:

```powershell
npm install
npx expo start            # abrir con Expo Go (Android o iPad)
npx tsc --noEmit          # tipos
npm run lint              # ESLint
npm run format:check      # Prettier
npm test                  # Jest (SQLite real con node:sqlite; Node 22.13 o superior)
npm run test:cobertura    # Jest con cobertura (umbral 60 % en src/dominio)
npm run migraciones:generar   # tras agregar un src/datos/migraciones/NNN_*.sql
npm run contenido:copiar      # copia contenido/contenido_prueba.json a assets/
```

## Sincronización con el servicio central (HU13)

La URL del servidor sale de la variable **`EXPO_PUBLIC_URL_API`** (Expo la incorpora al iniciar
`npx expo start`). Sin ella, o con una URL no válida, la app no usa la red: queda «sin configurar»,
se muestra como sin conexión y los eventos esperan en la cola local.

1. Copia `.env.ejemplo` a `.env` (el `.env` no se sube a git):

   ```powershell
   Copy-Item .env.ejemplo .env
   ```

2. En desarrollo, con el servidor en Docker en este PC (ver `../api/README.md`):

   ```powershell
   docker compose -f ..\infra\docker-compose.yml up -d --wait
   docker compose -f ..\infra\docker-compose.yml exec api python -m app.cargar_contenido
   ```

3. Con el teléfono Android conectado por USB, redirige su puerto 8000 al del PC. Así el teléfono
   llega al servidor en `http://127.0.0.1:8000`, que es el valor de `.env.ejemplo`:

   ```powershell
   adb reverse tcp:8000 tcp:8000
   npx expo start --clear
   ```

   (`--clear` hace que Expo vuelva a leer `.env`. El iPad no tiene `adb reverse`; en ese caso usa la
   IP del PC en la red local con HTTPS a través de Caddy, p. ej.
   `EXPO_PUBLIC_URL_API=https://192.168.1.20`, con el certificado raíz de Caddy instalado y de confianza
   en el iPad. La API ya no se publica en la red local (solo en `127.0.0.1:8000`). Pasos en
   `infra/README.md`.)

Cómo funciona (detalle en `src/sincronizacion/sincronizador.ts`):

- Solo se registran sesiones y se suben eventos con consentimiento aceptado. La app genera el
  token para ese envío.
- El token de la sesión (32 bytes aleatorios en base64url, 43 caracteres) se genera en la app y se
  guarda solo en `expo-secure-store`. Nunca va a SQLite, a logs ni a pantallas.
- La sesión se registra una vez (`POST /api/v1/sesiones`, con plataforma y versión de la app). Luego
  se envían lotes de hasta 200 eventos (`POST /api/v1/eventos`). Cada evento queda `confirmado` o
  `rechazado` según la respuesta. HU14 elimina todos los eventos de la visita que se borra.
- Ante una red caída, un tiempo agotado o un 5xx, se reintenta con espera creciente: 5 s, 10 s,
  20 s… hasta 5 min. Ante 401, 409, 413 o 422 la sincronización se detiene (estado
  `error_permanente`) hasta reabrir la app o tocar «Enviar ahora».
- Disparadores: al abrir la app, al volver a primer plano, ~2 s después de cada acción y «Enviar
  ahora».
- La interfaz lee el estado con `useSincronizacion()` (`src/sincronizacion/useSincronizacion.ts`).

### Prueba extremo a extremo (contra el servidor real)

Usa el mismo código de la app (Node con TypeScript nativo, Node 23.6 o superior; sin dependencias
extra). Arma una sesión con eventos, los envía **dos veces** y comprueba en PostgreSQL que no se
duplicaron:

```powershell
docker compose -f ..\infra\docker-compose.yml up -d --wait
docker compose -f ..\infra\docker-compose.yml exec api python -m app.cargar_contenido
npm run e2e:sincronizacion
```

Termina con `E2E sincronizacion: TODO OK` (código de salida 0). Opcionales: `$env:E2E_URL_API`
(por omisión `http://127.0.0.1:8000`) y `$env:E2E_DOCKER` (ruta de `docker.exe` si no está en el
PATH).

## Borrar mis datos (HU14, CP-12)

En una visita activa, abre **Ajustes → Privacidad → Borrar mis datos de este teléfono** y confirma.
La app elimina el avance local y vuelve a Bienvenida. En SQLite se conserva la versión vigente del
contenido y toda versión anterior referenciada por visitas restantes, purgando únicamente las
versiones anteriores que queden sin uso (`purgarVersionesSinUso`, RN01).

Si hubo un posible envío, el teléfono conserva la solicitud (`borrado_pendiente`) y su credencial
original en `expo-secure-store` hasta completar el borrado central (`DELETE /api/v1/sesiones/{uuid}`).
Sin conexión, la solicitud queda pendiente y se reintenta al abrir la app, al volver a primer plano
o al vencer la espera creciente (`Retry-After` ante 429). Ante un posible despacho de registro sin
confirmación, tras el primer 204 programa una reconfirmación a los 5 minutos antes de retirar el
token. El plazo de 7 días de RNF09 se cuenta desde que el servidor recibe la solicitud.

Bienvenida muestra un resumen que distingue simultáneamente solicitudes fallidas, pendientes y
confirmadas (tabla `aviso_borrado`, migración 008), sin mostrar UUID, tokens, cotas ni códigos HTTP.
Tanto los fallos como las confirmaciones permanecen visibles —incluso ante confirmaciones
posteriores, nuevos borrados locales, nuevas visitas o cierres de la app— hasta que el visitante
pulsa **«Entendido»**, que descarta solo las cotas finalizadas mostradas sin afectar pendientes ni
resultados nuevos. Los avisos no bloquean «Comenzar recorrido». Limitaciones y riesgos aceptados
(respaldos anteriores al borrado, ventana de entrega tardía de 5 min, clave con UUID en SecureStore /
Logcat de Android, 204 frente a 401 y comprobación indirecta de pantalla activa en Bienvenida): ver
`../docs/especificacion/05_api.md` y `../docs/especificacion/06_flujo_trabajo.md`.

### Procedimiento de prueba manual CP-12 (verificado en Android el 2026-11-29; pendiente en iPad)

1. **Con conexión:** inicia una visita con consentimiento aceptado, registra al menos una estación y
   verifica en Ajustes que quedó sincronizada («Al día»). En Privacidad, toca «Borrar mis datos de
   este teléfono» y comprueba que «Cancelar» conserva el avance; repite y confirma «Borrar esta
   visita». Verifica vuelta a Bienvenida, que el botón Atrás no regresa al recorrido borrado, el
   aviso «El servidor confirmó el borrado.» sin identificadores técnicos, su descarte con «Entendido»,
   que el contenido vigente sigue disponible para un nuevo recorrido y que la sesión y sus eventos
   desaparecieron de PostgreSQL sin filas en `registro_auditoria`.
2. **Sin conexión y recuperación:** sincroniza otra visita, activa el modo avión y confirma el
   borrado. Comprueba eliminación local inmediata y el aviso «Borrado en el servidor pendiente.».
   Cierra a la fuerza y reabre la app en modo avión para verificar persistencia del aviso. Con
   Bienvenida abierta, recupera la conexión y comprueba la transición en vivo a «El servidor confirmó
   el borrado.» sin cerrar ni remontar la pantalla; verifica también que «Comenzar recorrido» funciona
   sin pulsar «Entendido».
3. **Accesibilidad e infraestructura:** valida Bienvenida con el aviso de borrado a 640 dp y con
   texto al 200 % en Android e iPad, comprueba anuncios con **TalkBack** y **VoiceOver** (incluidos
   avisos nuevos con el mismo contador) y revisa los registros de Caddy en ejecución contra el stack
   levantado.

## Contenido nuevo desde el servicio central (parte 5c)

Con la misma `EXPO_PUBLIC_URL_API`, la app consulta `GET /api/v1/version-vigente` al abrirse y al
volver a primer plano (como mucho una vez por hora). Si el servidor publica un número mayor que el
instalado, descarga el paquete, comprueba tamaño y SHA-256, lo valida igual que el contenido
empaquetado y lo instala en una transacción. La sesión en curso sigue con su versión (RN01); la
siguiente sesión usa la nueva. Si algo falla, no se instala nada y se reintenta en la próxima
apertura o vuelta a primer plano. Estas peticiones no llevan token ni datos del visitante, así que
no requieren consentimiento. La interfaz usa `useActualizacionContenido()`
(`src/actualizacion/useActualizacionContenido.ts`). Detalle en
`../docs/especificacion/02_datos_locales.md`, «Actualización de contenido desde el servidor».
