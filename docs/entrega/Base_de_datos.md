# Documentación de la base de datos

Este documento reúne lo que pide la pauta sobre la base de datos del sistema: el script de creación, el procedimiento de respaldo y restauración, el modelo entidad-relación, el diccionario de datos, los datos de prueba y las credenciales de prueba por perfil. No contiene contraseñas, claves de API ni el PIN real.

El sistema usa dos bases de datos:
- **PostgreSQL 18 (servicio central):** 19 tablas con el contenido versionado del recorrido, las visitas anónimas sincronizadas, el avatar opcional y la administración del panel.
- **SQLite (en cada teléfono):** 21 tablas con el contenido instalado, el avance de la visita y la cola de eventos por enviar. Funciona sin conexión.

## 1. Script de creación y respaldo

### Creación de la base central

La base se crea con las migraciones de Alembic que están en `api/alembic/versions/`, y estas son la fuente de verdad del esquema. El contenedor `api` las aplica solo al arrancar:

```powershell
docker compose -f infra/docker-compose.yml up -d --build --wait
```

También se pueden aplicar a mano:

```powershell
docker compose -f infra/docker-compose.yml run --rm api alembic upgrade head
```

**Script SQL equivalente:** `docs/entrega/esquema_postgresql.sql`, incluido completo en el Anexo A. Se obtuvo el 21/12/2026 con `pg_dump --schema-only` desde la base con todas las migraciones aplicadas. Crea las 19 tablas con sus claves, restricciones, índices y disparadores, sin datos. Para crear la base desde el script:

```powershell
docker compose -f infra/docker-compose.yml cp docs/entrega/esquema_postgresql.sql bd:/tmp/esquema.sql
docker compose -f infra/docker-compose.yml exec -T bd sh -c 'createdb -U $POSTGRES_USER pasaporte_nueva'
docker compose -f infra/docker-compose.yml exec -T bd sh -c 'psql -U $POSTGRES_USER -d pasaporte_nueva -f /tmp/esquema.sql'
```

Una base creada así no tiene registrada la versión de Alembic. Para el uso normal se recomienda la creación por migraciones.

### Creación de la base local (SQLite)

La app crea su base sola al abrirse por primera vez, con las migraciones de `movil/src/datos/migraciones/`. No requiere ningún paso manual.

### Respaldo

El respaldo de la base central se hace con un guion que solo lee la base:

```powershell
powershell -ExecutionPolicy Bypass -File infra\respaldar_bd.ps1
```

El guion hace lo siguiente:
1. Ejecuta `pg_dump -Fc` dentro del contenedor `bd`, sin pasar contraseñas por la línea de comandos.
2. Comprueba que `pg_restore --list` puede leer el archivo.
3. Lo copia a `infra\respaldos\<base>_AAAAMMDD_HHmmss.dump`.
4. Compara el tamaño y la huella SHA-256 de la copia con los del archivo original.
5. Imprime `OK` con la ruta y la huella, o `FALLA` con el motivo.

El respaldo contiene datos reales: los correos y los hashes de contraseña del panel, la auditoría y las sesiones anónimas. Por eso no se sube al repositorio ni se comparte.

### Restauración

La restauración se hace en una base nueva, para no reemplazar la actual:

