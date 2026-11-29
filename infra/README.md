# Infraestructura · Pasaporte Digital Visitante Angostura

Docker Compose levanta en el PC del equipo los tres contenedores del servicio central (Informe 2, Tabla 25):

| Servicio | Imagen | Puertos publicados | Qué hace |
|---|---|---|---|
| `bd` | `postgres:18.7-trixie` | ninguno | Base central; solo la API llega a ella |
| `api` | `pasaporte-api` (`api/Dockerfile`) | `127.0.0.1:8000` | API FastAPI; solo en este PC (túnel USB `adb reverse`) |
| `caddy` | `caddy:2.11.9-alpine` | `80` y `443` en todas las interfaces | Proxy inverso con HTTPS (RNF08), página informativa `/e/{código}` y panel `/admin` |

Archivos: `docker-compose.yml`, `Caddyfile`, `.env.ejemplo` (versionado, sin secretos), `.env` (local, **no**
versionado), `sitio/` (la página informativa), `pruebas/verificar_stack.ps1` y `respaldar_bd.ps1` (respaldo de la
base, sección 8; los respaldos quedan en `respaldos/`, **no** versionada). Uso de la API, pruebas y carga de
contenido: `api/README.md`. Contrato: `docs/especificacion/05_api.md`.

Todos los comandos son para **PowerShell** y se ejecutan desde la raíz del repositorio (`C:\proyecto_titulo`).
Los que cambian el firewall necesitan una consola **como administrador**; el resto, no.

## 1. Configurar `infra/.env`

```powershell
Copy-Item infra\.env.ejemplo infra\.env     # solo la primera vez
notepad infra\.env
```

- `POSTGRES_PASSWORD`: una contraseña propia (nunca la del ejemplo; `infra/.env` está en `.gitignore`).
- `DIRECCION_SITIO`: la dirección con que los dispositivos llegan a Caddy. Por defecto `localhost` (solo este PC).
  Para la demostración con el iPad o el teléfono en la misma wifi, la IP del PC (ver sección 2), por ejemplo
  `DIRECCION_SITIO=192.168.1.50`. No es un secreto. Si falta, Compose usa `localhost`. El panel `/admin` solo acepta
  formularios enviados desde `https://<DIRECCION_SITIO>`.
- `SECRETO_PANEL`: firma la cookie de sesión del panel `/admin` (etapa 6). 32 caracteres o más, aleatorio y propio de
  este PC; sin él (o con el marcador del ejemplo, más corto) el panel queda apagado (404) y la API funciona igual.
  Generarlo y pegarlo en `infra/.env` (no lo escribas en ningún archivo versionado):

  ```powershell
  $b = New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
  [Convert]::ToBase64String($b).TrimEnd('=').Replace('+','-').Replace('/','_')   # copia la línea que imprime
  notepad infra\.env    # SECRETO_PANEL=<lo que imprimió>
  docker compose -f infra/docker-compose.yml up -d --build --wait
  ```

  Cambiarlo cierra todas las sesiones abiertas del panel. Para una prueba puntual sin tocar `infra/.env`, la variable
  de la consola manda: `$env:SECRETO_PANEL = '<secreto>'` antes del `up` (se pierde al cerrar la consola).

## 2. Obtener la IP del PC

```powershell
Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -and $_.NetAdapter.Status -eq 'Up' } |
  Select-Object InterfaceAlias, @{ n = 'IPv4'; e = { $_.IPv4Address.IPAddress } }
Get-NetConnectionProfile | Select-Object InterfaceAlias, Name, NetworkCategory   # debe decir Private
```

La IP la entrega el router por DHCP y puede cambiar de un día a otro: revísala antes de cada demostración.
Si cambia, actualiza `DIRECCION_SITIO` y vuelve a levantar Caddy (sección 3); **la raíz no cambia**, solo el
certificado del sitio, que Caddy emite solo.

## 3. Levantar con Caddy

