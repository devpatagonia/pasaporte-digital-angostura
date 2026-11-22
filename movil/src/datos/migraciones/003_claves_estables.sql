-- Migracion 003 (etapa 5, parte 5b; 05_api.md decision C1): claves estables del contenido.
-- Tras editar: `npm run migraciones:generar`.
--
-- Los eventos identifican el contenido por claves que no dependen de los id de SQLite:
--   opcion.orden     (1..N dentro de su desafio)  -> carga.orden_opcion
--   insignia.codigo  ('INS-NN', unico en su version) -> carga.codigo_insignia
--
-- Filas ya instaladas (versiones cargadas antes de esta migracion, que el JSON de entonces no
-- traia con orden ni codigo): se rellenan por POSICION. cargarContenido inserta las opciones y
-- las insignias en el orden del arreglo JSON, en una transaccion, y SQLite asigna los
-- INTEGER PRIMARY KEY en orden creciente; por eso el puesto por id (1, 2, 3...) es el puesto en
-- el arreglo. En el contenido de prueba v3 los arreglos ya vienen en orden (opciones 1,2,3;
-- insignias INS-01..INS-04), asi que el relleno coincide exactamente con el JSON. Para las
-- versiones 1 y 2 (sin orden ni codigo en el JSON) la posicion es la unica identidad que existe.
ALTER TABLE opcion ADD COLUMN orden INTEGER;
ALTER TABLE insignia ADD COLUMN codigo TEXT;

UPDATE opcion
   SET orden = (SELECT COUNT(*) FROM opcion o2
                 WHERE o2.id_desafio = opcion.id_desafio AND o2.id_opcion <= opcion.id_opcion);

UPDATE insignia
   SET codigo = printf('INS-%02d',
                       (SELECT COUNT(*) FROM insignia i2
                         WHERE i2.id_version = insignia.id_version
                           AND i2.id_insignia <= insignia.id_insignia));

-- Unicas dentro de su desafio / version (el servidor tiene las mismas restricciones).
CREATE UNIQUE INDEX uq_opcion_orden ON opcion (id_desafio, orden);
CREATE UNIQUE INDEX uq_insignia_codigo ON insignia (id_version, codigo);

-- Toda fila nueva las exige (ademas de validarContenido), como especie.grupo en la 002.
CREATE TRIGGER tr_opcion_orden_obligatorio
BEFORE INSERT ON opcion
WHEN NEW.orden IS NULL OR NEW.orden < 1
BEGIN
  SELECT RAISE(ABORT, 'opcion.orden es obligatorio (entero mayor que 0)');
END;

CREATE TRIGGER tr_insignia_codigo_obligatorio
BEFORE INSERT ON insignia
WHEN NEW.codigo IS NULL OR NEW.codigo NOT GLOB 'INS-[0-9][0-9]'
BEGIN
  SELECT RAISE(ABORT, 'insignia.codigo es obligatorio (formato INS-NN)');
END;
