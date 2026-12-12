# Servicio central · Pasaporte Digital Visitante Angostura

API FastAPI (etapa 5): registro de sesiones anónimas y recepción idempotente de eventos (parte 5a), y entrega de
la versión vigente y del paquete de contenido por número (parte 5c). Etapa 6, parte 6a: panel de administración
`/admin` (SQLAdmin) con ingreso, usuarios, roles y auditoría (HU15, CU-13, CU-17). Parte 6b: contenido en borrador
(HU16, CU-14): el editor crea un borrador copiando la versión publicada y edita estaciones, especies e insignias.
Contrato: `docs/especificacion/05_api.md` y `api/openapi.json`. Modelo: `docs/Modelo_datos_Pasaporte_Digital.dbml`.

HU14 agrega `DELETE /api/v1/sesiones/{uuid}`. Con Bearer de formato válido, devuelve 204 cuando la
sesión ya está ausente o después de borrar en cascada la sesión propia y sus registros asociados
(conservando todas las versiones del catálogo central y sin escribir en `registro_auditoria`). El
plazo de 7 días de RNF09 se cuenta desde la recepción de la solicitud en el servidor; las
limitaciones y riesgos aceptados (respaldos anteriores al borrado, diferencia 204 frente a 401 para
un UUID conocido y cabecera `Location` en redirección HTTP a HTTPS de Caddy) se documentan en
`docs/especificacion/05_api.md` y `docs/especificacion/06_flujo_trabajo.md`. Los casos de
autenticación, concurrencia, límite, indicadores y ausencia de UUID, token y huella en `logging`,
`stdout`, `stderr` y respuestas HTTP de la API están en `pruebas/test_borrado_sesion.py` (las
comprobaciones sobre Caddy en ejecución se validan aparte contra el stack levantado). El endpoint
usa las claves foráneas existentes.

| Pieza | Versión |
|---|---|
| Python | 3.13 (imagen `python:3.13.18-slim-trixie`) |
| PostgreSQL | 18 (imagen `postgres:18.7-trixie`) |
| FastAPI · Starlette · Uvicorn | 0.162.7 · 1.10.0 · 0.53.0 |
| SQLAlchemy · psycopg · Alembic · Pydantic | 2.0.58 · 3.3.8 · 1.19.2 · 2.13.5 |
| SQLAdmin · WTForms · Jinja2 · MarkupSafe · python-multipart (panel) | 0.32.0 · 3.2.2 · 3.1.6 · 3.0.4 · 0.0.33 |
| argon2-cffi · argon2-cffi-bindings · cffi · pycparser · itsdangerous (panel) | 25.1.0 · 26.1.0 · 2.1.1 · 3.12 · 2.2.0 |
| segno · fpdf2 · fonttools (QR imprimibles del panel) | 1.6.6 · 2.9.0 · 4.69.1 |
| pytest · httpx2 · ruff (solo desarrollo) | 9.1.1 · 2.16.0 · 0.16.10 |
| mypy · types-WTForms (solo desarrollo) | 1.20.2 · 3.3.0.20261201 |

Todo corre en Docker; no hace falta instalar Python en Windows. Los comandos son para **PowerShell**
y se ejecutan desde la raíz del repositorio (`C:\proyecto_titulo`).

## Primera vez: credenciales locales

```powershell
Copy-Item infra\.env.ejemplo infra\.env
notepad infra\.env    # cambia POSTGRES_PASSWORD por una contraseña propia
```

`infra/.env` está en `.gitignore`: **nunca** se sube al repositorio. Solo `infra/.env.ejemplo` (valores ficticios)
está versionado.

> Si Docker responde `docker-credential-desktop: executable file not found`, agrega la carpeta de Docker Desktop
> al PATH de la consola: `$env:PATH = "$env:LOCALAPPDATA\Programs\DockerDesktop\resources\bin;" + $env:PATH`
> (o `C:\Program Files\Docker\Docker\resources\bin`, según dónde esté instalado).

