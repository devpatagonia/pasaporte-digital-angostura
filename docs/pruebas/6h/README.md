# Pruebas de la parte 6h

## Decisiones del guía (6h)

- **D1:** Entorno aislado: Compose pasaporte-6h con PostgreSQL, volumen y puertos propios, sin el
  .env de desarrollo; verificar `current_database()` con la conexión de la API antes de migrar o
  sembrar; al terminar, stop; eliminar contenedores o volúmenes requiere autorización por nombre.
- **D2:** Herramientas (locust, pip-audit, mypy) en contenedor, fijas en
  `api/requirements-herramientas.txt`, fuera de `requirements.txt` y de la imagen de la API.
- **D3 (CP-17, carga de la API):**
  - **Objetivo:** RNF03, KPI-08 (`(5xx + timeouts) / solicitudes totales < 1 %`, un `1,00 %` falla)
    y KPI-09 (`p95` de lecturas `<= 2000 ms`).
  - **Entorno:** stack `pasaporte-6h`, por HTTPS a través de Caddy con la CA local de confianza.
    Nunca la base de desarrollo.
  - **Mezcla fija (solo lecturas, sin `POST /eventos`):** 50 % `GET /api/v1/version-vigente`,
    25 % `GET /api/v1/versiones/{n}/paquete` de la versión vigente (`n` se obtiene una vez al
    iniciar cada usuario), y 25 % `GET /api/v1/imagenes/{sha256}`, alternando por igual entre las
    imágenes del manifiesto de esa versión (50/50 cuando hay dos).
  - **Respuestas:** todas deben responder `200`, sin `If-None-Match` ni otras cabeceras
    condicionales. Cualquier `404` invalida la corrida.
  - **Usuarios y ritmo:** 50 usuarios, `spawn-rate` de `5/s` (rampa de 10 s) y `constant_pacing(5)`
    (una solicitud por usuario cada 5 s de inicio a inicio, unas `10 solicitudes/s` en total).
  - **Duración:** `600 s` completos con los 50 usuarios activos, usando `--reset-stats` (las
    estadísticas se reinician al terminar la rampa) y `--run-time 610s` (`10 s` de rampa + `600 s`
    de medición).
  - **Timeout de cliente:** `10 s` por petición; un timeout cuenta como timeout en KPI-08.
  - **Reporte:** solicitudes efectivas y cadencia real alcanzada (si no se sostienen unas
    `10 solicitudes/s`, la corrida no vale), `p95` global y por ruta (sin promediar percentiles),
    `5xx`, `timeouts` y otros errores, KPI-08 y KPI-09 con veredicto, y CPU, RAM y núcleos de
    Docker.
  - **Prueba de estrés:** fuera de la parte 6h (reservada para la candidata).
- **D4:** CP-18: 5 sesiones sintéticas, 5 lotes de 200 = 1000 eventos lógicos, fallas controladas
  (envío cortado y respuesta exitosa descartada), reenvío de pendientes y repetición de un lote
  confirmado; aprobación por igualdad exacta de conjuntos de UUID generados, confirmados y
  persistidos, 1000 filas, cero rechazados, sin filas extra.
- **D5:** Auditorías con `infra/pruebas/auditar_dependencias.ps1` (pip-audit runtime y dev, npm
  completo y `--omit=dev`, umbral high); sin `npm audit fix`; los hallazgos se presentan al guía
  antes de corregir. Criterio: parche dentro de la misma mayor con override, probado en el emulador
  ("a" y "r"); si no existe, rompe la CLI o exige mayor, riesgo aceptado con evidencia de ausencia
  en el bundle.
- **D6:** mypy: medición sobre `api/app/` (`check_untyped_defs`, `warn_unused_ignores`); 27 errores
  como línea base para el hardening posterior a la etapa 6.
