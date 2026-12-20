-- Migracion 014 (decision de Gerald del 20-12-2026; docs/especificacion/08_avatar.md): avatar del pasaporte.
-- Tras editar: `npm run migraciones:generar`.
--   (a) avatar_local: a lo mas una fila con el avatar del telefono (id_avatar del servidor, apodo generado,
--       icono). El codigo de recuperacion NUNCA se guarda aqui: vive solo en expo-secure-store. El avatar
--       queda ligado a la sesion en la que se creo o recupero (uuid_sesion, cascada): una visita nueva en el
--       mismo telefono (otra persona, RN11) no sobrescribe el respaldo en la nube del avatar anterior, y
--       borrar la visita (HU14) o reiniciar el equipo (HU20) lo borra.
--   (b) visita_estacion, respuesta_desafio e insignia_obtenida admiten filas IMPORTADAS desde un respaldo
--       (importada = 1) sin evento de sincronizacion: lo importado ya se conto en el telefono original y no
--       debe duplicar indicadores (08_avatar.md, «Recuperar»). SQLite no permite una clave foranea
--       condicional, asi que la clave foranea uuid_evento -> evento se reemplaza por triggers equivalentes:
--         - tr_<tabla>_exige_evento (INSERT y UPDATE): si importada = 0, el evento debe existir (igual que
--           antes: el evento se inserta ANTES que la fila de dominio, en la misma transaccion);
--         - tr_evento_borra_dominio: borrar un evento borra sus filas de dominio (el ON DELETE CASCADE de
--           antes). Hoy ningun codigo borra eventos sueltos; se conserva por coherencia.
--       Las demas claves foraneas (sesion, estacion, desafio, opcion, insignia), los UNIQUE de RN02 e
--       insignia unica y el indice parcial de RN05 (uq_primer_intento) se conservan tal cual.
-- Reconstruccion segura (como 012 y 013): no hay tablas hijas de estas tres, asi que con foreign_keys = ON
-- basta crear <tabla>_nueva, copiar con el mismo rowid (mismo orden), DROP, RENAME y recrear indices; los
-- triggers se crean al final, cuando las tres tablas ya tienen su nombre definitivo. Se verifica con
-- pragma_foreign_key_check; si algo falla, la transaccion de aplicarMigraciones se revierte y la base queda
-- en la 013. Sin datos personales (RNF09): el apodo lo genera la app (icono + numero), no es texto libre.

CREATE TABLE avatar_local (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  id_avatar     TEXT NOT NULL CHECK (length(id_avatar) BETWEEN 1 AND 64),
  uuid_sesion   TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  apodo         TEXT NOT NULL CHECK (length(apodo) BETWEEN 1 AND 60),
  icono         TEXT NOT NULL CHECK (icono IN ('huala', 'garza', 'martin_pescador', 'perdiz', 'turca', 'yeco')),
  creado_en     TEXT NOT NULL,                   -- hora del dispositivo (ISO 8601)
  respaldado_en TEXT                             -- ultimo respaldo aceptado por el servidor; NULL = ninguno
);

CREATE TABLE visita_estacion_nueva (
  uuid_evento TEXT PRIMARY KEY,
  uuid_sesion TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  id_estacion INTEGER NOT NULL REFERENCES estacion(id_estacion),
  metodo      TEXT NOT NULL CHECK (metodo IN ('qr','manual')),
  ocurrido_en TEXT NOT NULL,
  importada   INTEGER NOT NULL DEFAULT 0 CHECK (importada IN (0, 1)),
  UNIQUE (uuid_sesion, id_estacion)
);
INSERT INTO visita_estacion_nueva (rowid, uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en, importada)
  SELECT rowid, uuid_evento, uuid_sesion, id_estacion, metodo, ocurrido_en, 0 FROM visita_estacion ORDER BY rowid;
DROP TABLE visita_estacion;
ALTER TABLE visita_estacion_nueva RENAME TO visita_estacion;

CREATE TABLE respuesta_desafio_nueva (
  uuid_evento       TEXT PRIMARY KEY,
  uuid_sesion       TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  id_desafio        INTEGER NOT NULL REFERENCES desafio(id_desafio),
  id_opcion         INTEGER NOT NULL REFERENCES opcion(id_opcion),
  es_correcta       INTEGER NOT NULL,
  es_primer_intento INTEGER NOT NULL,
  ocurrido_en       TEXT NOT NULL,
  importada         INTEGER NOT NULL DEFAULT 0 CHECK (importada IN (0, 1))
);
INSERT INTO respuesta_desafio_nueva
    (rowid, uuid_evento, uuid_sesion, id_desafio, id_opcion, es_correcta, es_primer_intento, ocurrido_en,
     importada)
  SELECT rowid, uuid_evento, uuid_sesion, id_desafio, id_opcion, es_correcta, es_primer_intento, ocurrido_en, 0
    FROM respuesta_desafio ORDER BY rowid;
DROP TABLE respuesta_desafio;
ALTER TABLE respuesta_desafio_nueva RENAME TO respuesta_desafio;
CREATE UNIQUE INDEX uq_primer_intento
  ON respuesta_desafio (uuid_sesion, id_desafio) WHERE es_primer_intento = 1;

