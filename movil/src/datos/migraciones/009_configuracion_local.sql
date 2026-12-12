-- HU20: configuracion local de fila unica para el PIN de reinicio del centro y su bloqueo,
-- y control de avisos al concluir borrados pendientes de HU14 tras un reinicio.
CREATE TABLE configuracion_local (
  id                INTEGER PRIMARY KEY CHECK (id = 1),
  pin_reinicio_hash TEXT CHECK (
                      pin_reinicio_hash IS NULL
                      OR (
                        typeof(pin_reinicio_hash) = 'text'
                        AND length(pin_reinicio_hash) = 64
                        AND pin_reinicio_hash NOT GLOB '*[^0-9a-f]*'
                      )
                    ),
  pin_sal           TEXT CHECK (
                      pin_sal IS NULL
                      OR (
                        typeof(pin_sal) = 'text'
                        AND length(pin_sal) = 32
                        AND pin_sal NOT GLOB '*[^0-9a-f]*'
                      )
                    ),
  intentos_fallidos INTEGER NOT NULL DEFAULT 0 CHECK (intentos_fallidos >= 0),
  bloqueado_hasta   TEXT,
  bloqueado_desde   TEXT,
  CHECK ((pin_reinicio_hash IS NULL) = (pin_sal IS NULL)),
  CHECK ((bloqueado_hasta IS NULL) = (bloqueado_desde IS NULL))
);

ALTER TABLE borrado_pendiente
  ADD COLUMN avisar INTEGER NOT NULL DEFAULT 1 CHECK (avisar IN (0, 1));