```powershell
$archivo = 'pasaporte_20261221_150000.dump'
docker compose -f infra/docker-compose.yml cp "infra\respaldos\$archivo" "bd:/tmp/$archivo"
docker compose -f infra/docker-compose.yml exec -T bd sh -c 'createdb -U $POSTGRES_USER pasaporte_restaurada'
docker compose -f infra/docker-compose.yml exec -T bd sh -c "pg_restore -U `$POSTGRES_USER -d pasaporte_restaurada --no-owner /tmp/$archivo"
```

Para reemplazar la base en uso:
1. Hacer antes un respaldo de la base actual.
2. Detener la API con `docker compose -f infra/docker-compose.yml stop api`.
3. Restaurar con `pg_restore --clean --if-exists --no-owner`.
4. Volver a levantar la API.

## 2. Modelo entidad-relación

La Figura 1 es el modelo lógico de la base central, en notación pata de gallo:
- las claves primarias van en negrita y las foráneas en cursiva;
- las relaciones identificadoras se dibujan con línea continua y las no identificadoras con línea discontinua.

![Figura 1. Modelo lógico de la base de datos central (PostgreSQL).](figura_6_modelo_logico_postgresql.png)

La base tiene cuatro grupos de tablas:

| Grupo | Tablas | Qué guarda |
|---|---|---|
| Contenido versionado | `version_recorrido`, `observacion_revision`, `imagen_contenido`, `estacion`, `especie`, `estacion_especie`, `desafio`, `opcion`, `insignia` | El recorrido que publica el panel. Cada versión publicada queda inmutable (RN01, RN10) |
| Datos de la visita | `sesion_visita`, `evento_sincronizacion`, `visita_estacion`, `respuesta_desafio`, `insignia_obtenida` | Lo que envían las apps con consentimiento (RN09), sin datos personales |
| Avatar del pasaporte | `avatar` | El apodo, el ícono y el respaldo del avance, protegidos con un código de recuperación (HU21) |
| Administración | `usuario_admin`, `usuario_rol`, `registro_auditoria`, `configuracion_centro` | Las cuentas y los roles del panel, la auditoría y el PIN del centro |

### Relaciones (claves foráneas)

| Tabla padre | Tabla hija | Columna (FK) |
|---|---|---|
| desafio | opcion | `id_desafio` |
| desafio | respuesta_desafio | `id_desafio` |
| especie | estacion_especie | `id_especie` |
| estacion | desafio | `id_estacion` |
| estacion | estacion_especie | `id_estacion` |
| estacion | visita_estacion | `id_estacion` |
| evento_sincronizacion | insignia_obtenida | `uuid_evento` |
| evento_sincronizacion | respuesta_desafio | `uuid_evento` |
| evento_sincronizacion | visita_estacion | `uuid_evento` |
| imagen_contenido | especie | `imagen_sha256` |
| imagen_contenido | estacion | `imagen_sha256` |
| insignia | insignia_obtenida | `id_insignia` |
| opcion | respuesta_desafio | `id_opcion` |
| sesion_visita | evento_sincronizacion | `uuid_sesion` |
| sesion_visita | insignia_obtenida | `uuid_sesion` |
| sesion_visita | respuesta_desafio | `uuid_sesion` |
| sesion_visita | visita_estacion | `uuid_sesion` |
| usuario_admin | configuracion_centro | `actualizado_por` |
| usuario_admin | observacion_revision | `id_autor` |
| usuario_admin | registro_auditoria | `id_usuario` |
| usuario_admin | usuario_rol | `asignado_por` |
| usuario_admin | usuario_rol | `id_usuario` |
| usuario_admin | version_recorrido | `id_creador` |
| usuario_admin | version_recorrido | `id_publicador` |
| version_recorrido | especie | `id_version` |
| version_recorrido | estacion | `id_version` |
| version_recorrido | insignia | `id_version` |
| version_recorrido | observacion_revision | `id_version` |
| version_recorrido | sesion_visita | `id_version` |

### Base local del teléfono (SQLite)

La Figura 2 es el modelo de la base local: el contenido instalado, el avance de la visita (sellos, respuestas, rondas del quiz e insignias) y la cola de eventos con su estado: pendiente, confirmado o rechazado.

![Figura 2. Modelo lógico de la base de datos local de la app (SQLite).](anexo_b_modelo_sqlite_local.png)

## 3. Diccionario de datos (PostgreSQL)

Cómo leer la columna «Clave»:
- **PK:** clave primaria.
- **FK→tabla:** clave foránea hacia esa tabla.
- **UK:** valor único.

Los tipos son los de PostgreSQL: `varchar(n)` es texto de largo máximo n, `char(64)` es una huella SHA-256 en hexadecimal y `timestamptz` es una fecha y hora con zona horaria, guardada en UTC.

### version_recorrido

Versiones del contenido del recorrido. Una versión publicada es inmutable y se distribuye con su huella SHA-256 (RN01, RN10).

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_version` | integer | No | PK | Identificador de la versión |
| `numero` | integer | No | UK | Número correlativo visible |
| `estado` | varchar(10) | No |  | CHECK: borrador, publicada o retirada |
| `huella_sha256` | char(64) | Sí |  | Huella del paquete; se calcula al publicar. SHA-256 (hex) de los bytes exactos de «paquete»; es también el ETag de su descarga |
| `origen` | varchar(7) | No |  | CHECK: panel o archivo. |
| `id_creador` | integer | Sí | FK→usuario_admin | Usuario que creó el borrador. Nulo solo si origen = archivo |
| `id_publicador` | integer | Sí | FK→usuario_admin | Nulo en borrador. Nulo también si origen = archivo. Con origen = panel: CHECK (id_publicador <> id_creador) |
| `publicada_en` | timestamptz | Sí |  | Fecha y hora de publicación |
| `paquete` | bytea | Sí |  | Bytes exactos del JSON de contenido (mismo formato que contenido_prueba.json) que entrega GET /api/v1/versiones/{numero}/paquete, sin regenerarlo. Nulo solo en borrador (CHECK paquete_publicada). |
| `tamano_bytes` | integer | Sí |  | octet_length(paquete): bytes del cuerpo servido. |

