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
npm run contenido:copiar      # copia contenido/contenido_real.json y sus imágenes a assets/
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
   aviso «1 borrado confirmado por el servidor.» sin identificadores técnicos, su descarte con «Entendido»,
   que el contenido vigente sigue disponible para un nuevo recorrido y que la sesión y sus eventos
   desaparecieron de PostgreSQL sin filas en `registro_auditoria`.
2. **Sin conexión y recuperación:** sincroniza otra visita, activa el modo avión y confirma el
   borrado. Comprueba eliminación local inmediata y el aviso «1 borrado pendiente en el servidor.».
   Cierra a la fuerza y reabre la app en modo avión para verificar persistencia del aviso. Con
   Bienvenida abierta, recupera la conexión y comprueba la transición en vivo a «El servidor confirmó
   el borrado.» sin cerrar ni remontar la pantalla; verifica también que «Comenzar recorrido» funciona
   sin pulsar «Entendido».
3. **Accesibilidad e infraestructura:** valida Bienvenida con el aviso de borrado a 640 dp y con
   texto al 200 % en Android e iPad, comprueba anuncios con **TalkBack** y **VoiceOver** (incluidos
   avisos nuevos con el mismo contador) y revisa los registros de Caddy en ejecución contra el stack
   levantado.

## Reiniciar dispositivo del centro con PIN (HU20, CU-12, CP-19, CP-20)

Solo aplica a equipos facilitados por el centro (Informe 2, Tabla 24 y Tabla 29). La sección
**Equipo del centro → Reiniciar dispositivo** y la consulta a `GET /api/v1/configuracion-centro`
se habilitan únicamente cuando **`EXPO_PUBLIC_MODO_EQUIPO_CENTRO`** es exactamente **`1`**. Sin esa
bandera (o con `0`, `true`, ` 1`), Ajustes no muestra la sección y la app nunca descarga el hash ni
la sal del PIN.

### Prueba extremo a extremo (contra el servidor real)

Usa el mismo código de la app (Node 23.6+ con TypeScript nativo y `node:sqlite`, sin dependencias
nuevas). Lee el PIN vigente desde `E2E_PIN_CENTRO` (nunca lo imprime), descarga el hash+sal desde
la API (incluyendo `304` por `ETag`), verifica un PIN incorrecto y el correcto, sincroniza una
sesión sintética, ejecuta `reiniciarDispositivo()`, comprueba SQLite vacía, credencial borrada,
contenido intacto y la sesión sintética intacta en PostgreSQL, y al final borra solo la sesión que
creó:

```powershell
# Desde la raiz del repositorio:
.\infra\respaldar_bd.ps1
docker compose -f infra/docker-compose.yml up -d --wait
docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido

# Definir el PIN en https://<IP>/admin/configuracion y luego ejecutar:
$env:E2E_PIN_CENTRO = '<pin_configurado>'
cd movil
npm run e2e:reinicio-pin
Remove-Item Env:E2E_PIN_CENTRO
```

Termina con `E2E reinicio con PIN: TODO OK` (código de salida 0). Opcionales: `$env:E2E_URL_API`
(por omisión `http://127.0.0.1:8000`) y `$env:E2E_DOCKER`.

### Procedimiento de prueba manual CP-19 y CP-20 (verificado en Android el 2026-11-30; pendiente en iPad)

1. **Preparación y respaldo obligatorio:** desde la raíz del repositorio, respalda la base de
   desarrollo, levanta el stack (verifica que la migración `0010` esté aplicada) y carga contenido:

   ```powershell
   .\infra\respaldar_bd.ps1
   docker compose -f infra/docker-compose.yml up -d --wait
   docker compose -f infra/docker-compose.yml exec api alembic current
   docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido
   ```

2. **Configurar el PIN en el panel (`/admin/configuracion`):**
   - Inicia sesión en `https://<IP>/admin/configuracion` con una cuenta con rol **`administrador`**.
   - Define un PIN de prueba de 6 a 8 dígitos ASCII no trivial (ingresando la contraseña actual del
     administrador). Comprueba que la vista muestra la fecha y el correo que actualizó el PIN y
     nunca muestra el PIN, el hash ni la sal.
   - Verifica en la auditoría (`registro_auditoria`) la fila `cambiar_pin` sobre
     `configuracion_centro` con resultado `exito` y sin secretos.