- **D7:** RNF02: `EXPO_PUBLIC_MEDIR_RNF02=1` habilita el marcador con `__DEV__` falso; medición con
  `--no-dev --minify` en el emulador; serie de aceptación de 30 aperturas de estaciones no visitadas
  con la app ya abierta; series de diagnóstico de 30 con proceso recién iniciado y 30 reaperturas;
  p95 por rango más próximo (valor 29 de 30), mediana, máximo y cantidad sobre 2000 ms; nada se
  descarta. Dispositivo físico e iPad, pendientes.
- **D8:** Evidencia versionada en `docs/pruebas/6h/` sin tokens ni datos personales; resumen en 06;
  se repite sobre la candidata.

## Entorno local

Desde la raíz del repositorio, con Docker Desktop iniciado y `docker` en PATH:

```powershell
if (!(Test-Path infra/.env.6h)) { Copy-Item infra/.env.6h.ejemplo infra/.env.6h }
$compose6h = @('compose', '-p', 'pasaporte-6h', '--env-file', 'infra/.env.6h',
    '-f', 'infra/docker-compose.pruebas.yml', '--profile', 'herramientas')
docker @compose6h up -d --build --wait
docker @compose6h ps
```

El proyecto tiene sus propios volúmenes. PostgreSQL queda en la red de Compose. La API escucha en
`127.0.0.1:18000` y Caddy en `127.0.0.1:18443`. La API comprueba `pasaporte_pruebas` con su motor
antes de migrar y publica el contenido `[PRUEBA]` del repositorio, que incluye dos imágenes sintéticas.
El arranque se puede repetir con el mismo paquete. Si se modifica el contenido, se requiere un
número de versión nuevo.

Para verificar HTTPS desde Windows, copiar solo la raíz pública de Caddy a un archivo temporal y
usarla para validar el certificado del sitio `caddy`:

```powershell
$ca6h = Join-Path $env:TEMP 'pasaporte-6h-ca.crt'
docker @compose6h cp caddy:/data/caddy/pki/authorities/local/root.crt $ca6h
curl.exe --fail --ssl-revoke-best-effort --cacert $ca6h --resolve caddy:18443:127.0.0.1 https://caddy:18443/api/v1/version-vigente
```

Schannel usa `--ssl-revoke-best-effort` porque la CA local no publica una lista de revocación.
El comando valida la cadena y el nombre del sitio. Mantener la raíz fuera del repositorio.
Al terminar, usar `docker @compose6h stop`.

## Herramientas

`auditar_dependencias.ps1` ejecuta las dos auditorías de Python en el contenedor de herramientas
y las dos de npm con el lockfile de `movil/` desde Windows. Usar una carpeta de salida nueva por
corrida. El código 0 indica que los cuatro comandos informaron éxito, el 1 indica hallazgos
según el umbral de cada herramienta y el 2 indica que faltó un informe válido. En pip-audit
cualquier hallazgo requiere revisar su severidad publicada. En npm el umbral de salida es alto
y el JSON incluye también los niveles inferiores.

```powershell
.\infra\pruebas\auditar_dependencias.ps1 -DirectorioSalida docs/pruebas/6h/nueva-corrida
docker @compose6h exec -T herramientas mypy --python-version 3.13 --check-untyped-defs --warn-unused-ignores --show-error-codes --cache-dir=/dev/null app/
```

Repetir las pruebas de aceptación sobre la candidata etiquetada.

## Resultados de T1

Corrida del 1 de diciembre de 2026, sobre la aplicación del corte `aa17fc2`.
Docker 29.8.1, Compose 5.5.1, Python 3.13.18, npm 11.13.0, pip-audit 2.10.0 y mypy 1.20.2.

- [Entorno y humo HTTPS](entorno.json). La guardia verificó la base, rechazó una configuración
  incorrecta y la segunda carga conservó la versión publicada. Las dos imágenes respondieron 200
  con el tipo y tamaño del manifiesto.
- [pip-audit de ejecución](pip-runtime.json) y [de desarrollo](pip-dev.json). Cero avisos conocidos
  en 31 y 39 dependencias, respectivamente.
