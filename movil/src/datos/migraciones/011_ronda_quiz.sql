-- Migracion 011 (HU08, decision del usuario del 19/12/2026): rondas de quiz con vidas («gotas»).
-- Tras editar: `npm run migraciones:generar`.
--
-- Una estacion con desafio queda completada solo cuando la sesion supera una ronda de esa estacion
-- (reemplaza la regla anterior de RN03: bastaba responder el desafio oficial). La primera pregunta de
-- cada ronda sigue siendo el desafio oficial y se guarda aparte en respuesta_desafio (RN05).
--
-- Fase A: las rondas son solo locales. No generan evento ni pasan por la cola de sincronizacion.
-- Sin datos personales (RNF09): solo el UUID anonimo de la sesion y numeros del juego.
-- Al borrar una sesion (HU14, HU20) sus rondas se borran en cascada.

CREATE TABLE ronda_quiz (
  id              TEXT PRIMARY KEY,                -- UUID v4 generado en el dispositivo
  uuid_sesion     TEXT NOT NULL REFERENCES sesion(uuid_sesion) ON DELETE CASCADE,
  id_estacion     INTEGER NOT NULL REFERENCES estacion(id_estacion),
  modo            TEXT NOT NULL CHECK (modo IN ('explorador', 'guardaparques', 'experto')),
  cantidad        INTEGER NOT NULL CHECK (cantidad IN (5, 10, 15, 20)),
  aciertos        INTEGER NOT NULL CHECK (typeof(aciertos) = 'integer' AND aciertos >= 0),
  errores         INTEGER NOT NULL CHECK (typeof(errores) = 'integer' AND errores >= 0),
  gotas_restantes INTEGER NOT NULL CHECK (typeof(gotas_restantes) = 'integer' AND gotas_restantes >= 0),
  plumas          INTEGER NOT NULL CHECK (plumas IN (0, 1, 2, 3)),
  superada        INTEGER NOT NULL CHECK (superada IN (0, 1)),
  ocurrido_en     TEXT NOT NULL,                   -- hora del dispositivo (ISO 8601)
  CHECK (superada = 1 OR plumas = 0)               -- una ronda no superada no da plumas
);

CREATE INDEX ix_ronda_quiz_sesion_estacion ON ronda_quiz (uuid_sesion, id_estacion);