### observacion_revision

Observaciones que deja el publicador al devolver un borrador.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_observacion` | integer | No | PK | Identificador de la observación |
| `id_version` | integer | No | FK→version_recorrido | Borrador al que se refiere. ON DELETE CASCADE: descartar el borrador borra sus observaciones |
| `id_autor` | integer | No | FK→usuario_admin | Publicador que devolvió el borrador |
| `texto` | varchar(2000) | No |  | CHECK ck_observacion_revision_texto: no vacío ni solo espacios (btrim). El panel lo valida como los campos del contenido y advierte no escribir datos personales. No se copia a la auditoría ni a los registros |
| `creada_en` | timestamptz | No |  | Fecha y hora de la observación |

### imagen_contenido

Imágenes del contenido, identificadas por su SHA-256 (máximo 300 KB, RNF12).

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `sha256` | char(64) | No | PK | SHA-256 (hex minúsculas) de los bytes exactos saneados de «datos». CHECK ck_imagen_contenido_sha256_hex (^[0-9a-f]{64}$) |
| `datos` | bytea | No |  | Bytes exactos de la imagen saneada (sin EXIF/XMP/ICC ni GPS, RNF09). Inmutable: trigger tg_imagen_contenido_inmutable impide UPDATE |
| `tipo_mime` | varchar(20) | No |  | CHECK ck_imagen_contenido_tipo_mime: image/jpeg, image/webp o image/png |
| `tamano_bytes` | integer | No |  | CHECK ck_imagen_contenido_tamano: 1..307200 (300 KiB, RNF12). CHECK ck_imagen_contenido_datos: octet_length(datos) = tamano_bytes AND sha256 = encode(sha256(datos), 'hex') |
| `creada_en` | timestamptz | No |  | Fecha y hora en que se subió la imagen |

### estacion

Las ocho estaciones de cada versión del recorrido.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_estacion` | integer | No | PK | Identificador de la estación |
| `id_version` | integer | No | FK→version_recorrido, UK | Versión del recorrido a la que pertenece |
| `codigo` | varchar(12) | No | UK | Código del QR y del ingreso manual (RN02) |
| `nombre` | varchar(80) | No |  | Nombre de la estación |
| `tema` | varchar(80) | No |  | Tema de la estación |
| `orden` | smallint | No | UK | Posición en el recorrido (1 a 8) |
| `pos_x` | numeric | No |  | % del ancho del mapa |
| `pos_y` | numeric | No |  | % del alto del mapa |
| `autoguiada` | boolean | No |  | false en la estación guiada (la 8). |
| `texto` | text | No |  | Contenido principal de la estación |
| `fuente` | varchar(300) | No |  | Fuente del contenido |
| `imagen_ruta` | varchar(200) | Sí |  | Ruta relativa de la imagen (opcional, <= 300 KiB). |
| `licencia_imagen` | varchar(200) | Sí |  | Obligatoria si hay imagen. |
| `imagen_sha256` | char(64) | Sí | FK→imagen_contenido | Nula si no hay imagen |
| `origen_imagen` | varchar(200) | Sí |  | Autor o procedencia de la imagen |
| `texto_alternativo` | varchar(200) | Sí |  | Texto alternativo de accesibilidad (HU05, RNF06) |