- [Árbol npm completo](npm-completo.json). 26 moderadas, una alta y una crítica. El aviso alto
  corresponde a `zod@3.25.76` (GHSA-mrhx-c7xc-m3w5).
- [Árbol npm sin dependencias de desarrollo](npm-runtime.json). 21 moderadas y una crítica.
  Ambos alcances reportaron `cross-spawn@7.0.6` como crítica (GHSA-ghv9-86vm-4v8m).
- [mypy sobre app/](mypy.txt). 27 errores en 7 archivos, 43 archivos analizados.

### Desglose de mypy

- Por módulo, `cargar_contenido.py` (19), `errores.py` (3), y uno en cada uno de
  `auditoria.py`, `imagenes.py`, `modelos.py`, `panel/vistas.py` y `servicio_eventos.py`.
- Por código, `attr-defined` (16), `arg-type` (5), `return-value` (3), `assignment` (1),
  `import-untyped` (1) y `misc` (1). El aviso de tipos importados corresponde a WTForms.

### Revisión de los avisos de npm

Se ejecutó `npm ls zod cross-spawn --all` desde `movil/`. Estas cadenas llegan a las versiones
informadas por la auditoría inicial:

- `eslint-config-expo → eslint-plugin-react-hooks → zod@3.25.76`, también a través de
  `zod-validation-error` en ese mismo plugin.
- `expo → @expo/cli → @react-native/dev-middleware → @react-native/debugger-shell → cross-spawn@7.0.6`
  y `expo-splash-screen → @expo/image-utils → @expo/spawn-async → cross-spawn@7.0.6`.
  En desarrollo también llegan desde `eslint`, `jest → @jest/core → jest-changed-files → execa` y
  `jest-expo → babel-jest → babel-plugin-istanbul → test-exclude → glob → foreground-child`.

El [JSON inicial](npm-completo.json) informa para `zod` el rango `<4.6.6` y el vector
`CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H` (7,5). El aviso describe agotamiento de memoria
durante la validación de colecciones. La versión corregida es 4.6.6. El guía acepta el riesgo en
el entorno de herramientas porque pasar de 3 a 4 exige una versión mayor y el módulo está ausente
del bundle de Android. [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)

Para `cross-spawn` el JSON informa `>=7.0.0 <7.1.0` y deja el vector en `null`. El aviso del
proyecto describe inyección de comandos al invocar archivos por lotes en Windows. El registro
público aporta el vector
`CVSS:4.0/AV:N/AC:H/AT:P/PR:N/UI:N/VC:H/VI:H/VA:H/SC:N/SI:N/SA:N` (9,2) y confirma 7.1.0
como versión corregida en la rama instalada. [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)

Se ejecutó `npx expo export --platform android --output-dir <directorio-temporal> --dump-sourcemap`
antes del override. Metro compiló 1.550 módulos. La búsqueda por nombre de segmento en las
1.479 entradas `sources` del mapa Hermes encontró cero para `zod` y cero para `cross-spawn`.
El mapa incluyó la pantalla de bienvenida y el export se mantuvo fuera del repositorio.

El override de `cross-spawn@7.1.0` eliminó el aviso crítico durante la segunda auditoría.
El árbol completo registró 27 moderadas y dos altas (`zod` y `ws`). El árbol sin dependencias
de desarrollo registró 22 moderadas y una alta (`ws`).
[Completo después del override](npm-despues/npm-completo.json) · [Sin desarrollo](npm-despues/npm-runtime.json)

**Riesgo aceptado de `cross-spawn` (GHSA-ghv9-86vm-4v8m).** El guía verificó que, con
`7.1.0`, al presionar `a` en la CLI de Expo SDK 58 en Windows, Expo Go abría el proyecto
con `Cannot find native module 'ExpoCrypto'`. Abrir manualmente `exp://127.0.0.1:8081`
en Expo Go sí funcionó. El cambio de escapado también impidió que `expo lint` resolviera
`npx`. Se retiró el override y el lock volvió a `7.0.6`. El paquete se usa en las cadenas
de herramientas de desarrollo y compilación descritas arriba, incluida `@expo/cli`, y estuvo
ausente de las 1.479 fuentes del bundle Android. El alcance `--omit=dev` lo detecta por
las cadenas que parten de dependencias de Expo. Reevaluar cuando Expo publique una versión
de la CLI compatible con la corrección. [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m)