## Levantar

```powershell
docker compose -f infra/docker-compose.yml up -d --build --wait
docker compose -f infra/docker-compose.yml ps
Invoke-RestMethod http://127.0.0.1:8000/api/v1/salud
```

- Al arrancar, la API aplica las migraciones (`alembic upgrade head`).
- Puertos: la API solo en `127.0.0.1:8000` (este PC y el túnel USB `adb reverse`); PostgreSQL **no** se publica
  (solo la API llega a él).
- El mismo `up` levanta también **Caddy** (`caddy:2.11.9-alpine`) en 80 y 443: HTTPS para los dispositivos de la
  LAN (`https://<DIRECCION_SITIO>/api/v1/...`) y la página informativa `/e/{código}`. Certificado raíz, firewall
  y verificación: `infra/README.md`.
- Documentación interactiva: http://127.0.0.1:8000/api/v1/docs (a través de Caddy no se ve: su CSP bloquea los
  scripts externos de la página de documentación).

## Cargar el contenido

Carga en PostgreSQL el mismo `contenido/contenido_prueba.json` que usa la app, con su mismo número de versión.
El archivo se monta solo lectura en el contenedor (`/contenido`); no se copia al repositorio.

```powershell
docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido
# Otro archivo (ruta dentro del contenedor; relativa a /srv/api, donde se monta api/):
docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido --ruta herramientas_dev/contenido_prueba_v4.json
```

- Primera vez: `Versión 3 cargada y publicada.` Si había otra publicada, queda `retirada` en la misma transacción
  y sigue descargable por su número.
- Repetir con la misma versión: `La versión 3 ya estaba cargada; no se hizo nada.` Con el mismo número pero otro
  contenido, avisa «huella distinta» y tampoco hace nada: para publicar cambios hay que subir el número.
- Un JSON inválido (o no UTF-8, o con BOM) o una versión menor que la publicada no escribe nada y sale con código 1.
- Si hay un borrador del panel (parte 6b), la carga de una versión nueva tampoco escribe nada y sale con código 1:
  «Hay un borrador del panel (versión N). Publíquelo o descártelo en el panel antes de cargar un archivo. No se
  cambió nada.» Una versión ya cargada sigue respondiendo «ya estaba cargada» (código 0).
- La versión se guarda con `origen = 'archivo'` (sin creador ni publicador). El «PRUEBA» del JSON no es un estado
  del servidor.
- Queda como paquete descargable (`version_recorrido.paquete`, con su SHA-256 y su tamaño) el **paquete canónico**
  de lo cargado, no los bytes del archivo: el mismo que publica el panel para el mismo contenido (JSON UTF-8 sin
  espacios, claves ordenadas, sin `aviso` ni `estado`; ver `docs/especificacion/05_api.md`, parte 5c). Las
  posiciones del mapa admiten a lo más 2 decimales y el paquete, 80 MB. Desde la migración 0003 la base **exige** paquete, huella y tamaño en toda versión `publicada` o
  `retirada` (`ck_version_recorrido_paquete_publicada`); solo un `borrador` puede no tenerlos.
- Una versión cargada **antes de la migración 0002** no tiene paquete, y la 0003 no se aplica mientras exista
  alguna así: la API no arranca y el error dice cuáles son, sin cambiar nada. Se arregla con la base todavía en
  0002, cargando de nuevo el mismo archivo con `run` (no pasa por `alembic upgrade`), y luego levantando la API:

  ```powershell
  docker compose -f infra/docker-compose.yml run --rm api python -m app.cargar_contenido
  # → La versión 3 ya estaba cargada; se guardó su paquete para descarga.
  docker compose -f infra/docker-compose.yml up -d --build --wait
  ```
- `--archivo` sigue funcionando como sinónimo de `--ruta`.

## Versión 4 de prueba (solo desarrollo)

