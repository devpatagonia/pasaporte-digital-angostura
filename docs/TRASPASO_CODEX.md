# Traspaso del proyecto a Codex

Pasaporte Digital Visitante Angostura · Proyecto de Título TIHI84 · INACAP Los Ángeles · 2026

Documento preparado el 25-11-2026 para que Codex continúe el desarrollo **exactamente** como lo ha hecho
Claude Code hasta ahora. Léelo completo y con calma antes de hacer cualquier cosa. Si algo de este
documento contradice `CLAUDE.md` o los informes de `docs/informes/`, **mandan ellos** y debes avisarlo
antes de decidir.

> **Punto actual (19-12-2026):** este documento es histórico (corte del 25-11-2026). El estado vigente está en
> `docs/especificacion/06_flujo_trabajo.md`, sección «Estado al 19-12-2026», y en `git log`. Rama de trabajo:
> `etapa-7-entrega`. Contenido real: versión 105 con 18 insignias. Migraciones: servidor hasta 0013, app hasta 013.

---

## 0. Cómo usar este documento

**Para Gerald (el usuario):** al abrir Codex en la consola, desde `C:\proyecto_titulo`, pídele:

> Lee AGENTS.md y después docs/TRASPASO_CODEX.md completos y con detalle. Sigue la sección 1 al pie de
> la letra. Luego lee lo que indica la sección 15 y entrégame el informe inicial que pide esa sección.
> No modifiques nada, no escribas código y no ejecutes comandos que escriban hasta que yo te lo diga.

Si tu versión de Codex lo permite, ábrelo en modo de **solo lectura** para esa primera sesión (sandbox de
solo lectura y aprobación de cada comando). Cambia a un modo con escritura solo cuando autorices el primer
trabajo.

**Para Codex:** este documento es tu punto de partida. Tu primera tarea es **solo leer y entregar un
informe** (sección 15). No escribes código, no editas archivos, no haces commits ni push, no ejecutas
migraciones ni pruebas contra la base de desarrollo, hasta que Gerald te lo autorice explícitamente, tarea
por tarea.

---

## 1. Reglas absolutas para Codex

Estas reglas no se negocian ni se interpretan. Si una tarea parece exigir romper alguna, **detente y
pregunta**.

### 1.1 Autorización
1. **No modificas nada sin autorización explícita de Gerald** para esa tarea concreta. Leer está permitido;
   escribir, borrar, mover, formatear, instalar, migrar, hacer commit o push, no.
2. **No escribes código por iniciativa propia.** Aunque veas un error, lo reportas; no lo corriges.
3. Cuando Gerald te autoriza una tarea, haces **solo esa tarea**. Nada de «mejoras de paso».
4. Cada parte del proyecto sigue el ciclo de la sección 3: análisis primero, implementación solo después de
   que el guía apruebe las decisiones.
5. **Los hallazgos de una revisión no se corrigen hasta que Gerald los apruebe.** Reportas y esperas.

### 1.2 Fuente de verdad
- Orden de autoridad: Informe 1 v2 y Informe 2 v4 (`docs/informes/`) > `CLAUDE.md` > `docs/especificacion/*.md`
  y el DBML (`docs/Modelo_datos_Pasaporte_Digital.dbml`) > este documento.
- Antes de cada parte, lee el archivo de especificación que corresponde (tabla en `CLAUDE.md`).
- Si encuentras contradicciones entre documentos, **las reportas** con archivo y línea; no eliges tú.

### 1.3 Seguridad de datos (hubo un incidente real, ver sección 9.4)
- **Ningún comando que borre** sin pedir permiso antes: `docker compose down -v`, `docker image prune`,
  `docker volume rm`, `rm`/`Remove-Item` de datos, `DROP`, `TRUNCATE`, `DELETE` masivo, `git reset --hard`,
  `git clean`, `git push --force`. Tampoco contenedores, imágenes o volúmenes «que parecen temporales»: solo
  se borra lo que tú mismo creaste y por su nombre exacto (`docker rm -f -v <nombre>`).
- **Base de desarrollo (`pasaporte`):** nunca corres `pytest`, `alembic downgrade`, sondas ni guiones con
  `DELETE`/`TRUNCATE` contra ella. pytest corre **solo** contra `pasaporte_pruebas` (la conftest lo exige y se
  detiene con código 13 si no). Antes de cualquier trabajo que use la base de desarrollo (aplicar una
  migración, consultas de diagnóstico), se corre `infra\respaldar_bd.ps1`.
- Las consultas de diagnóstico a la base de desarrollo van en transacción de solo lectura, comprobando antes
  `SELECT current_database()`, y nunca imprimen hashes de tokens, correos ni contraseñas.
- **Nunca** subas ni muestres `infra/.env`, certificados (`*.crt`), respaldos (`infra/respaldos/`) ni
  contraseñas. Están en `.gitignore`; no los saques de ahí.
- Nunca guardes datos personales del visitante (nombre, RUT, correo, ubicación precisa, fotos) (RNF09).

### 1.4 Idioma y estilo
- Respondes, comentas y escribes documentación **en español de Chile**, con tildes.
- Identificadores de código en español y **sin tildes** (`estacion`, `sesionVisita`, `servicio_publicacion`).
- Comandos para **Windows 11 y PowerShell** (VS Code). Ojo con PowerShell 5.1 y las comillas de `curl.exe`.
- **Regla de emojis (preferencia fija del usuario):** jamás emojis en código, comentarios, strings, pruebas,
  logs, mensajes ni documentación. Los símbolos ★ ✓ ✕ en comentarios y documentación describen íconos
  vectoriales de la interfaz y están permitidos. Si una prueba necesita un carácter de 4 bytes, se usa uno
  que no sea emoji (U+20BB7) escrito con secuencia de escape. Lo que una persona escribe en el panel como
  contenido es dato, no código.
- Contenido provisional siempre marcado `[PRUEBA]`. No inventes contenido real del centro.

### 1.5 Concurrencia
- **Nunca trabajan dos agentes a la vez en la misma carpeta** (Codex y Claude Code, o dos sesiones de Codex).
  Se pisan archivos, commits y resultados de pruebas. Si Gerald necesita trabajo en paralelo, se usa un
  `git worktree` en otra carpeta y otra rama.
