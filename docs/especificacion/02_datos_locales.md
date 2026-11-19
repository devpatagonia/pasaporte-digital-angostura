# 02 · Datos locales (SQLite en el dispositivo)

Responsable de implementarlo: subagente `especialista-datos`.
Coherente con `docs/Modelo_datos_Pasaporte_Digital.dbml` (base central) y la Tabla 26 del Informe 2.
Motor: expo-sqlite (API asíncrona). Activar `PRAGMA foreign_keys = ON` y `PRAGMA journal_mode = WAL`.
Migraciones versionadas con `PRAGMA user_version`.

## Esquema propuesto

```sql
-- CONTENIDO (copia local de las versiones publicadas, separadas por id_version; ver
-- «Recarga del contenido por versión»: una versión anterior se conserva mientras una sesión la use)
CREATE TABLE version_recorrido (
  id_version   INTEGER PRIMARY KEY,
  numero       INTEGER NOT NULL UNIQUE,
  huella       TEXT,                  -- SHA-256 del paquete (etapa 5)
  instalada_en TEXT NOT NULL          -- ISO 8601
);
CREATE TABLE estacion (
  id_estacion INTEGER PRIMARY KEY,
  id_version  INTEGER NOT NULL REFERENCES version_recorrido(id_version),
  codigo      TEXT NOT NULL,          -- 'EST-01'
  nombre      TEXT NOT NULL,
  tema        TEXT NOT NULL,
  orden       INTEGER NOT NULL,       -- 1..8
  autoguiada  INTEGER NOT NULL,       -- 0/1
  pos_x       REAL NOT NULL,          -- % del ancho del plano
  pos_y       REAL NOT NULL,          -- % del alto del plano
  texto       TEXT NOT NULL,
  fuente      TEXT NOT NULL,
  imagen      TEXT,
  licencia_imagen TEXT,               -- obligatoria solo si hay imagen (se valida al cargar)
  UNIQUE (id_version, codigo),
  UNIQUE (id_version, orden)
);
CREATE TABLE especie (
  id_especie          INTEGER PRIMARY KEY,
  id_version          INTEGER NOT NULL REFERENCES version_recorrido(id_version),
  nombre_comun        TEXT NOT NULL,
  nombre_cientifico   TEXT NOT NULL,
  estado_conservacion TEXT,
  descripcion         TEXT NOT NULL,
  lugar_observacion   TEXT,
  imagen              TEXT,
  licencia_imagen     TEXT,
  grupo               TEXT CHECK (grupo IN ('flora','fauna'))   -- migración 002; ver nota abajo
);
CREATE TRIGGER tr_especie_grupo_obligatorio BEFORE INSERT ON especie   -- migración 002
  WHEN NEW.grupo IS NULL BEGIN SELECT RAISE(ABORT, 'especie.grupo es obligatorio (flora o fauna)'); END;
CREATE INDEX ix_especie_version ON especie (id_version);               -- migración 002
CREATE TABLE estacion_especie (
  id_estacion INTEGER NOT NULL REFERENCES estacion(id_estacion),
  id_especie  INTEGER NOT NULL REFERENCES especie(id_especie),
  PRIMARY KEY (id_estacion, id_especie)
);
CREATE TABLE desafio (
  id_desafio        INTEGER PRIMARY KEY,
  id_estacion       INTEGER NOT NULL REFERENCES estacion(id_estacion),
  enunciado         TEXT NOT NULL,
  retroalimentacion TEXT NOT NULL
);
CREATE TABLE opcion (
  id_opcion   INTEGER PRIMARY KEY,
  id_desafio  INTEGER NOT NULL REFERENCES desafio(id_desafio),
  texto       TEXT NOT NULL,
  es_correcta INTEGER NOT NULL,       -- exactamente una por desafío (se valida al cargar)
  orden       INTEGER                 -- migración 003: 1..N en su desafío; clave estable de los eventos
);
CREATE UNIQUE INDEX uq_opcion_orden ON opcion (id_desafio, orden);        -- migración 003
CREATE TABLE insignia (
  id_insignia INTEGER PRIMARY KEY,
  id_version  INTEGER NOT NULL REFERENCES version_recorrido(id_version),
  nombre      TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  tipo_regla  TEXT NOT NULL CHECK (tipo_regla IN
              ('estaciones_visitadas','recorrido_completo','especies_descubiertas','desafios_respondidos')),
  umbral      INTEGER NOT NULL CHECK (umbral > 0),
  codigo      TEXT                    -- migración 003: 'INS-NN', único en su versión; clave estable
);
CREATE UNIQUE INDEX uq_insignia_codigo ON insignia (id_version, codigo); -- migración 003
-- Migración 003: triggers tr_opcion_orden_obligatorio y tr_insignia_codigo_obligatorio exigen
-- orden y codigo en toda fila nueva.

-- VISITA (anónima; nace en el dispositivo)
CREATE TABLE sesion (
  uuid_sesion    TEXT PRIMARY KEY,     -- UUID v4 (expo-crypto)
  id_version     INTEGER NOT NULL REFERENCES version_recorrido(id_version),  -- RN01
  creada_en      TEXT NOT NULL,
  consentimiento TEXT CHECK (consentimiento IN ('aceptado','rechazado')),     -- NULL = aún no decide
  version_aviso  TEXT,                 -- 'v1'
  token          TEXT,                 -- EN DESUSO (5b): siempre NULL; el token vive en expo-secure-store
  cerrada_en     TEXT,                 -- NULL = sesión activa (solo una activa a la vez)
  registrada_en  TEXT                  -- migración 005: registro en el servidor (NULL = falta)
);
CREATE UNIQUE INDEX uq_sesion_activa                       -- la base garantiza una sola sesión activa
  ON sesion ((cerrada_en IS NULL)) WHERE cerrada_en IS NULL;
CREATE TABLE visita_estacion (
  uuid_evento TEXT PRIMARY KEY REFERENCES evento(uuid_evento) ON DELETE CASCADE,
  uuid_sesion TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  id_estacion INTEGER NOT NULL REFERENCES estacion(id_estacion),
  metodo      TEXT NOT NULL CHECK (metodo IN ('qr','manual')),
  ocurrido_en TEXT NOT NULL,
  UNIQUE (uuid_sesion, id_estacion)    -- RN02: una visita por sesión y estación
);
CREATE TABLE respuesta_desafio (
  uuid_evento       TEXT PRIMARY KEY REFERENCES evento(uuid_evento) ON DELETE CASCADE,
  uuid_sesion       TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  id_desafio        INTEGER NOT NULL REFERENCES desafio(id_desafio),
  id_opcion         INTEGER NOT NULL REFERENCES opcion(id_opcion),
  es_correcta       INTEGER NOT NULL,
  es_primer_intento INTEGER NOT NULL,
  ocurrido_en       TEXT NOT NULL
);
CREATE UNIQUE INDEX uq_primer_intento                     -- RN05
  ON respuesta_desafio (uuid_sesion, id_desafio) WHERE es_primer_intento = 1;
CREATE TABLE insignia_obtenida (
  uuid_evento TEXT PRIMARY KEY REFERENCES evento(uuid_evento) ON DELETE CASCADE,
  uuid_sesion TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  id_insignia INTEGER NOT NULL REFERENCES insignia(id_insignia),
  ocurrido_en TEXT NOT NULL,
  UNIQUE (uuid_sesion, id_insignia)    -- se otorga una sola vez
);

-- COLA DE SINCRONIZACIÓN
CREATE TABLE evento (
  uuid_evento    TEXT PRIMARY KEY,     -- UUID v4; clave de idempotencia en el servidor
  uuid_sesion    TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  tipo           TEXT NOT NULL CHECK (tipo IN
                 ('visita_estacion','respuesta_desafio','insignia_obtenida','cierre_sesion')),
  carga          TEXT NOT NULL,        -- JSON
  ocurrido_en    TEXT NOT NULL,        -- hora del dispositivo
  estado         TEXT NOT NULL DEFAULT 'pendiente'
                 CHECK (estado IN ('pendiente','confirmado','rechazado')),
  intentos       INTEGER NOT NULL DEFAULT 0,
  motivo_rechazo TEXT
);
CREATE INDEX ix_evento_pendiente ON evento (estado, ocurrido_en);

-- AJUSTES LOCALES
CREATE TABLE ajuste (
  clave TEXT PRIMARY KEY,              -- 'pin_hash', 'pin_sal', 'pin_bloqueado_hasta', ...
  valor TEXT NOT NULL
);
```

