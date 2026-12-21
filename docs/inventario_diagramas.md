# Inventario para los diagramas actualizados (21/12/2026)

Generado desde el código de la rama `etapa-7-entrega` para dibujar los diagramas de la evidencia (notas 3 y 4).
La lógica central de la app no cambió respecto del Informe 2: lo nuevo es el asistente con IA, el avatar con respaldo,
el quiz por rondas, las guías de estación, el panel ampliado y más tablas. Fuentes: `movil/src/datos/migraciones/`
(esquema local real, aplicado en orden), `api/app/modelos.py` (base central), `api/openapi.json` (contrato) e
`infra/docker-compose.yml` y `infra/Caddyfile` (despliegue).

## 1. Arquitectura (componentes)

**App móvil** (Expo SDK 58, React Native 0.88, TypeScript, Expo Go; Android e iPad). Capas:
- Interfaz (`src/app/` rutas Expo Router y `src/ui/` componentes).
- Dominio, lógica pura (`src/dominio/`): progreso, insignias, rondas del desafío, guías, puntos del mapa.
- Persistencia local (`src/datos/`): SQLite (expo-sqlite), 15 migraciones; cada acción se guarda con su evento en la misma transacción.
- Módulos de servicio:
  - `sincronizacion/`: cliente de eventos (lotes de hasta 200, reintentos con espera creciente, confirmación por UUID) y borrados pendientes (HU14).
  - `actualizacion/`: descarga de nuevas versiones del contenido (tamaño y SHA-256) e imágenes por SHA-256.
  - `avatar/`: cuenta opcional sin datos personales, código de recuperación en expo-secure-store, respaldo con control de versión.
  - `asistente/` y `voz/`: cliente del chat y del modo voz (expo-audio para grabar, expo-speech o audio del servidor para hablar). Solo con internet.
  - `quiz/`: banco de preguntas empaquetado (sin conexión).
  - `idiomas/`: español e inglés sin conexión (catálogos JSON).
- Lector de QR: expo-camera, más ingreso manual.

**Servicio central** (Python 3.13, FastAPI + Pydantic, SQLAlchemy 2, Alembic, psycopg 3):
- API REST `/api/v1` (sección 4).
- Panel web del Centro: SQLAdmin + vistas propias (`api/app/panel/`), con contenido en borrador, revisión y publicación, indicadores, auditoría, usuarios y roles, PIN de reinicio y QR en PDF.
- Asistente: `servicio_chat.py` con filtro de alcance previo, base de conocimiento propia (`contenido/asistente/base_conocimiento.md`) y regla de foco.
- Voz: `servicio_tts.py`.

**Servicios externos (solo el servidor los llama; la app nunca habla directo con ellos):**
- Google Gemini API (`generateContent`, modelo por defecto `gemini-3.5-flash-lite`): responde el chat, puede usar la herramienta `google_search` cuando el visitante pide «Buscar en la web», transcribe el audio del modo voz y hace el filtro de alcance.
- OpenRouter: respaldo del chat si Gemini falla.
- Gemini TTS: voz natural del modo voz. Es opcional; sin ella, la app lee con la voz del teléfono.
- Las claves viven solo en `infra/.env` del servidor. Ni el texto ni el audio se guardan (RNF09).

**Base central:** PostgreSQL 18.

## 2. Despliegue (Docker Compose, `infra/docker-compose.yml`)

| Servicio | Imagen | Puertos | Rol |
|---|---|---|---|
| `bd` | postgres:18.7-trixie | interno | Base central (volumen `datos_pg`) |
| `api` | imagen propia (FastAPI + Uvicorn) | 127.0.0.1:8000 | API, panel y asistente; al arrancar corre `alembic upgrade head` y luego Uvicorn |
| `caddy` | caddy:2.11.9-alpine | 80 y 443 | TLS, proxy inverso a `api`, cabeceras de seguridad, página informativa estática (`infra/sitio`) para `/e/*` cuando un QR se abre fuera de la app; el registro de accesos no guarda IP ni URI (RNF09) |

- `docker-compose.pruebas.yml` levanta lo mismo contra la base `<POSTGRES_DB>_pruebas`, más un contenedor `herramientas` para pytest.
- Respaldo: `infra/respaldar_bd.ps1` (pg_dump en `infra/respaldos/`).
- Nodos: teléfono o iPad (app, SQLite) → internet (HTTPS) → servidor con Docker (Caddy → API → PostgreSQL) → APIs de Google/OpenRouter.

