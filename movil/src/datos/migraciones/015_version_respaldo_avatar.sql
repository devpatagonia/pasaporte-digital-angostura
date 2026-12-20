-- Migracion 015 (20-12-2026; docs/especificacion/08_avatar.md, migracion 0015 del servidor): control de version
-- optimista del respaldo del avatar. Tras editar: `npm run migraciones:generar`.
--   (a) version_respaldo: ultima version_respaldo que el servidor confirmo para este avatar (al crearlo, al
--       recuperarlo o tras un respaldo aceptado). El telefono la manda como version_base en cada PUT; si otro
--       telefono ya respaldo una version mas nueva, el servidor responde 409 y no escribe nada.
--       NULL = desconocida: solo en filas anteriores a esta migracion (o si el servidor no informo la version
--       al recuperar). Con NULL el PUT va SIN version_base (el servidor la acepta sin comparar, como antes) y
--       la version devuelta se guarda. No se usa 0 por omision: un avatar ya respaldado esta en la version
--       >= 1 del servidor y mandar 0 lo marcaria desplazado por error.
--   (b) desplazado: 1 cuando el servidor respondio 409 respaldo_desactualizado (otro telefono tomo el
--       pasaporte). Mientras sea 1 la app no vuelve a respaldar (ni automatico, ni reintento, ni «Respaldar
--       ahora»). Solo se sale olvidando el avatar en este telefono (borra la fila) o recuperandolo de nuevo.
-- Sin datos personales (RNF09): dos enteros.

ALTER TABLE avatar_local ADD COLUMN version_respaldo INTEGER
  CHECK (version_respaldo IS NULL OR version_respaldo >= 0);
ALTER TABLE avatar_local ADD COLUMN desplazado INTEGER NOT NULL DEFAULT 0
  CHECK (desplazado IN (0, 1));