Nota: el `evento` se inserta **antes** que la fila de dominio que lo referencia, dentro de la misma transacción.

Nota sobre `especie.grupo` (migración `002_grupo_especie.sql`, etapa 4): SQLite no permite `ADD COLUMN ... NOT NULL`
sin valor por omisión y no corresponde inventar el grupo de especies ya instaladas. Por eso la columna admite NULL
**solo** en filas que existían antes de la migración; el trigger exige `grupo` en toda fila nueva y el CHECK limita
los valores. Las consultas tipan `grupo` como `'flora' | 'fauna' | null`; null solo aparece en una sesión que empezó
con contenido instalado antes de la migración (ver recarga por versión).
Decisión aprobada por el usuario (17/11/2026): `especie.grupo` se agrega al modelo; el Informe 2 se actualizará aparte.

## Recarga del contenido por versión (Informe 2, SP2.4; RN01)

`cargarContenido` (`src/datos/cargaContenido.ts`) se ejecuta en cada arranque, en **una sola transacción**:

| Paquete (JSON) frente a la versión vigente | Resultado | Qué se escribe |
|---|---|---|
| No hay nada instalado y el paquete es válido | `instalada` | la versión completa |
| Número **mayor** | `instalada` (`conservadas`: números anteriores que siguen en uso) | versión nueva completa + purga de versiones sin uso |
| Mismo número (aunque el JSON haya cambiado) | `ya_instalada` | nada |
| Número **menor** | `descartada` / `version_anterior` | nada; sigue la vigente |
| Inválido, con algo instalado | `descartada` / `contenido_invalido` (con errores) | nada; la app abre con lo instalado |
| Inválido, sin nada instalado | `invalido` → error de arranque | nada |