## 3. Flujos principales (para secuencia y actividad)

1. **Visita sin conexión:** QR o código → validación local (RN02) → transacción SQLite: `visita_estacion` + especies a la colección (RN06) + evento en la cola `evento` → posibles insignias (`insignia_obtenida` + evento).
2. **Desafío por rondas:** pregunta 1 = desafío oficial, se guarda el primer intento (RN05); la estación queda completada al superar una ronda (cambio del 19/12/2026); plumas, racha y vuelo perfecto alimentan las insignias nuevas.
3. **Sincronización** (solo con consentimiento, RN09): `POST /sesiones` (token; el servidor guarda solo su SHA-256) → `POST /eventos` en lotes de hasta 200 → `ON CONFLICT DO NOTHING` (RNF04) → la app marca los eventos `confirmado` o `rechazado`.
4. **Actualización de contenido:** `GET /version-vigente` → `GET /versiones/{n}/paquete` (verifica tamaño y SHA-256) → `GET /imagenes/{sha256}` → carga en SQLite si el número es mayor.
5. **Asistente:** app → `POST /chat` (texto, opcional imagen y «buscar en la web») → filtro de alcance → Gemini (u OpenRouter) con la base de conocimiento → respuesta con fuentes. Voz: `POST /chat/voz` (audio) → transcripción → misma cadena → texto + audio TTS opcional.
6. **Avatar:** `POST /avatares` (código de recuperación una sola vez; el servidor guarda su SHA-256) → `PUT /avatares/respaldo` (versión optimista) → `POST /avatares/recuperar` en otro equipo.
7. **Borrado de datos** (HU14): `DELETE /sesiones/{uuid}` y `DELETE /avatares`; si no hay red, queda en `borrado_pendiente`.
8. **Panel:** el editor crea un borrador, el revisor deja observaciones y el publicador publica la versión (paquete + SHA-256); todo queda en `registro_auditoria` (RN10).

## 4. Contrato HTTP (`api/openapi.json`)

| Método | Ruta | Para qué |
|---|---|---|
| GET | /api/v1/salud | Estado del servicio |
| GET | /api/v1/version-vigente | Número, tamaño y SHA-256 del paquete publicado |
| GET | /api/v1/versiones/{numero}/paquete | Paquete de contenido |
| GET | /api/v1/imagenes/{sha256} | Imagen inmutable por SHA-256 |
| GET | /api/v1/configuracion-centro | Hash con sal del PIN de reinicio (HU20) |
| POST | /api/v1/sesiones | Registra una sesión anónima |
| DELETE | /api/v1/sesiones/{uuid} | Borra los datos de una sesión (HU14) |
| POST | /api/v1/eventos | Lote de 1 a 200 eventos, idempotente |
| POST | /api/v1/chat | Asistente (requiere internet en el servidor) |
| POST | /api/v1/chat/voz | Un turno hablado del asistente |
| POST | /api/v1/avatares | Crea un avatar y entrega su código |
| DELETE | /api/v1/avatares | Borra el avatar y su respaldo |
| PUT | /api/v1/avatares/respaldo | Reemplaza el respaldo (versión optimista) |
| POST | /api/v1/avatares/recuperar | Recupera apodo, ícono y respaldo con el código |

## 5. Pantallas de la app (rutas Expo Router)

- Pestañas: Mapa, Colección, Escanear, Pasaporte, Ajustes.
- Inicio: bienvenida, aviso de datos, ingresar código.
- Recorrido: estación, desafío, especie, ave, guía de estación (lista y ficha), guía de aves, guía de servicios.
- Logros: diploma y gran travesía.
- Avatar: crear, código y recuperar.
- Asistente: chat y modo voz.
- Equipo del centro: acceso del personal y reiniciar dispositivo.

## 6. Base local SQLite (app; 21 tablas)