### especie

Especies de flora y fauna de cada versión.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_especie` | integer | No | PK | Identificador de la especie |
| `id_version` | integer | No | FK→version_recorrido, UK | Versión del recorrido a la que pertenece |
| `nombre_comun` | varchar(80) | No |  | Nombre común de la especie |
| `nombre_cientifico` | varchar(120) | No |  | Nombre científico |
| `grupo` | varchar(5) | No |  | CHECK: flora o fauna. Filtro de la colección (HU06). Decisión aprobada por el usuario (17/11/2026): especie.grupo se agrega al modelo |
| `estado_conservacion` | varchar(40) | Sí |  | Estado de conservación, si se conoce |
| `descripcion` | text | No |  | Texto de la ficha de la especie |
| `lugar_observacion` | varchar(200) | Sí |  | Dónde se puede observar en el centro |
| `imagen_ruta` | varchar(200) | Sí |  | Ruta relativa de la imagen optimizada (<= 300 KiB). |
| `licencia_imagen` | varchar(200) | Sí |  | Obligatoria si hay imagen (ck_especie_licencia) |
| `codigo` | varchar(12) | No | UK | Clave estable de la especie (ESP-01…), la «clave» del paquete; une estación y especie dentro de la versión. Se fija al crearla y no se edita. Formato ESP-NN validado por la carga y el panel (sin CHECK de formato, como estacion.codigo e insignia.codigo). |
| `imagen_sha256` | char(64) | Sí | FK→imagen_contenido | Nula si no hay imagen |
| `origen_imagen` | varchar(200) | Sí |  | Autor o procedencia de la imagen |
| `texto_alternativo` | varchar(200) | Sí |  | Texto alternativo de accesibilidad (HU05, RNF06) |

### estacion_especie

Qué especies se muestran en cada estación (relación N a N).

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_estacion` | integer | No | FK→estacion, PK | Estación |
| `id_especie` | integer | No | FK→especie, PK | Especie que se muestra en la estación |

### desafio

El desafío oficial de una estación (a lo más uno por estación).

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_desafio` | integer | No | PK | Identificador del desafío |
| `id_estacion` | integer | No | FK→estacion, UK | Cada estación admite cero o un desafío. Cada desafío pertenece a una estación y los eventos lo identifican por su código. |
| `enunciado` | varchar(300) | No |  | Pregunta oficial del desafío |
| `retroalimentacion` | text | No |  | Explicación que se muestra después de responder |

### opcion

Alternativas de cada desafío; solo una es correcta.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_opcion` | integer | No | PK | Identificador de la opción |
| `id_desafio` | integer | No | FK→desafio, UK | Desafío al que pertenece |
| `orden` | smallint | No | UK | Posición de la opción en el desafío (1..4); los eventos la identifican por este número. |
| `texto` | varchar(200) | No |  | Texto de la alternativa |
| `es_correcta` | boolean | No |  | Una sola correcta por desafío: que haya exactamente una se valida al publicar; que no haya dos lo garantiza la base (uq_opcion_correcta) |

### insignia