- **Vigente** = la versión de mayor `numero`. Las sesiones nuevas se asocian a ella (`iniciarSesion`).
- La versión nueva se inserta con un `id_version` nuevo y filas nuevas. Las de la versión anterior **no se modifican**.
- **RN01:** una versión anterior se **conserva** mientras alguna sesión (activa o cerrada) la tenga asociada, o mientras
  algún registro del visitante apunte a sus filas. Sus visitas, respuestas e insignias obtenidas siguen apuntando a
  esas filas por clave foránea, y la sesión activa sigue viendo su contenido (estaciones, especies, desafíos, conteos,
  insignias) hasta cerrarse. Lo que la versión nueva ya no tenga sigue visible y registrable para esa sesión, porque
  existe en su versión. Una sesión cerrada conserva su versión porque sus eventos pueden estar pendientes de envío.
- `purgarVersionesSinUso(tx, idVigente)` elimina, de hijos a padres, el contenido de las versiones que nadie usa.
  Corre en la misma transacción de la instalación. Queda exportada para llamarla tras borrar sesiones (HU14, etapa 6).
  Al borrar una sesión, su versión se elimina en la siguiente instalación o purga.
- Nunca se tocan `sesion`, `visita_estacion`, `respuesta_desafio`, `insignia_obtenida` ni `evento`.
- Un fallo a mitad (insertar o purgar) revierte todo: queda la versión anterior completa.
- Para recargar el contenido de prueba hay que **subir `version.numero`** en el JSON.
- `abrirYCargar` avisa un paquete descartado por `alDescartar` (en desarrollo, `console.warn`).

## Datos derivados (no se guardan, se calculan)
- **Colección (RN06, `src/datos/coleccion.ts`):** una especie está descubierta si alguna estación de la versión de
  la sesión donde aparece tiene visita en esa sesión. Cada especie se devuelve una vez (por `id_especie`) aunque esté
  en varias estaciones (CP-06). El conteo coincide con `AvanceSesion.especiesDescubiertas` y con la regla
  `especies_descubiertas`.
  - `coleccionSesion(db, sesion, filtro?)`: todas las especies de la versión, con descubierta sí/no, grupo,
    estaciones (con `visitada`), `conteo` y `porGrupo`. Los conteos son siempre de toda la versión. El filtro
    `{ grupo }` solo filtra la lista.
  - `fichaEspecie(db, sesion, idEspecie)`: ficha completa si está descubierta. Si no, devuelve solo `id_especie`,
    `grupo` y `estaciones`, sin nombres, descripción, lugar, estado ni imagen. Devuelve `null` si la especie no es
    de la versión de la sesión.