#### ajuste
- clave TEXT PK
- valor TEXT NOT NULL
#### avatar_local
- id INTEGER PK
- id_avatar TEXT NOT NULL
- uuid_sesion TEXT NOT NULL
- apodo TEXT NOT NULL
- icono TEXT NOT NULL
- creado_en TEXT NOT NULL
- respaldado_en TEXT
- version_respaldo INTEGER
- desplazado INTEGER NOT NULL
- FK uuid_sesion -> sesion.uuid_sesion
#### aviso_borrado
- id_aviso INTEGER PK
- resultado TEXT NOT NULL
#### borrado_pendiente
- uuid_sesion TEXT PK NOT NULL
- evidencia_envio INTEGER NOT NULL
- registro_posiblemente_despachado INTEGER NOT NULL
- registrada_en TEXT
- fase TEXT NOT NULL
- reconfirmar_en TEXT
- avisar INTEGER NOT NULL
#### configuracion_local
- id INTEGER PK
- pin_reinicio_hash TEXT
- pin_sal TEXT
- intentos_fallidos INTEGER NOT NULL
- bloqueado_hasta TEXT
- bloqueado_desde TEXT
#### desafio
- id_desafio INTEGER PK
- id_estacion INTEGER NOT NULL
- enunciado TEXT NOT NULL
- retroalimentacion TEXT NOT NULL
- FK id_estacion -> estacion.id_estacion
#### especie
- id_especie INTEGER PK
- id_version INTEGER NOT NULL
- nombre_comun TEXT NOT NULL
- nombre_cientifico TEXT NOT NULL
- estado_conservacion TEXT
- descripcion TEXT NOT NULL
- lugar_observacion TEXT
- imagen TEXT
- licencia_imagen TEXT
- grupo TEXT
- imagen_sha256 TEXT
- tipo_mime TEXT
- origen_imagen TEXT
- texto_alternativo TEXT
- FK id_version -> version_recorrido.id_version
#### estacion
- id_estacion INTEGER PK
- id_version INTEGER NOT NULL
- codigo TEXT NOT NULL
- nombre TEXT NOT NULL
- tema TEXT NOT NULL
- orden INTEGER NOT NULL
- autoguiada INTEGER NOT NULL
- pos_x REAL NOT NULL
- pos_y REAL NOT NULL
- texto TEXT NOT NULL
- fuente TEXT NOT NULL
- imagen TEXT
- licencia_imagen TEXT
- imagen_sha256 TEXT
- tipo_mime TEXT
- origen_imagen TEXT
- texto_alternativo TEXT
- FK id_version -> version_recorrido.id_version
#### estacion_especie
- id_estacion INTEGER PK NOT NULL
- id_especie INTEGER PK NOT NULL
- FK id_especie -> especie.id_especie
- FK id_estacion -> estacion.id_estacion
#### evento
- uuid_evento TEXT PK
- uuid_sesion TEXT NOT NULL
- tipo TEXT NOT NULL
- carga TEXT NOT NULL
- ocurrido_en TEXT NOT NULL
- estado TEXT NOT NULL
- intentos INTEGER NOT NULL
- motivo_rechazo TEXT
- FK uuid_sesion -> sesion.uuid_sesion
#### gran_travesia
- id TEXT PK
- uuid_sesion TEXT NOT NULL
- modo TEXT NOT NULL
- aciertos INTEGER NOT NULL
- errores INTEGER NOT NULL
- gotas_restantes INTEGER NOT NULL
- mejor_racha INTEGER NOT NULL
- plumas INTEGER NOT NULL
- superada INTEGER NOT NULL
- ocurrido_en TEXT NOT NULL
- FK uuid_sesion -> sesion.uuid_sesion
#### insignia
- id_insignia INTEGER PK
- id_version INTEGER NOT NULL
- nombre TEXT NOT NULL
- descripcion TEXT NOT NULL
- tipo_regla TEXT NOT NULL
- umbral INTEGER NOT NULL
- codigo TEXT
- FK id_version -> version_recorrido.id_version
#### insignia_obtenida
- uuid_evento TEXT PK
- uuid_sesion TEXT NOT NULL
- id_insignia INTEGER NOT NULL
- ocurrido_en TEXT NOT NULL
- importada INTEGER NOT NULL
- FK id_insignia -> insignia.id_insignia
- FK uuid_sesion -> sesion.uuid_sesion
#### opcion
- id_opcion INTEGER PK
- id_desafio INTEGER NOT NULL
- texto TEXT NOT NULL
- es_correcta INTEGER NOT NULL
- orden INTEGER
- FK id_desafio -> desafio.id_desafio
#### pregunta_fallada
- uuid_sesion TEXT PK NOT NULL
- codigo TEXT PK NOT NULL
- veces INTEGER NOT NULL
- FK uuid_sesion -> sesion.uuid_sesion
#### registro_sesion_despachado
- uuid_sesion TEXT PK NOT NULL
- FK uuid_sesion -> sesion.uuid_sesion
#### respuesta_desafio
- uuid_evento TEXT PK
- uuid_sesion TEXT NOT NULL
- id_desafio INTEGER NOT NULL
- id_opcion INTEGER NOT NULL
- es_correcta INTEGER NOT NULL
- es_primer_intento INTEGER NOT NULL
- ocurrido_en TEXT NOT NULL
- importada INTEGER NOT NULL
- FK id_opcion -> opcion.id_opcion
- FK id_desafio -> desafio.id_desafio
- FK uuid_sesion -> sesion.uuid_sesion
#### ronda_quiz
- id TEXT PK
- uuid_sesion TEXT NOT NULL
- id_estacion INTEGER NOT NULL
- modo TEXT NOT NULL
- cantidad INTEGER NOT NULL
- aciertos INTEGER NOT NULL
- errores INTEGER NOT NULL
- gotas_restantes INTEGER NOT NULL
- plumas INTEGER NOT NULL
- superada INTEGER NOT NULL
- ocurrido_en TEXT NOT NULL
- mejor_racha INTEGER NOT NULL
- FK id_estacion -> estacion.id_estacion
- FK uuid_sesion -> sesion.uuid_sesion
#### sesion
- uuid_sesion TEXT PK
- id_version INTEGER NOT NULL
- creada_en TEXT NOT NULL
- consentimiento TEXT
- version_aviso TEXT
- token TEXT
- cerrada_en TEXT
- registrada_en TEXT
- FK id_version -> version_recorrido.id_version
#### version_recorrido
- id_version INTEGER PK
- numero INTEGER NOT NULL
- huella TEXT
- instalada_en TEXT NOT NULL
#### visita_estacion
- uuid_evento TEXT PK
- uuid_sesion TEXT NOT NULL
- id_estacion INTEGER NOT NULL
- metodo TEXT NOT NULL
- ocurrido_en TEXT NOT NULL
- importada INTEGER NOT NULL
- FK id_estacion -> estacion.id_estacion
- FK uuid_sesion -> sesion.uuid_sesion

