# Manual técnico de instalación · Pasaporte Digital Visitante Angostura

Proyecto de Título TIHI84 · Ingeniería en Informática · INACAP Los Ángeles · 2026.
Equipo: Juan Jara, Daniel Beltran y Gerald Salazar. Versión del 21/12/2026, rama `etapa-7-entrega`.

Este manual explica cómo instalar y poner en marcha el sistema completo:
- la **app móvil** (Android e iPad);
- el **servicio central** (API, base de datos y panel);
- el **proxy HTTPS**.

El detalle de cada parte está en los README del repositorio que se citan en cada sección. Todos los comandos son para
PowerShell en Windows 11 y se ejecutan desde la raíz del repositorio, salvo que se indique otra carpeta.

## 1. Requisitos

### Hardware

| Equipo | Mínimo recomendado |
|---|---|
| Servidor de la demostración (notebook) | CPU de 4 núcleos, 8 GB de RAM (CP-17 se midió con 8 núcleos y 11,6 GB asignados a Docker), 10 GB libres en disco |
| Teléfono Android | Android 7 o superior, cámara para leer QR |
| iPad | iPadOS 16.4 o superior |
| Red | Cable USB (recomendado para la demostración) o Wi-Fi que no aísle a los equipos entre sí |

### Software

| Herramienta | Versión | Uso |
|---|---|---|
| Windows 11 con PowerShell 5.1 | — | Sistema operativo del servidor de la demostración |
| Docker Desktop (Docker Compose v2) | actual | Contenedores `bd`, `api` y `caddy` |
| Node.js | 22.13 o superior | Herramientas de la app y pruebas Jest |
| Git | actual | Obtener el repositorio |
| Expo Go | para SDK 58 | Ejecutar la app en el teléfono sin compilarla |
| Android Platform Tools (`adb`) | actual | Conexión por USB (`adb reverse`) |

### Instalación de las herramientas del entorno

Se instalan una sola vez con `winget`, en PowerShell como administrador:

```powershell
winget install --id Docker.DockerDesktop -e
winget install --id OpenJS.NodeJS.LTS -e
winget install --id Git.Git -e
winget install --id Google.PlatformTools -e
```

1. **Docker Desktop:** después de instalarlo hay que reiniciar Windows, abrir Docker Desktop y aceptar que active WSL 2.
   Docker Desktop debe quedar abierto mientras se use el servidor.
2. **Expo Go:** en el teléfono Android se instala desde Google Play, y en el iPad desde App Store.
3. **Depuración USB:** en el teléfono se activa en «Opciones de desarrollador». Al conectarlo al notebook, hay que
   aceptar la huella del equipo.
4. **Comprobar las herramientas:** se abre una consola nueva y se ejecutan estos comandos. Cada uno debe responder con
   su versión; `adb devices` debe mostrar el teléfono como `device`.

```powershell
docker --version
docker compose version
node -v
npm -v
git --version
adb devices
```

Las dependencias del proyecto **no** se instalan a mano:
- las del servidor (Python y sus bibliotecas) las instala Docker al construir la imagen `api` (sección 4, paso 3);
- las de la app las instala `npm install` (sección 6, paso 1), con las versiones fijadas en `movil/package-lock.json`.

## 2. Tecnologías y versiones (fijadas)

**App móvil** (`movil/package.json`)

| Componente | Versión |
|---|---|
| Expo SDK | 58.0.22 |
| React Native | 0.88.1 |
| React | 19.3.0 |
| TypeScript | 6.0, en modo estricto |
| Expo Router | 58.0.29 |
| expo-sqlite | 58.0.15 |
| expo-camera | 58.0.14 |
| expo-crypto | 58.0.7 |
| expo-secure-store | 58.0.3 |
| react-native-svg | 15.16.0 |

Pruebas con Jest y jest-expo.

**Servicio central** (`api/requirements.txt` y `api/Dockerfile`)