3. **Arrancar Expo Go en modo equipo del centro (`EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1`):**
   - Primero comprueba el caso negativo: con `EXPO_PUBLIC_MODO_EQUIPO_CENTRO` ausente o en `0`,
     abre **Ajustes** y verifica que no aparece la sección «Equipo del centro».
   - Luego configura en PowerShell (o en `movil/.env`) `EXPO_PUBLIC_URL_API=http://127.0.0.1:8000`
     y `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1`, verifica los valores, detiene Metro, cierra Expo Go a la
     fuerza y reinicia limpiando la caché:

     ```powershell
     $env:EXPO_PUBLIC_URL_API = 'http://127.0.0.1:8000'
     $env:EXPO_PUBLIC_MODO_EQUIPO_CENTRO = '1'
     echo $env:EXPO_PUBLIC_URL_API
     echo $env:EXPO_PUBLIC_MODO_EQUIPO_CENTRO
     adb reverse tcp:8000 tcp:8000
     adb shell am force-stop host.exp.exponent
     cd movil
     npx expo start -c
     ```

   - Al abrir la app, el equipo descarga automáticamente el hash+sal del PIN. Si la primera apertura
     fue sin conexión, abre **Ajustes → Equipo del centro → Reiniciar dispositivo**, comprueba la
     falla cerrada (aviso sin campo de PIN) y luego, con red, toca **«Actualizar configuración
     ahora»**.

4. **CP-19 · Bloqueo por 5 fallos, cierre forzado y reloj atrasado (sin conexión):**
   - Inicia una visita, registra avance en al menos 2 estaciones y desconecta la red (modo avión o
     `adb reverse --remove tcp:8000`).
   - Abre **Ajustes → Equipo del centro → Reiniciar dispositivo**.
   - Ingresa 4 PIN incorrectos distintos: comprueba los mensajes de intentos restantes (`4`, `3`,
     `2`, `1`), que el campo queda vacío tras cada intento y que el PIN está oculto.
   - Ingresa un 5.º PIN incorrecto: comprueba el aviso de bloqueo por 5 minutos (ícono + texto) y
     que el campo y el botón «Validar PIN» quedan deshabilitados.
   - **Cierre forzado:** ejecuta `adb shell am force-stop host.exp.exponent`, reabre Expo Go y
     comprueba que el avance en las estaciones sigue 100 % intacto y que al entrar a «Reiniciar
     dispositivo» el bloqueo sigue vigente.
   - **Reloj atrasado:** en Ajustes de Android desactiva la hora automática y atrasa el reloj 10
     minutos; vuelve a abrir «Reiniciar dispositivo» y verifica que el bloqueo **no** se levanta
     (se reprograma a 5 minutos completos). Luego restaura la hora automática y espera el fin del
     bloqueo (o rota/prepara el siguiente paso una vez vencido).
   - Comprueba también que, tras validar un PIN correcto (o a medio escribirlo), pasar la app a
     segundo plano borra el PIN y exige ingresarlo de nuevo al volver.