```powershell
docker compose -f infra/docker-compose.yml up -d --build --wait
docker compose -f infra/docker-compose.yml ps
curl.exe -I http://localhost/api/v1/salud          # 308 hacia https://localhost/api/v1/salud
Invoke-RestMethod http://127.0.0.1:8000/api/v1/salud   # la API directa sigue igual que antes
```

- `--wait` espera a que los tres servicios estén sanos. Caddy arranca después de que la API está sana
  (`depends_on` con `service_healthy`) y su salud se mide en un puerto interno (`127.0.0.1:2020` dentro del
  contenedor, sin publicar).
- Tras cambiar `DIRECCION_SITIO` o el `Caddyfile`: `docker compose -f infra/docker-compose.yml up -d --force-recreate caddy`
  (Caddy corre sin API de administración, así que la configuración se aplica recreando el contenedor).
- Para probar la otra dirección sin editar `.env`: `$env:DIRECCION_SITIO = '192.168.1.50'` antes del `up` (la
  variable de la consola manda sobre `.env`; se pierde al cerrar la consola).

### Rutas que sirve Caddy

| Ruta | Destino |
|---|---|
| `/api/*` | `reverse_proxy api:8000` (la API recibe la petición sin `X-Forwarded-For`) |
| `/e/<código>` (sin punto ni barra; se admite una barra final) | `sitio/e/index.html`, un solo archivo para todos los códigos |
| `/e/estilos.css`, `/e/codigo.js` y demás archivos de `sitio/e/` | servidos tal cual |
| `/e/` | el mismo `index.html` (página genérica) |
| `/admin`, `/admin/*` desde una IP privada | `reverse_proxy api:8000`: panel SQLAdmin (etapa 6), sin `X-Forwarded-For` |
| `/admin`, `/admin/*` desde otra IP | el mismo 404 «No encontrado.» que cualquier otra ruta |
| cualquier otra | 404 «No encontrado.» |

El código recibido en la URL **nunca** se inserta en la respuesta: el cuerpo es siempre el mismo archivo estático
(lo lee `codigo.js` en el navegador). `http://` (puerto 80) solo responde con una redirección 308 a `https://`.

### Tope del cuerpo en `/api/*`

`request_body { max_size 1MB }`: un cuerpo de más de **1 000 000 bytes** recibe un 413 de Caddy con JSON en español
(`{"detalle": "El cuerpo de la petición supera el máximo de 1 MB.", "errores": null}`) y nunca llega a la API, tanto
con `Content-Length` como fragmentado (`chunked`). El lote máximo legítimo (200 eventos con los campos al máximo)
pesa unos 60 KB (`verificar_stack.ps1` lo mide: 59 613 bytes), muy por debajo del tope. El acceso directo
`http://127.0.0.1:8000` (túnel USB) no pasa por Caddy y no tiene este tope.

### Cabeceras

En todas las respuestas HTTPS: `Strict-Transport-Security: max-age=86400` (sin `preload`; un día, porque en la
demostración el sitio es `localhost` o una IP), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
`X-Frame-Options: DENY` y **sin** cabecera `Server`. `Content-Security-Policy`:

- `/e/*`: `default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
  más `Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()`.
- `/api/*` y los 404: `default-src 'none'; frame-ancestors 'none'`. Por eso la documentación interactiva
  (`/api/v1/docs`) no se ve a través de Caddy; úsala en `http://127.0.0.1:8000/api/v1/docs`.
- `/admin/*`: `default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:;
  connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`, con `Referrer-Policy: same-origin`
  (no `no-referrer`: con esa política algunos navegadores envían `Origin: null` en los formularios y el panel exige el
  `Origin` real), `Cache-Control: no-store` y la misma `Permissions-Policy` que `/e`. Caddy las fija con `>` (al
  escribir la respuesta), así queda un solo valor aunque la API también las envíe.

### Panel `/admin` (etapa 6)

Requiere `SECRETO_PANEL` (sección 1) y un primer administrador (`api/README.md`, «Panel de administración»). Se entra
por **`https://<DIRECCION_SITIO>/admin`**, con la misma dirección de `infra/.env` (otra dirección, como
`https://localhost` si `DIRECCION_SITIO` es la IP, da 403 al enviar el formulario). Caddy envía `X-Forwarded-Proto`
y la API lo acepta solo desde la IP del contenedor de Caddy, para generar los enlaces con `https://`.

Caddy solo deja pasar `/admin` desde IP privadas (`remote_ip private_ranges`); desde otra IP responde el 404 genérico.
**En la demostración con Docker Desktop** toda conexión llega a Caddy desde la red interna de Docker (una IP privada),
así que ese filtro no distingue a los equipos de la LAN de los de afuera: **el control real es el firewall de Windows**
(sección 5), que debe dejar el 443 solo para la red Privada y la subred local.

Protocolos: HTTP/1.1 y HTTP/2 sobre TLS 1.2 o 1.3 (Informe 2, sección 3.4). HTTP/3 está desactivado porque solo
se publica TCP 443.

### Sin registro de accesos (RNF09)

Caddy no tiene registro de accesos (ningún sitio usa la directiva `log`) y su registro de errores y de arranque
pasa por un filtro que borra la IP, el puerto, las cabeceras del cliente y `request>uri`. Un error 502 (API caída)
queda así, con método y estado, sin ruta, IP ni cabeceras:

```powershell
docker compose -f infra/docker-compose.yml logs caddy
```

Uvicorn tampoco registra accesos (`--no-access-log`, ver `api/README.md`).

PostgreSQL corre con `log_error_verbosity=terse` y `log_min_error_statement=panic` (`command:` del servicio `bd`):
ante un error (por ejemplo un 409 porque el token ya lo usa otra sesión) solo queda la línea `ERROR` con el nombre
de la restricción, sin `DETAIL: Key (token_hash)=(…)` ni `STATEMENT: INSERT …`. Antes del cambio el registro
mostraba el `token_hash` completo en el `DETAIL`. Para revisarlo a mano:

```powershell
docker compose -f infra/docker-compose.yml logs bd
'SHOW log_error_verbosity; SHOW log_min_error_statement;' | docker compose -f infra/docker-compose.yml exec -T bd sh -c 'psql -tA -U $POSTGRES_USER -d $POSTGRES_DB'
```

Cambiar estos ajustes solo recrea el contenedor `bd`; los datos están en el volumen `pasaporte_datos_pg` y se
conservan: `docker compose -f infra/docker-compose.yml up -d --no-deps --wait bd` (nunca `down -v`).

### Rotación de los registros de los contenedores

Los tres servicios usan el controlador `json-file` con `max-size: 5m` y `max-file: 3` (bloque `x-registro` de
`docker-compose.yml`): cada contenedor guarda como máximo unos 15 MB de registro y Docker borra el archivo más antiguo
al llenarse el tercero. El Informe 2 (Tabla 41) pide «registros de la API con rotación de 7 días»; `json-file` rota
por **tamaño**, no por fecha, así que la equivalencia es **aproximada**. Ejemplo con un volumen realista de la
demostración: la API no registra accesos, solo el arranque, la purga diaria de la auditoría y los errores (unas 50
líneas de ~200 bytes al día ≈ 10 KB); Caddy, el arranque y la renovación del certificado del sitio cada ~12 horas
(≈ 10 KB al día); PostgreSQL, los puntos de control y los errores (en el peor caso, un punto de control cada 5 minutos:
288 × 2 líneas × ~250 bytes ≈ 150 KB al día). Siete días son entonces menos de 1,1 MB por servicio, muy por debajo de
los 15 MB: se conservan **al menos** 7 días. Al revés, con poco volumen un registro puede tener más de 7 días; se
acepta porque no contiene datos personales (RNF09). Solo una ráfaga anómala de errores (por ejemplo, uno por segundo
todo un día, ≈ 17 MB) dejaría menos de 7 días. Recrear un contenedor (`up --force-recreate`, `down`) borra su registro.

```powershell
docker inspect -f '{{.HostConfig.LogConfig}}' pasaporte-api-1    # {json-file map[max-file:3 max-size:5m]}
```

## 4. Certificado raíz (modo demostración, `tls internal`)

Caddy crea su propia autoridad local («Caddy Local Authority - <año> ECC Root», válida 10 años) y con ella firma el
certificado del sitio (dura 12 horas y Caddy lo renueva solo). Los dispositivos confían en el sitio si tienen
instalada **la raíz**. La raíz vive en el volumen `pasaporte_datos_caddy`, así que **no cambia** con `down`, `up`,
`--force-recreate` ni al cambiar `DIRECCION_SITIO`. Solo `down -v` (o borrar ese volumen) crea una raíz nueva, y
entonces hay que quitar la vieja e instalar la nueva en cada dispositivo.

### Exportar la raíz

```powershell
docker compose -f infra/docker-compose.yml cp caddy:/data/caddy/pki/authorities/local/root.crt "$env:USERPROFILE\Desktop\raiz_caddy_pasaporte.crt"

# Huella SHA-256 para comparar con la que muestra el dispositivo
$c = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2 "$env:USERPROFILE\Desktop\raiz_caddy_pasaporte.crt"
$c.Subject; $c.NotAfter
(([Security.Cryptography.SHA256]::Create().ComputeHash($c.RawData)) | ForEach-Object { $_.ToString('X2') }) -join ':'

# Probar desde el PC verificando de verdad (sin -k). --ssl-no-revoke: la autoridad local no publica CRL/OCSP
curl.exe --ssl-no-revoke --cacert "$env:USERPROFILE\Desktop\raiz_caddy_pasaporte.crt" https://localhost/api/v1/salud
```

El archivo `.crt` solo contiene la parte **pública** de la raíz; la clave privada nunca sale del volumen. Aun así,
no lo subas al repositorio ni lo publiques: quien tenga la raíz instalada confía en todo lo que esa autoridad firme.

### Pasar el `.crt` al dispositivo

- **iPad:** AirDrop desde un Mac/iPhone, o por correo como adjunto (ábrelo con la app Mail, no con otra de correo),
  o en la app Archivos (desde iCloud Drive o un pendrive) y tócalo.
- **Android:** `adb push "$env:USERPROFILE\Desktop\raiz_caddy_pasaporte.crt" /sdcard/Download/` con el teléfono por USB,
  o por correo y guardarlo en Descargas.

### Instalar y confiar en el iPad (iPadOS 16.4+)

1. Abre el archivo: el iPad dice «Perfil descargado».
2. **Ajustes → General → VPN y gestión de dispositivos** → el perfil «Caddy Local Authority…» → **Instalar**
   (pide el código del iPad). En «Más detalles» se ve la huella SHA-256: debe coincidir con la del PC.
3. **Ajustes → General → Información → Ajustes de confianza de certificados** → activa la **confianza total**
   para «Caddy Local Authority…». Sin este paso Safari y las apps siguen rechazando el certificado.
4. Prueba en Safari: `https://<IP del PC>/e/EST-03` debe abrir la página sin avisos.

Para quitarla: Ajustes → General → VPN y gestión de dispositivos → el perfil → Eliminar perfil.

### Instalar en Android (7 o superior)

1. **Ajustes → Seguridad → Cifrado y credenciales → Instalar un certificado → Certificado de CA** → «Instalar de
   todas formas» → elige el `.crt` en Descargas (el nombre del menú cambia según el fabricante; búscalo como
   «certificado» en Ajustes).
2. Prueba en Chrome: `https://<IP del PC>/e/EST-03` debe abrir sin aviso (Chrome sí confía en las CA del usuario).

Para quitarla: Ajustes → Seguridad → Cifrado y credenciales → Credenciales de confianza → pestaña Usuario.

> **Limitación de Android 7+:** las **apps** no confían por defecto en las CA instaladas por el usuario (solo en las
> del sistema), salvo que la app lo declare en su `network_security_config`. **PENDIENTE de verificar** si Expo Go
> lo hace. Si no confía, en Android la app sigue usando el túnel USB por HTTP
> (`adb reverse tcp:8000 tcp:8000` y `EXPO_PUBLIC_URL_API=http://127.0.0.1:8000`, como hoy) o un build de desarrollo
> que declare la CA. La página `/e/` en Chrome no tiene esta limitación.

### La app contra HTTPS

En `movil/.env`: `EXPO_PUBLIC_URL_API=https://<IP del PC>` (sin puerto; el mismo valor que `DIRECCION_SITIO`) y
`npx expo start --clear`. Requiere la raíz instalada y con confianza total (iPad) o la verificación pendiente de
Android. El túnel USB `http://127.0.0.1:8000` sigue funcionando igual.

### (Opcional) Navegador del PC

Solo si quieres abrir `https://localhost` en el navegador del PC sin aviso, puedes importar la raíz en el almacén
del **usuario** (no del equipo) y quitarla al terminar:

```powershell
Import-Certificate -FilePath "$env:USERPROFILE\Desktop\raiz_caddy_pasaporte.crt" -CertStoreLocation Cert:\CurrentUser\Root
Get-ChildItem Cert:\CurrentUser\Root | Where-Object Subject -like '*Caddy Local Authority*' | Remove-Item
```

No es necesario para `verificar_stack.ps1`, que usa `--cacert`.

## 5. Firewall de Windows (solo durante la demostración)

Para que el iPad o el teléfono lleguen a Caddy por la wifi, abre 80 y 443 **solo para el perfil de red Privada y la
subred local** (consola como administrador). El 8000 **no** se abre: la API solo escucha en `127.0.0.1`. Desde la
etapa 6 esta regla es además el control de red del panel `/admin` (ver «Panel `/admin`» en la sección 3): con
`-RemoteAddress LocalSubnet` solo los equipos de la misma red llegan al 443.

```powershell
New-NetFirewallRule -DisplayName 'Pasaporte Caddy (demostracion)' -Direction Inbound -Protocol TCP -LocalPort 80,443 -Profile Private -RemoteAddress LocalSubnet -Action Allow
# Si la regla ya existía sin la subred local, ajustarla:
Set-NetFirewallRule -DisplayName 'Pasaporte Caddy (demostracion)' -Profile Private -RemoteAddress LocalSubnet
Get-NetFirewallRule -DisplayName 'Pasaporte Caddy (demostracion)' | Get-NetFirewallAddressFilter   # RemoteAddress: LocalSubnet
```

Docker Desktop puede tener reglas propias que permiten sus puertos en otros perfiles; revísalas (comando al final de
esta sección) y, si alguna deja pasar el 443 en el perfil Público, desactívala tú mismo antes de la demostración.

Al terminar, ciérralo:

```powershell
Remove-NetFirewallRule -DisplayName 'Pasaporte Caddy (demostracion)'
```

- Si `Get-NetConnectionProfile` dice `Public`, la regla no aplica. Solo en una red de confianza (la del punto de
  acceso de la demostración), cámbiala con `Set-NetConnectionProfile -InterfaceAlias 'Wi-Fi' -NetworkCategory Private`
  (administrador). Nunca abras estos puertos en el perfil Público.
- Docker Desktop puede haber creado sus propias reglas al instalarse; revísalas con
  `Get-NetFirewallRule -DisplayName '*docker*' | Select-Object DisplayName, Enabled, Profile, Action`.

## 6. Verificación automática

```powershell
powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1
powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1 -SinLevantar
powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1 -Direccion 192.168.1.50 -ProbarPersistencia -ProbarCaidaApi
```

**Qué dirección usa.** `-Direccion` si se pasa; si no, la línea `DIRECCION_SITIO` de `infra/.env` (el script lee
solo esa línea); si no existe o está vacía, `localhost`. La primera línea de la salida dice cuál usó y de dónde salió.
Si Caddy **ya corre con otra** `DIRECCION_SITIO`, el script se detiene con `FALLA` sin tocar nada (recrearlo cambia
el certificado del sitio y los dispositivos conectados a la otra dirección dejarían de llegar). Para seguir: pasa la
dirección con que corre (`-Direccion 192.168.1.50`) o, si de verdad quieres cambiarla, agrega `-ForzarRecreacion`;
el script avisa con `AVISO` y lo recrea (la raíz no cambia). Con `-SinLevantar` nunca recrea nada. Si termina con
Caddy en una dirección distinta de la de `infra/.env`, lo recuerda al final con el comando para volver.

Levanta el stack, exporta la raíz a una carpeta temporal y verifica con `curl.exe --cacert` (nunca `-k`): salud por
HTTPS, redirección 80 → 443, `/e/EST-03` como `text/html` y byte a byte igual a `sitio/e/index.html`, que los códigos
mal formados (`/e/%3Cscript%3E…`, `/e/EST-3`, `/e/XYZ`) devuelven el mismo archivo sin reflejar lo recibido, los 404
(`/`, recorrido de rutas…), las cabeceras, el panel `/admin` (**falla si no está activo**, es decir, sin
`SECRETO_PANEL`; CSP, `Referrer-Policy: same-origin`, `no-store`, `lang="es"`, sin código en línea, recursos locales,
`/admin/statics`, redirección a `https://…/admin/login`, 404 propio y `POST` sin `Origin` válido → 403, sin escribir
en la base; los atributos de la cookie y el 404 desde una IP no privada se omiten: los cubren las pruebas de la API y
el firewall), el tope de 1 MB (2 MB con `Content-Length`, 2 MB fragmentado
y 1 000 001 bytes → 413 JSON de Caddy; 999 000 bytes y el lote de 200 eventos llegan a la API, que responde 401 por
el token falso), que la API sigue en `127.0.0.1:8000` y no responde por la IP de la LAN, que el registro de Caddy no
tiene IP de clientes y que el de PostgreSQL no guarda sentencias ni valores (ver abajo). `-ProbarPersistencia` hace
`down` (sin `-v`) y `up` y compara la huella de la raíz; `-ProbarCaidaApi` detiene la API, espera 502 en `/api/v1/salud`
y en `DELETE /api/v1/sesiones/<uuid>` verificando que ni el UUID ni `"uri"` queden en el registro de Caddy, y la vuelve
a levantar. Imprime `PASA`/`FALLA` por comprobación y sale con código 1 si algo falla. Si `sitio/e/index.html` no
existe usa un marcador temporal fuera del repositorio.

**Registro de PostgreSQL.** Comprueba con `SHOW` que `log_error_verbosity = terse` y `log_min_error_statement = panic`,
y provoca un 409 real: registra una sesión de prueba (UUID y token aleatorios, `version_app = 0.0.0-verificacion`) y
otra con el mismo token. Exige que `docker compose logs bd` tenga la línea de error con
`uq_sesion_visita_token_hash` y que **no** tenga ese `token_hash`, ninguno de los dos `uuid_sesion`, `DETAIL:` ni
`STATEMENT:`. Al terminar (aunque algo falle) borra la sesión de prueba, solo si el script la creó (`201` con
`nueva: true`) y solo con ese UUID y esa `version_app`. Si no hay versión publicada, la comprobación se omite.

El `curl.exe` de Windows (Schannel) no negocia HTTP/2, así que esa comprobación aparece como `OMITE`; el script pasa
`--ssl-no-revoke` porque la autoridad local no publica CRL ni OCSP (la cadena, la raíz y el nombre sí se verifican).

## 7. Modo piloto (dominio real; no activo)

En el servidor del centro, con el dominio que defina TI de Colbún (`pasaporte.<dominio>`, Informe 2, sección 3.4).
El `Caddyfile` trae el bloque comentado; para activarlo:

1. `DIRECCION_SITIO=pasaporte.<dominio>` en `infra/.env`; el DNS debe apuntar al servidor.
2. Comentar el bloque de demostración (`tls internal`) y descomentar **una** opción:
   - **A, certificado automático (ACME, Let's Encrypt):** `tls {$CORREO_ACME}` con `CORREO_ACME` en `.env` (el correo
     de contacto de TI, nunca de un visitante). Exige 80 y 443 alcanzables desde internet o un desafío DNS acordado
     con TI. Caddy obtiene y renueva el certificado solo; los dispositivos no instalan nada.
   - **B, certificado emitido por TI:** `tls /certs/certificado.pem /certs/llave.pem`, montando la carpeta en
     `/certs` solo lectura en `docker-compose.yml` (los archivos fuera del repositorio).
3. Subir HSTS a `max-age=31536000` y quitar `default_sni` (con dominio el cliente siempre envía SNI).
4. Revisar con TI qué red llega a `/admin` (solo red interna, etapa 6). En un servidor sin Docker Desktop, Caddy ve
   la IP real del cliente y `remote_ip private_ranges` sí filtra; ajustarlo a la subred exacta del centro si TI lo pide.

## 8. Respaldo y restauración de la base de desarrollo

Desde el incidente del 23-11-2026 (`docs/especificacion/06_flujo_trabajo.md`), **antes de cualquier trabajo que use
la base de desarrollo** (un agente, una prueba manual, una migración a mano) se corre el respaldo:

```powershell
powershell -ExecutionPolicy Bypass -File infra\respaldar_bd.ps1
```

Hace `pg_dump -Fc` (formato custom, **solo lectura**) de la base `POSTGRES_DB` dentro del contenedor `bd`
(`docker compose exec -T bd`, con el usuario y la base del entorno del contenedor: ninguna contraseña pasa por la
línea de comandos ni por el registro), comprueba que `pg_restore --list` lo lee, lo copia a
`infra\respaldos\<base>_AAAAMMDD_HHmmss.dump` (crea la carpeta si falta) y compara tamaño y SHA-256 con el del
contenedor. Imprime `OK` con la ruta, el tamaño y la huella, o `FALLA` con el motivo. Códigos de salida: `0` respaldo
verificado, `1` Docker o el servicio `bd` no disponibles, `2` falló `pg_dump`, `3` `pg_restore --list` no lo lee,
`4` la copia local falta, está vacía o no coincide, `5` error inesperado (una excepción de PowerShell; el mensaje dice
su tipo). Cualquier código distinto de `0` significa que **no hay respaldo nuevo**: no se sigue con el trabajo sobre la
base hasta resolverlo. Con el servicio `bd` detenido sale con `1` antes de escribir nada (verificado el 24-11-2026).
Los `docker` del guion corren con `$ErrorActionPreference = 'Continue'` solo dentro de la llamada y se juzgan por su
código de salida: en Windows PowerShell 5.1 una línea en stderr (por ejemplo el avance de `docker compose cp`) podría
detener el guion aunque el comando haya salido bien.

**El respaldo contiene datos de la base**: hashes de contraseña y correos de las cuentas del panel, auditoría y
sesiones anónimas. `infra/respaldos/` y `*.dump` están en `.gitignore`: **no se sube al repositorio ni se comparte**
(ni por chat, ni por correo, ni en un informe). Los respaldos viejos los borra a mano la persona dueña del PC.

### Restaurar (no lo hace ningún guion)

Restaurar **sobre la base de desarrollo la reemplaza**: se pierde todo lo que se hizo después del respaldo. Ningún
agente lo hace sin pedirle permiso explícito al usuario. Lo habitual es restaurar en una **base nueva o temporal** para
revisar o recuperar algo y compararla con la actual:

```powershell
$archivo = 'pasaporte_20261123_150000.dump'          # el respaldo a revisar
docker compose -f infra/docker-compose.yml cp "infra\respaldos\$archivo" "bd:/tmp/$archivo"
docker compose -f infra/docker-compose.yml exec -T bd sh -c 'createdb -U $POSTGRES_USER pasaporte_restaurada'
docker compose -f infra/docker-compose.yml exec -T bd sh -c "pg_restore -U `$POSTGRES_USER -d pasaporte_restaurada --no-owner /tmp/$archivo"
'\dt' | docker compose -f infra/docker-compose.yml exec -T bd sh -c 'psql -U $POSTGRES_USER -d pasaporte_restaurada'
# Al terminar: borrar el archivo copiado y la base temporal (solo esas, por su nombre exacto)
docker compose -f infra/docker-compose.yml exec -T bd sh -c "rm -f /tmp/$archivo"
docker compose -f infra/docker-compose.yml exec -T bd sh -c 'dropdb -U $POSTGRES_USER pasaporte_restaurada'
```

Para reemplazar la base de desarrollo (solo con el permiso del usuario y con un respaldo recién hecho de la actual):
detener la API (`docker compose -f infra/docker-compose.yml stop api`), restaurar con
`pg_restore -U $POSTGRES_USER -d $POSTGRES_DB --clean --if-exists --no-owner /tmp/<archivo>` dentro del contenedor
`bd` y volver a levantar la API. La base temporal no debe terminar en `_pruebas`: ese nombre lo recrea `pytest`.

## 9. Apagar

```powershell
docker compose -f infra/docker-compose.yml down       # conserva base de datos Y raíz de Caddy
docker compose -f infra/docker-compose.yml down -v    # BORRA base de datos y raíz: hay que reinstalar la raíz
```

## 10. Solución de problemas

| Síntoma | Causa probable y solución |
|---|---|
| `Bind for 0.0.0.0:443 failed: port is already allocated` | Otro programa usa 80/443 (IIS, Skype antiguo, otro proxy). `Get-NetTCPConnection -State Listen -LocalPort 80,443` y `Get-Process -Id <OwningProcess>`; ciérralo. |
| `docker-credential-desktop: executable file not found` | Ver `api/README.md` (agregar la carpeta de Docker Desktop al PATH). |
| `curl: (60) schannel: the revocation status is unknown` | Falta `--ssl-no-revoke` (Schannel intenta consultar revocación). |
| `curl: (60) ... certificate chain` o el navegador avisa | No se usa la raíz actual: exporta otra vez (¿se hizo `down -v`?) y compara la huella. |
| El iPad dice «no es de confianza» con el perfil instalado | Falta activar la confianza total (sección 4, paso 3). |
| El dispositivo no abre `https://<IP>` (tiempo agotado) | Firewall (sección 5), perfil de red Público, IP cambiada, o la wifi aísla a los clientes entre sí (redes de invitados): usa un punto de acceso propio. |
| Certificado para otro nombre (`localhost` en vez de la IP) | Caddy no se recreó tras cambiar `DIRECCION_SITIO`: `up -d --force-recreate caddy`; revisa con `docker compose -f infra/docker-compose.yml exec caddy printenv DIRECCION_SITIO`. |
| `/api/...` responde 502 | La API está detenida o reiniciándose: `docker compose -f infra/docker-compose.yml ps` y `logs api`. |
| `/e/EST-03` responde 404 | Falta `infra/sitio/e/index.html` (la carpeta se monta tal cual, solo lectura). |
| Caddy `unhealthy` | `docker compose -f infra/docker-compose.yml logs caddy`; suele ser un error del `Caddyfile` (validar con `docker run --rm -e DIRECCION_SITIO=localhost -v "${PWD}\infra\Caddyfile:/etc/caddy/Caddyfile:ro" caddy:2.11.9-alpine caddy validate --config /etc/caddy/Caddyfile`). |