| Componente | Versión |
|---|---|
| Python | 3.13.18 (`python:3.13.18-slim-trixie`) |
| FastAPI | 0.162.7 |
| Uvicorn | 0.53.0 |
| Pydantic | 2.13.5 |
| SQLAlchemy | 2.0.58 |
| psycopg | 3.3.8 |
| Alembic | 1.19.2 |
| SQLAdmin | 0.32.0 |
| argon2-cffi | 25.1.0 |
| Pillow | 13.0.0 |

Pruebas con pytest y Locust 2.43.3. Calidad con Ruff y mypy.

**Base de datos y proxy** (`infra/docker-compose.yml`)

| Componente | Versión |
|---|---|
| PostgreSQL | 18.7 (`postgres:18.7-trixie`) |
| Caddy | 2.11.9 (`caddy:2.11.9-alpine`) |

**Servicios externos** (solo los usa el asistente; el resto del sistema funciona sin ellos)
- **Gemini API:** modelo de chat, búsqueda web, transcripción de voz y voz sintética.
- **OpenRouter:** respaldo del chat.

## 3. Arquitectura

- **App móvil (local-first):** tiene tres capas: interfaz, dominio y persistencia en SQLite. Todo el recorrido funciona
  sin conexión. Cada acción del visitante se guarda junto con su evento de sincronización en la misma transacción.
- **Servicio central:** FastAPI en `/api/v1` con PostgreSQL. Recibe los eventos de forma idempotente (UUID con `ON CONFLICT DO NOTHING`), distribuye las versiones de contenido con su huella
  SHA-256, respalda el avatar y atiende el asistente.
- **Panel de administración `/admin`:** está hecho con SQLAdmin y maneja cuatro roles: administrador, editor, publicador y encargado.
- **Caddy:** termina HTTPS (con `tls internal` en la demostración), sirve la página `/e/{código}` de los QR y reenvía
  `/api` y `/admin` a la API.

**Puertos:**
- La API escucha en `127.0.0.1:8000`.
- Caddy escucha en los puertos 80 y 443.
- PostgreSQL no se publica fuera de la red interna de Docker.

Los diagramas son las figuras 5 (componentes), 7 (topología) y 8 (despliegue) del informe, y su inventario está en `docs/inventario_diagramas.md`.

## 4. Instalación del servicio central

1. **Obtener el código:**
   ```powershell
   git clone https://github.com/devpatagonia/pasaporte-digital-angostura.git
   cd pasaporte-digital-angostura
   git checkout etapa-7-entrega
   ```
2. **Configurar las variables** (el archivo `infra/.env` nunca se sube al repositorio):
   ```powershell
   Copy-Item infra\.env.ejemplo infra\.env
   notepad infra\.env
   ```

   | Variable | Contenido |
   |---|---|
   | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Credenciales propias de la base |
   | `DIRECCION_SITIO` | IP o dominio del servidor, para HTTPS |
   | `SECRETO_PANEL` | 32 caracteres o más. Sin este valor, `/admin` responde 404 |
   | `GEMINI_API_KEY` | Opcional; sin ella el asistente queda desactivado |
   | `OPENROUTER_API_KEY` | Opcional; respaldo del asistente |
   | `CHAT_*` | Modelo, topes diarios y voz del asistente. Cada una trae su valor por omisión en `.env.ejemplo` |

3. **Levantar los contenedores.** La API aplica las migraciones Alembic al arrancar, es decir, crea la base:
   ```powershell
   docker compose -f infra/docker-compose.yml up -d --build --wait
   docker compose -f infra/docker-compose.yml ps
   Invoke-RestMethod http://127.0.0.1:8000/api/v1/salud    # {"estado":"ok","base_datos":"ok"}
   ```
4. **Cargar el contenido publicado:**
   ```powershell
   docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido
   ```
5. **Crear el primer administrador del panel.** El comando es interactivo y la contraseña no se muestra:
   ```powershell
   docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador
   ```
6. **Abrir el panel** en `https://<DIRECCION_SITIO>/admin`.
   - Desde ahí se crean las demás cuentas y se fija el PIN de reinicio del centro, en Configuración.
   - Para que el navegador o el dispositivo confíe en el certificado, hay que instalar la raíz de Caddy: `infra/README.md`, sección 4.

### Configurar el asistente (Gemini y OpenRouter)

