# Pasaporte Digital Visitante Angostura

Proyecto de Título TIHI84 · Ingeniería en Informática · INACAP Los Ángeles · 2026
Equipo: Juan Jara, Daniel Beltran, Gerald Salazar. Académico guía: Jonathan Garrido.
Fuente de verdad: Informe 1 v2 (formulación) e Informe 2 v4 (diseño), en `docs/informes/`. Si algo de este archivo
contradice los informes, avisa antes de decidir.

## Qué es
App móvil multiplataforma (Android e iPad) que acompaña al visitante del Centro de Visitantes
Angostura (Colbún S.A., Santa Bárbara y Quilaco, Biobío). En cada estación el visitante escanea
un QR (o ingresa el código), ve el contenido, descubre especies, responde un desafío y avanza en
su pasaporte (sellos, porcentaje, insignias). Funciona **sin conexión** (local-first). Los datos
de la visita son **anónimos** y se sincronizan con un servicio central solo si el visitante acepta.

## Reglas de trabajo para Claude Code

- La app funciona en español de Chile e inglés sin conexión. Todo cambio de texto o contenido incluye
  su traducción en `movil/src/idiomas/`, incluidos avisos y etiquetas accesibles. Mantén originales,
  identificadores y fuentes. Verifica los textos dinámicos y ejecuta `npx jest src/idiomas --runInBand`
  desde `movil/`. Si el panel publica texto nuevo, se muestra en español hasta incorporar su traducción.
- Responde y comenta en **español**. Identificadores de código en español, sin tildes
  (`estacion`, `sesionVisita`), igual que el modelo de datos.
- Entorno: **Windows 11, PowerShell**, VS Code. Da los comandos para PowerShell.
- Antes de empezar una etapa, lee su archivo en `docs/especificacion/`.
- Prioridad: que la **demostración sin conexión** funcione en Expo Go (Android e iPad).
  Plazo: semana 12 de 16; versión candidata el 19/11/2026.
- Solo módulos compatibles con **Expo Go** (nada que requiera código nativo propio).
- Fija versiones: no actualices el SDK ni dependencias mayores sin preguntar.
- Antes de dar algo por terminado: `npx tsc --noEmit`, lint y pruebas en verde, y verifica el
  caso de prueba (CP-xx) correspondiente.
- Commits pequeños en español, con prefijo de la historia: `HU04: lector QR con ingreso manual`. Los cambios
  transversales de reglas o documentación que no pertenecen a una historia usan el prefijo `Documentación:`.
- Nunca usar `git add -A` ni `git add .`; agregar archivos por nombre y revisar `git status` antes de cada commit.
- Antes de cada commit ejecutar `npm run format:check`; los subagentes también.
- La app y el panel no muestran textos que digan «prueba» (decisión del usuario del 17/12/2026): ni la marca
  `[PRUEBA]` ni frases con esa palabra. La marca sigue valiendo solo en datos de pruebas automáticas.
- No inventes contenido real del centro. Excepción:
  `contenido/contenido_real.json` y el banco del quiz (`contenido/banco_preguntas.csv`, con sus copias
  `banco_preguntas.json` generadas por `npm run banco:cargar`) van sin marca, porque cada dato sale de fuentes web
  citadas (`docs/fuentes/README.md`; en el banco, una fuente por pregunta) o de confirmaciones del equipo, y la app
  muestra un aviso único de que está pendiente de validación del Centro.
- Las capturas que el usuario deje en `docs/capturas/` van siempre en un commit propio («Capturas de …»), sin que
  te lo pida y separado de los cambios de código.
- Los commits van **sin** línea `Co-Authored-By` ni atribución de IA, sea cual sea el agente o modelo que escribió el
  código. Nunca reescribas el historial para agregarla o quitarla.
- Nunca guardes datos personales (nombre, RUT, correo, ubicación precisa, fotos) (RNF09).
- Ningún comando que borre (`docker image prune`, `docker compose down -v`, `rm`/`Remove-Item` de datos, `DROP`,
  `DELETE` masivo) sin pedírselo antes al usuario, tampoco los subagentes. Vale también para imágenes, volúmenes y
  contenedores que parezcan temporales: se borran solo los que el propio agente creó y por su nombre exacto.