5. **CP-20 · Reinicio exitoso con conexión y sin conexión:**
   - **Sincronización previa con consentimiento aceptado:** inicia una visita con consentimiento
     aceptado, desconecta la red (`adb reverse --remove tcp:8000` o modo avión) para evitar el autoenvío
     automático (2 s) y registra avance en 3 estaciones. Aún sin conexión, abre «Reiniciar
     dispositivo», ingresa el PIN correcto y comprueba la advertencia con el conteo de registros
     pendientes. Con el paso de pendientes a la vista, restablece la conexión
     (`adb reverse tcp:8000 tcp:8000` o quita modo avión), toca **«Sincronizar antes de reiniciar»**
     (CU-10), comprueba el paso a la confirmación final (indica qué se borra y que el contenido se
     conserva) y toca **«Confirmar reinicio»**. Verifica retorno directo a Bienvenida sin avisos de
     navegación ni `AvisoBorrado`, y que al comenzar un nuevo recorrido las 8 estaciones del
     contenido siguen disponibles.
   - **Conteos en PostgreSQL:** comprueba que la sesión sincronizada antes del reinicio y sus
     eventos, visitas e insignias siguen **intactos** en la base central (HU20 nunca envía `DELETE`):

     ```powershell
     docker compose -f infra/docker-compose.yml exec -T bd sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT uuid_sesion, creada_en, plataforma, version_app FROM sesion_visita ORDER BY creada_en DESC LIMIT 5;"'
     docker compose -f infra/docker-compose.yml exec -T bd sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT s.uuid_sesion, COUNT(DISTINCT e.uuid_evento) AS eventos, COUNT(DISTINCT v.id_estacion) AS visitas FROM sesion_visita s LEFT JOIN evento_sincronizacion e ON e.uuid_sesion = s.uuid_sesion LEFT JOIN visita_estacion v ON v.uuid_sesion = s.uuid_sesion GROUP BY s.uuid_sesion ORDER BY MAX(s.creada_en) DESC LIMIT 5;"'
     ```

   - **Sin conexión (y sin consentimiento, RN09):** repite con una visita nueva sin conexión usando
     «Reiniciar sin sincronizar», y con una visita que rechazó el envío de datos comprobando que no
     aparece «Sincronizar antes de reiniciar» y que el reinicio deja el contenido intacto.

6. **Accesibilidad (RNF06) y capturas desde la 102:**
   - Activa el tamaño de letra al máximo (200 %) en Android y recorre «Reiniciar dispositivo» con el
     teclado abierto (ingreso de PIN, bloqueo, pendientes y confirmación), verificando que no haya
     recortes ni controles tapados. (Pendiente en equipos físicos: iPad a 640 dp, TalkBack y
     VoiceOver.)
   - Guarda las capturas en `docs/capturas/etapa-6/` a partir de la numeración **102** (en commit
     propio «Capturas de la prueba manual CP-19 y CP-20»):
     - `102`: `/admin/configuracion` tras definir el PIN y fila `cambiar_pin` en auditoría.
     - `103`: Ajustes sin la bandera (sin sección «Equipo del centro») y con la bandera (`=1`).
     - `104`: CP-19 — fallos con intentos restantes y bloqueo de 5 minutos en el 5.º fallo.
     - `105`: CP-19 — persistencia del bloqueo tras cierre forzado y tras atrasar el reloj, más
       avance intacto en Mapa/Pasaporte.
     - `106`: CP-20 — aviso de pendientes con «Sincronizar antes de reiniciar» y confirmación final.
     - `107`: CP-20 — Bienvenida limpia tras reiniciar, nuevo recorrido con 8 estaciones intactas y
       conteos en PostgreSQL confirmando que la sesión sincronizada sigue intacta.
     - `108`: CP-20 sin conexión / sin consentimiento y pantalla de reinicio con texto al 200 % y
       teclado abierto.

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

## Imágenes de contenido (parte 6f, HU05, HU16, HU17, RNF12)

Las imágenes de estaciones (16:9) y especies (1:1) se empaquetan para la demo sin conexión y, al
actualizar desde el servidor, se descargan con verificación real de tamaño y SHA-256 a
`documentDirectory/imagenes/`. Las vistas nunca piden imágenes a la red: resuelven primero el
archivo local, luego el recurso empaquetado y, si no hay imagen, el respaldo visual.

### Imágenes de prueba locales (no versionadas)

Las imágenes generadas para la prueba manual viven en `docs/revisiones/imagenes_prueba_6f/` (no se
versionan en git):

- `prueba_6f_gps.jpg`: JPEG válido con metadatos EXIF y GPS ficticio; el panel la acepta y elimina
  todos los metadatos (RNF09).
- `prueba_6f_grande.jpg`: JPEG de 445 KB; el panel la rechaza con 422 por superar el tope de
  300 KB (RNF12).

### Procedimiento de prueba manual de la parte 6f (verificado en Android el 2026-12-01; pendiente en iPad)

Todos los comandos están pensados para **Windows PowerShell 5.1** (desde la raíz del repositorio).

