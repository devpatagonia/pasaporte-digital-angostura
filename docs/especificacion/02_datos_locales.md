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
  huella       TEXT,                  -- SHA-256 del paquete descargado (5c); NULL = empaquetado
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
              ('estaciones_visitadas','recorrido_completo','especies_descubiertas','desafios_respondidos',
               'rondas_superadas','plumas_obtenidas',      -- migración 012 (versión 104)
               'vuelo_perfecto','racha_maxima','gran_travesia')),  -- migración 013 (versión 105)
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
  clave TEXT PRIMARY KEY,              -- 'contenido.ultima_consulta', 'contenido.paquete_descartado', 'sincronizacion.ultimo_envio_correcto', 'centro.ultima_consulta'
  valor TEXT NOT NULL
);

-- CONFIGURACIÓN LOCAL DEL EQUIPO DEL CENTRO (migración 009; Tabla B1 del Informe 2)
CREATE TABLE configuracion_local (
  id                INTEGER PRIMARY KEY CHECK (id = 1),
  pin_reinicio_hash TEXT CHECK (
                      pin_reinicio_hash IS NULL
                      OR (
                        typeof(pin_reinicio_hash) = 'text'
                        AND length(pin_reinicio_hash) = 64
                        AND pin_reinicio_hash NOT GLOB '*[^0-9a-f]*'
                      )
                    ),
  pin_sal           TEXT CHECK (
                      pin_sal IS NULL
                      OR (
                        typeof(pin_sal) = 'text'
                        AND length(pin_sal) = 32
                        AND pin_sal NOT GLOB '*[^0-9a-f]*'
                      )
                    ),
  intentos_fallidos INTEGER NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
  bloqueado_hasta   TEXT,              -- ISO 8601 UTC; NULL si no hay bloqueo
  bloqueado_desde   TEXT,              -- ISO 8601 UTC; NULL si no hay bloqueo (mitiga retroceso del reloj)
  CHECK ((pin_reinicio_hash IS NULL) = (pin_sal IS NULL)),
  CHECK ((bloqueado_hasta IS NULL) = (bloqueado_desde IS NULL))
);
```

Nota: el `evento` se inserta **antes** que la fila de dominio que lo referencia, dentro de la misma transacción.

Tabla `ronda_quiz` (migración `011_ronda_quiz.sql`, 19/12/2026; ver `01_pantallas.md`, «Desafío»): una fila por ronda
del desafío terminada (superada o sin gotas). Solo local: no genera evento ni se sincroniza en esta fase.

```sql
CREATE TABLE ronda_quiz (
  id              TEXT PRIMARY KEY,                -- UUID v4 del dispositivo
  uuid_sesion     TEXT NOT NULL REFERENCES sesion (uuid_sesion) ON DELETE CASCADE,
  id_estacion     INTEGER NOT NULL REFERENCES estacion (id_estacion),
  modo            TEXT NOT NULL CHECK (modo IN ('explorador','guardaparques','experto')),
  cantidad        INTEGER NOT NULL CHECK (cantidad IN (5,10,15,20)),
  aciertos        INTEGER NOT NULL CHECK (aciertos >= 0),
  errores         INTEGER NOT NULL CHECK (errores >= 0),
  gotas_restantes INTEGER NOT NULL CHECK (gotas_restantes >= 0),
  plumas          INTEGER NOT NULL CHECK (plumas BETWEEN 0 AND 3),
  superada        INTEGER NOT NULL CHECK (superada IN (0,1)),
  ocurrido_en     TEXT NOT NULL,                   -- hora del dispositivo, ISO 8601
  CHECK (superada = 1 OR plumas = 0)
);
CREATE INDEX ix_ronda_quiz_sesion_estacion ON ronda_quiz (uuid_sesion, id_estacion);
```

`registrarRonda` (`src/datos/repoRondas.ts`) valida (sesión activa, estación de su versión con desafío y visitada,
valores coherentes: superada ⇒ plumas 1–3, no superada ⇒ 0, aciertos + errores ≤ cantidad), inserta y, tras **toda
ronda superada** (no solo la primera de la estación), evalúa y otorga en la misma transacción las insignias nuevas (con
su evento `insignia_obtenida`, una sola vez por insignia). Motivo (19/12/2026, versión 104): con `plumas_obtenidas`,
una ronda posterior que mejora las plumas de una estación ya completada también puede desbloquear una insignia. Desde
la migración 013 (versión 105) también se evalúa tras una ronda no superada (ver «Fase B»). Devuelve las insignias nuevas en `insigniasNuevas`. El borrado
de la visita (HU14) y el reinicio del equipo (HU20) borran también sus rondas. Sin datos personales (RNF09).

Migración `012_insignias_rondas.sql` (19/12/2026, contenido versión 104): amplía el CHECK de `insignia.tipo_regla` con
`'rondas_superadas'` y `'plumas_obtenidas'`. SQLite no permite cambiar un CHECK, así que se reconstruye la tabla dentro
de la transacción de la migración y con `foreign_keys = ON` (no se puede apagar dentro de una transacción):
1. `insignia_obtenida` (única tabla que referencia `insignia`) se copia a una tabla temporal con su `rowid` y se vacía;
2. se crea `insignia_nueva` con el CHECK ampliado, se copian las filas con su `id_insignia`, se borra `insignia` (ya sin
   hijas, el DROP no viola claves foráneas) y se renombra;
3. se recrean `uq_insignia_codigo` y `tr_insignia_codigo_obligatorio` (migración 003);
4. se reinserta `insignia_obtenida` con el mismo `rowid` (mismo orden de obtención);
5. `pragma_foreign_key_check` sobre `insignia` e `insignia_obtenida` debe dar 0 (si no, un CHECK aborta y se revierte
   todo; la base queda en la 011).
No toca eventos, sesiones, visitas, respuestas ni rondas. Prueba: `migraciones.test.ts` («012»), incluido un fallo a
mitad de la reconstrucción.

### Fase B del juego: migración `013_gran_travesia.sql` (19/12/2026, contenido versión 105)

1. `ronda_quiz.mejor_racha INTEGER NOT NULL DEFAULT 0 CHECK (typeof(mejor_racha) = 'integer' AND mejor_racha >= 0)`:
   aciertos seguidos máximos de la ronda. Las rondas anteriores a la migración quedan en 0.
2. Tabla `gran_travesia`: ronda final de 20 preguntas fijas. Solo local, como `ronda_quiz` (sin evento propio).
3. Tabla `pregunta_fallada`: cuántas veces la sesión falló cada pregunta del banco.
4. CHECK de `insignia.tipo_regla` ampliado a 9 tipos con la misma reconstrucción segura de la 012 (si falla, la base
   queda en la 012).

```sql
CREATE TABLE gran_travesia (
  id              TEXT PRIMARY KEY,                -- UUID v4 del dispositivo
  uuid_sesion     TEXT NOT NULL REFERENCES sesion (uuid_sesion) ON DELETE CASCADE,
  modo            TEXT NOT NULL CHECK (modo IN ('explorador','guardaparques','experto')),
  aciertos        INTEGER NOT NULL CHECK (aciertos >= 0),  -- toda columna entera exige ademas typeof integer
  errores         INTEGER NOT NULL CHECK (errores >= 0),
  gotas_restantes INTEGER NOT NULL CHECK (gotas_restantes >= 0),
  mejor_racha     INTEGER NOT NULL CHECK (mejor_racha >= 0),
  plumas          INTEGER NOT NULL CHECK (plumas IN (0,1,2,3)),
  superada        INTEGER NOT NULL CHECK (superada IN (0,1)),
  ocurrido_en     TEXT NOT NULL,                   -- hora del dispositivo, ISO 8601
  CHECK (aciertos + errores <= 20),
  CHECK (mejor_racha <= 20),
  CHECK (superada = 1 OR plumas = 0)
);
CREATE INDEX ix_gran_travesia_sesion ON gran_travesia (uuid_sesion);