**Aviso alto de `ws` corregido (GHSA-37g9-w4hg-h9qr, CVE-2026-140009).** El aviso describe agotamiento
de memoria por acumulación de respuestas Pong automáticas. El JSON informa
`CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H` (7,5). Los rangos afectados en este
proyecto eran `>=7.0.0 <7.5.14` y `>=8.0.0 <8.23.0`, con correcciones en las mismas
versiones mayores (**7.5.14** y **8.23.0**). [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)

Antes del parche, `npm ls ws --all` mostró estas cadenas:

- `ws@7.5.13` por `expo → @expo/cli → @react-native/dev-middleware` y
  `expo → @expo/metro → metro`.
- `ws@7.5.13` por `react-native → react-devtools-core`, también directo de `react-native`,
  y por `react-native-worklets → @react-native/metro-config → metro-config → metro`.
- `ws@8.22.1` por `expo → @expo/cli`, también mediante `@expo/ws-tunnel`.
- `ws@8.22.0` por `jest-expo → jest-environment-jsdom → jsdom`.

El export Android tras la reversión compiló 1.550 módulos. El mapa Hermes volvió a tener
1.479 fuentes y registró cero rutas con el paquete npm `ws`, cero con `cross-spawn`
y cero con `zod`. El export y el mapa quedaron en un directorio temporal fuera del repositorio.

La auditoría posterior a la reversión informó 27 moderadas, dos altas (`ws` y `zod`) y una
crítica (`cross-spawn`) en el árbol completo. Con `--omit=dev` informó 22 moderadas, una alta
(`ws`) y una crítica (`cross-spawn`). Con `7.0.6` volvió a pasar `npm run lint` con el comando
original `expo lint`. [Completo tras la reversión](npm-tras-reversion/npm-completo.json) · [Sin desarrollo](npm-tras-reversion/npm-runtime.json)

El 2 de diciembre de 2026 se fijaron `ws@7.x` en **7.5.14** y `ws@8.x` en **8.23.0** mediante
`overrides` en `movil/package.json` (`e3bad9c`). `npm ls ws --all` confirmó todas las cadenas
resueltas a `7.5.14` y `8.23.0`. En el emulador Android, el lanzamiento con `a` y la recarga con
`r` en la CLI de Expo funcionaron correctamente; también pasaron Prettier, TypeScript, `expo lint`
y la suite completa de Jest (70/70 suites, 1.143 pruebas en 97,399 s). Al repetir las auditorías
con npm 11.13.0, `ws` quedó eliminado de ambos alcances: el árbol completo registró 27 moderadas,
una alta (`zod`) y una crítica (`cross-spawn`), y el árbol con `--omit=dev` registró 22 moderadas,
cero altas y una crítica (`cross-spawn`). [Completo tras corregir ws](npm-tras-ws/npm-completo.json) · [Sin desarrollo](npm-tras-ws/npm-runtime.json)

### Suites completas

La suite de servidor se ejecutó en el proyecto de desarrollo después de un respaldo verificado
con `pg_restore` y SHA-256. El stack de 6h estuvo detenido. La conexión de la suite fue
`bd:5432`, con `current_database() = pasaporte_pruebas`.

```text
1183 passed, 2 skipped in 721.29s (0:12:01)
```

Las dos omisiones son las mediciones optativas de indicadores y Argon2. Prettier, TypeScript
y ESLint pasaron con el override. Jest terminó con:

```text
Test Suites: 70 passed, 70 total
Tests:       1143 passed, 1143 total
Snapshots:   0 total
Time:        204.167 s
Ran all test suites.
```

