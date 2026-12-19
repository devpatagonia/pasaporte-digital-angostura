-- Migracion 012 (decision del usuario del 19/12/2026; contenido version 104): dos tipos de regla de
-- insignia nuevos, 'rondas_superadas' y 'plumas_obtenidas'. Tras editar: `npm run migraciones:generar`.
--
-- SQLite no permite cambiar un CHECK con ALTER TABLE: hay que reconstruir `insignia`. La migracion corre
-- dentro de una transaccion (aplicarMigraciones) con PRAGMA foreign_keys = ON, que no se puede apagar
-- dentro de una transaccion. Por eso el orden es:
--   1. Copiar insignia_obtenida (la unica tabla que referencia insignia) a una tabla temporal y vaciarla.
--      Borrar filas hijas nunca viola una clave foranea, y no cae en cascada sobre nada (evento y sesion
--      son sus padres, no sus hijos).
--   2. Crear insignia_nueva con el CHECK ampliado, copiar todas las filas conservando id_insignia, borrar
--      insignia (ya sin hijas: el DELETE implicito del DROP no viola nada) y renombrar insignia_nueva.
--      Las claves foraneas de insignia_obtenida nombran "insignia" y vuelven a resolver contra la nueva.
--   3. Recrear lo que cae con el DROP: el indice uq_insignia_codigo y el trigger
--      tr_insignia_codigo_obligatorio (migracion 003).
--   4. Reinsertar insignia_obtenida con su mismo rowid (el orden de obtencion no cambia). Cada fila se
--      vuelve a comprobar contra insignia, evento y sesion.
--   5. Verificar con pragma_foreign_key_check, solo sobre las dos tablas tocadas (una violacion ajena y
--      antigua no debe impedir abrir la app): si quedara alguna, el CHECK de la tabla temporal aborta y
--      la transaccion se revierte entera (la base queda en la 011 sin cambios).
-- No toca eventos, sesiones, visitas, respuestas ni rondas. Sin datos personales (RNF09).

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
               'rondas_superadas','plumas_obtenidas')),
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

CREATE TEMP TABLE verificacion_012 (violaciones INTEGER NOT NULL CHECK (violaciones = 0));
INSERT INTO verificacion_012 (violaciones)
  SELECT (SELECT COUNT(*) FROM pragma_foreign_key_check('insignia'))
       + (SELECT COUNT(*) FROM pragma_foreign_key_check('insignia_obtenida'));
DROP TABLE verificacion_012;