- **Estación completada (RN03):** tiene visita y (no tiene desafío o tiene al menos una respuesta).
- **Porcentaje del pasaporte:** visitas de la sesión / estaciones de la versión × 100, redondeado.
- **Pasaporte (HU09, CU-09, `src/datos/consultas.ts`):** `pasaporteSesion(db, sesion)` lee todo en una transacción y no
  escribe nada. Devuelve un sello por estación de la versión de la sesión (RN01), ordenados por `orden`. Cada sello trae
  `id_estacion`, `orden`, `codigo`, `nombre`, `estado` (`pendiente` | `siguiente` | `visitada` | `completada`) y
  `visitada_en` (`ocurrido_en` de la visita; `null` si no tiene visita). También devuelve
  `avance = { sellos, total, porcentaje }`, donde sellos son las estaciones visitadas o completadas, el total sale del
  contenido y `porcentaje = porcentajeAvance(sellos, total)`. Estados, «siguiente» (la pendiente de menor `orden`, a lo
  sumo una) y conteo usan el mismo cálculo interno que `estadoRecorrido` (mapa), así que siempre coinciden con el mapa
  y con `avanceSesion`.
- **Detalle de estación (HU05, HU07, `src/datos/consultas.ts`):** `detalleEstacion(db, sesion, codigo)` devuelve
  `null` si la estación no es de la versión de la sesión o aún no tiene visita. Sus `especies` (`EspecieDeEstacion`)
  traen `id_especie`, `nombre_comun`, `nombre_cientifico` y `grupo` (`'flora' | 'fauna' | null`, como en
  `coleccionSesion`; `null` solo con contenido anterior a la migración 002).
- **Progreso de insignias:** conteos por `tipo_regla` comparados con `umbral`.
  - `estaciones_visitadas`: nº de visitas.
  - `recorrido_completo`: nº de visitas = nº de estaciones (umbral = total de estaciones).
  - `especies_descubiertas`: nº de especies en la colección.
  - `desafios_respondidos`: nº de desafíos distintos con respuesta.
- **Insignias de la sesión (HU10, RN07, CP-08, `src/datos/insignias.ts`):** `insigniasSesion(db, sesion)` lee todo
  en una transacción y no escribe ni otorga nada. Devuelve `{ insignias, obtenidas, total }`: todas las insignias de
  la versión de la sesión (RN01), ordenadas por `id_insignia` (el orden del contenido), y `total` sale del contenido.
  Cada `InsigniaVista` trae `id_insignia`, `nombre`, `descripcion`, `tipo_regla`, `condicion` (texto de
  `condicionInsignia`, dominio: «Visita 3 estaciones» / «Visita 1 estación», «Descubre 6 especies», «Responde 4
  desafíos», «Completa el recorrido: visita las 8 estaciones»), `progreso` (acotado a `umbral`), `umbral` (en
  `recorrido_completo`, el total de estaciones), `obtenida` y `obtenida_en` (`ocurrido_en` de `insignia_obtenida`;
  `null` si no está obtenida). Que una insignia esté obtenida lo decide la fila de `insignia_obtenida`, no el
  cálculo. El progreso usa `conteosProgreso` y `progresoRegla`, los mismos del otorgamiento, así que no se contradicen.

## Transacciones obligatorias (regla de oro)

| Acción | En una sola transacción |
|---|---|
| Habilitar estación | `evento(visita_estacion)` + `visita_estacion` + evaluar insignias → `evento(insignia_obtenida)` + `insignia_obtenida` por cada nueva |
| Responder desafío | calcular `es_primer_intento` + `evento(respuesta_desafio)` + `respuesta_desafio` + evaluar insignias |
| Cerrar sesión | `evento(cierre_sesion)` + `sesion.cerrada_en` |

Si la estación ya estaba visitada: no se crea nada (ni visita ni evento) y se abre el contenido.

Reglas adicionales (decididas en la etapa 1):
- `iniciarSesion` con una sesión activa devuelve esa misma sesión (`nueva: false`), no falla (doble toque en «Comenzar»).
- `responderDesafio` (`repoDesafios.ts`, adelantado de la etapa 4 para probar CP-07) no permite responder el desafío
  de una estación que no se ha visitado.
- Toda UUID de evento o sesión se valida como v4 antes de insertarla; las cargas se arman campo por campo.
- Todo acceso a la base pasa por una sola conexión con cola de exclusividad y `BEGIN IMMEDIATE`; no usar
  `withExclusiveTransactionAsync` (abre otra conexión sin `foreign_keys`).
- El esquema vive solo en `src/datos/migraciones/NNN_*.sql` (`001_inicial.sql`, `002_grupo_especie.sql`,
  `003_claves_estables.sql`, `004_traducir_cola.sql`, `005_registro_sesion.sql`). Un cambio
  de esquema es una migración nueva (nunca se edita una ya publicada); tras agregarla, `npm run migraciones:generar`.

## Carga del evento (`carga`, JSON)