Expo Go 58.0.5 mostró el mapa y el avance de la visita existente en el emulador Android con
`expo start --go --localhost --no-dev --minify`. La primera apertura en modo desarrollo
reportó un error de `ExpoCrypto`. El arranque minificado permitió completar la comprobación
sin actualizar Expo Go ni alterar los datos de la visita.

## T2 · CP-18, integridad con cortes y reintentos

Con el stack de 6h iniciado, copiar la raíz pública de Caddy a un archivo temporal como en
el procedimiento del entorno. Los comandos usan las variables `$compose6h` y `$ca6h` de esa
sección:

```powershell
docker @compose6h cp infra/pruebas/cp18.py herramientas:/tmp/cp18.py
docker @compose6h cp $ca6h herramientas:/tmp/pasaporte-6h-ca.crt
docker @compose6h exec -T -e PYTHONPATH=/srv/api herramientas python /tmp/cp18.py --ca /tmp/pasaporte-6h-ca.crt
docker @compose6h stop
```

El guion abre cinco sesiones sintéticas con consentimiento simulado, fija la versión vigente
y genera 200 eventos por sesión. El primer lote abre TLS y cierra la conexión antes de enviar
la petición. El cliente descarta la respuesta HTTP 200 del segundo lote antes de leer las
confirmaciones. Luego entrega tres lotes, reintenta los dos pendientes y reenvía el tercer
lote ya confirmado. Cada reenvío conserva los UUID, las cargas y las fechas originales.

El 1 de diciembre de 2026, PostgreSQL mostró cero filas tras el primer corte y 200 aceptadas
tras la respuesta descartada. Los conjuntos de UUID generados, confirmados y persistidos
coincidieron exactamente (1.000 cada uno). Hubo cinco visitas, 995 respuestas, cinco primeros
intentos y cero insignias. El último reenvío no alteró las filas de las sesiones de la prueba.
Se registraron ocho intentos de transporte de lotes y siete POST de eventos entregados.
Resultado **aprobado**, KPI-06 **100 %**. Los registros de la prueba se conservan en el volumen
aislado. [Evidencia de conciliación](cp18.json)

Con el stack de 6h detenido y un respaldo verificado, se repitió pytest completo en
`bd:5432` con `current_database() = pasaporte_pruebas`. Jest también se repitió.

```text
1183 passed, 2 skipped in 554.90s (0:09:14)

Test Suites: 70 passed, 70 total
Tests:       1143 passed, 1143 total
Snapshots:   0 total
Time:        155.029 s, estimated 200 s
Ran all test suites.
```

## T3 · CP-17, carga de la API (RNF03)

El escenario de solo lecturas está en `infra/pruebas/cp17_locust.py` y aplica D3 con semilla fija
`CP17_SEMILLA=20261202`, `constant_pacing(5)`, `timeout=10 s`, `--reset-stats` al completar la
rampa de `10 s` (`50` usuarios a `5/s`) y `--run-time 610s` (`600 s` efectivos con los `50`
usuarios activos). Al iniciar cada usuario (`on_start`), consulta una vez la versión vigente y su
manifiesto en una sesión aparte para fijar `n` y alternar equitativamente (50/50) entre las
imágenes sin distorsionar las proporciones 50/25/25.

Con el stack de 6h iniciado y `$ca6h` copiado como en la sección de entorno:

```powershell
docker @compose6h cp infra/pruebas/cp17_locust.py herramientas:/tmp/cp17_locust.py
docker @compose6h cp $ca6h herramientas:/tmp/pasaporte-6h-ca.crt
docker @compose6h exec -T -e PYTHONPATH=/srv/api herramientas python /tmp/cp17_locust.py --humo --ca /tmp/pasaporte-6h-ca.crt
docker @compose6h exec -T herramientas mkdir -p /tmp/cp17
docker @compose6h exec -T `
    -e CP17_CA=/tmp/pasaporte-6h-ca.crt `
    -e CP17_SEMILLA=20261202 `
    -e CP17_RESUMEN=/tmp/cp17/resumen.json `
    herramientas locust -f /tmp/cp17_locust.py --headless `
    --host https://caddy -u 50 -r 5 --run-time 610s --reset-stats `
    --csv /tmp/cp17/cp17 --csv-full-history --html /tmp/cp17/cp17.html
