-- HU14: constancia local antes de entregar el registro de la sesión al transporte.
CREATE TABLE registro_sesion_despachado (
  uuid_sesion TEXT PRIMARY KEY NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE
);

ALTER TABLE borrado_pendiente RENAME TO borrado_pendiente_006;

CREATE TABLE borrado_pendiente (
  uuid_sesion TEXT PRIMARY KEY NOT NULL,
  evidencia_envio INTEGER NOT NULL CHECK (evidencia_envio IN (0, 1)),
  registro_posiblemente_despachado INTEGER NOT NULL CHECK (registro_posiblemente_despachado IN (0, 1)),
  registrada_en TEXT,
  fase TEXT NOT NULL CHECK (fase IN ('pendiente', 'reconfirmar', 'limpiar')),
  reconfirmar_en TEXT,
  CHECK ((fase = 'reconfirmar') = (reconfirmar_en IS NOT NULL))
);

-- La 006 conserva evidencia, pero no permite recuperar la hora de registro ni si hubo despacho.
INSERT INTO borrado_pendiente (uuid_sesion, evidencia_envio, registro_posiblemente_despachado, fase)
SELECT uuid_sesion, evidencia_envio, CASE WHEN fase = 'pendiente' THEN 1 ELSE evidencia_envio END, fase
FROM borrado_pendiente_006 ORDER BY rowid;

DROP TABLE borrado_pendiente_006;
