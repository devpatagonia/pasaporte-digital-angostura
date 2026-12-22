# Pasaporte Digital Visitante Angostura

Aplicación móvil para Android e iPad que acompaña al visitante del Centro de Visitantes Angostura (Colbún S.A.,
comunas de Santa Bárbara y Quilaco, Región del Biobío). En cada estación del recorrido se escanea un código QR o se
ingresa el código a mano, se ve el contenido, se descubren especies, se responde un desafío y se avanza en un
pasaporte digital con sellos e insignias. El recorrido funciona sin conexión.

Proyecto de Título TIHI84, Ingeniería en Informática, INACAP Los Ángeles, 2026.

El contenido sobre el centro proviene de fuentes web citadas y de confirmaciones del equipo, y está pendiente de
validación por el Centro de Visitantes.

## Funcionalidades

**Recorrido (sin conexión)**

- Sesión anónima, sin registro ni datos personales.
- Ocho estaciones: siete autoguiadas y una guiada (Tour de la Energía), que cierra el circuito y no tiene desafío.
- Lectura de QR con la cámara e ingreso manual del código (`EST-03` o `3`).
- Mapa del recorrido y plano del destino.
- Guías de consulta por estación (agua, flora, fauna, aves, central hidroeléctrica, comunas y parque).
- Desafíos en rondas con tres modos de dificultad, comodines, repaso y una ronda final (Gran Travesía).
- Colección de especies, sellos, porcentaje de avance, insignias y diploma.
- Interfaz y contenido en español de Chile e inglés.

**Con conexión (opcional)**

- Envío de eventos anónimos al servicio central, solo si el visitante acepta el aviso de datos, y borrado de esos
  datos a pedido.
- Descarga de versiones nuevas del contenido, verificadas por tamaño y SHA-256.
- Asistente del Centro (chat y modo voz), que responde con una base de conocimiento propia y usa servicios externos.
- Avatar del pasaporte con código de recuperación, sin datos personales.

**Administración**

- Panel web `/admin` con cuatro roles (administrador, editor, publicador y encargado).
- Edición de contenido en borrador, revisión y publicación, con auditoría.
- Indicadores mensuales, exportación CSV y QR imprimibles.
- Reinicio con PIN de los equipos facilitados por el Centro.

## Arquitectura

```mermaid
flowchart LR
  subgraph Dispositivo
    APP[App móvil<br>Expo y React Native] --> SQL[(SQLite local)]
  end
  subgraph Servidor[Servidor, Docker Compose]
    CADDY[Caddy<br>HTTPS] --> API[FastAPI<br>API y panel]
    API --> PG[(PostgreSQL)]
  end
  APP -. eventos, contenido,<br>avatar y asistente .-> CADDY
  NAV[Navegador] --> CADDY
  API -. solo asistente .-> IA[Gemini API<br>OpenRouter]
```

- **App móvil (local-first).** Capas de interfaz, dominio (lógica pura) y persistencia en SQLite. Cada acción del
  visitante se guarda junto con su evento de sincronización en la misma transacción.
- **Servicio central.** API REST en `/api/v1` sobre PostgreSQL. La recepción de eventos es idempotente
  (UUID y `ON CONFLICT DO NOTHING`). El panel de administración usa SQLAdmin.
- **Caddy.** Termina HTTPS, sirve la página `/e/{código}` de los QR y reenvía `/api` y `/admin` a la API.
  La API se publica solo en `127.0.0.1:8000` y PostgreSQL no se publica.

**Privacidad.** Las visitas son anónimas: no se guardan nombre, RUT, correo, ubicación precisa ni fotos del
visitante. El envío de la visita requiere consentimiento y la app funciona igual sin él. El panel guarda las cuentas
del personal, con contraseñas protegidas con Argon2id.

**Formato del QR.** `https://pasaporte.<dominio>/e/EST-03`. La app extrae el código sin abrir la dirección.

## Tecnologías y versiones

| Área | Tecnología | Versión |
|---|---|---|
| App móvil | Expo SDK | 58.0.22 |
| | React Native / React | 0.88.1 / 19.3.0 |
| | Expo Router | 58.0.29 |
| | TypeScript (estricto) | 6.0 |
| | expo-sqlite / expo-camera | 58.0.15 / 58.0.14 |
| Servicio central | Python | 3.13 |
| | FastAPI / Uvicorn / Pydantic | 0.162.7 / 0.53.0 / 2.13.5 |
| | SQLAlchemy / psycopg / Alembic | 2.0.58 / 3.3.8 / 1.19.2 |
| | SQLAdmin / argon2-cffi | 0.32.0 / 25.1.0 |
| Infraestructura | PostgreSQL | 18.7 |
| | Caddy | 2.11.9 |
| | Docker Compose | v2 |
| Calidad | Jest, pytest, Locust, ESLint, Prettier, Ruff, mypy | |

Las versiones están fijadas en `movil/package-lock.json`, `api/requirements*.txt` e `infra/docker-compose.yml`.

## Estructura del repositorio

```
.
├── movil/        App Expo (Android e iPad)
│   └── src/      app (rutas), ui, dominio, datos, sincronizacion, actualizacion,
│                 asistente, voz, avatar, quiz, estado, idiomas, tema
├── api/          Servicio central: app, migraciones Alembic, pruebas, openapi.json
├── infra/        Docker Compose, Caddyfile, página de los QR y guion de respaldo
├── contenido/    Contenido del recorrido, banco de preguntas, guías, imágenes y base del asistente
├── docs/         Informes, especificación, manuales, fuentes y modelo de datos
└── CLAUDE.md     Reglas del proyecto para los agentes de desarrollo
```

