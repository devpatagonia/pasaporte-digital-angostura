-- Migracion 001: esquema inicial de la base local (docs/especificacion/02_datos_locales.md).
-- UNICA fuente del esquema. Tras editar: `npm run migraciones:generar` (la prueba migraciones.test.ts
-- falla si migraciones.generado.ts no coincide). Los PRAGMA de conexion (foreign_keys, journal_mode)
-- y user_version los aplica src/datos/migraciones/aplicarMigraciones.ts, no este archivo.

-- CONTENIDO (copia local de la version publicada; se reemplaza completo al instalar otra version)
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
  licencia_imagen TEXT,               -- obligatoria si hay imagen (se valida al cargar)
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
  es_correcta INTEGER NOT NULL        -- exactamente una por desafio (se valida al cargar)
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

-- VISITA (anonima; nace en el dispositivo)
CREATE TABLE sesion (
  uuid_sesion    TEXT PRIMARY KEY,     -- UUID v4 (expo-crypto)
  id_version     INTEGER NOT NULL REFERENCES version_recorrido(id_version),  -- RN01
  creada_en      TEXT NOT NULL,
  consentimiento TEXT CHECK (consentimiento IN ('aceptado','rechazado')),     -- NULL = aun no decide
  version_aviso  TEXT,                 -- 'v1'
  token          TEXT,                 -- credencial del servidor (etapa 5); nunca se registra en logs
  cerrada_en     TEXT                  -- NULL = sesion activa (solo una activa a la vez)
);
-- Solo una sesion activa a la vez (agregado a 02: refuerza en la base la regla del comentario anterior).
CREATE UNIQUE INDEX uq_sesion_activa ON sesion ((cerrada_en IS NULL)) WHERE cerrada_en IS NULL;
CREATE TABLE visita_estacion (
  uuid_evento TEXT PRIMARY KEY REFERENCES evento(uuid_evento) ON DELETE CASCADE,
  uuid_sesion TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  id_estacion INTEGER NOT NULL REFERENCES estacion(id_estacion),
  metodo      TEXT NOT NULL CHECK (metodo IN ('qr','manual')),
  ocurrido_en TEXT NOT NULL,
  UNIQUE (uuid_sesion, id_estacion)    -- RN02: una visita por sesion y estacion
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

-- COLA DE SINCRONIZACION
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