CREATE TABLE pregunta_fallada (
  uuid_sesion TEXT NOT NULL REFERENCES sesion (uuid_sesion) ON DELETE CASCADE,
  codigo      TEXT NOT NULL CHECK (codigo GLOB 'PRG-[0-9][0-9][0-9]'),
  veces       INTEGER NOT NULL CHECK (typeof(veces) = 'integer' AND veces >= 1),
  PRIMARY KEY (uuid_sesion, codigo)
);
```

API (sin datos personales, RNF09):

- `registrarRonda(db, entrada, deps)` suma a la entrada `mejor_racha` (entero 0..cantidad) y `falladas` (códigos
  PRG-NNN del banco fallados en la ronda). Los repetidos cuentan una vez por ronda. Cualquier otro código, incluido
  `'DESAFIO'` del desafío oficial, devuelve `{ estado: 'invalida' }` sin guardar nada: el llamador debe filtrarlo. En la
  misma transacción: inserta la ronda con `mejor_racha`, suma `veces` en `pregunta_fallada`
  (`INSERT … ON CONFLICT (uuid_sesion, codigo) DO UPDATE SET veces = veces + 1`) y evalúa insignias tras **toda** ronda
  registrada, superada o no, porque `racha_maxima` puede cumplirse en una ronda perdida. El resultado no cambia.
- `registrarGranTravesia(db, entrada, deps)` (`src/datos/repoGranTravesia.ts`; entrada `{ modo, aciertos, errores,
  gotas_restantes, mejor_racha, plumas, superada, falladas }`) exige sesión activa (si no hay, lanza
  `sin_sesion_activa`) y valores coherentes (aciertos + errores ≤ 20, mejor_racha ≤ 20, superada ⇒ 1–3 plumas, no
  superada ⇒ 0). También exige que la travesía esté **desbloqueada**: todas las estaciones con desafío de la versión de
  la sesión con al menos una ronda superada (una versión sin estaciones con desafío nunca la desbloquea). En una
  transacción inserta la travesía, suma las falladas y otorga las insignias (evento `insignia_obtenida` + fila).
  Devuelve `{ estado: 'registrada', superadaAhora, mejoresPlumas, insigniasNuevas }`, `{ estado: 'bloqueada' }` o
  `{ estado: 'invalida' }`. `superadaAhora` es la primera travesía superada de la sesión.
- Lecturas: `estadoGranTravesia(ejecutor, uuidSesion)` y `estadoGranTravesiaSesion(db, sesion)` devuelven
  `{ desbloqueada, estacionesSuperadas, totalEstaciones, superada, mejoresPlumas }` (los totales cuentan solo las
  estaciones con desafío). `preguntasFalladas(ejecutor, uuidSesion)` y `preguntasFalladasSesion(db, sesion)` devuelven
  un `Map<codigo, veces>`. `granTravesiasDeSesion` entrega el historial.
- Diploma: `aciertosPrimerIntento(db, sesion)` (`src/datos/consultas.ts`), la consulta propia de `diploma.tsx`,
  agrega `conHonores: boolean` (la sesión tiene alguna Gran Travesía superada).
- El borrado (HU14) y el reinicio (HU20) borran de forma explícita `gran_travesia` y `pregunta_fallada`, además de la
  cascada. La purga de versiones no cambia: estas tablas dependen de la sesión, no de la versión.

### Avatar del pasaporte: migración `014_avatar.sql` (20-12-2026; diseño en `08_avatar.md`)

Se activa con `EXPO_PUBLIC_AVATAR_ACTIVO=1` (`avatarActivo()`). Sin la bandera nada se llama ni se escribe. El
esquema sí se migra, porque las migraciones no dependen de banderas.

```sql
CREATE TABLE avatar_local (
  id            INTEGER PRIMARY KEY CHECK (id = 1),          -- a lo más una fila
  id_avatar     TEXT NOT NULL,                               -- del servidor (entero o texto, guardado como texto)
  uuid_sesion   TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  apodo         TEXT NOT NULL CHECK (length(apodo) BETWEEN 1 AND 60),   -- generado, no texto libre
  icono         TEXT NOT NULL CHECK (icono IN ('huala','garza','martin_pescador','perdiz','turca','yeco')),
  creado_en     TEXT NOT NULL,
  respaldado_en TEXT                                          -- último respaldo aceptado; NULL = ninguno
);
-- visita_estacion, respuesta_desafio e insignia_obtenida: + importada INTEGER NOT NULL DEFAULT 0 CHECK (importada IN (0,1))
```

- **Código de recuperación:** solo en `expo-secure-store`, clave `pasaporte.avatar.codigo`, guardado como
  `{id_avatar, codigo}`. Nunca va a SQLite, a logs, a errores ni a estados. Un código de otro avatar o huérfano (sin
  fila) no se usa, y `leerEstadoAvatar` lo limpia.
- **Avatar ligado a su sesión (decisión del especialista de datos):** el avatar solo se muestra y se respalda con la
  sesión en que se creó o se recuperó. Una visita nueva en el mismo teléfono (otra persona, RN11) no sobrescribe el
  respaldo en la nube del avatar anterior.
- **Filas importadas sin evento (decisión del especialista de datos):** `08_avatar.md` exige que lo importado no genere eventos.
  Antes, la clave foránea `uuid_evento → evento` lo impedía. SQLite no admite una clave foránea condicional, así que
  la 014 reconstruye las tres tablas (mismo `rowid`, mismos UNIQUE, mismo `uq_primer_intento`) y reemplaza esa clave
  foránea por triggers equivalentes. `tr_<tabla>_exige_evento` (INSERT y UPDATE) exige el evento si `importada = 0`.
  `tr_evento_borra_dominio` hace el antiguo `ON DELETE CASCADE`. Las demás claves foráneas siguen igual. Toda acción
  de la app sigue con su evento en la misma transacción (regla de oro). Solo `importarRespaldo` escribe
  `importada = 1`. Si la 014 falla a mitad, la base queda en la 013.
- **Respaldo (`src/datos/respaldoAvatar.ts`, formato 1):** `exportarRespaldo(db, sesion)` devuelve
  `{formato, version_contenido, exportado_en, visitas[{codigo_estacion, metodo, fecha}], respuestas[{codigo_estacion,
  orden_opcion, es_correcta, es_primer_intento, fecha}], insignias[{codigo, fecha}], rondas[{codigo_estacion, modo,
  cantidad, aciertos, errores, gotas_restantes, plumas, superada, mejor_racha, fecha}], gran_travesia[…],
  preguntas_falladas[{codigo, veces}]}`. Usa solo códigos, nunca ids locales ni UUID.
- **`importarRespaldo(db, respaldo|null, deps, {avatar?})`:** valida el respaldo entero (`validarRespaldo`). Con un
  solo elemento inválido responde `respaldo_invalido` y no escribe nada. Exige que no haya sesión activa
  (`hay_sesion_activa`; la recuperación se ofrece desde Bienvenida). En **una** transacción crea una sesión nueva
  sobre la versión vigente e inserta, por código, visitas, respuestas, insignias, rondas, travesías, falladas y el
  avatar. No crea eventos, no avisa a la cola y no devuelve insignias «nuevas». Omite y cuenta (`omitidosPorTipo`,
  `omitidos`) lo que no existe en la versión instalada o se repite: visita repetida (RN02), segundo primer intento
  (RN05), respuesta o ronda de una estación sin visita o sin desafío, opción inexistente, insignia repetida o
  inexistente. No reevalúa insignias, porque eso crearía eventos. Las que falten en la versión instalada se otorgan
  con la próxima acción real.
- **Cliente (`src/avatar/clienteAvatar.ts`), contrato de `05_api.md`:** `crearAvatar`, `respaldar`,
  `respaldarAvatarSiCorresponde`, `recuperar`, `importarAvatarRecuperado`, `borrarAvatar` y `olvidarAvatarLocal`.
  Usa la misma URL base y el mismo tiempo máximo (15 s) que la sincronización. Ninguno lanza: todos devuelven `ok` o
  un fallo (`sin_conexion`, `codigo_invalido`, `no_encontrado`, `limite`, `demasiado_grande`, `error`; el respaldo
  además `desplazado`, migración 015). El
  respaldo automático usa un candado por base (sin envíos solapados) y hace a lo más un intento cada 30 s, salvo
  `forzar`. Un aviso que cae dentro del intervalo programa un intento al vencer. Va aparte del consentimiento RN09
  y de la cola.
- **Disparador:** `Dependencias.alRegistrarAvance` se llama **después del COMMIT** de `registrarVisita`,
  `registrarRonda` y `registrarGranTravesia` (`src/datos/avisosAvance.ts`). `ProveedorAvatar` lo escucha y además
  respalda al abrir la app. Un fallo o la falta de red nunca rompen ni retrasan la acción.
- **HU14 y HU20:** `borrarVisitaLocal` y `reiniciarDispositivoLocal` borran `avatar_local` en su transacción. El
  sincronizador borra el código de SecureStore después del COMMIT. El respaldo del servidor no se toca: eso es
  «Borrar mi avatar» (`DELETE /api/v1/avatares`, que borra lo local solo tras un 204).
- **Control de versión del respaldo (migración `015_version_respaldo_avatar.sql`, 20-12-2026):** ver más abajo.
- **Pruebas:** `migraciones/migracion014.test.ts`, `migraciones/migracion015.test.ts`, `respaldoAvatar.test.ts` (ida y vuelta con avance real v105:
  pasaporte, avance, colección, insignias, plumas, Gran Travesía, diploma y falladas idénticos, con cero eventos, y
  CP-09 tras reabrir), `dominio/avatar.test.ts`, `avatar/clienteAvatar.test.ts`, `avatar/borradoYDisparo.test.ts` y
  `avatar/ProveedorAvatar.test.tsx`.

#### Migración `015_version_respaldo_avatar.sql`: control de versión optimista (20-12-2026)

Acompaña a la migración `0015` del servidor (`08_avatar.md`, «Contrato»): gana el primer teléfono en guardar.

```sql
ALTER TABLE avatar_local ADD COLUMN version_respaldo INTEGER
  CHECK (version_respaldo IS NULL OR version_respaldo >= 0);   -- última versión confirmada; NULL = desconocida