El asistente con IA es el único componente que usa servicios externos. Las claves se guardan solo en `infra/.env`, en
el servidor: nunca se suben al repositorio ni van dentro de la app. Sin claves, el asistente responde que no está
disponible y el resto del sistema funciona igual.

1. **Obtener la clave de Gemini (proveedor principal):**
   - Entrar a Google AI Studio (https://aistudio.google.com) con una cuenta de Google.
   - Crear una clave en «Get API key».
   - Con la facturación activa, Google no usa los datos enviados para entrenar sus modelos.
2. **Obtener la clave de OpenRouter (respaldo, opcional):**
   - Crear una cuenta en https://openrouter.ai y generar una clave en «Keys».
   - Se usa solo si Gemini falla.
3. **Escribir las claves en `infra/.env`:**
   ```
   GEMINI_API_KEY=<clave de Google AI Studio>
   OPENROUTER_API_KEY=<clave de OpenRouter>
   ```
4. **Revisar las demás variables del asistente.** Todas traen un valor por omisión en `infra/.env.ejemplo`:

   | Variable | Valor de ejemplo | Para qué sirve |
   |---|---|---|
   | `CHAT_MODELO` | `gemini-3.5-flash-lite` | Modelo de Gemini (identificador exacto de AI Studio) |
   | `CHAT_MODELO_OPENROUTER` | `google/gemini-3.5-flash-lite` | Mismo modelo en OpenRouter |
   | `CHAT_TOPE_DIARIO` | `1500` | Consultas por día de todo el servicio, para controlar el gasto. Por dispositivo: 8 por minuto y 80 por día |
   | `CHAT_BUSQUEDA_WEB` | `1` | Búsqueda en la web (`0` la apaga sin tocar la app) |
   | `CHAT_TOPE_WEB_DIARIO` | `300` | Búsquedas web por día en total |
   | `CHAT_IMAGENES` | `1` | Permite enviar una foto al asistente |
   | `CHAT_TOPE_IMAGEN_DIARIO` | `300` | Fotos por día en total |
   | `CHAT_VOZ` | `1` | Modo voz (`0` lo apaga) |
   | `CHAT_TOPE_VOZ_DIARIO` | `600` | Consultas por voz al día en total |
   | `CHAT_VOZ_TTS` | `1` | Voz natural de Gemini para la respuesta hablada. Sin ella, la app usa la voz del teléfono |
   | `CHAT_VOZ_TTS_VOZ` | `Sulafat` | Voz de Gemini que se usa |

5. **Aplicar los cambios.** La API lee `infra/.env` al arrancar, así que hay que recrear su contenedor:
   ```powershell
   docker compose -f infra/docker-compose.yml up -d --force-recreate --wait api
   ```
6. **Probar el asistente:** con el notebook conectado a internet, abrir el asistente en la app y hacer una pregunta
   sobre el centro.
   - Si responde, la configuración está bien.
   - Si dice que no está disponible, revisar la clave y el registro de la API:
     ```powershell
     docker compose -f infra/docker-compose.yml logs api
     ```
     El registro nunca muestra la clave.

## 5. Base de datos

- **Script de creación:** `docs/entrega/esquema_postgresql.sql` es el esquema completo de las 19 tablas, con índices, restricciones y
  disparadores, sin datos. La fuente de verdad son las migraciones de `api/alembic/versions/`, que se aplican con
  `alembic upgrade head`.
- **Modelo y diccionario:** figura 6 del informe, `docs/Modelo_datos_Pasaporte_Digital.dbml` y `docs/inventario_diagramas.md`, sección 7.
- **Base local de la app (SQLite):** tiene 21 tablas y se crea sola en el teléfono al abrir la app, con las migraciones de
  `movil/src/datos/migraciones/`.
- **Respaldo:**
  - Se hace con `infra\respaldar_bd.ps1` (pg_dump).
  - La restauración está en `infra/README.md`, sección 8.
- **Datos y perfiles de prueba:** `docs/entrega/Datos_y_perfiles_de_prueba.md`.

## 6. Instalación de la app móvil

1. **Instalar las dependencias** desde `movil/`:
   ```powershell
   cd movil
   npm install
   Copy-Item .env.ejemplo .env
   ```
2. **Dirección del servidor.** En `movil/.env`, la variable `EXPO_PUBLIC_URL_API` puede tomar dos valores:
   - `http://127.0.0.1:8000` con el teléfono conectado por USB;
   - `https://<DIRECCION_SITIO>` por Wi-Fi.

   Sin esta variable, la app funciona igual pero sin conexión.
3. **Conexión por USB (recomendada):**
   ```powershell
   adb reverse tcp:8081 tcp:8081
   adb reverse tcp:8000 tcp:8000
   ```
4. **Iniciar la app** y abrirla en Expo Go:
   ```powershell
   npx expo start --clear
   ```
   Para ver el modo «Equipo del centro», con reinicio por PIN, se agrega `EXPO_PUBLIC_MODO_EQUIPO_CENTRO=1` en `movil/.env`.
5. **APK de Android.**
   - El plan está en `docs/fase5_apk.md`.
   - La dirección del servidor queda fija dentro del APK al compilarlo.

## 7. Verificación

Desde `movil/`:

| Comando | Qué verifica | Resultado esperado |
|---|---|---|
| `npx tsc --noEmit` | Tipos de TypeScript | Sin errores |
| `npm run lint` | Reglas de ESLint | Sin errores |
| `npm run format:check` | Formato con Prettier | Sin errores |
| `npm test` | Pruebas Jest | 1.835 pruebas aprobadas (21/12/2026) |

Para el servidor:
- **Pruebas:** pytest corre contra una base `_pruebas`, nunca contra la de desarrollo. Ver `api/README.md`, «Correr las pruebas».
- **Verificación automática del stack:** `infra/README.md`, sección 6.

## 8. Despliegue

- **Demostración:** notebook con Docker Desktop y teléfono por USB con Expo Go. Este es el modo implementado.
- **Piloto, propuesto:**
  - Servidor con Docker Engine y dominio real.
  - Caddy con certificado público.
  - APK distribuido antes de la visita.
  - Detalle en `infra/README.md`, sección 7.
- **Apagar** (sin `-v`, para conservar los datos):
  ```powershell
  docker compose -f infra/docker-compose.yml down
  ```

## 9. Solución de errores

| Síntoma | Causa y solución |
|---|---|
| `docker-credential-desktop: executable file not found` | Agregar la carpeta de Docker Desktop al PATH (`api/README.md`) |
| `port is already allocated` en el 80 o el 443 | Otro programa usa el puerto. Identificarlo con `Get-NetTCPConnection -State Listen -LocalPort 80,443` y cerrarlo |
| `/api/...` responde 502 | La API está detenida o reiniciándose. Revisar con `docker compose -f infra/docker-compose.yml logs api` |
| `/admin` responde 404 | Falta `SECRETO_PANEL` en `infra/.env`. Agregarlo y repetir el `up -d --build` |
| El teléfono no llega al servidor por Wi-Fi | La red aísla a los equipos (es común en redes de invitados o universitarias). Usar USB con `adb reverse` o un punto de acceso propio |
| El navegador o el iPad no confía en HTTPS | Falta instalar o activar la raíz de Caddy (`infra/README.md`, sección 4) |
| La app muestra «Sin conexión» con el servidor arriba | `EXPO_PUBLIC_URL_API` está mal o falta `adb reverse`. Corregir y reiniciar Metro con `npx expo start --clear` |
| Pantalla roja «useDatos debe usarse dentro de ProveedorDatos» | Es un efecto de la recarga en caliente durante el desarrollo. Recargar la app (tecla `r` en Metro) |
| El asistente no responde | Falta internet en el servidor, falta `GEMINI_API_KEY` o se alcanzó el tope diario (`CHAT_TOPE_DIARIO`) |
| Una sesión antigua muestra 4 insignias en vez de 18 | La sesión quedó asociada a su versión de contenido (RN01). Iniciar un recorrido nuevo o reiniciar el equipo con el PIN |

La lista completa está en `infra/README.md`, sección 10.