Insignias de cada versión, con su regla y umbral (RN07).

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_insignia` | integer | No | PK | Identificador de la insignia |
| `id_version` | integer | No | FK→version_recorrido, UK | Versión del recorrido a la que pertenece |
| `codigo` | varchar(12) | No | UK | Clave estable (INS-01…); los eventos identifican la insignia por este código. |
| `nombre` | varchar(80) | No |  | Nombre visible de la insignia |
| `descripcion` | varchar(200) | No |  | Qué hay que hacer para obtenerla |
| `tipo_regla` | varchar(30) | No |  | CHECK: estaciones_visitadas, recorrido_completo, especies_descubiertas, desafios_respondidos, rondas_superadas, plumas_obtenidas, vuelo_perfecto, racha_maxima o gran_travesia (RN07; rondas_superadas: estaciones distintas con al menos una ronda superada (umbral 1 a estaciones con desafío). plumas_obtenidas: suma de las mejores plumas (0 a 3) por estación (umbral 1 a 3 × estaciones con desafío). vuelo_perfecto: estaciones distintas con una ronda superada con 3 plumas en modo Experto (umbral 1 a estaciones con desafío). racha_maxima: mejor racha de aciertos seguidos de la sesión, en una ronda o en la Gran Travesía (umbral 1 a 20). gran_travesia: la sesión superó la Gran Travesía de 20 preguntas (umbral 1) |
| `umbral` | smallint | No |  | CHECK (umbral > 0) |

### sesion_visita

Sesiones anónimas de visita registradas en el servidor. Solo guarda el hash del token.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `uuid_sesion` | uuid | No | PK | UUID v4 generado en el dispositivo; sin datos personales |
| `id_version` | integer | No | FK→version_recorrido | Versión usada por la sesión (RN01) |
| `token_hash` | char(64) | No | UK | SHA-256 de la credencial; el token no se almacena. El token lo genera la app (32 bytes aleatorios en base64url, 43 caracteres) y viaja en POST /sesiones; el servidor nunca lo devuelve |
| `plataforma` | varchar(10) | No |  | CHECK: android o ios. Viaja una sola vez, al registrar la sesión |
| `version_app` | varchar(20) | No |  | Versión de la app. Viaja una sola vez, al registrar la sesión. |
| `version_aviso` | varchar(10) | No |  | Versión del aviso de datos aceptado (RN09) |
| `creada_en` | timestamptz | No |  | Migración 0009 (parte 6d): periodo de los indicadores |

### evento_sincronizacion

Eventos recibidos desde la app, identificados por su UUID (idempotencia, RNF04).

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `uuid_evento` | uuid | No | PK | Generado en el dispositivo; base de la idempotencia (ON CONFLICT DO NOTHING) |
| `uuid_sesion` | uuid | No | FK→sesion_visita | Sesión que generó el evento |
| `tipo` | varchar(30) | No |  | CHECK: visita_estacion, respuesta_desafio, insignia_obtenida o cierre_sesion |
| `carga` | jsonb | No |  | Datos del evento (JSON), sin datos personales |
| `ocurrido_en` | timestamptz | No |  | Hora del dispositivo |
| `recibido_en` | timestamptz | No |  | Fecha y hora en que el servidor recibió el evento |
| `estado` | varchar(10) | No |  | CHECK: aceptado o rechazado. Se guardan como rechazado los eventos de la propia sesión que fallan una regla (con su motivo); un reenvío devuelve lo guardado |
| `motivo_rechazo` | varchar(200) | Sí |  | Obligatorio si estado = rechazado y nulo si aceptado (ck_evento_sincronizacion_motivo) |

### visita_estacion

Estaciones visitadas por cada sesión (una vez por estación).

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `uuid_evento` | uuid | No | FK→evento_sincronizacion, PK | Evento que la originó |
| `uuid_sesion` | uuid | No | FK→sesion_visita, UK | Sesión que visitó la estación |
| `id_estacion` | integer | No | FK→estacion, UK | Estación visitada |
| `metodo` | varchar(6) | No |  | CHECK: qr o manual |

### respuesta_desafio

Respuestas a los desafíos; solo un primer intento por sesión y desafío.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `uuid_evento` | uuid | No | FK→evento_sincronizacion, PK | Evento que la originó |
| `uuid_sesion` | uuid | No | FK→sesion_visita | Sesión que respondió |
| `id_desafio` | integer | No | FK→desafio | Desafío respondido |
| `id_opcion` | integer | No | FK→opcion | Opción elegida |
| `es_correcta` | boolean | No |  | Recalculado por el servidor |
| `es_primer_intento` | boolean | No |  | Verdadero si es el primer intento, el único que cuenta para los indicadores (RN05) |

### insignia_obtenida

Insignias obtenidas por cada sesión (una vez cada una).

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `uuid_evento` | uuid | No | FK→evento_sincronizacion, PK | Evento que la originó |
| `uuid_sesion` | uuid | No | FK→sesion_visita, UK | Sesión que obtuvo la insignia |
| `id_insignia` | integer | No | FK→insignia, UK | Insignia obtenida |

### usuario_admin

Cuentas del panel de administración. La contraseña se guarda con Argon2id.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_usuario` | integer | No | PK | Identificador de la cuenta del panel |
| `correo` | varchar(120) | No | UK | Correo institucional. Se guarda normalizado: CHECK ck_usuario_admin_correo_normalizado (correo = lower(btrim(correo))); el panel y el comando normalizan (strip + minúsculas) antes de validar. Migración 0004 |
| `hash_contrasena` | varchar(200) | No |  | Argon2id (parámetros por omisión de argon2-cffi); la contraseña no se almacena. Se rehace (rehash) en un ingreso correcto si cambian los parámetros |
| `activo` | boolean | No |  | Una cuenta nunca se borra: se desactiva y se reactiva (auditado) |
| `intentos_fallidos` | smallint | Sí |  | Fallos seguidos; vuelve a 0 con un ingreso correcto o al vencer el bloqueo |
| `bloqueado_hasta` | timestamptz | Sí |  | Bloqueo de 15 minutos tras cinco intentos fallidos seguidos; los intentos durante el bloqueo no lo extienden |
| `debe_cambiar_contrasena` | boolean | No |  | true tras crear la cuenta o restablecer su contraseña (contraseña temporal mostrada una sola vez); mientras sea true, el usuario solo puede usar «Cambiar mi contraseña». |