New-Item -ItemType Directory -Path docs/pruebas/6h/cp17 -Force | Out-Null
docker @compose6h cp herramientas:/tmp/cp17/. docs/pruebas/6h/cp17/
docker @compose6h stop
```

### Resultados de T3 (02-12-2026)

- **Recursos de Docker y entorno:** Docker Desktop `29.8.1` (WSL2, kernel
  `6.18.58.1-microsoft-standard-WSL2`), CPU `Intel(R) Core(TM) i5-10300H @ 2.50GHz`, `8` núcleos y
  `12.454.625.280` bytes (`11,60 GiB`) de RAM asignados a Docker (sin límites individuales por
  contenedor en `infra/docker-compose.pruebas.yml`). Generador: Locust `2.43.3` sobre Python
  `3.13.18` en `pasaporte-6h-herramientas-1`, por HTTPS vía Caddy con CA local hacia
  `pasaporte_pruebas` (semilla `20261202`).
- **Humo previo ([humo.json](cp17/humo.json)):** `200` en `/api/v1/salud` (`estado=ok`,
  `base_datos=ok`), `/api/v1/version-vigente` (versión `3`, `12.145` bytes),
  `/api/v1/versiones/3/paquete` (`[PRUEBA]`, `2` imágenes en manifiesto) y ambas rutas
  `/api/v1/imagenes/{sha256}` (`7.062` y `8.393` bytes, `image/png`, SHA-256 verificado, cero `404`).
- **Corrida única válida:** `600,53 s` efectivos tras la rampa de `10 s` (`--reset-stats` aplicado
  al completar los `50` usuarios). Solicitudes efectivas al cierre: `6.010` (`6.000` en el último
  corte de `cp17_stats.csv` antes de drenar `10` peticiones en vuelo al cierre), todas `200`.
  Cadencia real alcanzada: **`10,01 solicitudes/s`** (`10,02 req/s` reportados por Locust),
  sosteniendo el objetivo de `10 solicitudes/s`.
- **Latencias y mezcla (`p95` sin promediar percentiles):**

| Ruta | Solicitudes | Proporción | Mediana | Promedio | p95 | p99 | Máx. |
|---|---:|---:|---:|---:|---:|---:|---:|
| `GET /api/v1/version-vigente` | 2.959 | 49,23 % | 48 ms | 49,06 ms | **73 ms** | 91 ms | 161,03 ms |
| `GET /api/v1/versiones/{n}/paquete` | 1.522 | 25,32 % | 54 ms | 55,15 ms | **78 ms** | 99 ms | 151,04 ms |
| `GET /api/v1/imagenes/{sha256}` | 1.529 | 25,44 % | 59 ms | 59,71 ms | **83 ms** | 110 ms | 163,47 ms |
| **Global (Aggregated)** | **6.010** | **100 %** | **52 ms** | **53,31 ms** | **78 ms** | **96 ms** | **163,47 ms** |

- Alternancia de imágenes del manifiesto tras el reinicio de estadísticas: `768` (`50,29 %`) y
  `759` (`49,71 %`); dos solicitudes iniciaron justo antes del reinicio y terminaron después.
- **Errores:** `0` respuestas `5xx`, `0` timeouts (`timeout=10 s`), `0` respuestas `404`, `0`
  otros errores y `0` excepciones.
- **Veredicto:** **KPI-08 = `0,00 %`** (`< 1 %`, **aprobado**); **KPI-09 = `78 ms`**
  (`<= 2.000 ms`, **aprobado**); **CP-17 aprobado**. El stack `pasaporte-6h` se detuvo al concluir
  con `docker compose ... stop` sin borrar volúmenes ni contenedores.
- **Salvedad:** Locust y el servidor corrieron en el mismo equipo, sin red real; el resultado mide
  la capacidad de API, Caddy y PostgreSQL en ese hardware, no la latencia percibida en el wifi del
  centro. Se repite sobre la candidata.
- **Evidencia:** [resumen.json](cp17/resumen.json) · [cp17_stats.csv](cp17/cp17_stats.csv) ·
  [cp17_stats_history.csv](cp17/cp17_stats_history.csv) · [cp17_failures.csv](cp17/cp17_failures.csv) ·
  [cp17_exceptions.csv](cp17/cp17_exceptions.csv) · [cp17.html](cp17/cp17.html)

## T4 · RNF02, apertura de estación desde lectura (D7)

El marcador `[RNF02]` se habilita en modo producción (`__DEV__ === false`) únicamente cuando
`EXPO_PUBLIC_MEDIR_RNF02=1` está presente al empaquetar Metro (`movil/src/estado/medicionRnf02.ts`).
Emite solo el código de la estación, los milisegundos y una etiqueta de serie segura si se fija
`EXPO_PUBLIC_SERIE_RNF02` (por ejemplo `[RNF02] EST-01: 84 ms serie=aceptacion`), sin datos
personales ni identificadores de sesión (RNF09).

### 1. Arrancar la app en modo producción en el emulador

**Caché de Expo Go.** Con `--no-dev`, Expo Go guarda el bundle con la clave fija `"bundle"` y lo
reutiliza aunque se haga `force-stop` o `expo start -c`. Sin borrar su almacenamiento, el emulador
puede ejecutar un bundle anterior, sin el marcador o con otras variables.

Metro se inicia **una sola vez** para las tres series, con `EXPO_PUBLIC_MEDIR_RNF02=1` y sin
`EXPO_PUBLIC_SERIE_RNF02` (el guion ya anota la serie en el CSV con `-Serie`). En una consola
PowerShell, desde `C:\proyecto_titulo\movil`:

```powershell
Remove-Item Env:EXPO_PUBLIC_SERIE_RNF02 -ErrorAction SilentlyContinue
$env:EXPO_PUBLIC_MEDIR_RNF02 = "1"
npx expo start --go --localhost --no-dev --minify -c
```

En otra consola:

```powershell
adb reverse tcp:8081 tcp:8081
adb reverse --remove tcp:8000   # sin servidor; si no había redirección, ignorar el error
```

Antes de medir, en el emulador: Ajustes de Android → Apps → Expo Go → Almacenamiento → **Borrar
almacenamiento**. Esto borra la visita guardada en Expo Go. Abrir `exp://127.0.0.1:8081` y
comprobar que Metro muestra `Android Bundled`; si no aparece, el bundle salió de la caché y no se
mide.