- No edites archivos de `movil/` mientras Metro está corriendo una prueba manual de Gerald.

### 1.6 Versiones
- No actualices el SDK de Expo, React Native, Python, PostgreSQL ni dependencias mayores sin preguntar.
- Solo módulos compatibles con **Expo Go** (nada que requiera código nativo propio).

---

## 2. Qué es el proyecto

App móvil multiplataforma (Android e iPad) que acompaña al visitante del **Centro de Visitantes Angostura**
(Colbún S.A., Santa Bárbara y Quilaco, Biobío). En cada una de las **8 estaciones** el visitante escanea un
QR (o ingresa el código), ve el contenido, descubre especies, responde un desafío y avanza en su pasaporte
(sellos, porcentaje, insignias). Funciona **sin conexión** (local-first). Los datos de la visita son
**anónimos** y se envían a un servicio central solo si el visitante acepta (RN09).

Además hay un **servicio central** (API FastAPI + PostgreSQL) que recibe los eventos de forma idempotente,
distribuye versiones del contenido, y ofrece un **panel de administración** para el personal del centro:
usuarios y roles, edición del contenido en borrador, revisión y publicación, e indicadores agregados.

Equipo: Juan Jara, Daniel Beltran, Gerald Salazar. Académico guía: Jonathan Garrido. En la práctica,
**Gerald desarrolla solo** con asistentes de IA.

Estaciones (nombres de trabajo, a validar con el centro): EST-01 Ciclo de la vida · EST-02 Flora local ·
EST-03 Fauna local · EST-04 Proyecto hidroeléctrico · EST-05 Comuna de Quilaco · EST-06 Comuna de Santa
Bárbara · EST-07 Destino turístico · EST-08 Tour de la Energía (guiada, **sin desafío**).

---

## 3. Cómo se ha trabajado (y cómo debes trabajar tú)

Hay tres papeles:
- **Gerald:** decide, ejecuta las pruebas manuales en el emulador y el navegador, toma las capturas.
- **El guía** (Claude en claude.ai, actuando como desarrollador senior estricto): lee los informes y el repo,
  decide qué se construye, escribe los pedidos para el agente ejecutor, revisa sus reportes directamente en
  el repositorio, guía las pruebas manuales y guarda las capturas en `docs/capturas/etapa-N/`.
- **El agente ejecutor:** hasta ahora Claude Code; desde ahora, **tú (Codex)**. Ejecutas los pedidos del guía.

El ciclo de cada parte, sin excepciones:
1. **Fase 1, análisis (solo lectura).** Lees informes, especificación, DBML y código; entregas un informe con
   definiciones, propuestas y **decisiones que le corresponden al guía**, marcadas como tales. No escribes
   código ni ramas ni commits.
2. **Decisiones del guía.** Gerald te pega la decisión del guía. Implementas exactamente eso.
3. **Fase 2, implementación.** Un commit por tema, pruebas que **fallan sin la corrección** (compruébalo
   quitando la corrección y restaurándola), documentación al día (05, 06, README, DBML).
4. **Revisión independiente.** Al terminar, una revisión en solo lectura con el rol de revisor (sección 14),
   clasificada en Bloqueante, Importante y Menor. **No corriges** sus hallazgos.
5. **Reporte.** Hashes de los commits, totales (pytest, ruff, Jest si cambió `movil/`), qué hiciste distinto
   de lo pedido y por qué, y el informe del revisor **tal cual**.
6. **El guía revisa en el repo** y decide qué hallazgos se corrigen. Vuelve al paso 3 con las correcciones.
7. **Prueba manual de Gerald** guiada paso a paso, con capturas. Las capturas van en **su propio commit**
   titulado «Capturas de …».
8. Se registra en `docs/especificacion/06_flujo_trabajo.md` lo verificado, las decisiones y las limitaciones.

Formato de tus reportes: en español, directo, con tablas cuando ayuden, sin relleno. Reporta los errores
propios con honestidad (por ejemplo, si cambiaste los saltos de línea de un archivo por accidente).

---

## 4. Tecnologías

### App móvil (`movil/`)
| Pieza | Versión |
|---|---|
| Expo SDK | ~58.0.22 (no actualizar) |
| React Native | 0.88.1 |
| Expo Router | ~58.0.29 (rutas en `movil/src/app/`) |
| expo-sqlite / expo-camera / expo-crypto | ~58.0.15 / ~58.0.14 / ~58.0.7 |
| TypeScript | ~6.0.3, modo estricto |
| Pruebas | Jest ~30.5 con jest-expo y React Native Testing Library |
| Calidad | ESLint (`npm run lint`), Prettier (`npm run format:check`), `npm run typecheck` |
| Versión de la app | `0.5.0` en `movil/app.json` y `package.json` (sube con cada tag `v0.N`) |

Prueba en desarrollo: emulador Android **Pixel 4** con **Expo Go 58.0.5** (la 58.0.6 está pendiente de
actualizar). iPad pendiente.

### Servidor (`api/`) e infraestructura (`infra/`)
| Pieza | Versión |
|---|---|
| Python | 3.13.18 (imagen `python:3.13.18-slim-trixie`) |
| FastAPI / Starlette / Uvicorn | 0.162.7 / 1.10.0 / 0.53.0 |
| Pydantic | 2.13.5 |
| SQLAlchemy / psycopg / Alembic | 2.0.58 / 3.3.8 / 1.19.2 |
| PostgreSQL | 18.7 |
| SQLAdmin | 0.32.0 (solo como cascarón; formularios y servicios propios) |
| argon2-cffi | 25.1.0 (Argon2id t=3, m=65536, p=4) |
| Caddy | 2.11.9 (`tls internal`, `/admin` solo IP privadas, HSTS, CSP, tope de 1 MB en `/api`, sin log de accesos) |
| Docker Compose | servicios `bd`, `api`, `caddy` |
| Pruebas / calidad | pytest 9.1.1, ruff 0.16.10; mypy **no instalado** (19 errores previos, auditoría final) |

Todo el servidor corre en Docker; no hace falta Python en Windows. La API escucha solo en `127.0.0.1:8000`;
PostgreSQL no se publica; Caddy en 80 (redirige) y 443.

**No existe todavía GitHub Actions** (`.github/workflows/` no existe). Está pendiente.