### usuario_rol

Roles de cada cuenta: administrador, editor, publicador o encargado.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_usuario` | integer | No | FK→usuario_admin, PK | Cuenta a la que se asigna el rol |
| `rol` | varchar(15) | No | PK | CHECK: administrador, editor, publicador o encargado |
| `asignado_por` | integer | No | FK→usuario_admin | Administrador que asignó el rol |
| `asignado_en` | timestamptz | No |  | Fecha y hora de la asignación |

### registro_auditoria

Registro de las acciones del panel (RN10), sin datos personales ni textos del contenido.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_registro` | bigint | No | PK | Identificador del registro |
| `id_usuario` | integer | Sí | FK→usuario_admin | el comando crear_administrador registra crear, asignar_rol y restablecer_contrasena con id_usuario nulo; un ingreso con un correo que no existe registra «acceder» con id_usuario nulo |
| `accion` |  | No |  | «eliminar» en la 0005: descartar el borrador o quitar algo dentro de él; «devolver» en la 0007: el publicador devuelve el borrador con observaciones, sin guardar su texto; «consultar» en la 0009: el encargado consulta los indicadores, y «exportar» los exporta a CSV) |
| `entidad` |  | No |  | usuario_admin, usuario_rol, version_recorrido, estacion, desafio (el desafío con sus opciones), especie, estacion_especie, insignia, indicadores (parte 6d) o configuracion_centro (parte 6g, sin CHECK) |
| `id_entidad` |  | No |  | Id del objeto; en usuario_rol, «<id_usuario>:<rol>»; en un ingreso con correo inexistente o un intento sin objeto, «-». nunca resultados, conteos ni contenido |
| `ocurrido_en` | timestamptz | No |  | Índice ix_registro_auditoria_ocurrido_en |
| `resultado` | varchar(10) | No |  | CHECK ck_registro_auditoria_resultado: exito, fallo, bloqueado o rechazado. |

### configuracion_centro

