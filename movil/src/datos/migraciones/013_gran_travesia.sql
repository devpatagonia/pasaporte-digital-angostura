-- Migracion 013 (Fase B del juego, decision del usuario del 19/12/2026; contenido version 105).
-- Tras editar: `npm run migraciones:generar`.
--   (a) ronda_quiz.mejor_racha: aciertos seguidos maximos de la ronda (las rondas previas quedan en 0).
--   (b) gran_travesia: ronda final de 20 preguntas, solo local como ronda_quiz (sin evento propio).
--   (c) pregunta_fallada: cuantas veces la sesion fallo cada pregunta del banco (PRG-NNN).
--   (d) tres tipos de regla de insignia nuevos: 'vuelo_perfecto', 'racha_maxima', 'gran_travesia'.
-- Todo cae en cascada al borrar la sesion (HU14, HU20). Sin datos personales (RNF09): solo el UUID
-- anonimo de la sesion, codigos del banco y numeros del juego.
--
-- (d) usa la misma reconstruccion segura de la migracion 012 (ver su encabezado): respaldar y vaciar
-- insignia_obtenida, crear insignia_nueva con el CHECK ampliado, copiar, DROP, RENAME, recrear indice y
-- trigger, reinsertar insignia_obtenida con su rowid y verificar con pragma_foreign_key_check. Si algo
-- falla, la transaccion de aplicarMigraciones se revierte entera y la base queda en la 012.

ALTER TABLE ronda_quiz ADD COLUMN mejor_racha INTEGER NOT NULL DEFAULT 0
  CHECK (typeof(mejor_racha) = 'integer' AND mejor_racha >= 0);

CREATE TABLE gran_travesia (
  id              TEXT PRIMARY KEY,                -- UUID v4 generado en el dispositivo
  uuid_sesion     TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  modo            TEXT NOT NULL CHECK (modo IN ('explorador', 'guardaparques', 'experto')),
  aciertos        INTEGER NOT NULL CHECK (typeof(aciertos) = 'integer' AND aciertos >= 0),
  errores         INTEGER NOT NULL CHECK (typeof(errores) = 'integer' AND errores >= 0),
  gotas_restantes INTEGER NOT NULL CHECK (typeof(gotas_restantes) = 'integer' AND gotas_restantes >= 0),
  mejor_racha     INTEGER NOT NULL CHECK (typeof(mejor_racha) = 'integer' AND mejor_racha >= 0),
  plumas          INTEGER NOT NULL CHECK (plumas IN (0, 1, 2, 3)),
  superada        INTEGER NOT NULL CHECK (superada IN (0, 1)),
  ocurrido_en     TEXT NOT NULL,                   -- hora del dispositivo (ISO 8601)
  CHECK (aciertos + errores <= 20),                -- 20 preguntas fijas
  CHECK (mejor_racha <= 20),
  CHECK (superada = 1 OR plumas = 0)               -- una travesia no superada no da plumas
);

CREATE INDEX ix_gran_travesia_sesion ON gran_travesia (uuid_sesion);

CREATE TABLE pregunta_fallada (
  uuid_sesion TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  codigo      TEXT NOT NULL CHECK (codigo GLOB 'PRG-[0-9][0-9][0-9]'),
  veces       INTEGER NOT NULL CHECK (typeof(veces) = 'integer' AND veces >= 1),
  PRIMARY KEY (uuid_sesion, codigo)
);

CREATE TEMP TABLE respaldo_insignia_obtenida AS
  SELECT rowid AS fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en FROM insignia_obtenida;

DELETE FROM insignia_obtenida;

CREATE TABLE insignia_nueva (
  id_insignia INTEGER PRIMARY KEY,
  id_version  INTEGER NOT NULL REFERENCES version_recorrido(id_version),
  nombre      TEXT NOT NULL,
  descripcion TEXT NOT NULL,
  tipo_regla  TEXT NOT NULL CHECK (tipo_regla IN
              ('estaciones_visitadas','recorrido_completo','especies_descubiertas','desafios_respondidos',
               'rondas_superadas','plumas_obtenidas','vuelo_perfecto','racha_maxima','gran_travesia')),
  umbral      INTEGER NOT NULL CHECK (umbral > 0),
  codigo      TEXT
);

INSERT INTO insignia_nueva (id_insignia, id_version, nombre, descripcion, tipo_regla, umbral, codigo)
  SELECT id_insignia, id_version, nombre, descripcion, tipo_regla, umbral, codigo FROM insignia;

DROP TABLE insignia;

ALTER TABLE insignia_nueva RENAME TO insignia;

CREATE UNIQUE INDEX uq_insignia_codigo ON insignia (id_version, codigo);

CREATE TRIGGER tr_insignia_codigo_obligatorio
BEFORE INSERT ON insignia
WHEN NEW.codigo IS NULL OR NEW.codigo NOT GLOB 'INS-[0-9][0-9]'
BEGIN
  SELECT RAISE(ABORT, 'insignia.codigo es obligatorio (formato INS-NN)');
END;

INSERT INTO insignia_obtenida (rowid, uuid_evento, uuid_sesion, id_insignia, ocurrido_en)
  SELECT fila, uuid_evento, uuid_sesion, id_insignia, ocurrido_en
    FROM respaldo_insignia_obtenida ORDER BY fila;

DROP TABLE respaldo_insignia_obtenida;

CREATE TEMP TABLE verificacion_013 (violaciones INTEGER NOT NULL CHECK (violaciones = 0));
INSERT INTO verificacion_013 (violaciones)
  SELECT (SELECT COUNT(*) FROM pragma_foreign_key_check('insignia'))
       + (SELECT COUNT(*) FROM pragma_foreign_key_check('insignia_obtenida'));
DROP TABLE verificacion_013;