```json
{ "tipo": "visita_estacion",   "codigo_estacion": "EST-03", "metodo": "qr" }
{ "tipo": "respuesta_desafio", "codigo_estacion": "EST-03", "orden_opcion": 2, "es_primer_intento": true }
{ "tipo": "insignia_obtenida", "codigo_insignia": "INS-01" }
{ "tipo": "cierre_sesion" }
```
`es_correcta` no viaja: el servidor la recalcula (Tabla 26). Ninguna carga lleva datos personales (RNF09).

**Decisión aprobada (17/11/2026, etapa 5):** los eventos identifican el contenido por **claves estables**
(`codigo_estacion`, `orden_opcion`, `codigo_insignia`), nunca por los ids autoincrementales de SQLite
(`id_desafio`, `id_opcion`, `id_insignia`), que dependen del historial de cada dispositivo y no coinciden con los
`identity` del servidor. Hay un desafío por estación, así que `codigo_estacion` + `orden_opcion` identifican la
respuesta. El servidor resuelve los códigos dentro de la versión de la sesión y rechaza el evento si no existen.
**Implementado (parte 5b):** la app arma la carga con claves estables (`src/dominio/eventos.ts`,
`repoDesafios.ts`, `repoInsignias.ts`). `tipo` va también dentro de la carga, porque el servidor exige que
`carga.tipo` sea igual al tipo del evento. La carga de `cierre_sesion` es `{ "tipo": "cierre_sesion" }`.
- **Migración 003 (`003_claves_estables.sql`):** agrega `opcion.orden` e `insignia.codigo`, con índices únicos
  `(id_desafio, orden)` y `(id_version, codigo)`, y triggers que los exigen en toda fila nueva. Las versiones
  instaladas antes de la migración se rellenan **por posición**: `cargarContenido` inserta opciones e insignias en
  el orden del arreglo JSON, en una transacción, y los `INTEGER PRIMARY KEY` crecen, así que el puesto por id es el
  puesto en el arreglo. En el contenido de prueba v3 los arreglos ya vienen en orden (opciones 1, 2, 3; insignias
  INS-01…INS-04), así que el relleno coincide exactamente con el JSON. En las versiones 1 y 2, que no traían `orden`
  ni `codigo`, la posición es la única identidad disponible.
- **Migración 004 (`004_traducir_cola.sql`):** traduce los eventos `pendiente` con formato antiguo
  (`id_desafio`/`id_opcion`, `id_insignia`) usando el contenido de la **versión de su sesión** (RN01). El desafío,
  la opción y la insignia deben pertenecer a esa versión. Si no se puede traducir (id de otra versión, opción de otro
  desafío, carga ilegible o sin `es_primer_intento`), el evento queda `rechazado` con el motivo «No se pudo traducir a
  claves estables…» y conserva su carga original. Nunca se borra. Los `confirmado` y `rechazado` no se tocan.
  Prueba: `migraciones/traduccionCola.test.ts`, con dos versiones que conviven.

## Sincronización (parte 5b, HU13)

- **Migración 005 (`005_registro_sesion.sql`):** `sesion.registrada_en` (hora en que `POST /sesiones` respondió
  201 o 200; NULL = falta registrarla; vuelve a NULL tras un 401 para reintentar el registro).
- **Columna `sesion.token`: en desuso.** No se lee ni se escribe y siempre queda NULL; no se elimina porque SQLite no
  lo permite sin reconstruir la tabla. El token lo genera la app (32 bytes de expo-crypto, base64url sin relleno,
  43 caracteres) solo si la sesión tiene consentimiento. Se guarda únicamente en `expo-secure-store`, con la clave
  `pasaporte.token.<uuid_sesion>`, y nunca va a logs, errores, pantallas ni a la base (`src/sincronizacion/token.ts`).
- **Cola (`src/datos/repoSincronizacion.ts`):** solo sesiones con consentimiento `aceptado`. Lotes de hasta 200
  eventos `pendiente` por sesión, ordenados por `ocurrido_en`. La respuesta se aplica en **una transacción**:
  aceptado → `confirmado`, rechazado → `rechazado` con su motivo (≤ 200 caracteres) y lo no mencionado sigue
  `pendiente`. Cada evento del lote suma un `intentos`. Nunca se borra un evento. La hora del último envío correcto
  se guarda en `ajuste` (`sincronizacion.ultimo_envio_correcto`).