`api/herramientas_dev/contenido_prueba_v4.json` es la v3 con `version.numero = 4` y el texto de EST-01 cambiado
(empieza con `[PRUEBA v4]`). Sirve para comprobar que la app descarga una versión nueva. **No** reemplaza
`contenido/contenido_prueba.json` ni la copia de `movil/`. En el contenedor está en
`/srv/api/herramientas_dev/` (Compose monta `api/` ahí; la imagen también lo copia).

Cargarla en el servidor que ya está corriendo con la v3 (si la v3 se cargó antes de la migración 0002, primero
guarde su paquete como se explica en «Cargar el contenido»):

```powershell
# Publicar la v4 (la v3 queda retirada y sigue disponible por su número)
docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido --ruta herramientas_dev/contenido_prueba_v4.json
Invoke-RestMethod http://127.0.0.1:8000/api/v1/version-vigente
```

Volver a dejar solo la v3: el comando no publica un número menor que el publicado (igual que la app), así que hay
que recrear la base de desarrollo. **Borra toda la base** (también las sesiones y eventos de prueba recibidos), pero
conserva la raíz de Caddy (`down -v` también la borraría y habría que reinstalarla en los dispositivos):

```powershell
docker compose -f infra/docker-compose.yml down
docker volume rm pasaporte_datos_pg
docker compose -f infra/docker-compose.yml up -d --build --wait
docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido
```

La app que ya instaló la v4 la conserva (nunca instala un número menor); para verla con la v3 hay que borrar sus
datos o reinstalarla en Expo Go.

Si cambia la v3, se regenera la v4 (una prueba falla si quedó desactualizada):

```powershell
docker compose -f infra/docker-compose.yml run --rm --no-deps api python -m herramientas_dev.generar_contenido_v4
```

## Paquete de referencia (bytes exactos)

`contenido/referencia/` (raíz del repo) guarda los bytes exactos del paquete canónico para una fuente pequeña;
`pruebas/test_paquete_referencia.py` y la prueba de Jest de la app (`movil/src/actualizacion/paqueteCanonico.test.ts`)
leen los mismos archivos (detalle en `docs/especificacion/05_api.md`). **Nunca se regenera solo:** se corre a mano,
después de decidir que el formato del paquete cambió a propósito, se revisa el resultado y se confirma en su propio
commit; si cambia la forma del paquete, hay que actualizar también la prueba de la app. Desde la raíz del repo, en
PowerShell (no usa la base ni cambia `contenido_fuente.json`):

```powershell
docker compose -f infra/docker-compose.yml run --rm --no-deps -v "${PWD}/contenido/referencia:/referencia" api python -m herramientas_dev.regenerar_paquete_referencia --directorio /referencia
```

## Panel de administración (`/admin`, etapa 6)

Contrato y reglas: `docs/especificacion/05_api.md`, secciones «Panel de administración», «Contenido en borrador»,
«Revisar y publicar» e «Indicadores, parte 6d». Código en `app/panel/` (la vista del contenido en
`app/panel/vistas_contenido.py` y la de indicadores en `app/panel/vistas_indicadores.py`).

**1. Activarlo.** Agrega `SECRETO_PANEL` (32 caracteres o más) a `infra/.env` como explica `infra/README.md`
(sección 1) y reconstruye: `docker compose -f infra/docker-compose.yml up -d --build --wait`. Sin el secreto, `/admin`
responde 404 y el registro de la API lo advierte (sin mostrar valores).

**2. Crear el primer administrador** (una sola vez; se niega si ya hay un administrador activo). Es interactivo: pide
el correo y la contraseña dos veces sin mostrarla (12 a 128 caracteres); nunca se pasa como argumento:

```powershell
docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador
```

Se audita como `crear` y `asignar_rol` con `id_usuario` nulo (herramienta del servidor). Sin consola interactiva
(por ejemplo con `exec -T`) se niega.