- Base de desarrollo: ningún agente ejecuta `pytest`, `alembic downgrade`, sondas ni guiones con `DELETE`/`TRUNCATE`
  sin verificar antes que la base a la que apuntan es la de pruebas (`<POSTGRES_DB>_pruebas`).
- Antes de cualquier trabajo de un agente que use la base de desarrollo, se corre `infra/respaldar_bd.ps1`.
- Los Postgres temporales se cierran con `docker rm -f -v <nombre>` para no dejar volúmenes huérfanos.

## Registro obligatorio al terminar cada trabajo

Al terminar cada trabajo, antes del último commit o en un commit `Documentación:` aparte, el agente que lo hizo
(Claude Code, Codex, Gemini o un subagente) deja el contexto al día en los documentos que todos leen:
- `docs/especificacion/06_flujo_trabajo.md`, sección «Estado actual»: actualiza su fecha y agrega o corrige la
  línea de lo hecho (qué cambió, verificación y lo que quedó pendiente). Si algo pendiente se cerró, sácalo.
- La especificación del área tocada (`01` a `07`, el DBML o `docs/handoff/`) si cambió una pantalla, un dato, el
  contrato o una regla.
- **La base del asistente**, si cambió algo que el visitante ve o usa (pantalla, botón, función, regla del juego,
  avatar, contenido): actualiza la guía de `movil/scripts/generar-base-asistente.mjs` y ejecuta `npm run asistente:base`
  desde `movil/`, en el mismo cambio. El asistente solo sabe lo que dice `contenido/asistente/base_conocimiento.md`; la
  prueba `src/pruebas/baseAsistente.test.ts` falla si la base quedó desactualizada o le falta una función de su lista.
  Si la función trae palabras nuevas, súmalas también al vocabulario de la app en `CRITERIOS_ALCANCE`
  (`api/app/servicio_chat.py`, en español e inglés): sin eso el filtro de alcance rechaza la pregunta antes de leer la base.
- `CLAUDE.md`, solo si cambia una regla, el stack, la versión del contenido, los tipos de regla u otro dato que
  ya aparece en él.
Así Claude Code, Codex y Gemini empiezan siempre con el mismo contexto. No se registra lo que ya cuenta `git log`
en detalle: basta una línea por bloque de trabajo.

## Estructura del repositorio (monorepo)
```
proyecto_titulo/
├── CLAUDE.md
├── .claude/        # settings.json (modelo) y subagentes
├── movil/          # App Expo + React Native + TypeScript (se crea en la etapa 0)
├── api/            # FastAPI + SQLAlchemy + Alembic (etapa 5)
├── infra/          # docker-compose.yml, Caddyfile (etapa 5)
├── contenido/      # contenido_prueba.json + imagenes/
└── docs/           # informes/, especificacion/, fuentes/, modelo de datos (DBML)
```
La app móvil va en `movil/` (no en `app/`) para no confundirla con la carpeta de rutas de Expo Router,
que vive en `movil/src/app/`. Detalle de carpetas internas en `docs/especificacion/06_flujo_trabajo.md`.

## Especificación detallada (LEER antes de cada etapa)
| Archivo | Qué define |
|---|---|
| `docs/especificacion/01_pantallas.md` | Rutas Expo Router, flujo del visitante, contenido y estados de cada pantalla, reglas de interfaz |
| `docs/especificacion/02_datos_locales.md` | Esquema SQLite exacto, transacciones obligatorias, carga de eventos, pruebas requeridas |
| `docs/especificacion/03_contenido.md` | Formato del JSON de contenido, validaciones, alcance de la demo, insignias |
| `docs/especificacion/04_marca.md` | Tema y colores, uso del logo autorizado de Colbún |
| `docs/especificacion/05_api.md` | Endpoints propuestos del servicio central (etapa 5) |
| `docs/especificacion/06_flujo_trabajo.md` | Estructura interna, Git, definición de terminado, pedidos por etapa |
| `docs/especificacion/08_avatar.md` | Avatar del pasaporte (HU21): cuenta opcional sin datos personales, código de recuperación, respaldo con control de versión |
| `docs/especificacion/09_panel.md` | Plan de mejoras del panel web por fases, reglas de privacidad y reparto entre Claude Code, Codex y agy (worktrees) |
| `docs/especificacion/10_voz.md` | Modo voz del asistente (manos libres por turnos): prueba técnica, detector de voz, contrato `/chat/voz`, aviso de voz y reparto entre Claude Code, Codex y agy |
| `docs/especificacion/07_diseno_ui.md` | Sistema de diseño: principios, tokens, componentes de `src/ui/`, dirección visual por pantalla, animación, lista de accesibilidad |
| `docs/fuentes/contenido_recorrido_borrador.md` | Borrador NO validado del contenido real (textos, especies, desafíos, fuentes y pendientes). La app no lo carga; solo se usa cuando el usuario pida generar `contenido_real.json` |