---

## 5. Estructura del repositorio

```
C:\proyecto_titulo\
├── AGENTS.md                 instrucciones que Codex lee al iniciar
├── CLAUDE.md                 reglas del proyecto (valen también para Codex)
├── .claude/                  settings.json (modelos) y agents/*.md (roles; ver sección 14)
├── movil/                    app Expo
│   └── src/app (rutas) · ui · tema · dominio · datos · sincronizacion · actualizacion · estado · pruebas
├── api/
│   ├── app/                  servicios (servicio_*.py), modelos.py, rutas.py, auditoria.py, redaccion.py,
│   │                         contenido.py (serialización canónica y huellas), panel/ (vistas, autorización,
│   │                         middlewares, plantillas)
│   ├── alembic/versions/     0001 a 0009
│   ├── pruebas/              pytest contra PostgreSQL real (conftest con guardia de base)
│   ├── herramientas_dev/     regenerar_paquete_referencia.py (solo a mano)
│   └── openapi.json          contrato generado de /api/v1
├── infra/                    docker-compose.yml, Caddyfile, respaldar_bd.ps1, pruebas/verificar_stack.ps1,
│                             .env (ignorado), respaldos/ (ignorado), sitio/e (página del QR)
├── contenido/                contenido_prueba.json, referencia/ (paquete canónico de bytes exactos), imagenes/
└── docs/
    ├── informes/             Informe1_v2.md, Informe2_v4.md (fuente de verdad)
    ├── especificacion/       01_pantallas … 07_diseno_ui (06 es la bitácora maestra)
    ├── Modelo_datos_Pasaporte_Digital.dbml
    ├── capturas/etapa-N/     capturas de las pruebas manuales (numeradas)
    └── fuentes/, guias/, qr/, referencias/
```

`docs/especificacion/06_flujo_trabajo.md` es la **bitácora maestra**: decisiones del guía, casos verificados,
limitaciones conocidas, pendientes, el incidente del 23-11 y la lista de actualizaciones del Informe 2. Léelo
completo.

---

## 6. Git y GitHub

- Remoto: `https://github.com/devpatagonia/pasaporte-digital-angostura` (privado). Rama por defecto `main`.
- **`main` siempre funciona.** Una rama por etapa: `etapa-1-base-local`, `etapa-2-recorrido`,
  `etapa-3-4-pasaporte-coleccion`, `etapa-5-servidor`, `etapa-6-administracion` (actual).
- Al cerrar una etapa **completa**: revisor → correcciones → `git merge --no-ff` a `main` → tag anotado `v0.N`.
  Tags existentes: `v0.0` (31-10), `v0.1` (02-11), `v0.2` (09-11), `v0.4` (17-11, cubre las etapas 3 y 4; **no
  existe `v0.3`**), `v0.5` (22-11). El de la etapa 6 será `v0.6`; la versión final, `v1.0`.
- **Merge y tag solo cuando Gerald lo indique.** Push **solo** de la rama de la etapa.
- Commits pequeños en español, con tildes, y prefijo de la historia: `HU18: …`. Las capturas en su propio
  commit: «Capturas de la prueba manual de …».
- **Nunca `git add -A` ni `git add .`.** Se agregan archivos por nombre y se revisa `git status` antes.
- Antes de cada commit que toque `movil/`: `npm run format:check`, `npm run typecheck`, `npm run lint` y Jest.
- **Nunca reescribir historial** (`rebase`, `commit --amend` de algo publicado, `push --force`).
- Mantén los saltos de línea **LF** en los archivos que edites (hubo un incidente con CRLF en 06).
  `contenido/referencia/**` está marcado `-text` en `.gitattributes`: no lo alteres.
- **Mensajes de commit de Codex (decisión de Gerald, prevalece sobre `CLAUDE.md` en este punto):**
  - Tus commits **no llevan ninguna línea `Co-Authored-By`** ni otra línea que atribuya el commit a Codex o a
    OpenAI. Tampoco copias las líneas `Co-Authored-By` o `Claude-Session` de los commits anteriores.
  - Cada commit sí lleva un mensaje completo, como los que ha hecho Claude Code:
    - **Título:** prefijo de la historia y qué se hizo, en una línea, en español con tildes. Ejemplo:
      `HU18: si una fila de KPI-04 está oculta, KPI-01 también se oculta`.
    - **Línea en blanco y cuerpo** de 2 a 6 líneas: de qué trata la tarea, por qué se hizo (por ejemplo, qué
      hallazgo del revisor corrige), qué pruebas la cubren y cualquier decisión tomada.
  - Los commits anteriores conservan sus líneas tal cual: nunca se reescribe el historial.
- **Etiquetas de Git (`v0.N`):** solo al cerrar una etapa completa y solo cuando Gerald lo indique. No crees
  etiquetas por cada tarea; lo que describe cada tarea es el mensaje del commit.

---

## 7. Reglas de negocio y requisitos que el código ya respeta

Están completas en `CLAUDE.md` e Informe 1, sección 3.2. Las que más condicionan el código:

- **RN01** La sesión queda fijada a la versión del contenido con que empezó, hasta su cierre. Una versión
  retirada se sigue sirviendo a sus sesiones. Toda consulta que une visitas con estaciones exige
  `e.id_version = ses.id_version`.
- **RN02** Estación visitada al leer su QR o ingresar un código válido. **RN03** Completada = contenido visto y,
  si hay desafío, respondido; acertar no es requisito.
- **RN05** Solo el primer intento de cada desafío cuenta para indicadores.
- **RN06** Especies a la colección una sola vez. **RN07** Insignias por reglas con umbral, sin rankings.
- **RN09** El envío requiere aceptación informada; sin ella la app funciona igual.
- **RN10** Solo personas autorizadas publican; todo queda auditado.
- **RN11** Un dispositivo compartido es una sesión, no un número de personas.
- **RNF01** HU01 a HU11 en modo avión. **RNF02** Estación abierta en 2 s o menos. **RNF04** Cero duplicados.
  **RNF06** Accesibilidad (contraste 4,5:1, texto al 200 %, táctiles de 44 pt, estado nunca solo por color).
  **RNF07** Android 7+ e iPadOS 16.4+. **RNF09** Sin datos personales. **RNF12** Imágenes de 300 KB o menos.

