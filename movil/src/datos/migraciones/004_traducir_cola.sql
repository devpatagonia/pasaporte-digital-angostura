-- Migracion 004 (etapa 5, parte 5b; 05_api.md decision C1): traduce la cola de eventos PENDIENTES
-- del formato antiguo (ids de SQLite) al de claves estables. Tras editar: `npm run migraciones:generar`.
--
--   respuesta_desafio {id_desafio, id_opcion, es_primer_intento}
--     -> {codigo_estacion, orden_opcion, es_primer_intento}
--   insignia_obtenida {id_insignia} -> {codigo_insignia}
--   visita_estacion y cierre_sesion ya usaban claves estables: no cambian.
--
-- Reglas:
--   - Cada evento se traduce con el contenido de la version de SU sesion (RN01): el desafio, la
--     opcion y la insignia deben pertenecer a esa version. orden y codigo vienen de la 003.
--   - Si no se puede traducir (id que no existe en esa version, carga ilegible o incompleta), el
--     evento queda 'rechazado' con su motivo. No se borra nada.
--   - Los eventos 'confirmado' y 'rechazado' NUNCA se tocan.
--   - json_extract solo se evalua sobre cargas validas (CASE json_valid): una carga corrupta no
--     aborta la migracion, solo deja ese evento rechazado.
CREATE TEMP TABLE traduccion_evento (
  uuid_evento TEXT PRIMARY KEY,
  carga_nueva TEXT NOT NULL
);

INSERT INTO traduccion_evento (uuid_evento, carga_nueva)
SELECT ev.uuid_evento,
       json_object(
         'tipo', 'respuesta_desafio',
         'codigo_estacion', e.codigo,
         'orden_opcion', o.orden,
         'es_primer_intento',
         CASE json_type(ev.carga, '$.es_primer_intento')
           WHEN 'true' THEN json('true') ELSE json('false') END)
  FROM evento ev
  JOIN sesion s ON s.uuid_sesion = ev.uuid_sesion
  JOIN desafio d
    ON d.id_desafio = CASE WHEN json_valid(ev.carga) THEN json_extract(ev.carga, '$.id_desafio') END
  JOIN estacion e ON e.id_estacion = d.id_estacion AND e.id_version = s.id_version
  JOIN opcion o
    ON o.id_desafio = d.id_desafio
   AND o.id_opcion = CASE WHEN json_valid(ev.carga) THEN json_extract(ev.carga, '$.id_opcion') END
 WHERE ev.estado = 'pendiente'
   AND ev.tipo = 'respuesta_desafio'
   AND (CASE WHEN json_valid(ev.carga)
             THEN json_type(ev.carga, '$.es_primer_intento') IN ('true', 'false') END);

INSERT INTO traduccion_evento (uuid_evento, carga_nueva)
SELECT ev.uuid_evento,
       json_object('tipo', 'insignia_obtenida', 'codigo_insignia', i.codigo)
  FROM evento ev
  JOIN sesion s ON s.uuid_sesion = ev.uuid_sesion
  JOIN insignia i
    ON i.id_insignia = CASE WHEN json_valid(ev.carga) THEN json_extract(ev.carga, '$.id_insignia') END
   AND i.id_version = s.id_version
 WHERE ev.estado = 'pendiente'
   AND ev.tipo = 'insignia_obtenida';

UPDATE evento
   SET carga = (SELECT t.carga_nueva FROM traduccion_evento t WHERE t.uuid_evento = evento.uuid_evento)
 WHERE uuid_evento IN (SELECT uuid_evento FROM traduccion_evento);

-- Lo que sigue pendiente con formato antiguo (o ilegible) no se pudo traducir.
UPDATE evento
   SET estado = 'rechazado',
       motivo_rechazo = 'No se pudo traducir a claves estables con el contenido de la version de su '
                        || 'sesion (migracion 004).'
 WHERE estado = 'pendiente'
   AND tipo IN ('respuesta_desafio', 'insignia_obtenida')
   AND uuid_evento NOT IN (SELECT uuid_evento FROM traduccion_evento)
   AND (CASE WHEN json_valid(carga)
             THEN (tipo = 'respuesta_desafio' AND json_type(carga, '$.codigo_estacion') IS NULL)
               OR (tipo = 'insignia_obtenida' AND json_type(carga, '$.codigo_insignia') IS NULL)
             ELSE 1 END);

DROP TABLE traduccion_evento;