## Stack (Informe 2, Tabla 16)
- **App:** React Native 0.88 + Expo SDK 58 + Expo Router; TypeScript estricto.
  Bibliotecas: expo-camera (QR), expo-sqlite (persistencia), react-native-svg (mapa),
  expo-crypto (UUID v4).
- **Pruebas app:** Jest con jest-expo y React Native Testing Library. Cobertura ≥ 60 % en dominio.
- **Servidor:** Python 3.13, FastAPI + Pydantic + Uvicorn, SQLAlchemy 2, psycopg 3, Alembic,
  PostgreSQL 18, SQLAdmin (panel), argon2-cffi, Caddy (TLS), Docker Compose. Pruebas: pytest, Locust.
- **Calidad:** ESLint, Prettier, Ruff, mypy; GitHub Actions; npm audit y pip-audit.

## Reglas de negocio (Informe 1, sección 3.2)
- RN01 La sesión queda asociada a una versión publicada del recorrido hasta su cierre.
- RN02 Una estación queda visitada al leer su QR o ingresar un código válido de la versión vigente.
- RN03 Estación completada = contenido mostrado y, si tiene desafío, respondido con retroalimentación.
  **Cambio del usuario (19/12/2026, contradice el Informe 1; actualizar el informe):** una estación con desafío queda
  completada solo al **superar una ronda** del desafío (sin quedarse sin gotas). El desafío oficial sigue siendo la
  pregunta 1 de la ronda y se guarda como antes (RN05). Ver `docs/especificacion/01_pantallas.md`, «Desafío».
  Acertar NO es requisito para avanzar.
- RN04 El código de estación identifica un lugar; no es credencial ni prueba de presencia.
- RN05 Solo el **primer intento** de cada desafío cuenta para indicadores; reintentos son práctica.
- RN06 Las especies de una estación se agregan a la colección al visitarla (una sola vez).
- RN07 Insignias por reglas configurables; digitales, sin valor, sin rankings.
  Tipos: `estaciones_visitadas`, `recorrido_completo`, `especies_descubiertas`, `desafios_respondidos` + `umbral`.
  Desde el 19/12/2026 (decisión del usuario; actualizar el Informe 2, Tabla 26): `rondas_superadas` y `plumas_obtenidas`
  (migraciones 0012 del servidor y 012 local), y `vuelo_perfecto`, `racha_maxima` y `gran_travesia` (0013 y 013).
- RN08 Uso voluntario; la visita presencial y el guía se mantienen.
- RN09 El envío al servidor requiere aceptación informada; sin ella la app funciona igual.
- RN10 Solo personas autorizadas publican contenido; todo queda auditado.
- RN11 Un dispositivo compartido = una sesión, no un número de personas.

## Requisitos no funcionales clave
- RNF01 HU01–HU11 operan en modo avión; tras cierre forzado se recupera el 100 % del avance.
- RNF02 Estación abierta ≤ 2 s (p95) después de leer el código.
- RNF04 Cero duplicados al reenviar eventos (UUID + `ON CONFLICT DO NOTHING`).
- RNF06 Contraste ≥ 4,5:1, texto ampliable al 200 %, táctiles ≥ 44×44 pt, etiquetas de accesibilidad;
  estado nunca solo por color (texto o ícono).
- RNF07 Android 7+ e iOS/iPadOS 16.4+.
- RNF12 Paquete de contenido ≤ 80 MB; imágenes ≤ 300 KB.