Configuración única del centro: hash y sal del PIN de reinicio.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_config` | integer | No | PK | Un registro por centro (índice único uq_configuracion_centro_unica sobre ((true)), migración 0010) |
| `pin_reinicio_hash` | char(64) | No |  | SHA-256(UTF-8("<pin_sal>:<pin>")) en hex minúsculas (CHECK ck_configuracion_centro_hash_hex); el PIN no se almacena (CU-12) |
| `pin_sal` | char(32) | No |  | Sal aleatoria de 16 bytes en hex minúsculas (CHECK ck_configuracion_centro_sal_hex); se renueva en cada cambio de PIN |
| `actualizado_por` | integer | No | FK→usuario_admin | Administrador que cambió el PIN por última vez |
| `actualizado_en` | timestamptz | No |  | Fecha y hora del último cambio del PIN |

### avatar

Avatar opcional del pasaporte (HU21): apodo, ícono y respaldo del avance, sin datos personales.

| Columna | Tipo | Nulo | Clave | Descripción |
|---|---|---|---|---|
| `id_avatar` | uuid | No | PK | UUID v4 generado por el servidor |
| `apodo` | text | No |  | Lo genera la app (ícono de especie y número, p. ej. «Huala del Biobío 4821»); nunca texto libre. CHECK ck_avatar_apodo: 3 a 40 caracteres; la API exige además solo letras (con tildes y ñ), dígitos y espacios, en forma NFC |
| `icono` | text | No |  | CHECK ck_avatar_icono: huala, garza, martin_pescador, perdiz, turca o yeco |
| `codigo_sha256` | char(64) | No | UK | SHA-256 hex del código de recuperación normalizado (16 símbolos de ABCDEFGHJKMNPQRSTUVWXYZ23456789, sin guiones). El código lo genera el servidor con secrets, se entrega una sola vez y nunca se almacena ni se registra. CHECK ck_avatar_codigo_hex |
| `respaldo` | jsonb | Sí |  | Foto del avance (objeto JSON, cuerpo ≤ 256 KiB) que reemplaza a la anterior. CHECK ck_avatar_respaldo_objeto |
| `version_contenido` | integer | Sí |  | Versión del contenido del respaldo (>= 1, CHECK ck_avatar_version) |
| `creado_en` | timestamptz | No |  | Fecha y hora en que se creó el avatar |
| `actualizado_en` | timestamptz | Sí |  | Hora del servidor del último respaldo |
| `version_respaldo` | integer | No |  | Migración 0015. Control de versión optimista: cuenta los respaldos aceptados (0 sin respaldo, >= 1 con respaldo; CHECK ck_avatar_version_respaldo). PUT /avatares/respaldo escribe solo si version_base coincide (UPDATE ... WHERE version_respaldo = :version_base RETURNING) y la incrementa; si no, 409 respaldo_desactualizado. Las filas previas a la 0015 quedaron en 1 si tenían respaldo y en 0 si no |

## 4. Restricciones de integridad

Además de las claves, la base hace cumplir las reglas del negocio:

| Restricción | Tabla | Regla que protege |
|---|---|---|
| Único (`uuid_sesion`, `id_estacion`) | `visita_estacion` | Una sola visita por sesión y estación (RN02) |
| Único parcial (`uuid_sesion`, `id_desafio`) donde `es_primer_intento` | `respuesta_desafio` | Solo el primer intento cuenta para los indicadores (RN05) |
| Único (`uuid_sesion`, `id_insignia`) | `insignia_obtenida` | Cada insignia se obtiene una sola vez (RN07) |
| Clave primaria `uuid_evento` e `INSERT … ON CONFLICT DO NOTHING` | `evento_sincronizacion` | Reenviar un evento no lo duplica (RNF04) |
| Único parcial sobre `estado = 'publicada'` y otro sobre `estado = 'borrador'` | `version_recorrido` | Hay una sola versión publicada y un solo borrador a la vez |
| `separacion_funciones` | `version_recorrido` | No publica quien creó el borrador (RN10) |
| Único parcial (`id_desafio`) donde `es_correcta` | `opcion` | Cada desafío tiene una sola opción correcta |
| Único (`id_estacion`) | `desafio` | A lo más un desafío por estación |
| Único (`id_version`, `codigo`) | `estacion`, `especie`, `insignia` | Los códigos no se repiten dentro de una versión |
| Tamaño entre 1 y 307.200 bytes y tipo JPEG, WebP o PNG | `imagen_contenido` | Imágenes de 300 KB como máximo (RNF12) |
| Índice único sobre `true` | `configuracion_centro` | Existe una sola configuración del centro |
| Único `token_hash` y `codigo_sha256` | `sesion_visita`, `avatar` | Solo se guardan hashes, nunca el token ni el código (RNF09) |

## 5. Datos de prueba

| Archivo | Contenido | Uso |
|---|---|---|
| `contenido/contenido_prueba.json` | Versión 3: 8 estaciones, 14 especies, 7 desafíos y 4 insignias | Pruebas automáticas de la app. El servidor lo carga con `python -m app.cargar_contenido` |
| `api/herramientas_dev/contenido_prueba_v4.json` | Versión 4 sintética | Probar la distribución de una versión nueva y RN01 |
| `contenido/contenido_real.json` | Versión 106: 8 estaciones, 14 especies, 7 desafíos y 18 insignias, con fuentes citadas | Contenido que empaqueta la app |
| `contenido/banco_preguntas.csv` | 183 preguntas del quiz, cada una con su fuente | Rondas del desafío |
| `docs/pruebas/6h/cp18.json` | 1.000 eventos sintéticos de 5 sesiones | Evidencia de CP-18: sin duplicados |
| `docs/pruebas/6h/cp17/` | Resultados de la prueba de carga con Locust | Evidencia de CP-17 |

Para cargar el contenido en la base central:

```powershell
docker compose -f infra/docker-compose.yml exec api python -m app.cargar_contenido
```

Para generar datos de visita no hace falta ningún dato personal (RNF09):
1. Recorrer estaciones en la app, ingresando los códigos `1` a `8` o `EST-01` a `EST-08`.
2. Aceptar el envío de datos en el aviso.

Las pruebas automáticas usan sus propias bases:
- Jest usa SQLite en memoria.
- pytest usa la base `<POSTGRES_DB>_pruebas`, que se crea y se limpia sola.

## 6. Credenciales de prueba por perfil

Las contraseñas no se entregan: cada evaluador crea las suyas al instalar el sistema.
- El sistema solo guarda los hashes: Argon2id para las contraseñas y SHA-256 con sal para el PIN.
- Los correos de la tabla son ficticios.
- La columna «Contraseña o PIN» indica cómo se obtiene cada una, no su valor.

| Perfil | Usuario | Contraseña o PIN | Qué puede hacer | Caso de prueba |
|---|---|---|---|---|
| Visitante | No requiere cuenta | No requiere | Recorrer las estaciones, responder desafíos y ver su pasaporte. Su sesión es anónima | CP-01 a CP-09 |
| Administrador | `administrador@centro-demo.cl` | La define el evaluador con `python -m app.crear_administrador` (de 12 a 128 caracteres) | Crear, desactivar y desbloquear cuentas, asignar roles, fijar el PIN y ver la auditoría | CP-13 |
| Editor | `editor@centro-demo.cl` | Temporal: el panel la muestra una sola vez y se cambia en el primer ingreso | Editar el borrador. No puede publicar | CP-14 |
| Publicador | `publicador@centro-demo.cl` | Temporal, igual que la del editor | Revisar, devolver con observaciones o publicar. No puede publicar un borrador que él mismo editó | CP-15 |
| Encargado | `encargado@centro-demo.cl` | Temporal, igual que la del editor | Ver los indicadores y exportarlos a CSV. Los grupos con menos de 5 sesiones aparecen ocultos | CP-16 |
| Equipo del centro (app) | No requiere cuenta | El PIN que define el administrador en `/admin`, sección Configuración (de 6 a 8 dígitos) | Reiniciar un equipo compartido. Tras 5 intentos fallidos el reinicio se bloquea durante 5 minutos | CP-19, CP-20 |

**Cómo crear las cuentas de prueba:**
1. Crear el administrador:
   ```powershell
   docker compose -f infra/docker-compose.yml exec api python -m app.crear_administrador
   ```
2. Ingresar a `https://<DIRECCION_SITIO>/admin` con esa cuenta.
3. En «Usuarios», crear las cuentas de editor, publicador y encargado con su rol. Anotar la contraseña temporal de cada una, porque se muestra una sola vez.
4. En «Configuración», definir el PIN de reinicio del centro.

## Anexo A. Script de creación de la base central

El script completo está en `docs/entrega/esquema_postgresql.sql`.