---

## 8. Lógica implementada (debes seguirla igual)

### 8.1 App móvil
- Capas: interfaz → dominio (lógica pura) → persistencia (SQLite).
- **Regla de oro:** cada acción del visitante (visita, respuesta, insignia) se guarda **junto con su evento de
  sincronización en la misma transacción SQLite**. Tipos: `visita_estacion`, `respuesta_desafio`,
  `insignia_obtenida`, `cierre_sesion`. UUID v4 generado en el dispositivo y hora del dispositivo.
- Cola de eventos con estado `pendiente`, `confirmado`, `rechazado`.
- Sincronización: lotes de hasta 200 eventos, reintentos con espera creciente, confirmación por UUID. La
  sesión se registra en el servidor solo si hay consentimiento y eventos pendientes.
- **Token de sesión:** lo genera la app (32 bytes aleatorios, base64url); el servidor guarda solo su SHA-256.
- **Actualización de contenido:** la app consulta `/api/v1/version-vigente` (número, tamaño, SHA-256, ETag),
  descarga el paquete, verifica tamaño y SHA-256 sobre los **bytes UTF-8 recibidos** y solo entonces instala.
  Una sesión abierta no cambia de versión (RN01): la versión nueva se usa en la sesión siguiente.
- QR: URL `https://pasaporte.<dominio>/e/EST-03`; la app extrae el código **sin abrir la URL**. Ingreso manual
  acepta `EST-03` o `3`.

### 8.2 Servicio central (`/api/v1`)
- Eventos idempotentes: `INSERT ... ON CONFLICT DO NOTHING` por `uuid_evento`. Los rechazos por regla se
  guardan como `rechazado` con su motivo; un reenvío devuelve lo guardado.
- Las tablas `visita_estacion`, `respuesta_desafio`, `insignia_obtenida` solo reciben eventos **aceptados**.
- `version-vigente` y el paquete responden con ETag = huella; 304 con `If-None-Match`.
- **Paquete canónico único:** `generar_paquete` en `api/app/contenido.py` produce los bytes; huella =
  `sha256(paquete)`. Lo usan la carga por archivo y el panel. `contenido/referencia/` guarda los bytes exactos
  de un paquete de referencia (con tildes, ñ y U+20BB7) y lo verifican **pytest y Jest**; se regenera solo a
  mano con `herramientas_dev/regenerar_paquete_referencia.py` (comando en `api/README.md`).
- La API aplica `alembic upgrade head` al arrancar (reiniciar la api aplica migraciones pendientes).

### 8.3 Panel de administración (`/admin`)
- Sin `SECRETO_PANEL` en `infra/.env`, `/admin` responde 404.
- Argon2id con un grupo de hilos propio (`CapacityLimiter(4)`). Cookie `__Host-panel`, sesiones en memoria
  (un solo proceso de Uvicorn; reiniciar la API cierra las sesiones del panel), 30 min de inactividad y 8 h
  máximo, verificación de `Origin`/`Sec-Fetch-Site` en todo POST.
- **Roles N:M** (`usuario_rol`): `administrador`, `editor`, `publicador`, `encargado`. **Sin superusuario
  implícito:** el administrador no ve contenido ni indicadores salvo que tenga además ese rol.
- Bloqueo de cuenta tras 5 fallos por 15 min, con **un solo contador** compartido con «Cambiar mi contraseña».
  Contraseñas temporales mostradas una sola vez y con cambio obligatorio. Un administrador no puede quitarse
  su rol ni desactivarse.
- **Auditoría** (`registro_auditoria`): resultado `exito`, `fallo`, `bloqueado`, `rechazado`. Nunca IP,
  user-agent, correo, contraseñas ni texto del contenido. Purga a los 90 días. Hora de Chile en pantalla, UTC
  en la base. Un GET sin permiso da 403 **sin auditar**; un POST sin permiso da 403 **auditado** como
  `rechazado`.
- `crear_administrador.py` (con `--restablecer`, `--depurar`; códigos de salida 0/1/2/3) crea o restablece
  cuentas desde la consola. Correos solo ASCII.

### 8.4 Contenido en borrador y publicación (6b y 6c)
- Un solo borrador a la vez, copiado de la versión publicada. Las tablas de contenido son **inmutables fuera
  del borrador** por triggers de PostgreSQL; las transiciones de versión solo permiten `borrador → publicada` y
  `publicada → retirada`. Desde la 0008, la excepción de DELETE sin versión vale solo para
  `observacion_revision`.
- Códigos fijos (`EST-NN`, `ESP-NN`, `INS-NN`) no editables. La auditoría identifica la versión por su
  `id_version` (por ejemplo `4:EST-01`), no por su número.
- Huella del formulario para ediciones simultáneas: si el contenido cambió desde que se revisó, 409 y se
  muestra el contenido actual con la huella nueva.
- **P11:** nadie que haya creado o editado el borrador puede publicarlo (falla cerrado si falta la fila
  `crear` de la auditoría). `devolver` no cuenta como haber tocado el borrador.
- Publicar exige huella revisada, completitud, **R4** (número mayor que el publicado) y tope de tamaño, todo
  comprobado **después** de tomar los bloqueos. Publicación en una transacción: candado consultivo
  `CLAVE_BLOQUEO_CARGA`, borrador `FOR UPDATE`, publicada `FOR NO KEY UPDATE`, `lock_timeout` de 5 s;
  `retirar` y `publicar` auditados (también en la carga por archivo, con `id_usuario` nulo). Un solo reloj
  (`reloj.ahora()`) para `publicada_en` y la auditoría del panel.
- Devolver con observaciones (`observacion_revision`); el editor las ve **sin autor**; se borran al publicar o
  descartar; su texto nunca llega a logs ni auditoría. Aviso de antigüedad del borrador desde 60 días.
- Si `validar_paquete` rechaza algo que la revisión aceptó, el log registra solo campo y regla, nunca valores.

### 8.5 Indicadores del encargado (6d, HU18) – histórico al corte `526b30e`

