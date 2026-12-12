-- HU14: la gestion de borrado sobrevive a la cascada de sesion y al cierre de la app.
-- UUID para localizar la credencial en SecureStore. El token nunca se guarda en esta tabla.
CREATE TABLE borrado_pendiente (
  uuid_sesion TEXT PRIMARY KEY NOT NULL,
  evidencia_envio INTEGER NOT NULL CHECK (evidencia_envio IN (0, 1)),
  fase TEXT NOT NULL CHECK (fase IN ('pendiente', 'limpiar'))
);