## Instalación y ejecución

Resumen para Windows 11 con PowerShell. El detalle completo está en el
[manual técnico](docs/entrega/Manual_tecnico_instalacion.md).

**Requisitos:** Git, Docker Desktop, Node.js 22.13 o superior, Expo Go para SDK 58 en el dispositivo (Android 7 o
superior, iPadOS 16.4 o superior) y, para la conexión por USB, Android Platform Tools (`adb`).

### Solo la app, sin servidor

```powershell
git clone https://github.com/devpatagonia/pasaporte-digital-angostura.git
cd pasaporte-digital-angostura\movil
npm install
npx expo start
```

Abre el proyecto con Expo Go. Sin configuración adicional, el recorrido funciona completo y sin conexión.

### Servicio central

Desde la raíz del repositorio:

```powershell
Copy-Item infra\.env.ejemplo infra\.env
notepad infra\.env    # define credenciales propias
docker compose -f infra/docker-compose.yml up -d --build --wait
docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido
docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador
```

- Salud de la API: `http://127.0.0.1:8000/api/v1/salud`
- Panel: `https://<DIRECCION_SITIO>/admin` (requiere `SECRETO_PANEL` en `infra/.env` y confiar en el certificado raíz
  de Caddy, ver [infra/README.md](infra/README.md))
- El asistente requiere una clave de Gemini en `infra/.env`; el resto del sistema funciona sin ella.

### Conectar la app con el servidor

Con el teléfono Android conectado por USB:

```powershell
cd movil
Copy-Item .env.ejemplo .env
adb reverse tcp:8000 tcp:8000
npx expo start --clear
```

Los archivos `.env` contienen la configuración local y las claves: no se suben al repositorio.

## Pruebas y calidad

App, desde `movil/`:

```powershell
npx tsc --noEmit
npm run lint
npm run format:check
npm test
npm run test:cobertura    # umbral de 60 % en src/dominio
```

Servicio central, desde la raíz (las pruebas usan una base aparte, terminada en `_pruebas`):

```powershell
docker compose -f infra/docker-compose.yml run --rm api pytest
docker compose -f infra/docker-compose.yml run --rm --no-deps api ruff check .
docker compose -f infra/docker-compose.yml run --rm --no-deps api mypy
```

Infraestructura: `powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1`.

Los flujos de extremo a extremo de la app con Maestro están en `movil/.maestro/`.

## Estado del proyecto

El modo implementado para la demostración es un notebook con Docker y la app en Expo Go. La generación del APK está
planificada en [docs/fase5_apk.md](docs/fase5_apk.md) y el despliegue piloto con dominio propio es una propuesta. El
estado detallado y los pendientes se registran en
[06 · Flujo de trabajo](docs/especificacion/06_flujo_trabajo.md), sección «Estado actual».

## Documentación

**Entrega**

- [Informe final](docs/entrega/Informe_final.md)
- [Manual técnico de instalación](docs/entrega/Manual_tecnico_instalacion.md)
- [Base de datos](docs/entrega/Base_de_datos.md) y [esquema SQL](docs/entrega/esquema_postgresql.sql)
- [Datos y perfiles de prueba](docs/entrega/Datos_y_perfiles_de_prueba.md)

**Informes**

- [Informe 1: formulación](docs/informes/Informe1_v2.md)
- [Informe 2: diseño](docs/informes/Informe2_v4.md)

**Especificación**

- [01 Pantallas](docs/especificacion/01_pantallas.md)
- [02 Datos locales](docs/especificacion/02_datos_locales.md)
- [03 Contenido](docs/especificacion/03_contenido.md)
- [04 Marca](docs/especificacion/04_marca.md)
- [05 API](docs/especificacion/05_api.md) y [contrato OpenAPI](api/openapi.json)
- [06 Flujo de trabajo](docs/especificacion/06_flujo_trabajo.md)
- [07 Diseño de interfaz](docs/especificacion/07_diseno_ui.md)
- [08 Avatar](docs/especificacion/08_avatar.md)
- [09 Panel](docs/especificacion/09_panel.md)
- [10 Voz](docs/especificacion/10_voz.md)

**Modelo y componentes**

- [Modelo de datos (DBML)](docs/Modelo_datos_Pasaporte_Digital.dbml)
- [Inventario de diagramas](docs/inventario_diagramas.md)
- [App móvil](movil/README.md), [servicio central](api/README.md) e [infraestructura](infra/README.md)

## Integrantes

- Juan Jara
- Daniel Beltran
- Gerald Salazar

Académico guía: Jonathan Garrido.

## Créditos y uso de material

- El logo y los colores de Colbún, así como el logo de Angostura del Biobío y la mascota del Centro de Visitantes, se
  usan con autorización ([registro](docs/fuentes/marca/autorizacion.md)). Son de sus titulares y no se pueden
  reutilizar fuera del proyecto sin permiso.
- Las fotografías de Wikimedia Commons conservan la licencia y el autor de cada una. La tipografía Oswald se usa bajo
  SIL Open Font License 1.1. El detalle de fuentes, autores y licencias está en
  [docs/fuentes/README.md](docs/fuentes/README.md).
- El plano del destino proviene del sitio oficial de Angostura del Biobío; su permiso de uso está pendiente de
  confirmación con el Centro de Visitantes.
- El repositorio no incluye un archivo de licencia de código.