El correo se pasa a minúsculas, se le quitan los espacios y se valida **antes** de consultar la base: formato simple
(`nombre@dominio.cl`) y solo caracteres ASCII imprimibles, es decir, sin tildes ni eñes. Si no es válido, el comando
dice «El correo no es válido. Escríbalo de nuevo sin tildes ni caracteres especiales.» y lo vuelve a pedir (hasta tres
veces). Pasa también cuando la consola entrega un byte suelto, por ejemplo después de borrar con Retroceso una letra
con tilde: conviene borrar la línea entera y volver a escribirla. Una contraseña con caracteres que no se pueden
codificar se rechaza igual («La contraseña contiene caracteres no válidos. Escríbala de nuevo.»).

**Si falla de forma inesperada**, el comando muestra un mensaje genérico, sin la traza, y termina con el código 3. Para
ver el detalle técnico se repite con `--depurar` (vale con y sin `--restablecer`):

```powershell
docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador --depurar
```

`--depurar` agrega el tipo de cada excepción y dónde ocurrió (archivo, línea y función), **nunca** el texto del error,
el correo ni la contraseña, así que se puede copiar en un informe. Códigos de salida: 0 hecho; 1 rechazado o cancelado
(no se cambió nada); 2 sin consola o uso incorrecto; 3 error inesperado.

**3. Entrar** en el navegador a `https://<DIRECCION_SITIO>/admin` (la misma dirección de `infra/.env`; el navegador
debe confiar en la raíz de Caddy, `infra/README.md` sección 4). Desde ahí el administrador crea las demás cuentas: el
sistema genera una contraseña temporal que se muestra **una sola vez** y la persona debe cambiarla al primer ingreso.

**Si un administrador olvida su contraseña** y no hay otro que se la restablezca desde el panel:

```powershell
docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador --restablecer
```

Pide el correo de un administrador existente y una contraseña nueva (dos veces). Deja la contraseña definitiva (no
temporal), desbloquea y reactiva la cuenta, y lo audita (`restablecer_contrasena`, y `desbloquear` o `reactivar` si
correspondía) con `id_usuario` nulo. Las sesiones abiertas de esa cuenta dejan de valer en su siguiente petición.

**Sesiones.** Viven en la memoria de la API (un solo proceso de Uvicorn, como el `Dockerfile`): reiniciar o recrear el
contenedor `api` cierra todas las sesiones del panel; hay que volver a ingresar. Vencen tras 30 minutos sin actividad
o 8 horas desde el ingreso.

**Horas.** La base guarda las fechas en UTC y no cambia; el panel (Auditoría y bloqueo de usuarios) las muestra en hora
de Chile (`America/Santiago`), con horario de verano (UTC-3) e invierno (UTC-4) según la fecha; la ficha de un registro
de auditoría agrega el desfase para distinguir la hora que se repite al terminar el verano. Los datos de zonas
horarias vienen del paquete `tzdata` del sistema de la imagen `python:3.13.18-slim-trixie` (Debian), por eso no se
agrega el paquete `tzdata` de pip. Si una imagen futura no los trae, `pruebas/test_panel_hora_chile.py` falla y habría
que fijar `tzdata` en `requirements.txt`.

### Mejoras de la Fase 4b (P1 a P4)

No cambian `/api/v1` ni `openapi.json`: son pantallas y una descarga del panel.

- **Ruta para la app (P4):** `https://<DIRECCION_SITIO>/admin/` (en la demostración, `https://192.168.137.1/admin/`).
  Sin sesión lleva a `/admin/login`; la app solo abre esa URL en el navegador, sin credenciales. Entrar por otra
  dirección distinta de `DIRECCION_SITIO` da 403 al enviar el ingreso (verificación de Origin).