### 2. Capturar las tres series en `docs/pruebas/6h/rnf02/`

En una segunda consola PowerShell, desde `C:\proyecto_titulo`, ejecutar `infra\pruebas\medir_rnf02.ps1`.
El guion limpia `adb logcat`, captura cada línea `[RNF02]` sin descartar ninguna muestra, escribe
`docs/pruebas/6h/rnf02/<serie>.csv` (`serie,estacion,ms,hora`) y calcula `resumen_<serie>.json` con
`p95` por rango más próximo (valor 29 de 30), mediana, máximo y cantidad sobre `2.000 ms`:

```powershell
# Serie de aceptación (30 aperturas de estaciones no visitadas, app abierta):
powershell -ExecutionPolicy Bypass -File infra\pruebas\medir_rnf02.ps1 -Serie aceptacion -Modo Captura

# Serie de diagnóstico 1 (30 aperturas con proceso recién iniciado):
powershell -ExecutionPolicy Bypass -File infra\pruebas\medir_rnf02.ps1 -Serie arranque_frio -Modo Captura

# Serie de diagnóstico 2 (30 reaperturas; admite -Modo Auto desde Escanear o -Modo Captura):
powershell -ExecutionPolicy Bypass -File infra\pruebas\medir_rnf02.ps1 -Serie reapertura -Modo Auto
```