- **Aviso tras el COMMIT:** `Dependencias.alRegistrarEvento` se llama **después** de confirmar la transacción de una
  visita, respuesta o cierre (`src/datos/avisosCola.ts`). Nunca se llama dentro de la transacción y, si falla, no
  afecta la acción. El sincronizador lo usa para enviar unos 2 s después.
- Cliente, estados, errores y disparadores: `src/sincronizacion/sincronizador.ts`. Hook para la interfaz:
  `useSincronizacion()`. Uso y prueba extremo a extremo: `movil/README.md`.

## Pruebas que deben existir (Jest)
- Visitar dos veces la misma estación → 1 visita, 1 evento (RN02).
- Responder mal, luego bien → 2 respuestas, solo la primera con `es_primer_intento = 1` (CP-07, RN05).
- Tercera estación visitada → insignia «estaciones_visitadas ≥ 3» otorgada una vez (CP-08). Por el camino real:
  `pruebas/cp08.test.tsx` (lector QR → tres estaciones → la pantalla Estación muestra «Nueva insignia: Primeros
  pasos»; una cuarta visita no la repite ni crea otro evento) y `estado/abrirEstacion.test.ts` (código inválido,
  primera visita, aviso con insignias, revisita sin aviso, fallo de almacenamiento).
- Fallo simulado a mitad de transacción → no queda ni la acción ni el evento.
- Reabrir la base (simular cierre forzado) → avance idéntico (CP-09, RNF01).
- Recarga por versión (`recargaVersion.test.ts`): una versión mayor recarga y conserva visitas, respuestas, insignias
  y eventos (la sesión sigue en su versión). La misma versión no escribe nada. Un fallo simulado al insertar o al
  purgar deja la versión anterior completa.
- Colección (`coleccion.test.ts`, CP-06): visitar descubre las especies de la estación; una especie repetida en dos
  estaciones cuenta una vez; filtro por grupo; una especie no descubierta no expone su ficha.
- Pasaporte (`pasaporte.test.ts`, HU09): sin visitas todo pendiente y una «siguiente»; hora de cada visita;
  «siguiente» se mueve; una estación con desafío queda «visitada» hasta responder y la 8 queda «completada» al
  visitarla (RN03); total desde el contenido (caso de 5 estaciones); coincide con `estadoRecorrido` y `avanceSesion`;
  solo datos de la sesión consultada; igual tras reabrir la base (CP-09).
- Insignias (`insignias.test.ts`, HU10, CP-08): sin visitas todas por obtener con progreso 0 y en el orden del
  contenido; progreso parcial (un reintento no suma); progreso acotado al umbral; obtenida con la hora de la acción
  que la otorgó; «tres estaciones» se otorga una sola vez (1 fila y 1 evento aunque se visiten 4 o 5 estaciones o
  se repitan visitas) y la consulta cuenta 1 obtenida; total desde el contenido (caso de 3 insignias y 5
  estaciones); coincide con `avanceSesion.insignias`; solo datos de la sesión y de su versión; igual tras reabrir
  la base (CP-09).
- Migración 002 sobre una base existente: filas previas con `grupo` NULL; toda fila nueva exige grupo válido.
- Migración 003: relleno por posición de `orden` y `codigo` en versiones ya instaladas; contenido sin `orden` o
  `codigo`, o con valores repetidos, no se instala (`cargaContenido.test.ts`, `contenido.test.ts`).
- Migración 004 (`traduccionCola.test.ts`): traducción de la cola antigua con dos versiones que conviven; lo
  intraducible queda rechazado con motivo; confirmados y rechazados intactos; nada se borra.
- Sincronización (`src/sincronizacion/*.test.ts*`, SQLite real y fetch falso): sin consentimiento no hay llamadas
  ni token; 201 eventos → lotes de 200 + 1; reenvío idempotente (respuesta perdida y reenvío completo); rechazos
  parciales; red caída y tiempo agotado (siguen pendientes, espera 5 s → 10 s → 20 s, se reinicia tras el éxito);
  401, 409, 413 y 422 (error permanente sin bucle); dos envíos simultáneos → uno; el token no aparece en logs,
  errores, estados ni tablas; token de 43 caracteres base64url, uno por sesión; debounce tras el COMMIT;
  disparadores del proveedor (apertura, primer plano, consentimiento, «Enviar ahora»).
- Extremo a extremo contra el servidor real en Docker (no Jest): `npm run e2e:sincronizacion` (ver
  `movil/README.md`).
- La lógica de dominio (validar código, porcentaje, insignias) se prueba como funciones puras, sin SQLite.