- **Imagen (P2) y celular (P4):** tema con la paleta de Colbún y su logo autorizado (`app/panel/estaticos/`: `panel.css`,
  `panel.js` y `logo-colbun.png`, la misma copia reducida de `docs/fuentes/marca/COLBUN_logo.png` que usa `/e`). Texto
  blanco solo sobre azul o gris (contraste ≥ 4,5:1, comprobado en `pruebas/test_panel_imagen.py`). Bajo 768 px el menú
  se pliega tras «Menú» (sin JavaScript queda visible) y las tablas se desplazan en horizontal.
- **Tablero (P1, HU18):** «Indicadores» (solo encargado; se audita como antes) suma tarjetas y gráficos de barras SVG
  dibujados en el servidor, sin bibliotecas ni CDN (`app/panel/tablero.py`): visitas por estación, embudo del
  recorrido, aciertos en el primer intento por desafío e insignias obtenidas, cada uno con su tabla. El embudo y las
  insignias (`calcular_tablero` y `suprimir_tablero` en `app/servicio_indicadores.py`) se ocultan con grupos de menos
  de 5 sesiones y cuando KPI-01 está oculto. El CSV no cambia.
- **QR imprimibles (P3):** `GET /admin/contenido/qr` (editor y publicador) descarga un PDF A4 con un QR de 125 mm por
  estación de la versión publicada (`app/servicio_qr.py`). Los ocho QR codifican `https://pasaporte.ejemplo.cl/e/EST-0N`, igual que
  `movil/scripts/generar-qr.mjs`, con independencia de la dirección del panel. Cada página lleva la marca
  `[PRUEBA]` por el dominio de ejemplo. Usa `segno` y `fpdf2`.

## Probar a mano (PowerShell)

```powershell
# Token como lo generará la app: 32 bytes aleatorios en base64url sin relleno (43 caracteres)
$b = New-Object byte[] 32; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
$token = [Convert]::ToBase64String($b).TrimEnd('=').Replace('+','-').Replace('/','_')
$sesion = [guid]::NewGuid().ToString()

$cuerpo = @{ uuid_sesion=$sesion; numero_version=3; plataforma='android'; version_app='0.5.0';
             version_aviso='v1'; token=$token } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/v1/sesiones -ContentType 'application/json' -Body $cuerpo

$lote = @{ eventos = @(@{ uuid_evento=[guid]::NewGuid().ToString(); uuid_sesion=$sesion; tipo='visita_estacion';
           carga=@{ tipo='visita_estacion'; codigo_estacion='EST-03'; metodo='qr' };
           ocurrido_en='2026-11-17T12:00:00.000Z' }) } | ConvertTo-Json -Depth 5
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/api/v1/eventos -ContentType 'application/json' `
  -Headers @{ Authorization = "Bearer $token" } -Body $lote | ConvertTo-Json -Depth 5