### Procedimiento manual breve por serie (`-Modo Captura`)

- **`aceptacion` (30 muestras, criterio RNF02):** con la app ya abierta y una visita nueva, ir a
  Escanear → Ingresar código y abrir `EST-01` a `EST-08` (volviendo con Atrás tras ver cada
  estación). Al completar las 8 estaciones, ir a Ajustes → Privacidad → Borrar mis datos, iniciar
  una visita nueva y repetir 3 tandas completas de 8 más 6 estaciones en la cuarta tanda
  (`8 + 8 + 8 + 6 = 30`). Si se detiene a mitad, retomar con `-Continuar`.
- **`arranque_frio` (30 muestras, diagnóstico):** para cada muestra, forzar cierre con
  `adb shell am force-stop host.exp.exponent`, abrir `exp://127.0.0.1:8081` en Expo Go, ir a
  Escanear → Ingresar código y abrir la estación indicada hasta completar `30`.
- **`reapertura` (30 muestras, diagnóstico):** con las 8 estaciones ya visitadas, desde la pestaña
  Escanear ejecutar `-Modo Auto` (automatiza toques e ingreso de código con `uiautomator` +
  `adb shell input`). Si el emulador bloquea el volcado UI, continuar con `-Modo Captura -Continuar`
  ingresando códigos manualmente hasta `30`.

### Modo automático (las tres series)

`-Modo Auto` sirve para las tres series: ingresa los códigos, borra la visita y comienza otra (sin enviar datos) cada
8 estaciones en `aceptacion` y `arranque_frio`, y cierra y reabre Expo Go antes de cada muestra de `arranque_frio`.
Requiere el permiso de cámara ya resuelto y la app abierta. Si Metro usa otro puerto, indicarlo con
`-Url exp://127.0.0.1:8082`. Antes de `reapertura` las 8 estaciones deben estar visitadas.

### Resultados de T4 (11-12-2026)

Emulador Android (`sdk_gphone64_x86_64`, Android 17), Expo Go 58.0.5 con `--no-dev --minify`, contenido real
(versión 100), aplicación del corte `3ddc530`, sin servidor y con la cámara permitida. Series ejecutadas con
`-Modo Auto` por `adb`: el tiempo lo mide la app desde que recibe el código, y el guion no lee la pantalla hasta
tener cada muestra. Los ensayos previos quedaron fuera de la carpeta de resultados.

| Serie | Muestras | Mediana | p95 (29 de 30) | Máximo | Sobre 2.000 ms |
|---|---:|---:|---:|---:|---:|
| `aceptacion` (criterio) | 30 | 221,5 ms | **280 ms** | 457 ms | 0 |
| `arranque_frio` (diagnóstico) | 30 | 301 ms | 555 ms | 558 ms | 0 |
| `reapertura` (diagnóstico) | 30 | 144 ms | 191 ms | 202 ms | 0 |

**Veredicto:** RNF02 y KPI-07 **cumplen en el emulador** (p95 de 280 ms, umbral 2.000 ms). Los 2.779 ms observados en
la 6f fueron en modo desarrollo tras compilar el bundle durante 33 s; en modo producción ni la primera apertura de un
proceso recién iniciado se acerca (máximo 558 ms). Falta medir en un teléfono real (Fase 5) y en iPad.

Evidencia: [aceptacion.csv](rnf02/aceptacion.csv) · [arranque_frio.csv](rnf02/arranque_frio.csv) ·
[reapertura.csv](rnf02/reapertura.csv) y sus `resumen_*.json`.

Dispositivo físico e iPad quedan pendientes según D7. Al concluir las mediciones, limpiar las
variables (`Remove-Item Env:EXPO_PUBLIC_MEDIR_RNF02, Env:EXPO_PUBLIC_SERIE_RNF02 -ErrorAction SilentlyContinue`).