1. **Demo v3 sin servidor (capturas `109` a `113`):**
   - Si el emulador ya tiene una versión del servidor superior instalada (por ejemplo v7), la app no
     bajará a la v3 empaquetada. Borra los datos de Expo Go antes de arrancar sin servidor:

     ```powershell
     adb shell pm clear host.exp.exponent
     adb reverse --remove-all
     cd movil
     Remove-Item Env:EXPO_PUBLIC_URL_API -ErrorAction SilentlyContinue
     npx expo start -c
     ```

   - Inicia una visita en v3 y comprueba: EST-01 con imagen empaquetada 16:9 y pie completo (`109`),
     especie con imagen 1:1 (`110`), EST-02 sin imagen (`111`), especie sin imagen con hexágono de
     respaldo (`112`) y el pie de imagen legible al 200 % de tamaño de fuente (`113`).

2. **Carga, rechazo, revisión y publicación en el panel (capturas `114` y `115`):**
   - Respalda la base de desarrollo (`.\infra\respaldar_bd.ps1`) y levanta el stack
     (`docker compose -f infra/docker-compose.yml up -d --wait`).
   - Como editor, crea un borrador (por ejemplo v8) y edita `EST-02`. Sube primero
     `docs\revisiones\imagenes_prueba_6f\prueba_6f_grande.jpg` (445 KB) y verifica el rechazo con
     motivo de tope de 300 KB (`114`).
   - Luego sube `docs\revisiones\imagenes_prueba_6f\prueba_6f_gps.jpg` con licencia, origen y texto
     alternativo marcados `[PRUEBA]` y guarda.
   - Como publicador, abre la revisión del borrador y verifica la vista previa, el texto alternativo
     y el peso saneado (`115`), y publica la versión.

3. **Endpoint público, caché, `304` y eliminación de EXIF/GPS (captura `115b`):**
   - Obtén el `sha256` publicado desde `/api/v1/versiones/<numero>/paquete` y comprueba cabeceras,
     eliminación de EXIF/GPS y `304` en Windows PowerShell 5.1 (`-UseBasicParsing` y `try/catch` en
     lugar de `-SkipHttpErrorCheck`):

     ```powershell
     $sha = '<sha256_de_la_imagen_publicada>'
     $r = Invoke-WebRequest "http://127.0.0.1:8000/api/v1/imagenes/$sha" -OutFile "$env:TEMP\img6f.jpg" -PassThru -UseBasicParsing
     $r.StatusCode; $r.Headers['Content-Type']; $r.Headers['Cache-Control']; $r.Headers['ETag']; $r.Headers['X-Content-Type-Options']
     Select-String -Path docs\revisiones\imagenes_prueba_6f\prueba_6f_gps.jpg -Pattern 'Exif' -SimpleMatch -Quiet
     Select-String -Path "$env:TEMP\img6f.jpg" -Pattern 'Exif' -SimpleMatch -Quiet
     try { (Invoke-WebRequest "http://127.0.0.1:8000/api/v1/imagenes/$sha" -UseBasicParsing -Headers @{'If-None-Match'=$r.Headers['ETag']}).StatusCode } catch { [int]$_.Exception.Response.StatusCode }
     ```

   - Resultado esperado: `200`, `image/jpeg`, `public, max-age=31536000, immutable`,
     `"<sha256>"`, `nosniff`; `Select-String` devuelve `True` en el original y `False` en el archivo
     descargado; el `try/catch` devuelve `304`.

4. **Actualización en la app y separación RN01 (capturas `116` a `118b`):**
   - Con una sesión activa iniciada en la v3, reconecta el servidor por `adb reverse` y reinicia
     Metro con `EXPO_PUBLIC_URL_API=http://127.0.0.1:8000`:

     ```powershell
     adb reverse tcp:8000 tcp:8000
     adb shell am force-stop host.exp.exponent
     $env:EXPO_PUBLIC_URL_API = 'http://127.0.0.1:8000'
     cd movil
     npx expo start -c
     ```

   - Verifica que Ajustes instala la v8 con descarga y verificación SHA-256 real (`116`).
   - Comprueba RN01: la visita iniciada en v3 sigue sin mostrar la imagen nueva en EST-02 (`117a`,
     `117b`).
   - Corta el acceso a la API (`adb reverse --remove tcp:8000`), inicia una sesión nueva (v8) y
     abre EST-02: la imagen descargada se muestra desde el archivo local sin red (`118a`, `118b`).