```

Enviar el mismo `$lote` otra vez devuelve exactamente lo mismo y no crea filas.

Versión vigente y paquete (sin token):

```powershell
$v = Invoke-RestMethod http://127.0.0.1:8000/api/v1/version-vigente; $v
$r = Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:8000/api/v1/versiones/$($v.numero)/paquete"
$r.RawContentLength -eq $v.tamano_bytes                       # True
$sha = [Security.Cryptography.SHA256]::Create().ComputeHash($r.RawContentStream.ToArray())
(-join ($sha | ForEach-Object { $_.ToString('x2') })) -eq $v.sha256   # True
# Con el ETag: 304 sin cuerpo (Windows PowerShell lo informa como error con código 304)
try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:8000/api/v1/version-vigente -Headers @{ 'If-None-Match' = $r.Headers.ETag } }
catch { $_.Exception.Response.StatusCode.value__ }            # 304
```

**Indicadores (parte 6d, HU18).** Solo el rol encargado ve «Indicadores» (`/admin/indicadores`): elige un mes
(`AAAA-MM`, nunca futuro; uno por consulta) y, si quiere, una estación, y ve KPI-01, KPI-04 y KPI-05 con los grupos
de menos de cinco sesiones ocultos (y el total de KPI-05 oculto si alguna de sus filas lo está). «Exportar CSV» descarga lo mismo para Excel (punto y coma, coma decimal). Cada
consulta y cada exportación queda en la auditoría (`consultar`, `exportar`) solo con el mes y la estación. El
servicio está en `app/servicio_indicadores.py`.

## Correr las pruebas

Corren **dentro de Docker contra PostgreSQL real**, en una base aparte (`<POSTGRES_DB>_pruebas`) que se recrea y
migra en cada ejecución; los datos de desarrollo no se tocan.

Guardias (incidente del 23-11-2026, `docs/especificacion/06_flujo_trabajo.md`):

- `pruebas/conftest.py` recrea la base de pruebas desde la base de mantenimiento `postgres` (nunca abre la de
  desarrollo) y, antes de la primera escritura, exige que la configuración de la app y `SELECT current_database()`
  del motor de la app terminen en `_pruebas`; si no, **detiene toda la ejecución** (`pytest.exit`, código 13).
- Cada función de limpieza (`vaciar_administracion`, `descartar_borradores`, `vaciar_todo`, los `_vaciar`) y cada
  `_config_alembic` de las pruebas de migración repiten la comprobación (`pruebas/guardia_base.py`) antes de escribir.
- La app (`app/bd.py`, al crear el motor) y `alembic/env.py` se niegan a usar una base que no termine en `_pruebas`
  cuando corren bajo pytest (`PYTEST_CURRENT_TEST` o `PASAPORTE_PRUEBAS=1`, que pone la conftest). Fuera de pytest
  no cambian nada.
- `pruebas/test_guardias_base.py` lo comprueba contra bases temporales propias (`guardia_<hex>`), nunca contra la de
  desarrollo.

Nunca se corre `pytest`, `alembic downgrade` ni un guion con `DELETE`/`TRUNCATE` apuntando a la base de desarrollo;
antes de trabajar con ella se respalda (`infra\respaldar_bd.ps1`, ver `infra/README.md`).

```powershell
docker compose -f infra/docker-compose.yml run --rm api pytest
docker compose -f infra/docker-compose.yml run --rm api pytest -v pruebas/test_eventos.py   # un archivo
```

Mediciones opcionales (se saltan en la suite normal; ver el encabezado de cada archivo):

```powershell
# Indicadores de un mes con 10.000 sesiones (meta: menos de 1 s)
docker compose -f infra/docker-compose.yml run --rm -e MEDIR_INDICADORES=1 api pytest -q -s pruebas/test_indicadores_rendimiento.py
```

## Lint, formato y tipos

```powershell
docker compose -f infra/docker-compose.yml run --rm --no-deps api ruff check .
docker compose -f infra/docker-compose.yml run --rm --no-deps api ruff format --check .
docker compose -f infra/docker-compose.yml run --rm --no-deps api mypy
```

## Regenerar `openapi.json`

Si cambia el contrato, regenera el archivo y actualiza `docs/especificacion/05_api.md` **en el mismo commit**.
La prueba `pruebas/test_openapi.py` falla si el archivo quedó desactualizado.

```powershell
docker compose -f infra/docker-compose.yml run --rm --no-deps api python -m app.generar_openapi
```

## Migraciones (Alembic)

```powershell
# Tras cambiar app/modelos.py: generar una migración nueva (nunca editar una ya publicada) y revisarla a mano
docker compose -f infra/docker-compose.yml run --rm api alembic revision --autogenerate -m "descripcion" --rev-id 0004
docker compose -f infra/docker-compose.yml run --rm api alembic upgrade head
docker compose -f infra/docker-compose.yml exec api alembic current    # revisión aplicada (head del código: 0008)
```

`pruebas/test_migraciones.py` baja la base de pruebas a 0002 y la vuelve a subir (upgrade/downgrade/upgrade);
`pruebas/test_migracion_0004.py` hace lo mismo con la 0004 (administración del panel). La 0004 no se aplica si hay
filas de `registro_auditoria` con una acción no admitida o correos de `usuario_admin` sin normalizar: falla con la
lista (solo los id, nunca el correo) y no cambia nada.

La 0005 (contenido en borrador, parte 6b) agrega la acción `eliminar`, un solo borrador a la vez, `especie.codigo` y
los triggers que dejan escribir contenido solo en un borrador (`pruebas/test_migracion_0005.py` y
`pruebas/test_contenido_inmutable.py`). Rellena `especie.codigo` con las claves `ESP-NN` del paquete guardado de
cada versión; si un paquete no las trae o no coinciden con sus filas, o hay más de un borrador, falla con los
números de versión y no cambia nada (no inventa códigos). Su reversa falla si hay auditoría `eliminar` o especies
en un borrador; si no, pierde `especie.codigo`, que se recupera del paquete al volver a subir. Desde la 0005 el
comando de carga ya no sirve con la base en 0002 a 0004 para cargar una versión nueva (escribe
`especie.codigo`); sí para guardar el paquete de una ya cargada (paso previo a la 0003).

La 0007 (revisión y publicación, parte 6c) agrega la tabla `observacion_revision` (observaciones del publicador al
devolver un borrador; solo existen en un borrador y se borran al publicar o, en cascada, al descartar), la acción
de auditoría `devolver` y endurece `tg_version_recorrido_inmutable`: las únicas transiciones de estado son
borrador → publicada y publicada → retirada (retirada es terminal) y un borrador con observaciones no se publica.
Su reversa falla sin cambiar nada si hay auditoría `devolver` u observaciones (dice solo cuántas).
`pruebas/test_migracion_0007.py` la sube y la baja en una base temporal propia (`<POSTGRES_DB>_m0007_pruebas`,
que crea y borra la prueba), sin tocar la base de pruebas común. **La API aplica las migraciones al arrancar**
(`alembic upgrade head`): reiniciar su contenedor aplica la 0007 a la base de desarrollo; respáldela antes
(`infra\respaldar_bd.ps1`).

La 0008 (M1) limita la excepción de `tg_contenido_solo_en_borrador` que deja pasar un DELETE cuya versión ya no
existe a `observacion_revision` (la cascada del descarte); en las demás tablas del contenido ese DELETE se rechaza.
Solo reemplaza el cuerpo de la función (con su `search_path`); la reversa vuelve al de la 0007 sin perder datos.
`pruebas/test_migracion_0008.py` la sube y la baja en su base temporal (`<POSTGRES_DB>_m0008_pruebas`). Como con la
0007, reiniciar el contenedor de la API la aplica a la base de desarrollo: respáldela antes.

La 0009 (indicadores, parte 6d) agrega la acción de auditoría `consultar` y el índice `ix_sesion_visita_creada_en`
(el mes de cada sesión en los indicadores). Su reversa falla sin cambiar nada si hay auditoría `consultar` (dice solo
cuántas). `pruebas/test_migracion_0009.py` la sube y la baja en su base temporal (`<POSTGRES_DB>_m0009_pruebas`).
Reiniciar el contenedor de la API la aplica a la base de desarrollo: respáldela antes.

## Apagar

```powershell
docker compose -f infra/docker-compose.yml down       # conserva los datos (pasaporte_datos_pg) y la raíz de Caddy
docker compose -f infra/docker-compose.yml down -v    # BORRA los volúmenes: base vacía y raíz de Caddy NUEVA
```

`down -v` también borra `pasaporte_datos_caddy`: Caddy crea otra autoridad raíz y hay que reinstalarla en el iPad y
en Android (`infra/README.md`). Para vaciar solo la base, conservando la raíz:

```powershell
docker compose -f infra/docker-compose.yml down
docker volume rm pasaporte_datos_pg
docker compose -f infra/docker-compose.yml up -d --build --wait
```

## Privacidad (RNF09)

- La sesión es un UUID anónimo. Del token solo se guarda su SHA-256; el token nunca se devuelve ni se registra.
- No se guarda IP ni agente de usuario; Uvicorn corre sin registro de accesos (`--no-access-log`). Caddy tampoco
  registra accesos, borra la IP, el puerto, las cabeceras del cliente y `request>uri` de su registro de errores
  (un 502 queda con método y estado, sin ruta, IP ni cabeceras) y no reenvía `X-Forwarded-For` a la API.
- `version-vigente` y `versiones/{numero}/paquete` no piden token ni consentimiento (no reciben datos del
  visitante) y no escriben nada en la base ni en los registros.
- Los esquemas rechazan cualquier campo no declarado, así que ningún dato extra entra a la base.
- Panel: la auditoría nunca guarda el correo tecleado, la contraseña, la IP ni el agente de usuario, y se conserva
  90 días (purga al arrancar y diaria). El motor usa `hide_parameters=True` y los errores del panel no muestran SQL ni
  trazas. Las contraseñas se guardan con Argon2id.

## Estructura

```
api/
├── app/
│   ├── principal.py         aplicación FastAPI, OpenAPI
│   ├── rutas.py             /api/v1/salud, /version-vigente, /versiones/{n}/paquete, /sesiones, DELETE /sesiones/{uuid}, /eventos
│   ├── servicio_versiones.py versión vigente, paquete por número, ETag
│   ├── servicio_sesiones.py registro idempotente de sesiones
│   ├── servicio_eventos.py  lote en una transacción, SAVEPOINT por evento, ON CONFLICT DO NOTHING
│   ├── seguridad.py         hash del token y autenticación Bearer
│   ├── limite_borrado.py    límite de tasa en memoria para DELETE /sesiones/{uuid}
│   ├── esquemas.py          Pydantic v2 (contrato)
│   ├── errores.py           errores en español, sin trazas
│   ├── modelos.py           SQLAlchemy 2 (DBML)
│   ├── cargar_contenido.py  comando de carga del JSON de contenido
│   ├── generar_openapi.py   regenera openapi.json
│   ├── crear_administrador.py comando del primer administrador y --restablecer
│   ├── servicio_usuarios.py usuarios del panel: reglas (sin cambios a la propia cuenta ni quedar sin administrador), auditoría
│   ├── contrasenas.py       Argon2id, política 12-128, contraseña temporal
│   ├── auditoria.py         registro (misma transacción) y purga de 90 días
│   ├── contenido.py         contenido de una versión: lectura, serialización canónica y huellas
│   ├── contenido_campos.py  validación de campo del contenido del panel
│   ├── contenido_completitud.py revisión de completitud (equivale a validar_paquete) y advertencias
│   ├── servicio_contenido.py borrador: crear, descartar, estaciones, especies, insignias (auditado)
│   ├── servicio_indicadores.py indicadores del encargado: periodo, consultas agregadas, supresión, CSV
│   ├── reloj.py             hora UTC (simulable en las pruebas)
│   └── panel/               SQLAdmin en /admin: ingreso, sesión, autorización, middlewares, vistas, plantillas
├── alembic/                 migraciones
├── herramientas_dev/        solo desarrollo: contenido_prueba_v4.json y su generador
│   └── regenerar_paquete_referencia.py regenera contenido/referencia/ (solo a mano)
├── pruebas/                 pytest (PostgreSQL real)
│   └── test_paquete_referencia.py generar_paquete da los bytes exactos de contenido/referencia/
├── openapi.json             contrato generado
├── Dockerfile               etapas base y desarrollo
└── requirements*.txt        versiones fijas

contenido/referencia/        (raíz del repo) referencia de bytes exactos, compartida con la app
├── contenido_fuente.json    contenido de entrada, escrito a mano (el guion no lo cambia)
├── paquete_canonico.json    bytes exactos de generar_paquete para esa fuente
└── paquete_canonico.sha256.json SHA-256 y tamaño de esos bytes
```