## 7. Base central PostgreSQL (servidor; 19 tablas)

Las tablas `visita_estacion`, `respuesta_desafio` e `insignia_obtenida` usan `uuid_evento` como PK y FK a
`evento_sincronizacion.uuid_evento`, y `uuid_sesion` como FK a `sesion_visita.uuid_sesion` (ON DELETE CASCADE).
`evento_sincronizacion.uuid_sesion` también es FK a `sesion_visita`. `usuario_rol` tiene PK (id_usuario, rol).
`estacion.imagen_sha256` y `especie.imagen_sha256` son FK a `imagen_contenido.sha256`. `observacion_revision.id_version` es FK
a `version_recorrido` (ON DELETE CASCADE). `desafio.id_estacion` es único (un desafío por estación).

#### usuario_admin
- id_usuario: int PK
- correo: str
- hash_contrasena: str
- activo: bool
- intentos_fallidos: int | None
- bloqueado_hasta: datetime | None
- debe_cambiar_contrasena: bool
#### usuario_rol
- id_usuario: int
- rol: str PK
- asignado_por: int FK -> usuario_admin.id_usuario
- asignado_en: datetime
#### registro_auditoria
- id_registro: int PK
- id_usuario: int | None FK -> usuario_admin.id_usuario
- accion: str
- entidad: str
- id_entidad: str
- ocurrido_en: datetime
- resultado: str
#### configuracion_centro
- id_config: int PK
- pin_reinicio_hash: str
- pin_sal: str
- actualizado_por: int FK -> usuario_admin.id_usuario
- actualizado_en: datetime
#### version_recorrido
- id_version: int PK
- numero: int
- estado: str
- huella_sha256: str | None
- paquete: bytes | None
- tamano_bytes: int | None
- origen: str
- id_creador: int | None FK -> usuario_admin.id_usuario
- id_publicador: int | None FK -> usuario_admin.id_usuario
- publicada_en: datetime | None
#### observacion_revision
- id_observacion: int PK
- id_version: int
- id_autor: int FK -> usuario_admin.id_usuario
- texto: str
- creada_en: datetime
#### imagen_contenido
- sha256: str PK
- datos: bytes
- tipo_mime: str
- tamano_bytes: int
- creada_en: datetime
#### estacion
- id_estacion: int PK
- id_version: int FK -> version_recorrido.id_version
- codigo: str
- nombre: str
- tema: str
- orden: int
- pos_x: Decimal
- pos_y: Decimal
- autoguiada: bool
- texto: str
- fuente: str
- imagen_ruta: str | None
- imagen_sha256: str | None
- licencia_imagen: str | None
- origen_imagen: str | None
- texto_alternativo: str | None
#### especie
- id_especie: int PK
- id_version: int FK -> version_recorrido.id_version
- codigo: str
- nombre_comun: str
- nombre_cientifico: str
- grupo: str
- estado_conservacion: str | None
- descripcion: str
- lugar_observacion: str | None
- imagen_ruta: str | None
- imagen_sha256: str | None
- licencia_imagen: str | None
- origen_imagen: str | None
- texto_alternativo: str | None
#### estacion_especie
- id_estacion: int PK FK -> estacion.id_estacion
- id_especie: int PK FK -> especie.id_especie
#### desafio
- id_desafio: int PK
- id_estacion: int FK -> estacion.id_estacion
- enunciado: str
- retroalimentacion: str
#### opcion
- id_opcion: int PK
- id_desafio: int FK -> desafio.id_desafio
- orden: int
- texto: str
- es_correcta: bool
#### insignia
- id_insignia: int PK
- id_version: int FK -> version_recorrido.id_version
- codigo: str
- nombre: str
- descripcion: str
- tipo_regla: str
- umbral: int
#### sesion_visita
- uuid_sesion: uuid.UUID PK
- id_version: int FK -> version_recorrido.id_version
- token_hash: str
- plataforma: str
- version_app: str
- version_aviso: str
- creada_en: datetime
#### evento_sincronizacion
- uuid_evento: uuid.UUID PK
- uuid_sesion: uuid.UUID
- tipo: str
- carga: dict[str, Any]
- ocurrido_en: datetime
- recibido_en: datetime
- estado: str
- motivo_rechazo: str | None
#### visita_estacion
- uuid_evento: uuid.UUID
- uuid_sesion: uuid.UUID
- id_estacion: int FK -> estacion.id_estacion
- metodo: str
#### respuesta_desafio
- uuid_evento: uuid.UUID
- uuid_sesion: uuid.UUID
- id_desafio: int FK -> desafio.id_desafio
- id_opcion: int FK -> opcion.id_opcion
- es_correcta: bool
- es_primer_intento: bool
#### insignia_obtenida
- uuid_evento: uuid.UUID
- uuid_sesion: uuid.UUID
- id_insignia: int FK -> insignia.id_insignia
#### avatar
- id_avatar: uuid.UUID PK
- apodo: str
- icono: str
- codigo_sha256: str
- version_contenido: int | None
- creado_en: datetime
- actualizado_en: datetime | None
- version_respaldo: int

## 8. Qué es igual y qué es nuevo respecto del Informe 2

- **Igual:** capas de la app, local-first, regla de oro (acción + evento en la misma transacción), los cuatro tipos de evento, el contrato de sincronización idempotente, el panel con publicación auditada y el QR con URL que la app no abre.
- **Nuevo en la app:** asistente con IA y modo voz (solo con internet), avatar con respaldo, quiz por rondas con plumas, guías de estación, guía de aves y de servicios, diploma, gran travesía, idiomas español e inglés.
- **Nuevo en la base local:** `ronda_quiz`, `pregunta_fallada`, `gran_travesia`, `avatar_local`, `borrado_pendiente`, `aviso_borrado`, `configuracion_local` y `registro_sesion_despachado`.
- **Nuevo en la base central:** `avatar`, `imagen_contenido`, `observacion_revision`, `configuracion_centro`, `usuario_rol` y `registro_auditoria`. Además, los tipos de regla de insignia nuevos: `rondas_superadas`, `plumas_obtenidas`, `vuelo_perfecto`, `racha_maxima` y `gran_travesia`.
- **Nuevo como servicios externos:** Gemini API (chat, búsqueda web, transcripción y TTS) y OpenRouter (respaldo). Los llama solo el servidor.