## Estaciones
Ocho estaciones; las siete primeras autoguiadas; la octava es guiada (cierre del circuito) y
**no tiene desafío**. Recorrido orientativo de 20 min. Los nombres son de trabajo y deben
validarse con el centro (Informe 2, Anexo D):
EST-01 Ciclo de la vida · EST-02 Flora local · EST-03 Fauna local · EST-04 Proyecto hidroeléctrico ·
EST-05 Comuna de Quilaco · EST-06 Comuna de Santa Bárbara · EST-07 Destino turístico ·
EST-08 Tour de la Energía (guiada).
Contenido que empaqueta la app: `contenido/contenido_real.json`. Para pruebas: `contenido/contenido_prueba.json`
(ambos con 7 desafíos y 14 especies; el real, versión 105, tiene 18 insignias y el de pruebas 4).

## Identidad visual
Logo y colores de Colbún autorizados (`docs/fuentes/marca/`). Paleta oficial y reglas de contraste en
`docs/especificacion/04_marca.md`: nunca texto blanco sobre verde, naranja, celeste, lima o amarillo.
No descargues logos ni inventes colores. Todo color sale de `movil/src/tema/`.

**Formato del QR:** URL `https://pasaporte.<dominio>/e/EST-03`. El lector de la app extrae el
código de la URL **sin abrirla** (funciona sin conexión). El ingreso manual acepta `EST-03` o `3`.

## Arquitectura de la app (Informe 2, Tabla 25)
Capas: interfaz (pantallas) → dominio (lógica pura, testeable) → persistencia (SQLite).
- Interfaz: inicio y aviso de datos, mapa, lector, estación, desafío, colección, pasaporte, ajustes.
- Lector de códigos (`ILectorCodigo`): expo-camera + ingreso manual.
- Servicio de recorrido (`IRecorrido`): estaciones, validación de códigos (RN02), contenido de la versión.
- Motor de progreso e insignias (`IProgreso`): sellos, %, primer intento, insignias (RN03, RN05–RN07).
- Gestor de consentimiento (`IConsentimiento`): aviso, decisión, revocación (RN09).
- Cliente de sincronización (`ISincronizacion`): lotes de hasta 200 eventos, reintentos con espera
  creciente, confirmación por UUID.
- Repositorio local (`IPersistenciaLocal`): tablas SQLite y transacciones.

**Regla de oro de persistencia:** cada acción del visitante (visita, respuesta, insignia) se guarda
**junto con su evento de sincronización en la misma transacción SQLite**. Tipos de evento:
`visita_estacion`, `respuesta_desafio`, `insignia_obtenida`, `cierre_sesion`. Cada evento tiene
UUID v4 generado en el dispositivo y hora del dispositivo.

Modelo de datos central: `docs/Modelo_datos_Pasaporte_Digital.dbml`. El esquema local replica
las tablas de contenido y de visita que la app necesita, más la cola de eventos con estado
(`pendiente`, `confirmado`, `rechazado`).

## Orden de construcción
| Etapa | Historias | Resultado | Casos de prueba |
|---|---|---|---|
| 0 | — | Proyecto Expo en `movil/`, estructura, tema, lint y Jest; abre en Expo Go | — |
| 1 | HU01, HU02, HU11 | Sesión anónima, contenido local cargado en SQLite, avance persistente | CP-01, CP-09 |
| 2 | HU03, HU04, HU05 | Mapa, lector QR + ingreso manual, pantalla de estación | CP-02 a CP-05 |
| 3 | HU09 | Pasaporte: sellos y porcentaje | — |
| 4 | HU06, HU07, HU08, HU10 | Colección, fichas de especies, desafíos, insignias | CP-06 a CP-08 |
| 5 | HU12, HU13 | Consentimiento + API FastAPI + sincronización idempotente | CP-10 en adelante |
| 6 | HU15–HU18, HU14, HU19, HU20 | Panel SQLAdmin, borrado, accesibilidad, reinicio con PIN | según plan |

Las etapas 1 a 3 son el mínimo de la demostración sin conexión.

## Casos de prueba de referencia (Informe 2, Tabla 39)
- CP-01 Modo avión → «Comenzar recorrido» → sesión sin datos personales; 8 estaciones disponibles.
- CP-02 QR válido de la estación 1 → abre en ≤ 2 s; sello registrado.
- CP-03 Código inexistente → mensaje de error; sin visita registrada.
- CP-04 Cámara denegada → ingreso manual de la estación 2 → habilitada igual que con QR.
- CP-05 Dos estaciones visitadas → mapa muestra 2 visitadas y 6 pendientes, distinguibles por texto o ícono.
- CP-06 Estación con dos especies → agregadas una sola vez a la colección; ficha completa.
- CP-07 Responder mal y luego bien → retroalimentación en ambos; solo el primer intento cuenta (desde el 19/12/2026,
  el segundo intento es la pregunta 1 de una nueva ronda).