CREATE TABLE insignia_obtenida_nueva (
  uuid_evento TEXT PRIMARY KEY,
  uuid_sesion TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  id_insignia INTEGER NOT NULL REFERENCES insignia(id_insignia),
  ocurrido_en TEXT NOT NULL,
  importada   INTEGER NOT NULL DEFAULT 0 CHECK (importada IN (0, 1)),
  UNIQUE (uuid_sesion, id_insignia)
);
INSERT INTO insignia_obtenida_nueva (rowid, uuid_evento, uuid_sesion, id_insignia, ocurrido_en, importada)
  SELECT rowid, uuid_evento, uuid_sesion, id_insignia, ocurrido_en, 0 FROM insignia_obtenida ORDER BY rowid;
DROP TABLE insignia_obtenida;
ALTER TABLE insignia_obtenida_nueva RENAME TO insignia_obtenida;

CREATE TRIGGER tr_visita_estacion_exige_evento
BEFORE INSERT ON visita_estacion
WHEN NEW.importada = 0 AND NOT EXISTS (SELECT 1 FROM evento WHERE uuid_evento = NEW.uuid_evento)
BEGIN
  SELECT RAISE(ABORT, 'FOREIGN KEY constraint failed: visita_estacion sin evento');
END;
CREATE TRIGGER tr_visita_estacion_exige_evento_upd
BEFORE UPDATE OF uuid_evento, importada ON visita_estacion
WHEN NEW.importada = 0 AND NOT EXISTS (SELECT 1 FROM evento WHERE uuid_evento = NEW.uuid_evento)
BEGIN
  SELECT RAISE(ABORT, 'FOREIGN KEY constraint failed: visita_estacion sin evento');
END;

CREATE TRIGGER tr_respuesta_desafio_exige_evento
BEFORE INSERT ON respuesta_desafio
WHEN NEW.importada = 0 AND NOT EXISTS (SELECT 1 FROM evento WHERE uuid_evento = NEW.uuid_evento)
BEGIN
  SELECT RAISE(ABORT, 'FOREIGN KEY constraint failed: respuesta_desafio sin evento');
END;
CREATE TRIGGER tr_respuesta_desafio_exige_evento_upd
BEFORE UPDATE OF uuid_evento, importada ON respuesta_desafio
WHEN NEW.importada = 0 AND NOT EXISTS (SELECT 1 FROM evento WHERE uuid_evento = NEW.uuid_evento)
BEGIN
  SELECT RAISE(ABORT, 'FOREIGN KEY constraint failed: respuesta_desafio sin evento');
END;

CREATE TRIGGER tr_insignia_obtenida_exige_evento
BEFORE INSERT ON insignia_obtenida
WHEN NEW.importada = 0 AND NOT EXISTS (SELECT 1 FROM evento WHERE uuid_evento = NEW.uuid_evento)
BEGIN
  SELECT RAISE(ABORT, 'FOREIGN KEY constraint failed: insignia_obtenida sin evento');
END;
CREATE TRIGGER tr_insignia_obtenida_exige_evento_upd
BEFORE UPDATE OF uuid_evento, importada ON insignia_obtenida
WHEN NEW.importada = 0 AND NOT EXISTS (SELECT 1 FROM evento WHERE uuid_evento = NEW.uuid_evento)
BEGIN
  SELECT RAISE(ABORT, 'FOREIGN KEY constraint failed: insignia_obtenida sin evento');
END;

-- Equivale al ON DELETE CASCADE de la clave foranea que se reemplazo (solo filas con evento).
CREATE TRIGGER tr_evento_borra_dominio
AFTER DELETE ON evento
BEGIN
  DELETE FROM visita_estacion WHERE uuid_evento = OLD.uuid_evento AND importada = 0;
  DELETE FROM respuesta_desafio WHERE uuid_evento = OLD.uuid_evento AND importada = 0;
  DELETE FROM insignia_obtenida WHERE uuid_evento = OLD.uuid_evento AND importada = 0;
END;

-- Toda fila existente es de la app (importada = 0) y debe seguir teniendo su evento.
CREATE TEMP TABLE verificacion_014 (violaciones INTEGER NOT NULL CHECK (violaciones = 0));
INSERT INTO verificacion_014 (violaciones)
  SELECT (SELECT COUNT(*) FROM pragma_foreign_key_check('visita_estacion'))
       + (SELECT COUNT(*) FROM pragma_foreign_key_check('respuesta_desafio'))
       + (SELECT COUNT(*) FROM pragma_foreign_key_check('insignia_obtenida'))
       + (SELECT COUNT(*) FROM visita_estacion v
           WHERE NOT EXISTS (SELECT 1 FROM evento e WHERE e.uuid_evento = v.uuid_evento))
       + (SELECT COUNT(*) FROM respuesta_desafio r
           WHERE NOT EXISTS (SELECT 1 FROM evento e WHERE e.uuid_evento = r.uuid_evento))
       + (SELECT COUNT(*) FROM insignia_obtenida i
           WHERE NOT EXISTS (SELECT 1 FROM evento e WHERE e.uuid_evento = i.uuid_evento));
DROP TABLE verificacion_014;
