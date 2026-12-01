-- Migracion 010 (parte 6f, HU05, RNF06, RNF12): referencia inmutable por SHA-256, tipo MIME,
-- origen y texto alternativo de imagenes de contenido en estacion y especie.
-- Tras editar: `npm run migraciones:generar`.
--
-- Las filas instaladas antes de esta migracion se conservan intactas con los campos nuevos en NULL.
-- Los triggers exigen que toda fila nueva o actualizada con `imagen_sha256` traiga completos
-- `tipo_mime`, `licencia_imagen`, `origen_imagen` y `texto_alternativo` (no vacios), y que sin
-- `imagen_sha256` los metadatos nuevos permanezcan en NULL.

ALTER TABLE estacion ADD COLUMN imagen_sha256 TEXT CHECK (
  imagen_sha256 IS NULL
  OR (
    typeof(imagen_sha256) = 'text'
    AND length(imagen_sha256) = 64
    AND imagen_sha256 NOT GLOB '*[^0-9a-f]*'
  )
);
ALTER TABLE estacion ADD COLUMN tipo_mime TEXT CHECK (
  tipo_mime IS NULL OR tipo_mime IN ('image/jpeg', 'image/webp', 'image/png')
);
ALTER TABLE estacion ADD COLUMN origen_imagen TEXT;
ALTER TABLE estacion ADD COLUMN texto_alternativo TEXT;

ALTER TABLE especie ADD COLUMN imagen_sha256 TEXT CHECK (
  imagen_sha256 IS NULL
  OR (
    typeof(imagen_sha256) = 'text'
    AND length(imagen_sha256) = 64
    AND imagen_sha256 NOT GLOB '*[^0-9a-f]*'
  )
);
ALTER TABLE especie ADD COLUMN tipo_mime TEXT CHECK (
  tipo_mime IS NULL OR tipo_mime IN ('image/jpeg', 'image/webp', 'image/png')
);
ALTER TABLE especie ADD COLUMN origen_imagen TEXT;
ALTER TABLE especie ADD COLUMN texto_alternativo TEXT;

CREATE TRIGGER tr_estacion_imagen_completa_ins
BEFORE INSERT ON estacion
WHEN (
  NEW.imagen_sha256 IS NOT NULL AND (
    NEW.tipo_mime IS NULL
    OR NEW.licencia_imagen IS NULL OR trim(NEW.licencia_imagen) = ''
    OR NEW.origen_imagen IS NULL OR trim(NEW.origen_imagen) = ''
    OR NEW.texto_alternativo IS NULL OR trim(NEW.texto_alternativo) = ''
  )
) OR (
  NEW.imagen_sha256 IS NULL AND (
    NEW.tipo_mime IS NOT NULL
    OR NEW.origen_imagen IS NOT NULL
    OR NEW.texto_alternativo IS NOT NULL
  )
)
BEGIN
  SELECT RAISE(ABORT, 'estacion: metadatos de imagen incompletos o inconsistentes');
END;

CREATE TRIGGER tr_estacion_imagen_completa_upd
BEFORE UPDATE ON estacion
WHEN (
  NEW.imagen_sha256 IS NOT NULL AND (
    NEW.tipo_mime IS NULL
    OR NEW.licencia_imagen IS NULL OR trim(NEW.licencia_imagen) = ''
    OR NEW.origen_imagen IS NULL OR trim(NEW.origen_imagen) = ''
    OR NEW.texto_alternativo IS NULL OR trim(NEW.texto_alternativo) = ''
  )
) OR (
  NEW.imagen_sha256 IS NULL AND (
    NEW.tipo_mime IS NOT NULL
    OR NEW.origen_imagen IS NOT NULL
    OR NEW.texto_alternativo IS NOT NULL
  )
)
BEGIN
  SELECT RAISE(ABORT, 'estacion: metadatos de imagen incompletos o inconsistentes');
END;

CREATE TRIGGER tr_especie_imagen_completa_ins
BEFORE INSERT ON especie
WHEN (
  NEW.imagen_sha256 IS NOT NULL AND (
    NEW.tipo_mime IS NULL
    OR NEW.licencia_imagen IS NULL OR trim(NEW.licencia_imagen) = ''
    OR NEW.origen_imagen IS NULL OR trim(NEW.origen_imagen) = ''
    OR NEW.texto_alternativo IS NULL OR trim(NEW.texto_alternativo) = ''
  )
) OR (
  NEW.imagen_sha256 IS NULL AND (
    NEW.tipo_mime IS NOT NULL
    OR NEW.origen_imagen IS NOT NULL
    OR NEW.texto_alternativo IS NOT NULL
  )
)
BEGIN
  SELECT RAISE(ABORT, 'especie: metadatos de imagen incompletos o inconsistentes');
END;

CREATE TRIGGER tr_especie_imagen_completa_upd
BEFORE UPDATE ON especie
WHEN (
  NEW.imagen_sha256 IS NOT NULL AND (
    NEW.tipo_mime IS NULL
    OR NEW.licencia_imagen IS NULL OR trim(NEW.licencia_imagen) = ''
    OR NEW.origen_imagen IS NULL OR trim(NEW.origen_imagen) = ''
    OR NEW.texto_alternativo IS NULL OR trim(NEW.texto_alternativo) = ''
  )
) OR (
  NEW.imagen_sha256 IS NULL AND (
    NEW.tipo_mime IS NOT NULL
    OR NEW.origen_imagen IS NOT NULL
    OR NEW.texto_alternativo IS NOT NULL
  )
)
BEGIN
  SELECT RAISE(ABORT, 'especie: metadatos de imagen incompletos o inconsistentes');
END;

CREATE INDEX ix_estacion_imagen_sha256 ON estacion (imagen_sha256);
CREATE INDEX ix_especie_imagen_sha256 ON especie (imagen_sha256);