- CP-08 Regla «tres estaciones visitadas», modo avión → insignia otorgada una vez con notificación.
- CP-09 Avance en cuatro estaciones → cierre forzado → 100 % recuperado.

## Modelos y delegación (configurado en `.claude/`)
- **Sesión principal:** Sonnet (`.claude/settings.json` → `"model": "sonnet"`). Hace pantallas,
  componentes, navegación, estilos, contenido de prueba y tareas generales.
- **Subagente `especialista-datos`** (`.claude/agents/especialista-datos.md`, modelo Opus):
  delega en él TODO lo que toque la app móvil en `movil/` y sus datos: esquema SQLite local y
  migraciones, transacciones con su evento, cola de eventos, motor de progreso e insignias, cliente de
  sincronización y de actualización de contenido (reintentos, candados, verificación de tamaño y SHA-256).
  No toca `api/` ni `infra/`.
- **Subagente `especialista-api`** (`.claude/agents/especialista-api.md`, modelo Opus):
  delega en él TODO lo que viva en `api/` e `infra/`: rutas FastAPI y `openapi.json`, modelos SQLAlchemy,
  migraciones Alembic y su correspondencia con el DBML, el endpoint de eventos idempotente
  (`ON CONFLICT DO NOTHING`), publicación y distribución de versiones del contenido, autenticación por
  token (solo SHA-256), pruebas pytest, Caddy, Docker Compose y su verificación. No toca `movil/`.
- **Frontera:** el contrato HTTP (`docs/especificacion/05_api.md` y `api/openapi.json`) lo define
  `especialista-api`; el cliente que lo consume en la app es de `especialista-datos`. Si un cambio toca
  ambos lados, se hace en dos pasos con el contrato primero, y la sesión principal integra y hace los commits.
- **Subagente `disenador-ui`** (`.claude/agents/disenador-ui.md`, modelo Opus): delega en él los
  componentes de `src/ui/`, el aspecto visual de cada pantalla, los tokens del tema y las animaciones.
  No toca datos ni sincronización.
- **Subagente `revisor`** (`.claude/agents/revisor.md`, modelo Opus): úsalo al cerrar cada etapa,
  antes del commit, para verificar contra este archivo y los CP.
- **Subagente `auditor-visual`** (`.claude/agents/auditor-visual.md`, modelo Opus): úsalo al cerrar cada
  etapa, después de que el usuario guarde las capturas en `docs/capturas/etapa-N/`, y en la auditoría
  completa antes de la versión candidata. Revisa pantallas reales; no escribe código.
- **Ajustes visuales pequeños** (un margen, un texto, un color de token) los hace la sesión principal
  directamente, sin llamar al disenador-ui. El disenador-ui se reserva para pantallas principales y
  componentes complejos (mapa, pasaporte, escáner, estación, desafío, animaciones).
- No cambies estos modelos sin que el usuario lo pida.

## Documentación de referencia (leer solo cuando se necesite)
No cargues estos archivos completos al iniciar; busca en ellos la sección que necesites.
- `docs/informes/Informe1_v2.md`: contexto, reglas RN01–RN11 (3.2), historias HU01–HU20 (3.3),
  requisitos RNF01–RNF12 (3.4), criterios de aceptación completos (Anexo A), trazabilidad (Anexo B).
- `docs/informes/Informe2_v4.md`: stack (Tabla 16), BPMN P1–P3, casos de uso y especificaciones
  (Tablas 18–24: CU-04, CU-07, CU-10, CU-12…), componentes (Tabla 25), modelo y diccionario de datos
  (Tabla 26, Anexo A), comunicaciones y formato QR (3.4), KPI, plan y casos de prueba (Tabla 39).
- `docs/Modelo_datos_Pasaporte_Digital.dbml`: modelo lógico de la base central.
- `docs/fuentes/`: material de Colbún y del centro, con su origen y licencia (ver README).
- `docs/guias/`: guías de la asignatura, si se agregan.
Las imágenes que usa la app van en `contenido/imagenes/`, optimizadas a ≤ 300 KB (RNF12).
