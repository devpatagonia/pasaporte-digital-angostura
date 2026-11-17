-- Migracion 002 (etapa 4, HU06/HU07): grupo de la especie para la coleccion ('flora' | 'fauna').
-- Tras editar: `npm run migraciones:generar`.
--
-- SQLite no permite ADD COLUMN ... NOT NULL sin un valor por omision, y no corresponde inventar
-- el grupo de especies ya instaladas. Por eso:
--   - la columna admite NULL solo para las filas que existian antes de esta migracion;
--   - el CHECK limita los valores a 'flora' o 'fauna' (NULL pasa el CHECK);
--   - el trigger exige grupo en TODA fila nueva, asi cualquier version instalada desde ahora
--     lo trae obligatorio (ademas de validarContenido).
ALTER TABLE especie ADD COLUMN grupo TEXT CHECK (grupo IN ('flora','fauna'));

CREATE TRIGGER tr_especie_grupo_obligatorio
BEFORE INSERT ON especie
WHEN NEW.grupo IS NULL
BEGIN
  SELECT RAISE(ABORT, 'especie.grupo es obligatorio (flora o fauna)');
END;

-- Las consultas de la coleccion y la purga de versiones filtran especie por version.
CREATE INDEX ix_especie_version ON especie (id_version);
