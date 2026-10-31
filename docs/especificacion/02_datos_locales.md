# 02 · Datos locales (SQLite en el dispositivo)

Responsable de implementarlo: subagente `especialista-datos`.
Coherente con `docs/Modelo_datos_Pasaporte_Digital.dbml` (base central) y la Tabla 26 del Informe 2.
Motor: expo-sqlite (API asíncrona). Activar `PRAGMA foreign_keys = ON` y `PRAGMA journal_mode = WAL`.
Migraciones versionadas con `PRAGMA user_version`.

## Esquema propuesto

```sql
-- CONTENIDO (copia local de la versión publicada; se reemplaza completo al instalar otra versión)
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
  licencia_imagen     TEXT
);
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
  es_correcta INTEGER NOT NULL        -- exactamente una por desafío (se valida al cargar)
);
CREATE TABLE insignia (
  id_insignia INTEGER PRIMARY KEY,
  id_version  INTEGER NOT NULL REFERENCES version_recorrido(id_version),
  nombre      TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  tipo_regla  TEXT NOT NULL CHECK (tipo_regla IN
              ('estaciones_visitadas','recorrido_completo','especies_descubiertas','desafios_respondidos')),
  umbral      INTEGER NOT NULL CHECK (umbral > 0)
);

-- VISITA (anónima; nace en el dispositivo)
CREATE TABLE sesion (
  uuid_sesion    TEXT PRIMARY KEY,     -- UUID v4 (expo-crypto)
  id_version     INTEGER NOT NULL REFERENCES version_recorrido(id_version),  -- RN01
  creada_en      TEXT NOT NULL,
  consentimiento TEXT CHECK (consentimiento IN ('aceptado','rechazado')),     -- NULL = aún no decide
  version_aviso  TEXT,                 -- 'v1'
  token          TEXT,                 -- credencial del servidor (etapa 5); nunca se registra en logs
  cerrada_en     TEXT                  -- NULL = sesión activa (solo una activa a la vez)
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

## Datos derivados (no se guardan, se calculan)
- **Colección (RN06):** especies de `estacion_especie` cuyas estaciones tienen visita en la sesión activa
  (`SELECT DISTINCT`), así cada especie aparece una sola vez (CP-06).
- **Estación completada (RN03):** tiene visita y (no tiene desafío o tiene al menos una respuesta).
- **Porcentaje del pasaporte:** visitas de la sesión / estaciones de la versión × 100, redondeado.
- **Progreso de insignias:** conteos por `tipo_regla` comparados con `umbral`.
  - `estaciones_visitadas`: nº de visitas.
  - `recorrido_completo`: nº de visitas = nº de estaciones (umbral = total de estaciones).
  - `especies_descubiertas`: nº de especies en la colección.
  - `desafios_respondidos`: nº de desafíos distintos con respuesta.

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
- El esquema vive solo en `src/datos/migraciones/001_inicial.sql`; tras editarlo, `npm run migraciones:generar`.

## Carga del evento (`carga`, JSON)

```json
{ "tipo": "visita_estacion",   "codigo_estacion": "EST-03", "metodo": "qr" }
{ "tipo": "respuesta_desafio", "id_desafio": 3, "id_opcion": 11, "es_primer_intento": true }
{ "tipo": "insignia_obtenida", "id_insignia": 1 }
{ "tipo": "cierre_sesion" }
```
`es_correcta` no viaja: el servidor la recalcula (Tabla 26). Ninguna carga lleva datos personales (RNF09).

## Pruebas que deben existir (Jest)
- Visitar dos veces la misma estación → 1 visita, 1 evento (RN02).
- Responder mal, luego bien → 2 respuestas, solo la primera con `es_primer_intento = 1` (CP-07, RN05).
- Tercera estación visitada → insignia «estaciones_visitadas ≥ 3» otorgada una vez (CP-08).
- Fallo simulado a mitad de transacción → no queda ni la acción ni el evento.
- Reabrir la base (simular cierre forzado) → avance idéntico (CP-09, RNF01).
- La lógica de dominio (validar código, porcentaje, insignias) se prueba como funciones puras, sin SQLite.