ALTER TABLE avatar_local ADD COLUMN desplazado INTEGER NOT NULL DEFAULT 0
  CHECK (desplazado IN (0, 1));                               -- 1 tras un 409: otro teléfono tomó el pasaporte
```

- **`version_respaldo` admite NULL (decisión del especialista de datos):** una fila anterior a la 015 ya pudo
  respaldarse y en el servidor está en la versión ≥ 1. Si se le pusiera 0, el teléfono mandaría `version_base: 0`
  y quedaría desplazado por error. Con NULL el PUT va **sin** `version_base`, el servidor lo acepta sin comparar,
  como antes, y la versión devuelta queda guardada. Toda fila nueva lleva versión: 0 al crear (o la del `201`),
  la de `recuperar` al importar (NULL solo si un servidor antiguo no la informa) y la del `200` tras cada
  respaldo. Un `204` (servidor antiguo) o un `200` sin versión válida cuentan como respaldo aceptado sin cambiarla.
- **Desplazado:** un `409` con `codigo: "respaldo_desactualizado"` deja `desplazado = 1`, no toca `respaldado_en`
  y devuelve `{ tipo: 'desplazado' }`. Cualquier otro `409` es `error`. Mientras `desplazado = 1`,
  `respaldar` y `respaldarAvatarSiCorresponde` devuelven `desplazado` sin llamar a la red ni contar el intervalo,
  también con `forzar`. `ProveedorAvatar` lo trata como fin del pendiente: no hay reintento cada minuto ni al
  abrir. Solo se sale con `olvidarAvatarLocal`, que borra la fila y el código, o recuperando el pasaporte de nuevo.
  `marcarAvatarRespaldado` y `marcarAvatarDesplazado` filtran por `id_avatar`, así que un avatar reemplazado entre
  la petición y la respuesta no se toca.
- **Tomar el control al recuperar:** tras `importarAvatarRecuperado` con éxito, `ProveedorAvatar.importar` lanza un
  respaldo forzado con la sesión importada y la versión recibida. Así el teléfono anterior queda desplazado en su
  próximo intento. Sin red queda pendiente y lo sube el reintento. Ese respaldo sube lo importado, por lo que lo que
  se omitió por no existir en la versión instalada ya no queda en la nube. Pasaba igual con el respaldo al abrir.
- **Interfaz:** `useAvatar().estado` en `con_avatar` agrega `desplazado: boolean`. `ResultadoRespaldo` agrega
  `{ tipo: 'desplazado' }`, pero `FalloAvatar` no cambia.
- **Si la 015 falla a mitad**, la base queda en la 014 sin columnas nuevas (prueba en `migracion015.test.ts`).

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
  Corre en la misma transacción de la instalación y en la transacción de borrado de la visita activa (HU14).
- Nunca se tocan `sesion`, `visita_estacion`, `respuesta_desafio`, `insignia_obtenida` ni `evento`.
- Un fallo a mitad (insertar o purgar) revierte todo: queda la versión anterior completa.
- Para recargar el contenido de prueba hay que **subir `version.numero`** en el JSON.
- `abrirYCargar` avisa un paquete descartado por `alDescartar` (en desarrollo: `console.warn` si es inválido;
  `console.info` si es más antiguo, que es lo normal tras descargar una versión del servidor).
- `cargarContenido(db, datos, dependencias, { huella })` es el **único** cargador: lo usan el arranque (JSON
  empaquetado, sin huella) y la actualización desde el servidor (parte 5c, con el SHA-256 verificado en `huella`).

## Actualización de contenido desde el servidor (parte 5c)

El contenido empaquetado sigue siendo el punto de partida sin conexión. Sobre él, la app busca versiones más
recientes publicadas en el servicio central (`src/actualizacion/actualizadorContenido.ts`; lógica pura en
`src/dominio/actualizacion.ts`; red inyectable para pruebas).

- **Cuándo:** al abrir la app y al volver a primer plano (`AppState` 'active'), como mucho **una consulta por hora**
  (`ProveedorActualizacion`, montado por `ProveedorDatos`). La interfaz puede forzarla con
  `buscarContenidoNuevo({ ignorarIntervalo: true })`.
- **Una sola búsqueda a la vez (candado de módulo, corrección 21/11/2026):** `buscarContenidoNuevo` guarda la búsqueda
  en curso en un `WeakMap` **del módulo** con la `BaseDatos` como clave (no en cada instancia del actualizador). Toda
  llamada sobre la misma base —apertura, `AppState` 'active', el botón, otro montaje del proveedor— se une a esa
  promesa y recibe el **mismo objeto** resultado: una consulta, una descarga, una instalación. El candado se toma de
  forma síncrona y se suelta en `finally`, antes de que los llamadores reciban el valor. Un pedido con
  `ignorarIntervalo` que se une a uno automático frenado por el intervalo (`consultado_hace_poco`) vuelve a buscar al
  terminar, otra vez con candado. Dentro de la sección crítica: se leen el intervalo y la versión instalada, y tras
  `version-vigente` se **vuelve a leer** la versión instalada (comprobación doble) antes de descargar; la hora de la
  consulta se guarda antes de soltar el candado, así que una llamada secuencial inmediata responde
  `consultado_hace_poco` (automática) o `al_dia` (manual) sin descargar. La instalación es idempotente: la misma
  versión ya instalada da `ya_instalada` en la transacción de `cargarContenido`, sin escribir, y se devuelve
  `sin_novedad`/`al_dia`.
  - *Causa del aviso doble en el emulador (captura `11d`):* al recargar, la apertura y el 'active' que Android emite en
    `onHostResume` (aunque la app ya estuviera activa) llegaban mientras corría la primera búsqueda. Ya compartían una
    sola descarga e instalación, pero el `console.info` estaba en el envoltorio del proveedor y se ejecutaba **una vez
    por llamador**: dos mensajes «Contenido v4 instalado desde el servidor» para una sola instalación. Ahora el
    proveedor anuncia cada resultado una sola vez (`WeakSet` de resultados ya anunciados).
  - *Defecto aparte encontrado al investigar:* el candado era por instancia, así que el doble montaje de desarrollo
    (StrictMode) o dos proveedores sobre la misma base **sí** descargaban dos veces (la segunda terminaba en
    `ya_instalada`, sin instalar de nuevo). Lo corrige el candado de módulo.
  - **Instalación y purga (6f).** El candado del entorno JavaScript se conserva incluso con Fast Refresh.
    Abarca la verificación y confirmación de archivos, la escritura en SQLite y la purga. Tras enumerar el
    directorio, la purga lee las referencias de todas las versiones conservadas, incluida la de la sesión en
    curso (RN01). Las consultas de red del JSON pueden avanzar mientras otra instalación mantiene el candado.
- **Contrato:** `GET {URL_BASE}/api/v1/version-vigente` → `{numero, tamano_bytes, sha256}` (404 = sin publicación) y
  `GET {URL_BASE}/api/v1/versiones/{numero}/paquete` → el JSON con el mismo esquema que `contenido_prueba.json`. La
  URL base es la de la sincronización (`EXPO_PUBLIC_URL_API`); sin ella no se llama a la red (`sin_configurar`).
- **Pasos:** si `numero` > versión más alta instalada → tamaño declarado ≤ 80 MiB (RNF12) → descarga → bytes UTF-8 del
  texto recibido = `tamano_bytes` → SHA-256 (expo-crypto `digestStringAsync`) del **texto exacto, sin re-serializar**
  = `sha256` → JSON → `version.numero` del paquete = el anunciado → tope de 80 MiB entre JSON e imágenes únicas →
  verificación de tamaño y SHA-256 de los archivos reutilizados o descargados → `cargarContenido` en una transacción
  que guarda la huella → purga. El arranque también aplica el tope conjunto al JSON compacto UTF-8 y completa las
  imágenes de la v3 empaquetada existente sin cambiar el identificador de la versión ni los datos de la sesión.
- **Fallos:** red caída, tiempo agotado (15 s la consulta, 300 s la descarga), 5xx, respuesta sin la forma del
  contrato, tamaño, huella, versión distinta, contenido inválido o error de SQLite → **no se instala nada**, la base
  queda como estaba y se devuelve `{ estado: 'error', causa }`. Nada se lanza hacia la interfaz.
- **Resultado tipado** (`ResultadoActualizacion`): `instalada` (`numero`, `numero_anterior`, `conservadas`),
  `sin_novedad` (`motivo`: `al_dia` | `sin_publicacion` | `consultado_hace_poco`) o `error` (`causa`; `errores` del
  validador con `contenido_invalido`; `estado_http` con `servidor`).
- **Intervalo (decisión 5c):** la hora se guarda en `ajuste` (`contenido.ultima_consulta`) solo cuando la consulta
  **termina** (`instalada`, `al_dia` o `sin_publicacion`). Una consulta fallida **no consume** el intervalo: se
  reintenta en la próxima apertura o vuelta a primer plano. Si el reloj del dispositivo retrocede (última consulta
  «en el futuro»), se vuelve a consultar. Motivo: un fallo de red en el centro no debe dejar la app una hora sin
  buscar contenido.
- **Paquete inválido ya revisado:** si la huella coincide pero el contenido no pasa la validación (o no es JSON, o
  declara otra versión), el resultado se repetiría igual. Se guarda `numero:sha256` en `ajuste`
  (`contenido.paquete_descartado`) y las consultas automáticas responden el error **sin volver a descargarlo**, para
  no bajar hasta 80 MB en cada vuelta a primer plano. `ignorarIntervalo` también salta este recuerdo. Una publicación
  con otra huella se descarga normalmente; al instalar se borra el recuerdo.
- **RN01:** la sesión en curso sigue con su `id_version` (y sus visitas, respuestas e insignias apuntan a esas
  filas); la versión anterior se conserva mientras alguna sesión la use. Las sesiones nuevas usan la versión de mayor
  número (`iniciarSesion` → `versionVigente`). El código existente ya lo resolvía; la parte 5c agrega la prueba por
  el camino de descarga. Tras reiniciar, el JSON empaquetado (más antiguo) queda `descartada` / `version_anterior`
  y no reemplaza lo descargado.
- **Sin consentimiento y sin datos del visitante (RN09, RNF09):** estas peticiones no envían datos del visitante,
  así que no requieren consentimiento y funcionan igual si lo rechazó. No llevan cabecera `Authorization`, token,
  `uuid_sesion`, plataforma ni versión de la app; solo `Accept` y `Cache-Control: no-cache` (el sistema puede guardar el paquete, pero lo revalida con el ETag).
- **Interfaz:** `useActualizacionContenido()` (`src/actualizacion/useActualizacionContenido.ts`) devuelve
  `versionInstalada` (número más alto instalado), `buscando`, `ultimoResultado` y `buscarContenidoNuevo(opciones?)`
  (nunca rechaza). `VALOR_SIN_ACTUALIZADOR` sirve de valor neutro para simular el hook en pruebas de pantallas.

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
- **Estación completada (RN03, cambiada por el usuario el 19/12/2026):** tiene visita y (no tiene desafío o tiene
  al menos una **ronda superada** en `ronda_quiz`). Responder el desafío oficial ya no basta. Plumas de una estación =
  la mayor de sus rondas superadas en la sesión (0 si ninguna).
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
  - `rondas_superadas` (versión 104): nº de estaciones distintas de la versión de la sesión con al menos una ronda
    superada (`ronda_quiz.superada = 1`). El validador exige 1 ≤ umbral ≤ estaciones con desafío.
  - `plumas_obtenidas` (versión 104): suma, por estación, de las mejores plumas de sus rondas superadas (igual que
    `mejoresPlumasPorEstacion`); cada estación aporta 0 a 3. El validador exige 1 ≤ umbral ≤ 3 × estaciones con desafío.
  - `vuelo_perfecto` (versión 105): nº de estaciones distintas de la versión de la sesión con alguna ronda superada en
    modo `'experto'` y con 3 plumas. El validador exige 1 ≤ umbral ≤ estaciones con desafío.
  - `racha_maxima` (versión 105): máximo `mejor_racha` de la sesión entre `ronda_quiz` y `gran_travesia`, superadas o
    no. El validador exige 1 ≤ umbral ≤ 20.
  - `gran_travesia` (versión 105): 1 si la sesión tiene una Gran Travesía superada; si no, 0. El validador exige
    umbral = 1.
  - Todos salen de una sola consulta, `conteosProgreso` (`src/datos/repoInsignias.ts`), que usan el otorgamiento y
    la vista del Pasaporte. Textos de `condicionInsignia`: «Supera la ronda de 1 estación» / «Supera las rondas de 4
    estaciones», «Reúne 1 pluma» / «Reúne 10 plumas», «Consigue 3 plumas en modo Experto en 1 estación» / «… en N
    estaciones», «Logra 1 acierto seguido» / «Logra N aciertos seguidos», «Supera la Gran Travesía».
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
| Registrar ronda (superada o no) | `ronda_quiz` (con `mejor_racha`) + `pregunta_fallada` (UPSERT) + evaluar insignias → `evento(insignia_obtenida)` + `insignia_obtenida` por cada nueva (la ronda no genera evento) |
| Registrar Gran Travesía | comprobar desbloqueo + `gran_travesia` + `pregunta_fallada` (UPSERT) + evaluar insignias (la travesía no genera evento) |
| Cerrar sesión | `evento(cierre_sesion)` + `sesion.cerrada_en` |
| Importar respaldo del avatar (014) | `sesion` nueva + filas con `importada = 1` + `ronda_quiz` + `gran_travesia` + `pregunta_fallada` + `avatar_local` (sin eventos: ya se contaron en el teléfono original) |

Si la estación ya estaba visitada: no se crea nada (ni visita ni evento) y se abre el contenido.

Reglas adicionales (decididas en la etapa 1):
- `iniciarSesion` con una sesión activa devuelve esa misma sesión (`nueva: false`), no falla (doble toque en «Comenzar»).
- `responderDesafio` (`repoDesafios.ts`, adelantado de la etapa 4 para probar CP-07) no permite responder el desafío
  de una estación que no se ha visitado.
- Toda UUID de evento o sesión se valida como v4 antes de insertarla; las cargas se arman campo por campo.
- Todo acceso a la base pasa por una sola conexión con cola de exclusividad y `BEGIN IMMEDIATE`; no usar
  `withExclusiveTransactionAsync` (abre otra conexión sin `foreign_keys`).
- El esquema vive solo en `src/datos/migraciones/NNN_*.sql` (`001_inicial.sql`, `002_grupo_especie.sql`,
  `003_claves_estables.sql`, `004_traducir_cola.sql`, `005_registro_sesion.sql`,
  `006_borrado_pendiente.sql`, `007_registro_despachado.sql`, `008_avisos_borrado.sql`,
  `009_configuracion_local.sql`, `010_imagenes_contenido.sql`, `011_ronda_quiz.sql`, `012_insignias_rondas.sql`,
  `013_gran_travesia.sql`, `014_avatar.sql`, `015_version_respaldo_avatar.sql`). Un cambio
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
  claves estables…» y conserva su carga original. La traducción conserva los `confirmado` y `rechazado`.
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
  `pendiente`. Cada evento del lote suma un intento. El procesamiento del lote conserva los eventos. La hora del último envío correcto
  se guarda en `ajuste` (`sincronizacion.ultimo_envio_correcto`).
- **Aviso tras el COMMIT:** `Dependencias.alRegistrarEvento` se llama **después** de confirmar la transacción de una
  visita, respuesta o cierre (`src/datos/avisosCola.ts`). Nunca se llama dentro de la transacción y, si falla, no
  afecta la acción. El sincronizador lo usa para enviar unos 2 s después.
- Cliente, estados, errores y disparadores: `src/sincronizacion/sincronizador.ts`. Hook para la interfaz:
  `useSincronizacion()`. Uso y prueba extremo a extremo: `movil/README.md`.

## Borrado de la visita activa (HU14, parte 6e)

La migración 006 agrega `borrado_pendiente` y la migración 007 agrega `registro_sesion_despachado` y
amplía `borrado_pendiente` con `registro_posiblemente_despachado`, `registrada_en`, la fase
`'reconfirmar'` y `reconfirmar_en` (junto con `'pendiente'` y `'limpiar'`). Antes de entregar
`POST /api/v1/sesiones` al transporte, el cliente persiste la marca en `registro_sesion_despachado`
(si falla la escritura, no envía el `POST`). Al borrar la visita activa, la fila de `borrado_pendiente`
sobrevive al borrado en cascada de `sesion` (eventos, visitas, respuestas e insignias). En la misma
transacción se limpia `sincronizacion.ultimo_envio_correcto` y se llama a `purgarVersionesSinUso` para
conservar la versión vigente y cualquier versión referenciada por las visitas restantes.

El sincronizador suspende nuevos envíos de la visita y deja terminar los transportes ya en curso antes
de enviar `DELETE`. Si el `AbortSignal` del timeout vence antes de que `fetch` resuelva (incluso si la
señal ya estaba abortada al registrarse el seguimiento), la espera del transporte abortado se acota a
20 segundos (`ESPERA_TRAS_ABORTO_MS`) para no bloquear el borrado; al detener el sincronizador se
cancelan esos temporizadores y oyentes y se resuelven las esperas pendientes sin nuevas peticiones ni
escrituras. Luego lee la credencial original en SecureStore por UUID, incluso cuando `registrada_en`
está vacío. Una visita exclusivamente local se elimina sin llamar al servidor.

Si hubo posible despacho del registro sin confirmación (`registro_posiblemente_despachado = 1` y
`registrada_en` nulo), el primer `204` no cierra la gestión: guarda `fase = 'reconfirmar'` con
`reconfirmar_en` a 5 minutos (`PLAZO_RECONFIRMACION_MS`) en SQLite y conserva la credencial y el aviso
pendiente hasta ejecutar un segundo `DELETE` cumplido el plazo (incluidos los casos heredados de la
migración 006 donde la credencial aparece en SecureStore sin marca previa). Si un retroceso del reloj
del dispositivo produce una demora superior a `PLAZO_RECONFIRMACION_MS` o `reconfirmar_en` resulta
inválida, el cliente reprograma y persiste un nuevo plazo completo desde la hora actual (sin adelantar
el segundo `DELETE` ni quedar en espera indefinida; si la hora actual también es inválida, conserva el
registro y difiere el plazo completo). La reconfirmación usa un temporizador propio en el sincronizador
para no retrasar ni bloquear el envío de eventos de una nueva visita activa. Con un resultado central definitivo se pasa la fila a fase `'limpiar'` y, en la misma transacción
(solo si la fila aún no estaba en `'limpiar'`), se registra el resultado (`'confirmado'` o `'fallido'`)
en `aviso_borrado` (migración `008_avisos_borrado.sql`, con `id_aviso INTEGER PRIMARY KEY AUTOINCREMENT`
y sin identificadores de sesión ni credenciales); luego se elimina la clave de SecureStore y se retira
el pendiente. La migración 008 traslada cualquier valor válido previo de `privacidad.resultado_borrado`
y elimina esa clave de `ajuste`. Iniciar otro borrado local ya no elimina avisos previos.

Al abrir la app, el sincronizador publica el resumen persistido (pendientes, confirmados y fallidos)
sin esperar a que terminen peticiones de red, protegido por `secuenciaRefresco`, y refresca cuando una
solicitud heredada con token válido actualiza `evidencia_envio = 1`. Tanto las confirmaciones como los
fallos se conservan hasta que el visitante pulsa «Entendido» en Bienvenida; el descarte elimina solo
las filas con `id_aviso` menor o igual a las cotas exactas del resumen mostrado, de modo que nunca
descarta solicitudes pendientes ni resultados nuevos llegados en paralelo. Si falla SQLite al descartar,
el aviso se conserva y el botón se libera para reintentar. Si la app se cierra entre estos pasos,
reanuda desde la fase, el plazo y los avisos guardados.

El procesamiento corre también sin sesión activa y con el envío revocado. Se reintenta al abrir,
volver a primer plano o al vencer la espera creciente. Un `429` informa la espera mínima del siguiente
reintento programado. El plazo de RNF09 se cuenta desde que el servidor recibe la solicitud. Riesgo
residual: el servidor no guarda veto de UUID borrados, por lo que un `POST /sesiones` que arribe
después de la reconfirmación de 5 minutos (o si la app no vuelve a abrirse con conexión) podría volver
a crear la sesión (ver `06_flujo_trabajo.md`, «Limitaciones conocidas»).

## PIN de reinicio del centro y bloqueo local (HU20, parte 6g)

La migración `009_configuracion_local.sql` crea la tabla de fila única `configuracion_local` (Tabla B1 del Informe 2)
con `id = 1`, `pin_reinicio_hash` (64 hex minúsculas o NULL), `pin_sal` (32 hex minúsculas o NULL), `intentos_fallidos`,
`bloqueado_hasta` y `bloqueado_desde`, además de agregar `borrado_pendiente.avisar` (`INTEGER NOT NULL DEFAULT 1 CHECK (avisar IN (0, 1))`)
para silenciar avisos de borrados previos de HU14 tras un reinicio de equipo.

- **Fórmula y verificación (`src/dominio/pin.ts`, `src/datos/repoPin.ts`):** `SHA-256(UTF-8("<pin_sal>:<pin>"))` en
  hexadecimal minúsculas calculado en la app con `expo-crypto` (`src/datos/expo/dependenciasPinExpo.ts`), compartido
  con el servidor mediante los vectores de `api/pruebas/vectores_pin.json`. Antes de comparar se validan el largo de 64
  caracteres y el formato hexadecimal minúsculas; la comparación recorre los 64 caracteres con acumulador XOR sin
  cortocircuito (tiempo constante). Sin PIN guardado falla cerrado (`sin_pin`) sin invocar SHA-256.
- **Bloqueo local (CU-12, CP-19):** cinco fallos consecutivos bloquean el reinicio durante 5 minutos (`300 000` ms)
  persistidos en SQLite (sobreviven a cierres forzados). Durante el bloqueo vigente no se evalúa el PIN ni se extiende
  el plazo. Si el reloj del dispositivo retrocede (`ahora < bloqueado_desde` o demora restante > 5 min) o alguna fecha
  guardada es ilegible o incoherente, nunca se levanta el bloqueo: se reprograma y persiste un plazo completo de 5
  minutos desde `ahora` (si la propia hora actual es ilegible, se conserva el bloqueo sin desbloquear). Al vencer el
  bloqueo o al acertar el PIN, el contador vuelve a `0` y se limpian `bloqueado_hasta` y `bloqueado_desde`.
- **Actualización del PIN (`guardarPinCentro`):** al recibir un hash y una sal nuevos desde el servidor nunca se borra
  un bloqueo vigente; sin bloqueo vigente, un hash o una sal nuevos reinician `intentos_fallidos` a `0` (recibir el
  mismo hash y la misma sal conserva el contador actual).
- **Bandera de modo equipo del centro (`esModoEquipoCentro`):** solo `EXPO_PUBLIC_MODO_EQUIPO_CENTRO === '1'` activa el
  modo equipo del centro. Con cualquier otro valor (ausente, vacío, `'0'`, `'true'`, con espacios, etc.), la app
  **nunca** consulta `GET /api/v1/configuracion-centro` ni guarda hash o sal en `configuracion_local`.
- **Descarga del PIN (`src/actualizacion/actualizadorCentro.ts`, `clienteContenido.ts`):** cuando el modo equipo del
  centro está activo, el ciclo de actualización de contenido acompaña la consulta con `GET /api/v1/configuracion-centro`
  (y `actualizarConfiguracionCentro({ ignorarIntervalo: true })` permite consultarlo bajo demanda). No envía token,
  sesión ni `Authorization` (RN09, RNF09). Si ya existe hash+sal local, envía `If-None-Match` con el `ETag` fuerte
  `"<sha256(pin_reinicio_hash + ':' + pin_sal)>"` para aprovechar respuestas `304` sin reescribir SQLite; `404` indica
  que aún no hay PIN configurado (no guarda nada y consume el intervalo de 1 hora en `ajuste` bajo
  `centro.ultima_consulta`; los errores de red o servidor no consumen el intervalo).
- **Reinicio local y coordinación con el sincronizador (`reiniciarDispositivoLocal`, `sincronizador.reiniciarDispositivo`):**
  en **una sola transacción SQLite**, `reiniciarDispositivoLocal` borra todas las sesiones (activas y cerradas, con
  cascada a `evento`, `visita_estacion`, `respuesta_desafio`, `insignia_obtenida` y `registro_sesion_despachado`),
  inserta cada UUID eliminado en `borrado_pendiente` con `evidencia_envio = 0`, `registro_posiblemente_despachado = 0`,
  `registrada_en = NULL`, `fase = 'limpiar'` y `avisar = 0` (`INSERT OR IGNORE`, de modo que solo limpia SecureStore y
  **nunca** envía `DELETE` al servidor), pone `avisar = 0` en los `borrado_pendiente` previos de HU14 para que
  concluyan en el servidor (RNF09) sin crear avisos para el grupo siguiente, vacía `aviso_borrado`, elimina
  `sincronizacion.ultimo_envio_correcto`, llama a `purgarVersionesSinUso` con la versión vigente y conserva intactos
  `configuracion_local` y el contenido instalado. `reiniciarDispositivo()` en el sincronizador coordina la suspensión
  de envíos, la marca `borrando` y la espera de transportes en vuelo acotada a 20 segundos (`ESPERA_TRAS_ABORTO_MS`)
  igual que HU14 antes de limpiar SecureStore; si la app sufre un cierre forzado a mitad, reanuda la limpieza al
  reabrir. `leerAvisoBorrado` solo cuenta pendientes con `avisar = 1` y `procesarBorradosPendientes` /
  `prepararLimpiezaToken` no escriben en `aviso_borrado` cuando `avisar = 0`.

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
  «siguiente» se mueve; una estación con desafío queda «visitada» hasta superar una ronda y la 8 queda «completada» al
  visitarla (RN03); total desde el contenido (caso de 5 estaciones); coincide con `estadoRecorrido` y `avanceSesion`;
  solo datos de la sesión consultada; igual tras reabrir la base (CP-09).
- Insignias (`insignias.test.ts`, HU10, CP-08): sin visitas todas por obtener con progreso 0 y en el orden del
  contenido; progreso parcial (un reintento no suma); progreso acotado al umbral; obtenida con la hora de la acción
  que la otorgó; «tres estaciones» se otorga una sola vez (1 fila y 1 evento aunque se visiten 4 o 5 estaciones o
  se repitan visitas) y la consulta cuenta 1 obtenida; total desde el contenido (caso de 3 insignias y 5
  estaciones); coincide con `avanceSesion.insignias`; solo datos de la sesión y de su versión; igual tras reabrir
  la base (CP-09).
- Fase B (`migraciones.test.ts` «013», `repoGranTravesia.test.ts`, `repoRondas.test.ts`, `insigniasRondas.test.ts`):
  migración 013 sobre una base 012 con datos (rondas con `mejor_racha = 0`, insignias y obtenidas con su `rowid`, CHECK
  de las tablas nuevas, cascada) y fallo a mitad que deja la 012; `mejor_racha` y falladas guardadas y sumadas (los
  repetidos no suman, `'DESAFIO'` u otros formatos invalidan); Gran Travesía bloqueada, inválida, perdida, superada y
  mejorada; «Corriente imparable» con una ronda o travesía perdida con racha 10; «Vuelo perfecto» solo en experto con
  3 plumas; «Guardián del Biobío» una sola vez con su evento; rollback ante fallo; CP-09 tras cierre forzado; diploma
  `conHonores`; HU14 y HU20 limpian las tablas nuevas.
- Migración 002 sobre una base existente: filas previas con `grupo` NULL; toda fila nueva exige grupo válido.
- Migración 003: relleno por posición de `orden` y `codigo` en versiones ya instaladas; contenido sin `orden` o
  `codigo`, o con valores repetidos, no se instala (`cargaContenido.test.ts`, `contenido.test.ts`).
- Migración 004 (`traduccionCola.test.ts`): traducción de la cola antigua con dos versiones que conviven; lo
  intraducible queda rechazado con motivo; confirmados y rechazados intactos; nada se borra.
- Migración 009 y PIN local (`migraciones.test.ts`, `src/dominio/pin.test.ts`, `src/datos/repoPin.test.ts`): migración
  009 sobre 008 conservando `borrado_pendiente` con `avisar = 1` y aplicando todos los `CHECK` de `configuracion_local`
  y `avisar`; vectores compartidos leídos desde `api/pruebas/vectores_pin.json`; comparación en tiempo constante sin
  cortocircuito; bloqueo de 5 fallos por 5 minutos persistido al reabrir SQLite, sin evaluar el PIN ni extender el plazo
  durante el bloqueo; reloj atrasado y fechas ilegibles reprogramando 5 minutos completos; vencimiento y acierto
  reiniciando el contador a 0; rotación de hash conservando bloqueo vigente y reiniciando contador sin bloqueo; rollback
  ante fallo de SQLite.
- Descarga del PIN y reinicio de equipo (`src/actualizacion/actualizadorCentro.test.ts`, `ProveedorActualizacion.test.tsx`,
  `src/datos/repoBorrado.test.ts`, `src/sincronizacion/reinicioDispositivo.test.ts`): cero llamadas de red y cero
  escrituras sin `EXPO_PUBLIC_MODO_EQUIPO_CENTRO === '1'`; descarga en el ciclo de actualización y bajo demanda con
  `If-None-Match`/`304`, `404` sin PIN y rotación sin romper bloqueo vigente; reinicio local en una transacción
  (cascada total, fase `'limpiar'` sin `DELETE` al servidor, `avisar = 0`, vaciado de `aviso_borrado` y
  `ultimo_envio_correcto`, purga de versiones sin uso, conservación de `configuracion_local` y contenido, rollback);
  coordinación de `reiniciarDispositivo()` con transportes en vuelo y espera acotada de 20 s; recuperación de limpieza
  de SecureStore tras cierre forzado (incluso sin URL); pendientes previos de HU14 que completan su `DELETE` en el
  servidor sin escribir en `aviso_borrado` (incluida carrera con `DELETE` en vuelo).
- Sincronización (`src/sincronizacion/*.test.ts*`, SQLite real y fetch falso): sin consentimiento no hay llamadas
  ni token; 201 eventos → lotes de 200 + 1; reenvío idempotente (respuesta perdida y reenvío completo); rechazos
  parciales; red caída y tiempo agotado (siguen pendientes, espera 5 s → 10 s → 20 s, se reinicia tras el éxito);
  401, 409, 413 y 422 (error permanente sin bucle); dos envíos simultáneos → uno; el token no aparece en logs,
  errores, estados ni tablas; token de 43 caracteres base64url, uno por sesión; debounce tras el COMMIT;
  disparadores del proveedor (apertura, primer plano, consentimiento, «Enviar ahora»).
- Actualización de contenido (`src/actualizacion/*.test.ts*`, `src/dominio/actualizacion.test.ts`; SQLite real y
  fetch falso): versión mayor instalada con su huella; igual o menor sin descarga; 404 sin publicación; sin URL sin
  red; huella incorrecta (también un byte cambiado con el mismo tamaño), tamaño incorrecto (bytes UTF-8 con acentos y
  emoji), descarga incompleta, más de 80 MB, paquete inválido, no JSON y versión distinta sin instalar (contenido y
  datos del visitante idénticos); el paquete inválido ya revisado no se vuelve a descargar salvo con
  `ignorarIntervalo`; red caída, cuerpo cortado, tiempo agotado, 5xx, respuesta sin la forma del contrato y fallo de
  SQLite a mitad (rollback); sesión en curso conserva su versión y la nueva usa la nueva (RN01); sin token, sesión ni
  `Authorization` en las peticiones; intervalo de 1 hora con reloj inyectable, `ignorarIntervalo`, fallo que no
  consume, reloj que retrocede y hora que sobrevive a reabrir; disparadores del proveedor (apertura, primer plano,
  botón). Candado: dos llamadas simultáneas, dos instancias del actualizador sobre la misma base, y el botón
  (`ignorarIntervalo`) durante una automática que descarga → un solo fetch del paquete y una sola instalación (mismo
  objeto resultado); llamada secuencial inmediata tras instalar sin nueva descarga; comprobación doble (otro camino
  instala mientras se consulta → sin descarga); instalación idempotente (`ya_instalada` sin escribir); bases
  distintas no se bloquean y el candado se suelta tras un error; en el proveedor, apertura + 'active' durante la
  descarga y doble montaje con `StrictMode` → una descarga y **un** aviso «Contenido vN instalado desde el servidor».
- Extremo a extremo contra el servidor real en Docker (no Jest): `npm run e2e:sincronizacion` (ver
  `movil/README.md`).
- La lógica de dominio (validar código, porcentaje, insignias) se prueba como funciones puras, sin SQLite.