Esta sección conserva el estado al momento del traspaso. La regla vigente de disponibilidad y supresión está
en [05 API, Indicadores](especificacion/05_api.md#indicadores-parte-6d-hu18-cu-16-kpi-01-kpi-04-kpi-05-cp-16)
y en [06 Flujo de trabajo, decisiones de 6d](especificacion/06_flujo_trabajo.md).

- Solo el rol **encargado** consulta (LIST) y exporta (acción `EXPORTAR`). Se audita `consultar` y `exportar`
  con `entidad='indicadores'` e `id_entidad` = mes (`2026-11`) más `:EST-NN` si se filtró. Nunca resultados.
- Auditoría en la misma transacción que la lectura (`REPEATABLE READ`, `statement_timeout` de 10 s): si la
  auditoría falla, no se muestra la página ni se entrega el CSV (falla cerrado). Tiempo agotado: 503 sin auditar.
- **Un solo mes por consulta** (AAAA-MM, por defecto el mes en curso, no futuro; 422 en español sin auditar).
  El mes de una sesión lo define `sesion_visita.creada_en`, con límites en hora de Chile convertidos a UTC. Mes
  en curso = «Resultados provisionales».
- KPI-01 (recorrido completo, con EST-08 incluida), KPI-04 (uso por estación, agrupado por código; denominador
  = sesiones cuya versión tiene ese código), KPI-05 (aciertos en primer intento, por estación y total; grupo
  medido en sesiones distintas; EST-08 «Sin desafío»). Se calcula solo sobre las tablas de aceptados, con RN01
  en cada unión. Todo en SQL agregado: ninguna fila de sesión llega a Python. Rendimiento medido: 437 ms de
  mediana con 10.000 sesiones.
- **Supresión (RNF09):** grupo = denominador. 1 a 4 sesiones → «Oculto (protección de datos)»; 0 → «No
  calculable». `UMBRAL_GRUPO = 5` es constante única. Si una fila de KPI-05 está oculta, **el total de KPI-05 se
  oculta**. No hay supresión complementaria de filas. El filtro por estación se aplica después de suprimir.
  Pantalla y CSV salen de la misma función. «Sesiones incluidas en este cálculo: N» y nota sobre sesiones sin
  consentimiento. Sin desglose por versión.
- CSV para Excel en Chile: `;`, coma decimal, UTF-8 con BOM, CRLF, sin `sep=`; columnas
  `Indicador;Estación;Mes;Numerador;Denominador;Porcentaje;Estado`; filas ocultas sin números; solo códigos;
  `celda_segura` en toda celda; nombre `indicadores_AAAA-MM_AAAAMMDD-HHMM.csv`. La ruta se llama
  `indicadores_csv` porque `RUTAS_QUITADAS` borra cualquier ruta `export`.
- Hay **dos hallazgos importantes abiertos** sobre esta supresión: ver sección 12.

---

## 9. Entorno de desarrollo

### 9.1 Comandos frecuentes (PowerShell, desde `C:\proyecto_titulo`)
```powershell
docker compose -f infra/docker-compose.yml ps
docker compose -f infra/docker-compose.yml up -d --build --wait      # levanta o reconstruye (aplica migraciones)
powershell -ExecutionPolicy Bypass -File infra\respaldar_bd.ps1     # respaldo antes de tocar la base de desarrollo
docker compose -f infra/docker-compose.yml run --rm api pytest      # SOLO contra pasaporte_pruebas (guardia)
powershell -ExecutionPolicy Bypass -File infra\pruebas\verificar_stack.ps1 -Direccion <IP del PC>
curl.exe -s -i http://127.0.0.1:8000/api/v1/version-vigente
```
ruff: ver `api/README.md`, sección «Lint y formato». En `movil/`: `npm run typecheck`, `npm run lint`,
`npm test`, `npm run format:check`.

### 9.2 App en el emulador (Android, demostración por HTTP)
```powershell
adb reverse tcp:8000 tcp:8000
cd C:\proyecto_titulo\movil
$env:EXPO_PUBLIC_URL_API = "http://127.0.0.1:8000"
echo $env:EXPO_PUBLIC_URL_API
adb shell am force-stop host.exp.exponent
npx expo start -c
```
La variable se fija al arrancar Metro: si cambia, hay que detener Metro y volver a arrancarlo. Android usa
HTTP por el túnel USB porque Expo Go no aceptó la CA local por HTTPS (causa no confirmada, limitación
documentada). El iPad usará HTTPS con la CA de Caddy instalada (pendiente de probar).

### 9.3 Estado de la base de desarrollo (25-11-2026)
- Alembic en **0009** (head). 11 sesiones, 30 eventos (todos aceptados), 66 filas de auditoría aprox.
- Versiones: 3, 4 y 5 retiradas; **6 publicada (vigente)**, creada en el panel el 25-11 a las 09:32, con la
  huella `b2aa3454b717fb6c596c58f235e7ec7725ee21124a35a7f98c91939cf2970896` y 10384 bytes. Es **contenido de
  prueba**: el Tema de EST-01 dice «[PRUEBA v6] Año nuevo: ñandú, cañón, árbol y lluvia» seguido de un emoji
  (prueba manual I2 de UTF-8 de 4 bytes).
- Usuarios del panel (correos de ejemplo, sin contraseñas aquí): 3 administrador, 4 editor, 5 publicador,
  6 encargado, 7 editor+publicador. Gerald conoce las credenciales.

### 9.4 Incidente del 23-11-2026
Un agente ejecutó una limpieza de pruebas contra la base de **desarrollo** y se perdieron 2 usuarios y 24 filas
de auditoría. No se restauró. Desde entonces existen la guardia de base (`pruebas/guardia_base.py`, la conftest,
`app/bd.py` y `alembic/env.py` se niegan a usar una base que no termine en `_pruebas` bajo pytest), el respaldo
obligatorio y las reglas de la sección 1.3. Detalle en 06.

---

## 10. Cronología

| Fecha | Hito |
|---|---|
| 31-10-2026 | Etapa 0: proyecto base Expo SDK 58, estructura, tema, lint y Jest. Tag `v0.0` |
| 02-11-2026 | Etapa 1 (HU01, HU02, HU11): sesión anónima, contenido en SQLite, avance persistente. Tag `v0.1` |
| 09-11-2026 | Etapa 2 (HU03, HU04, HU05): mapa, lector QR e ingreso manual, estación. Tag `v0.2` |
| 17-11-2026 | Etapas 3 y 4 (HU06 a HU10): pasaporte, colección, especies, desafíos, insignias. Tag `v0.4` |
| 22-11-2026 | Etapa 5 (HU12, HU13): consentimiento, API FastAPI, sincronización idempotente, Caddy, Docker. Tag `v0.5` |
| 22-11-2026 | Inicio de la etapa 6 en `etapa-6-administracion` |
| 23-11-2026 | 6a (HU15): usuarios, roles, ingreso, bloqueo, auditoría. Incidente de la base de desarrollo |
| 23/24-11-2026 | 6b (HU16): contenido en borrador, triggers de inmutabilidad (0005, 0006) |
| 24-11-2026 | 6c (HU17): revisión, devolver, publicación (0007); prueba manual de punta a punta (capturas 54 a 76) |
| 24/25-11-2026 | Correcciones de la 6c (I1 paquete de referencia, 0008 y menores) |
| 25-11-2026 | Prueba manual I2 en Android (capturas 77 a 88): emoji de 4 bytes llega intacto, huella igual |
| 25-11-2026 | 6d (HU18): indicadores (0009); primera revisión; correcciones (un mes por consulta, total de KPI-05) |
| 25-11-2026 | Segunda revisión de la 6d: 2 importantes abiertos. **Punto de traspaso a Codex** |
| 28-11-2026 (sábado) | **Demostración de la app a la empresa** |

El plan original fijaba la versión candidata para el 19-11-2026 (semana 12 de 16); el trabajo de la etapa 6
la desplazó. Al corte `526b30e`, pytest registró 1022 pruebas aprobadas y 2 omitidas (Argon2 e indicadores).
Jest registró 925 de 925 en 57 suites y Ruff quedó limpio.

---

## 11. Hoja de ruta

### 11.1 Hecho
- Etapas 0 a 5 completas, en `main`, con tag.
- Etapa 6: 6a, 6b, 6c (cerradas y probadas a mano, con iPad pendiente) y 6d implementada. El cierre de 6d
  está en el [punto actual de HU18](#114-punto-actual-de-hu18).

### 11.2 Lo que falta de la etapa 6 (en este orden)
| Parte | Historia | Qué es |
|---|---|---|
| **6d** (cierre) | HU18 | Revisión corta del tramo local, push autorizado, prueba manual del encargado, capturas y registro en 06 |
| 6e | HU14 | Borrar mis datos: `DELETE /api/v1/sesiones/{uuid}` (cascada) y opción en la app |
| 6f | – | Imágenes: subida en el panel (300 KB o menos, licencia) y distribución en el paquete (hoy la API no distribuye imágenes) |
| 6g | HU20 | Reinicio del dispositivo compartido con PIN (CU-12, `configuracion_centro`, `cambiar_pin`) |
| (HU19) | HU19 | Accesibilidad: texto al 200 %, TalkBack y VoiceOver (verificación) |
| 6h | – | Locust (50 usuarios, 10 min, KPI-08 y KPI-09), lote de 1000 eventos (KPI-06), pip-audit, npm audit |
| Cierre | – | Revisor de la etapa completa, merge `--no-ff` a `main`, tag `v0.6` (solo cuando Gerald lo indique) |

### 11.3 Después de la etapa 6, hasta la entrega
- Piloto: rol de base de mínimo privilegio (P13), migraciones explícitas al arrancar (propuesta
  `MIGRAR_AL_ARRANCAR`), respaldo programado, `requirements.lock` e imagen base por digest, mypy, GitHub Actions.
- Pruebas en dispositivos: iPad por HTTPS (RNF07) incluida la I2, celular físico, TalkBack y VoiceOver, Safari en
  el iPad para el panel, actualizar Expo Go a 58.0.6.
- Con el centro: contenido real (`docs/fuentes/contenido_recorrido_borrador.md`, sin validar), aprobación de la
  retención de 90 días, prueba de usabilidad con 8 personas (SUS, KPI-01 a KPI-05).
- Entrega: build instalable para la demostración, ícono de la app, auditoría visual completa, versión `v1.0`,
  transferencia del repositorio a la organización.
- Informe 2: actualizaciones que hace Gerald (lista en 06: Tabla 26 y Anexo A, `usuario_rol`, CU-16 paso 3,
  sección 4.1, «sesiones iniciadas», Tabla A1 con `indicadores` y `consultar`, CP-16, HU04, etc.).

---

### 11.4 Punto actual de HU18

El tramo `526b30e..0db2b02` se revisó de forma independiente y `0db2b02` es el último commit subido de
`etapa-6-administracion` en este punto. Las correcciones posteriores se revisan en una sesión nueva sobre
`0db2b02..HEAD` antes de subir la rama. Después queda la prueba manual de CP-16 con el encargado, incluida
la exportación a Excel y la auditoría, y el registro de los resultados en 06.

## 12. Punto de traspaso histórico al corte `526b30e`

Las decisiones y los pasos de esta sección registran el traspaso inicial. El
[punto actual de HU18](#114-punto-actual-de-hu18) y la regla vigente en
[05 API, Indicadores](especificacion/05_api.md#indicadores-parte-6d-hu18-cu-16-kpi-01-kpi-04-kpi-05-cp-16)
y [06 Flujo de trabajo](especificacion/06_flujo_trabajo.md) se actualizaron después de ese corte.

### 12.1 Último reporte de Claude Code (25-11-2026)
Correcciones de la 6d subidas a `etapa-6-administracion` (`d925c60..526b30e`, 8 commits HU18):
`36d7b24` un solo mes por consulta · `7d24574` una fila oculta de KPI-05 oculta el total, sin complementaria ·
`e1bf87f` propiedad con 2000 semillas y semillas fijadas · `1faa14f` RN01 en el numerador de KPI-04 ·
`aa2864f` rol quitado entre el permiso y la transacción · `7c7e5dd` pruebas sin hora real · `e0c5316` el
formulario conserva lo escrito tras un error · `526b30e` documentación. pytest 1022 y 2 omitidos; ruff limpio;
sin migraciones nuevas (base en 0009). Árbol limpio y rama remota en `526b30e`.

### 12.2 Informe del revisor sobre esas correcciones
Sin bloqueantes. **Importantes:**
1. **Una fila oculta de KPI-04 se despeja con KPI-01** cuando el mes tiene dos versiones con estaciones
   distintas (el panel permite crear y eliminar estaciones). Contraejemplo: v3 con 3 sesiones y EST-01 a EST-08,
   todas completan; v4 con 10 sesiones y EST-01 a EST-07 más EST-09, 5 completan. Lo visible (13 sesiones,
   KPI-01 8/13, EST-09 5/10) permite deducir EST-08 = 3/3. Caso simple: KPI-01 = 100 % fuerza numerador =
   denominador en toda fila oculta de KPI-04.
2. **«No calculable» frente a «Oculto» en KPI-05** revela qué desafíos respondió un grupo de 1 a 4 sesiones.

**Menores:** (1) la propiedad 3 no puede fallar con la regla actual, la documentación le atribuye más alcance;
(2) el campo del mes no se puede escribir en iOS/iPadOS (`inputmode="numeric"` sin guion); (3) docstring
incorrecto sobre el 403 en `vistas_indicadores.py:16`; (4) docstring de la 0009 con el ejemplo de rango;
(5) falta explicar por qué se fijaron las semillas 294 y 819.

### 12.3 Decisiones del guía sobre esos hallazgos
| Hallazgo | Decisión |
|---|---|
| I1 | Corregir: si alguna fila de KPI-04 está oculta, KPI-01 también se oculta con la misma etiqueta. Prueba con el contraejemplo exacto y generador de dos versiones en la propiedad. Corregir la limitación M6 en 06 y `05_api.md:559` |
| I2 | Corregir: si 0 < sesiones del grupo total de KPI-05 < 5, toda fila con desafío y el total se muestran como «Oculto», aunque tengan 0 respuestas. Prueba del caso en que todo queda oculto |
| M1 | Corregir junto con I1: extender el modelo de la propiedad a KPI-04 y KPI-01, o ajustar su docstring a lo que realmente prueba |
| M2 | Corregir: quitar `inputmode`, agregar `maxlength="7"` y `pattern="[0-9]{4}-[0-9]{2}"` |
| M3 | Corregir el docstring |
| M4 | **No tocar**: la 0009 ya está aplicada; queda como histórica |
| M5 | Corregir: una línea que explique las semillas 294 y 819 |

### 12.4 Pasos previstos al momento del traspaso
1. **Primero, el informe inicial** (sección 15). Sin escribir nada.
2. Cuando Gerald te autorice, en tu informe o en una fase 1 corta, **verifica además** si la misma fuga de
   «No calculable» frente a «Oculto» existe en KPI-04 y KPI-01, y si con I1 e I2 queda alguna celda oculta
   despejable con lo visible en la misma pantalla. Reporta antes de implementar.
3. Con autorización, implementa 12.3: rama `etapa-6-administracion`, prefijo `HU18`, un commit por tema,
   pruebas que fallan sin la corrección, documentación en 05 y 06, sin migraciones. Revisión independiente
   sobre `526b30e..HEAD` con foco en que ninguna celda oculta se pueda despejar. Reporta hashes, totales e
   informe del revisor tal cual. Push solo de la rama; sin merge ni tag.
4. Después viene la **prueba manual de la 6d** con el usuario 6 (encargado): consultar noviembre, ver qué se
   oculta con los datos reales, exportar el CSV, abrirlo en Excel con configuración de Chile y revisar la
   auditoría. Le das a Gerald los pasos uno por uno y le pides una captura en cada punto de control. Las
   capturas siguen la numeración de `docs/capturas/etapa-6/` (la última es la 88) y van en su propio commit.
5. Con la 6d cerrada, **sigues con la planificación normal** (11.2): 6e, 6f, 6g, HU19 y 6h, cada una con su
   ciclo completo (sección 3). Para cada parte, empieza por la fase 1 de análisis y espera las decisiones.

---

## 13. Demostración del sábado 28-11-2026

El desarrollo **sigue con normalidad** según la planificación (11.2): la demostración no detiene el avance.
Lo único que cambia es una precaución: el estado que se muestre el sábado debe ser un commit **con todas las
pruebas en verde y probado a mano**. Si el sábado hay una parte a medio implementar, se le avisa a Gerald para
que decida si la demostración corre desde el último commit estable (por ejemplo, con un `git worktree` en otra
carpeta, sin tocar la rama ni el historial).

Lista de preparación (solo cuando Gerald lo pida; algunas cosas las hace él a mano):
- Stack arriba y `verificar_stack.ps1` sin fallos; respaldo de la base antes de la demostración.
- Emulador con `adb reverse` y `EXPO_PUBLIC_URL_API` correctos; si se usa el iPad o un celular por la LAN,
  firewall abierto solo en perfil Privado durante la demostración (ver `infra/README.md`, sección 5).
- Contenido: la versión 6 es de prueba y su EST-01 tiene el texto de la prueba I2. **Decisión de Gerald:** si
  quiere, se publica una versión 7 desde el panel con el Tema original de EST-01 (la crea el editor y la publica
  el publicador, por P11). Todo el contenido sigue marcado `[PRUEBA]`; no se inventa contenido real.
- Recorrido sugerido: app sin conexión (mapa, QR o código, estación, desafío, colección, pasaporte, insignias),
  consentimiento y sincronización, panel (editor crea borrador, publicador revisa y publica, la app instala la
  versión nueva y RN01 en la sesión abierta), indicadores del encargado y CSV, auditoría.
- La demostración corre desde la rama `etapa-6-administracion`; **no** se hace merge a `main` para la
  demostración.

---

## 14. Los roles de los subagentes y cómo replicarlos en Codex

Claude Code usa subagentes definidos en `.claude/agents/*.md`. Codex no los ejecuta automáticamente, pero
**debes respetar los mismos roles y fronteras**. Antes de trabajar en un área, lee el archivo del rol y sigue
sus instrucciones como si fueras ese agente:

| Rol | Archivo | Alcance |
|---|---|---|
| especialista-api | `.claude/agents/especialista-api.md` | Todo `api/` e `infra/`: rutas, contrato `05_api.md` y `openapi.json`, modelos, migraciones y DBML, eventos idempotentes, publicación, panel, pytest, Caddy, Docker. No toca `movil/` |
| especialista-datos | `.claude/agents/especialista-datos.md` | Datos de `movil/`: SQLite y migraciones, transacciones con su evento, cola, sincronización, actualización de contenido. No toca `api/` |
| disenador-ui | `.claude/agents/disenador-ui.md` | `src/ui/`, aspecto de las pantallas, tokens, animaciones. No toca datos |
| revisor | `.claude/agents/revisor.md` | Revisión independiente en solo lectura; clasifica Bloqueante, Importante, Menor |
| auditor-visual | `.claude/agents/auditor-visual.md` | Revisa capturas reales contra el diseño y la accesibilidad; no escribe código |

Reglas de frontera: si un cambio toca `api/` y `movil/`, se hace en dos pasos, **el contrato primero**. La
revisión debe ser **independiente**: hazla en una **sesión nueva de Codex**, sin el historial de la que
implementó, pasándole `revisor.md` como instrucciones y el `git diff` del tramo. Nunca revises tu propio
trabajo en la misma sesión que lo escribió.

---

## 15. Tu primera tarea: lectura y informe inicial (sin modificar nada)

Lee, en este orden:
1. `AGENTS.md`, este documento y `CLAUDE.md` completos.
2. `docs/especificacion/06_flujo_trabajo.md` completo (decisiones, limitaciones, pendientes, incidente).
3. `docs/especificacion/05_api.md` completo; `01`, `02`, `03`, `04` y `07` en lo que toque la etapa 6.
4. `docs/Modelo_datos_Pasaporte_Digital.dbml`.
5. De los informes, solo las secciones necesarias: Informe 1 (RN01 a RN11, HU14 a HU20 y sus criterios del
   Anexo A, RNF01 a RNF12) e Informe 2 (Tabla 16, CU-12 a CU-16 y Tablas 23 y 24, KPI de la sección 4.1,
   casos de prueba, Tabla A1).
6. `.claude/agents/*.md` y `.claude/settings.json`.
7. El código: `api/app/` (en especial `servicio_indicadores.py`, `panel/vistas_indicadores.py`,
   `panel/autorizacion.py`, `servicio_publicacion.py`, `servicio_contenido.py`, `auditoria.py`, `modelos.py`),
   `api/alembic/versions/`, `api/pruebas/conftest.py` y `pruebas/guardia_base.py`, las pruebas de indicadores,
   y en `movil/src/` la estructura, `datos/`, `sincronizacion/` y `actualizacion/`.
8. `git log --oneline -40`, `git status`, `git branch -a` y `git tag` (solo lectura).

Entrega un informe en español con estas secciones:
1. **Qué entendiste del proyecto** (propósito, actores, arquitectura, reglas clave) en tus palabras.
2. **Reglas de trabajo** que vas a seguir (las de la sección 1 y de `CLAUDE.md`), confirmando cada una.
3. **Estado del repositorio**: rama, último commit, árbol limpio o no, tags, coincidencia con este documento.
4. **Lógica implementada** por área (app, sincronización, API, panel, publicación, indicadores), con las
   decisiones de diseño que identificaste.
5. **Punto actual**: los pendientes de 6d según la sección 11.4, las decisiones del guía registradas en 06
   y el plan para el próximo trabajo (archivos, pruebas y commits), en solo lectura.
6. **Riesgos, contradicciones o dudas** entre informes, especificación, DBML, código y este documento, con
   archivo y línea.
7. **Cómo vas a replicar los roles** de la sección 14 y cómo harás la revisión independiente.
8. **Cómo vas a escribir los mensajes de commit** (sección 6), con un ejemplo, y confirmación de que no
   agregarás líneas de coautoría.
9. **Qué modelo y esfuerzo propones** para la próxima tarea según la sección 16.
10. **Preguntas** para Gerald o el guía.

Al terminar, **detente y espera instrucciones**.

---

## 16. Qué modelo usar en cada tarea

Igual que en Claude Code se usó Sonnet 5.5 para el trabajo general y Opus 5.5 para lo delicado, en Codex se
elige el modelo según el riesgo de la tarea. La idea es **buen resultado sin gastar de más**: el modelo grande y
el esfuerzo alto solo donde un error sale caro. Modelos según la página oficial de Codex (noviembre de 2026);
si alguno no aparece en `/model`, usa el equivalente más cercano y avísale a Gerald.

| Tarea | Equivale a | Modelo | Esfuerzo |
|---|---|---|---|
| Lectura del proyecto e informe inicial (sección 15) | sesión principal | `gpt-6.2-sol` | medium |
| Fase 1 de análisis de una parte compleja (6e borrado en cascada, 6f imágenes, 6g PIN, indicadores) | especialista en análisis | `gpt-6.2-astra` | medium |
| Implementación en `api/` e `infra/`: migraciones, triggers, transacciones, bloqueos, autorización, auditoría, supresión de indicadores | especialista-api | `gpt-6.2-sol` | high |
| Implementación de datos en `movil/`: SQLite, transacción con su evento, cola, sincronización, actualización de contenido | especialista-datos | `gpt-6.2-sol` | high |
| Pantallas, componentes de `src/ui/`, estilos y ajustes visuales | disenador-ui / sesión principal | `gpt-6.2-sol` | medium |
| Revisión independiente al cerrar cada parte (sesión nueva) | revisor | `gpt-6.2-astra` | high |
| Auditoría de capturas contra el diseño y la accesibilidad | auditor-visual | `gpt-6.1-terra` | medium |
| Tareas mecánicas: commit de capturas, actualizar 06 con resultados ya decididos, corregir un docstring o un texto | tareas simples | `gpt-6-luna` | medium |
| Un error que no se entiende después de dos intentos | caso difícil | `gpt-6.2-astra` | high |

Reglas para no desperdiciar:
- **No usar `xhigh`, `max` ni `ultra`** salvo que Gerald lo pida para un problema concreto.
- Cambia de modelo con `/model` al empezar cada tarea, y dile a Gerald cuál usarás antes de empezar.
- Lee solo lo necesario: las secciones de los informes que toquen la tarea, no los informes completos cada vez.
- Para pruebas, corre primero el archivo de pruebas de lo que tocaste y la suite completa solo al final de la
  parte o antes del reporte.
- La revisión independiente siempre en una **sesión nueva** (sección 14), aunque cueste volver a leer el
  contexto: es lo que la hace independiente.
